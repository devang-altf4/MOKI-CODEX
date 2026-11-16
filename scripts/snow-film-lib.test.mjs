import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chapterStarts, clipFilters, frameSelect, loadOrder, resolveClip } from './snow-film-lib.mjs';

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
