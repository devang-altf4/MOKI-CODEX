/** Pure helpers for build-snow-film.mjs, kept free of I/O so they can be unit tested. */

export const CLIPS = ['c1', 'c2', 'c3', 'c4'];
export const LOOP = 'c5';
export const SETS = ['portrait', 'landscape'];

/** ffmpeg `select` expression keeping every `step`th frame, plus the clip's final frame when asked. */
export function frameSelect(step, lastFrame, keepLast = false) {
  const base = `not(mod(n,${step}))`;
  return keepLast && lastFrame % step ? `${base}+eq(n,${lastFrame})` : base;
}

/** Frame index at which each chapter starts, from per-clip frame counts. */
export function chapterStarts(counts) {
  const starts = [];
  let acc = 0;
  for (const c of counts) { starts.push(acc); acc += c; }
  return starts;
}

/** A clip saved as `<name>-reversed.mp4` was generated backwards and is preferred when present. */
export function resolveClip(files, name, set) {
  if (files.includes(`${name}-reversed.mp4`)) return { file: `${name}-reversed.mp4`, reversed: true };
  if (files.includes(`${name}.mp4`)) return { file: `${name}.mp4`, reversed: false };
  throw new Error(`missing ${name}.mp4 in assets-src/film/${set}`);
}

/** Video filter chain for one clip of one set: watermark removal, optional reversal, frame pick, scale. */
export function clipFilters({ watermark, reversed, step, lastFrame, keepLast, width }) {
  const f = [];
  if (watermark) f.push(`delogo=x=${watermark.x}:y=${watermark.y}:w=${watermark.w}:h=${watermark.h}`);
  if (reversed) f.push('reverse');
  f.push(`select='${frameSelect(step, lastFrame, keepLast)}'`, `scale=${width}:-2:flags=lanczos`);
  return f.join(',');
}

/** Coarse-to-fine download order: every 8th frame and the last first, so scrubbing works early and sharpens. */
export function loadOrder(count) {
  const seen = new Set(), order = [];
  [8, 4, 2, 1].forEach((step, pass) => {
    for (let i = 0; i < count; i += step) if (!seen.has(i)) { seen.add(i); order.push(i); }
    if (pass === 0 && !seen.has(count - 1)) { seen.add(count - 1); order.push(count - 1); }
  });
  return order;
}
