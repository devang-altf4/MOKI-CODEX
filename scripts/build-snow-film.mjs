#!/usr/bin/env node
/**
 * Turns the Google Flow clips into the homepage's scroll film.
 *   assets-src/film/{portrait,landscape}/c1..c4.mp4 (+ optional c5.mp4 ending loop, k1/k5.png keyframes)
 *   → site/film/{portrait,landscape}/film.mp4 (every frame, seeked by scroll: the main renderer)
 *   → site/film/{portrait,landscape}/0000.webp… (every Nth frame: the backup renderer), loop.mp4, poster.webp, ending.webp
 *   → site/film/manifest.js (imported by film-engine.js)
 * Watermark boxes per set live in scripts/snow-film-config.json (null = none).
 * Run: node scripts/build-snow-film.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIPS, LOOP, SETS, chapterStarts, clipFilters, filmVideoFilter, resolveClip } from './snow-film-lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.env.SNOW_FILM_SRC || join(ROOT, 'assets-src', 'film');   // film-hd for the GPU-upscaled frames
const STEP = Number(process.env.SNOW_FILM_STEP) || 0;   // 1 when the source clips already hold only the frames to keep
const OUT = join(ROOT, 'site', 'film');
// scripts/snow-film-config.json holds the defaults; a film.json next to the clips overrides them for that film
// (opening, ending, dropJoinFrame, and per-set width / quality / videoCrf).
const base = JSON.parse(readFileSync(join(ROOT, 'scripts', 'snow-film-config.json'), 'utf8'));
const local = existsSync(join(SRC, 'film.json')) ? JSON.parse(readFileSync(join(SRC, 'film.json'), 'utf8')) : {};
const config = { ...base, ...local, portrait: { ...base.portrait, ...local.portrait }, landscape: { ...base.landscape, ...local.landscape } };

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}\n${r.stderr}`);
  return r.stdout;
}
const ffmpeg = args => run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args]);
const frameCount = file => Number(run('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file]).trim());
const size = file => run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', file]).trim().split('x').map(Number);
const webps = dir => readdirSync(dir).filter(f => /^\d{4}\.webp$/.test(f));
const dirSize = dir => readdirSync(dir).reduce((n, f) => n + statSync(join(dir, f)).size, 0);
function computeLuma(outDir, count) {
  // Sample top-half + center luminance (where mobile & desktop text sits) so dark-cave polarity flips smoothly
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-start_number', '0', '-i', join(outDir, '%04d.webp'), '-vf', 'crop=iw:ih*0.65:0:0,scale=8:8,format=gray', '-f', 'rawvideo', 'pipe:1'], { maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout) return Array(count).fill(0.72);
  const buf = r.stdout, out = [];
  for (let i = 0; i < count; i++) {
    let sum = 0, off = i * 64;
    if (off + 64 > buf.length) { out.push(0.72); continue; }
    for (let k = 0; k < 64; k++) sum += buf[off + k];
    out.push(Number((sum / (64 * 255)).toFixed(3)));
  }
  return out;
}
function packFrames(outDir, count, format = 'webp', jpegQ = 7) {
  // Single-request streaming binary pack: [uint32LE count][uint32LE len0..lenN-1][frame0 bytes...frameN-1 bytes]
  // Using JPEG inside pack.jpg unlocks 1-2ms hardware decoding (AppleJPEG on iPhone / libjpeg-turbo on Desktop)
  const isJpg = format === 'jpeg';
  if (isJpg) {
    ffmpeg(['-start_number', '0', '-i', join(outDir, '%04d.webp'), '-q:v', String(jpegQ), '-start_number', '0', join(outDir, '%04d.jpg')]);
  }
  const ext = isJpg ? 'jpg' : 'webp';
  const chunks = [];
  const header = Buffer.alloc(4 + count * 4);
  header.writeUInt32LE(count, 0);
  for (let i = 0; i < count; i++) {
    const fp = join(outDir, `${String(i).padStart(4, '0')}.${ext}`);
    const b = readFileSync(fp);
    header.writeUInt32LE(b.length, 4 + i * 4);
    chunks.push(b);
    if (isJpg) rmSync(fp, { force: true });
  }
  const pack = Buffer.concat([header, ...chunks]);
  const packName = isJpg ? 'pack.jpg' : 'pack.webp';
  writeFileSync(join(outDir, packName), pack);
  return { bytes: pack.length, packName, mime: isJpg ? 'image/jpeg' : 'image/webp' };
}
function packWebCodecsStream(mp4Path, outDir, fps, gop) {
  // Parse ISO-BMFF MP4 (avcC + sample table + keyframe indices) into a single image/webp-named
  // MOKV binary stream so WebCodecs VideoDecoder decodes 48fps H.264 on hardware silicon
  // with zero <video> elements and zero browser download-manager interception.
  const buf = readFileSync(mp4Path);
  const findBoxes = (start, end) => {
    const out = [];
    let pos = start;
    while (pos + 8 <= end) {
      let sz = buf.readUInt32BE(pos);
      const type = buf.toString('ascii', pos + 4, pos + 8);
      let hdr = 8;
      if (sz === 1) { sz = Number(buf.readBigUInt64BE(pos + 8)); hdr = 16; }
      else if (sz === 0) sz = end - pos;
      if (sz < hdr || pos + sz > end) break;
      out.push({ type, start: pos + hdr, end: pos + sz });
      pos += sz;
    }
    return out;
  };
  const moov = findBoxes(0, buf.length).find(b => b.type === 'moov');
  if (!moov) throw new Error(`No moov atom in ${mp4Path}`);
  let stbl = null;
  for (const trak of findBoxes(moov.start, moov.end).filter(b => b.type === 'trak')) {
    const mdia = findBoxes(trak.start, trak.end).find(b => b.type === 'mdia');
    const hdlr = mdia && findBoxes(mdia.start, mdia.end).find(b => b.type === 'hdlr');
    if (hdlr && buf.toString('ascii', hdlr.start + 8, hdlr.start + 12) === 'vide') {
      const minf = findBoxes(mdia.start, mdia.end).find(b => b.type === 'minf');
      stbl = minf && findBoxes(minf.start, minf.end).find(b => b.type === 'stbl');
      break;
    }
  }
  if (!stbl) throw new Error(`No video stbl in ${mp4Path}`);
  const stblBoxes = findBoxes(stbl.start, stbl.end);
  const stsd = stblBoxes.find(b => b.type === 'stsd');
  const entry = findBoxes(stsd.start + 8, stsd.end)[0];
  const width = buf.readUInt16BE(entry.start + 24);
  const height = buf.readUInt16BE(entry.start + 26);
  const avcCBox = findBoxes(entry.start + 78, entry.end).find(b => b.type === 'avcC');
  if (!avcCBox) throw new Error(`No avcC box in ${mp4Path}`);
  const avcC = buf.subarray(avcCBox.start, avcCBox.end);
  const hex2 = n => n.toString(16).padStart(2, '0').toUpperCase();
  const codec = `avc1.${hex2(avcC[1])}${hex2(avcC[2])}${hex2(avcC[3])}`;

  const stsz = stblBoxes.find(b => b.type === 'stsz');
  const fixedSize = buf.readUInt32BE(stsz.start + 4);
  const count = buf.readUInt32BE(stsz.start + 8);
  const sizes = new Uint32Array(count);
  for (let i = 0; i < count; i++) sizes[i] = fixedSize || buf.readUInt32BE(stsz.start + 12 + i * 4);

  const stco = stblBoxes.find(b => b.type === 'stco');
  const co64 = stblBoxes.find(b => b.type === 'co64');
  const chunkOffsets = [];
  if (stco) {
    const n = buf.readUInt32BE(stco.start + 4);
    for (let i = 0; i < n; i++) chunkOffsets.push(buf.readUInt32BE(stco.start + 8 + i * 4));
  } else if (co64) {
    const n = buf.readUInt32BE(co64.start + 4);
    for (let i = 0; i < n; i++) chunkOffsets.push(Number(buf.readBigUInt64BE(co64.start + 8 + i * 8)));
  }

  const stsc = stblBoxes.find(b => b.type === 'stsc');
  const stscCount = buf.readUInt32BE(stsc.start + 4);
  const stscEntries = [];
  for (let i = 0; i < stscCount; i++) {
    stscEntries.push({
      firstChunk: buf.readUInt32BE(stsc.start + 8 + i * 12),
      samplesPerChunk: buf.readUInt32BE(stsc.start + 12 + i * 12),
    });
  }
  const offsets = new Float64Array(count);
  let sIdx = 0;
  for (let c = 0; c < chunkOffsets.length && sIdx < count; c++) {
    const chunkNum = c + 1;
    let spc = stscEntries[0].samplesPerChunk;
    for (let e = 0; e < stscEntries.length; e++) {
      if (stscEntries[e].firstChunk <= chunkNum) spc = stscEntries[e].samplesPerChunk;
      else break;
    }
    let off = chunkOffsets[c];
    for (let k = 0; k < spc && sIdx < count; k++) {
      offsets[sIdx] = off;
      off += sizes[sIdx];
      sIdx++;
    }
  }

  const stss = stblBoxes.find(b => b.type === 'stss');
  const keySet = new Set();
  if (stss) {
    const n = buf.readUInt32BE(stss.start + 4);
    for (let i = 0; i < n; i++) keySet.add(buf.readUInt32BE(stss.start + 8 + i * 4) - 1);
  } else {
    for (let i = 0; i < count; i++) keySet.add(i);
  }

  const codecBuf = Buffer.from(codec, 'ascii');
  const metaHeader = Buffer.alloc(18 + codecBuf.length + 2 + avcC.length + count * 4);
  metaHeader.write('MOKV', 0, 'ascii');
  metaHeader.writeUInt16LE(width, 4);
  metaHeader.writeUInt16LE(height, 6);
  metaHeader.writeUInt16LE(fps, 8);
  metaHeader.writeUInt16LE(gop, 10);
  metaHeader.writeUInt32LE(count, 12);
  metaHeader.writeUInt16LE(codecBuf.length, 16);
  codecBuf.copy(metaHeader, 18);
  const avcCOff = 18 + codecBuf.length;
  metaHeader.writeUInt16LE(avcC.length, avcCOff);
  avcC.copy(metaHeader, avcCOff + 2);
  const tableOff = avcCOff + 2 + avcC.length;

  const sampleChunks = [];
  for (let i = 0; i < count; i++) {
    const len = sizes[i];
    const flag = keySet.has(i) ? 0x80000000 : 0;
    metaHeader.writeUInt32LE((len | flag) >>> 0, tableOff + i * 4);
    sampleChunks.push(buf.subarray(offsets[i], offsets[i] + len));
  }
  const outBuf = Buffer.concat([metaHeader, ...sampleChunks]);
  writeFileSync(join(outDir, 'stream.webp'), outBuf);
  return { bytes: outBuf.length, count, width, height, codec, fps, gop };
}

rmSync(OUT, { recursive: true, force: true });
const manifest = { version: 1, tone: config.tone || 'dark', sets: {} };   // tone: 'light' switches the page to its light theme
for (const set of SETS) {
  const srcDir = join(SRC, set), outDir = join(OUT, set), opt = config[set];
  if (!existsSync(srcDir)) throw new Error(`missing assets-src/film/${set}/`);
  mkdirSync(outDir, { recursive: true });
  const files = readdirSync(srcDir), counts = [];
  let index = 0;
  // The film's parts: the four journey clips, then (with config.ending) the first frames of the bear clip,
  // so the camera's push-in toward the bear is the scrolled finale instead of a separate looping video.
  // config.opening.skipFrames drops the first clip's opening (the start keyframe's confusing double ridge).
  // dropJoinFrame: each chained clip's first frame is a copy of the previous clip's last frame, so drop it
  // (otherwise every join holds one frame).
  const join1 = config.dropJoinFrame ? 1 : undefined;
  const clipNames = config.clips || CLIPS;
  const parts = [...clipNames.map((name, i) => ({
      name,
      skipFrames: i === 0 ? config.opening?.skipFrames : join1,
      trimFrames: clipNames.length === 1 ? opt.trimFrames : undefined,
    })),
    ...(config.ending ? [{ name: config.ending.clip, trimFrames: config.ending.frames, skipFrames: join1 }] : [])];
  parts.forEach(({ name, trimFrames, skipFrames }, i) => {
    const { file, reversed } = resolveClip(files, name, set), path = join(srcDir, file);
    const lastFrame = (trimFrames || frameCount(path)) - (skipFrames || 0) - 1;
    ffmpeg(['-i', path, '-vf', clipFilters({ watermark: opt.watermark, reversed, step: STEP || opt.step, lastFrame, keepLast: i === parts.length - 1, width: opt.width, trimFrames, skipFrames }),
      '-fps_mode', 'vfr', '-c:v', 'libwebp', '-quality', String(opt.quality), '-compression_level', '6', '-start_number', String(index), join(outDir, '%04d.webp')]);
    const made = webps(outDir).length - index; counts.push(made); index += made;
    console.log(`${set} ${file}: ${made} frames`);
  });
  const [width, height] = size(join(outDir, '0000.webp'));
  // The seekable film: Main-profile H.264 with short GOP and no B-frames (optional 48fps optical-flow
  // interpolation) so hardware WebCodecs silicon decodes any scroll position in ~0.5-1.2ms.
  const gopNum = Number(opt.gop ?? 12);
  const gop = String(gopNum);
  const videoFps = Number(opt.videoFps ?? 24);
  const clips = parts.map(({ name, trimFrames, skipFrames }) => ({ ...resolveClip(files, name, set), trimFrames, skipFrames }));
  const baseFilter = filmVideoFilter(clips.map(c => ({ watermark: opt.watermark, reversed: c.reversed, trimFrames: c.trimFrames, skipFrames: c.skipFrames })), opt.width);
  const videoFilter = videoFps > 24
    ? baseFilter.replace('[film]', `[film0];[film0]minterpolate=fps=${videoFps}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none[film]`)
    : baseFilter;
  ffmpeg([...clips.flatMap(c => ['-i', join(srcDir, c.file)]), '-filter_complex', videoFilter,
    '-map', '[film]', '-an', '-c:v', 'libx264', '-profile:v', 'main', '-level:v', '4.0', '-preset', 'medium', '-tune', 'film', '-crf', String(opt.videoCrf ?? 28), '-g', gop, '-keyint_min', gop, '-sc_threshold', '0', '-bf', '0',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(outDir, 'film.mp4')]);
  const videoFrames = frameCount(join(outDir, 'film.mp4')), videoMB = statSync(join(outDir, 'film.mp4')).size / 1048576;
  const stream = packWebCodecsStream(join(outDir, 'film.mp4'), outDir, videoFps, gopNum);
  const streamMB = +(stream.bytes / 1048576).toFixed(2);
  console.log(`${set} film.mp4 / stream.webp: ${videoFrames} frames @ ${videoFps}fps (${stream.codec}), ${streamMB.toFixed(2)} MB`);
  let loop = null;
  const loopFile = config.ending ? null : files.find(f => f === `${LOOP}.mp4`);
  if (loopFile) {   // the ending hold: a short muted loop, encoded small
    const wm = opt.watermark ? `delogo=x=${opt.watermark.x}:y=${opt.watermark.y}:w=${opt.watermark.w}:h=${opt.watermark.h},` : '';
    ffmpeg(['-i', join(srcDir, loopFile), '-vf', `${wm}scale=${opt.width}:-2:flags=lanczos`, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(outDir, 'loop.mp4')]);
    loop = `/film/${set}/loop.mp4`;
  }
  // Poster (first frame, shown before the film loads) and ending still (no-motion fallback and share image).
  ffmpeg(['-i', join(outDir, '0000.webp'), '-c:v', 'libwebp', '-quality', '78', join(outDir, 'poster.webp')]);
  ffmpeg(['-i', join(outDir, `${String(index - 1).padStart(4, '0')}.webp`), '-c:v', 'libwebp', '-quality', '82', join(outDir, 'ending.webp')]);
  const luma = computeLuma(outDir, index);
  const packed = packFrames(outDir, index, opt.packFormat || 'webp', opt.packQ ?? 7);
  const packMB = +(packed.bytes / 1048576).toFixed(2);
  const mb = dirSize(outDir) / 1048576 - videoMB - packMB - streamMB;
  manifest.sets[set] = { path: `/film/${set}/`, pack: `/film/${set}/${packed.packName}`, packMime: packed.mime, packMB, count: index, width, height, chapterStarts: chapterStarts(counts), loop, mb: +mb.toFixed(2), luma,
    stream: { src: `/film/${set}/stream.webp`, frames: stream.count, fps: videoFps, gop: gopNum, width: stream.width, height: stream.height, codec: stream.codec, mb: streamMB },
    video: { src: `/film/${set}/film.mp4`, frames: videoFrames, fps: videoFps, mb: +videoMB.toFixed(2) } };
  console.log(`${set}: stream.webp ${streamMB.toFixed(2)} MB (${stream.count} frames @ ${videoFps}fps); ${packed.packName} ${packMB.toFixed(2)} MB (${index} frames at ${width}x${height})`);
}
// Share image: the wide ending frame cropped to 1200x630.
ffmpeg(['-i', join(OUT, 'landscape', 'ending.webp'), '-vf', 'scale=1200:-2:flags=lanczos,crop=1200:630', '-q:v', '3', join(OUT, 'share.jpg')]);
writeFileSync(join(OUT, 'manifest.js'), `// Generated by scripts/build-snow-film.mjs. Do not edit.\nexport default ${JSON.stringify(manifest, null, 2)};\n`);
console.log('snow film built');
