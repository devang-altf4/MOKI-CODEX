import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chapterStarts, clipFilters, filmVideoFilter, frameSelect, loadOrder, resolveClip } from './snow-film-lib.mjs';

test('frameSelect keeps every nth frame and adds the last only when it would be skipped', () => {
  assert.equal(frameSelect(6, 191), 'not(mod(n,6))');
  assert.equal(frameSelect(6, 191, true), 'not(mod(n,6))+eq(n,191)');
  assert.equal(frameSelect(6, 192, true), 'not(mod(n,6))');
});

test('chapterStarts accumulates per-clip counts', () => {
  assert.deepEqual(chapterStarts([32, 32, 32, 33]), [0, 32, 64, 96]);
});

test('resolveClip prefers a reversed take and names the set when missing', () => {
  assert.deepEqual(resolveClip(['c1.mp4', 'c1-reversed.mp4'], 'c1', 'portrait'), { file: 'c1-reversed.mp4', reversed: true });
  assert.deepEqual(resolveClip(['c1.mp4'], 'c1', 'portrait'), { file: 'c1.mp4', reversed: false });
  assert.throws(() => resolveClip([], 'c2', 'landscape'), /missing c2\.mp4 in assets-src\/film\/landscape/);
});

test('clipFilters orders watermark removal, reversal, frame pick and scale', () => {
  assert.equal(
    clipFilters({ watermark: { x: 1, y: 2, w: 3, h: 4 }, reversed: true, step: 6, lastFrame: 191, keepLast: true, width: 640 }),
    "delogo=x=1:y=2:w=3:h=4,reverse,select='not(mod(n,6))+eq(n,191)',scale=640:-2:flags=lanczos",
  );
  assert.equal(clipFilters({ watermark: null, reversed: false, step: 4, lastFrame: 191, keepLast: false, width: 1440 }), "select='not(mod(n,4))',scale=1440:-2:flags=lanczos");
});

test('loadOrder visits every frame once, coarse first, with the last frame early', () => {
  const order = loadOrder(20);
  assert.equal(order.length, 20);
  assert.equal(new Set(order).size, 20);
  assert.deepEqual(order.slice(0, 4), [0, 8, 16, 19]);
});

test('filmVideoFilter scales every clip, reverses and cleans only where asked, and joins them in order', () => {
  const f = filmVideoFilter([{ watermark: null, reversed: false }, { watermark: { x: 1, y: 2, w: 3, h: 4 }, reversed: true }], 1920);
  assert.equal(f,
    '[0:v]scale=1920:-2:flags=lanczos,setsar=1[v0];' +
    '[1:v]delogo=x=1:y=2:w=3:h=4,reverse,scale=1920:-2:flags=lanczos,setsar=1[v1];' +
    '[v0][v1]concat=n=2:v=1:a=0[film]');
});

test('a clip can be cut to its first N frames before frames are picked, for the image frames and the video', () => {
  assert.equal(clipFilters({ watermark: null, reversed: false, step: 4, lastFrame: 71, keepLast: true, width: 1920, trimFrames: 72 }),
    "trim=end_frame=72,setpts=PTS-STARTPTS,select='not(mod(n,4))+eq(n,71)',scale=1920:-2:flags=lanczos");
  assert.equal(filmVideoFilter([{ watermark: null, reversed: false }, { watermark: null, reversed: false, trimFrames: 72 }], 1920),
    '[0:v]scale=1920:-2:flags=lanczos,setsar=1[v0];' +
    '[1:v]trim=end_frame=72,setpts=PTS-STARTPTS,scale=1920:-2:flags=lanczos,setsar=1[v1];' +
    '[v0][v1]concat=n=2:v=1:a=0[film]');
});

test('a clip can skip its opening frames, alone or together with a cut at the end', () => {
  assert.equal(clipFilters({ watermark: null, reversed: false, step: 4, lastFrame: 143, keepLast: false, width: 1920, skipFrames: 48 }),
    "trim=start_frame=48,setpts=PTS-STARTPTS,select='not(mod(n,4))',scale=1920:-2:flags=lanczos");
  assert.equal(filmVideoFilter([{ watermark: null, reversed: false, skipFrames: 48, trimFrames: 72 }], 1920),
    '[0:v]trim=start_frame=48:end_frame=72,setpts=PTS-STARTPTS,scale=1920:-2:flags=lanczos,setsar=1[v0];[v0]concat=n=1:v=1:a=0[film]');
});
