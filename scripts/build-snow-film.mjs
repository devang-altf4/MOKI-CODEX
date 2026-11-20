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
  const parts = [...CLIPS.map((name, i) => ({ name, skipFrames: i === 0 ? config.opening?.skipFrames : join1 })),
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
  // The seekable film: every frame, a keyframe every half second and no B-frames, so any scroll position
  // decodes in a few milliseconds on the graphics chip.
  const clips = parts.map(({ name, trimFrames, skipFrames }) => ({ ...resolveClip(files, name, set), trimFrames, skipFrames }));
  ffmpeg([...clips.flatMap(c => ['-i', join(srcDir, c.file)]), '-filter_complex', filmVideoFilter(clips.map(c => ({ watermark: opt.watermark, reversed: c.reversed, trimFrames: c.trimFrames, skipFrames: c.skipFrames })), opt.width),
    '-map', '[film]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-tune', 'film', '-crf', String(opt.videoCrf ?? 28), '-g', '12', '-keyint_min', '12', '-sc_threshold', '0', '-bf', '0',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(outDir, 'film.mp4')]);
  const videoFrames = frameCount(join(outDir, 'film.mp4')), videoMB = statSync(join(outDir, 'film.mp4')).size / 1048576;
  console.log(`${set} film.mp4: ${videoFrames} frames, ${videoMB.toFixed(2)} MB`);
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
  const mb = dirSize(outDir) / 1048576 - videoMB;
  manifest.sets[set] = { path: `/film/${set}/`, count: index, width, height, chapterStarts: chapterStarts(counts), loop, mb: +mb.toFixed(2),
    video: { src: `/film/${set}/film.mp4`, frames: videoFrames, fps: 24, mb: +videoMB.toFixed(2) } };
  console.log(`${set}: video ${videoMB.toFixed(2)} MB${videoMB > config.budgetMB[set] ? `  (over the ${config.budgetMB[set]} MB budget)` : ''}; backup frames ${index} at ${width}x${height}, ${mb.toFixed(2)} MB`);
}
// Share image: the wide ending frame cropped to 1200x630.
ffmpeg(['-i', join(OUT, 'landscape', 'ending.webp'), '-vf', 'scale=1200:-2:flags=lanczos,crop=1200:630', '-q:v', '3', join(OUT, 'share.jpg')]);
writeFileSync(join(OUT, 'manifest.js'), `// Generated by scripts/build-snow-film.mjs. Do not edit.\nexport default ${JSON.stringify(manifest, null, 2)};\n`);
console.log('snow film built');
