import film from './film/manifest.js';

// A bright film needs dark interface text: captions.css themes the page from this.
document.documentElement.dataset.filmTone = film.tone || 'dark';

/*
 * The homepage film: a photoreal Arctic journey (Google Flow clips) scrubbed by scroll.
 * Phones and portrait screens get the vertical film, wider screens the wide one.
 * Frames download coarse to fine and only a small window is decoded at a time, so even
 * a long film never exhausts a phone's memory. Real falling snow is drawn on top, and an
 * optional short loop holds the ending (the polar bear breathing) once you arrive.
 * Same interface as the 3D engines it replaces, so experience.js only changes its import.
 */

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// Add ?debug to the address for live numbers from this browser (see film-debug.js).
const stats = /[?&]debug/.test(location.search)
  ? (window.__filmStats = { frames: 0, longFrames: 0, maxFrameMs: 0, decodes: 0, decodeMs: 0, maxDecodeMs: 0, fallbacks: 0 })
  : null;

/** Every 8th frame and the last first, then 4th, 2nd, the rest: scrubbing works early and sharpens. */
function loadOrder(count) {
  const seen = new Set(), order = [];
  [8, 4, 2, 1].forEach((step, pass) => {
    for (let i = 0; i < count; i += step) if (!seen.has(i)) { seen.add(i); order.push(i); }
    if (pass === 0 && !seen.has(count - 1)) { seen.add(count - 1); order.push(count - 1); }
  });
  return order;
}

/** Downloads compressed frames, decodes only an LRU window of them. Failed frames are skipped. */
class FrameStore {
  constructor(urlFor, count, onFrame, concurrency = 6, maxDecoded = 32) {
    Object.assign(this, { urlFor, onFrame, concurrency, maxDecoded });
    this.blobs = new Array(count).fill(null); this.loaded = new Uint8Array(count);
    this.decoded = new Map(); this.decoding = new Set(); this.queue = loadOrder(count);
    this.active = 0; this.paused = true; this.disposed = false; this.controller = new AbortController();
  }
  start() { this.paused = false; this.pump(); }
  pause() { this.paused = true; }
  dispose() { this.disposed = true; this.controller.abort(); this.decoded.forEach(b => b.close()); this.decoded.clear(); }
  bitmap(i) {
    const bmp = this.decoded.get(i);
    if (bmp) { this.decoded.delete(i); this.decoded.set(i, bmp); return bmp; }
    const blob = this.blobs[i];
    if (blob && !this.decoding.has(i) && !this.disposed) this.decode(i, blob);
    return null;
  }
  async decode(i, blob) {
    this.decoding.add(i);
    try {
      const t0 = performance.now(), bmp = await createImageBitmap(blob);
      if (stats) { const ms = performance.now() - t0; stats.decodes++; stats.decodeMs += ms; stats.maxDecodeMs = Math.max(stats.maxDecodeMs, ms); }
      if (this.disposed) { bmp.close(); return; }
      this.decoded.set(i, bmp);
      while (this.decoded.size > this.maxDecoded) { const [k, old] = this.decoded.entries().next().value; this.decoded.delete(k); old.close(); }
      this.onFrame(i);
    } catch { /* undecodable frame: keep showing the previous one */ } finally { this.decoding.delete(i); }
  }
  pump() {
    while (!this.paused && !this.disposed && this.active < this.concurrency && this.queue.length) {
      const i = this.queue.shift(); this.active++;
      this.load(i).finally(() => { this.active--; this.pump(); });
    }
  }
  async load(i) {
    try {
      const res = await fetch(this.urlFor(i), { signal: this.controller.signal });
      if (!res.ok) return;
      const blob = await res.blob(); if (this.disposed) return;
      this.blobs[i] = blob; this.loaded[i] = 1; this.onFrame(i);
    } catch { /* aborted or failed: leave the slot empty */ }
  }
}
const nearestLoaded = (target, loaded) => {
  for (let i = target; i >= 0; i--) if (loaded[i]) return i;
  for (let i = target + 1; i < loaded.length; i++) if (loaded[i]) return i;
  return -1;
};
/** The decoded frame closest to the target, so a frame still decoding never freezes the picture. */
const nearestDecoded = (target, decoded) => {
  let best = -1, gap = Infinity;
  for (const i of decoded.keys()) { const d = Math.abs(i - target); if (d < gap) { gap = d; best = i; } }
  return best;
};
const frameUrl = (set, i) => `${set.path}${String(i).padStart(4, '0')}.webp`;

/** Soft falling snow in three depths, drawn on its own canvas over the film. */
const SNOWFALL = false;

function createSnow(canvas, phone) {
  const ctx = canvas.getContext('2d'), flakes = [];
  let w = 1, h = 1;
  // One soft flake drawn once, then stamped: far cheaper than building a gradient per flake per frame.
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = 32;
  const sctx = sprite.getContext('2d'), sg = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  sg.addColorStop(0, 'rgba(255,255,255,1)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 32, 32);
  const make = depth => ({ x: Math.random(), y: Math.random(), depth, r: (depth * 2.2 + .5) * (phone ? .9 : 1), speed: .018 + depth * .05, sway: Math.random() * 6.28, alpha: .25 + depth * .5 });
  function resize(cw, ch) {
    w = cw; h = ch; canvas.width = cw; canvas.height = ch;   // soft blurred flakes gain nothing from retina pixels
    const count = Math.round(clamp((cw * ch) / (phone ? 3200 : 4200), 60, 320));
    flakes.length = 0; for (let i = 0; i < count; i++) flakes.push(make(i % 7 === 0 ? 1 : i % 3 === 0 ? .55 : .2));
  }
  function draw(dt, time, scrollVelocity) {
    ctx.clearRect(0, 0, w, h);
    const boost = clamp(scrollVelocity, -1.5, 1.5);   // a chapter jump must not fling every flake at once
    for (const f of flakes) {
      f.y += (f.speed + boost * f.depth * .6) * dt; f.x += Math.sin(time * .6 + f.sway) * .006 * dt + .004 * dt * f.depth;
      // wrap with a random offset, or flakes that wrap on the same frame fall together in a row
      if (f.y > 1.05) { f.y = -.05 - Math.random() * .3; f.x = Math.random(); } else if (f.y < -.4) { f.y = 1.04 + Math.random() * .3; f.x = Math.random(); }
      if (f.x > 1.05) f.x = -.05;
      if (f.y < -.05) continue;   // waiting above the screen
      const r = f.r * (f.depth > .9 ? 1.8 : 1) * 2;
      ctx.globalAlpha = f.alpha; ctx.drawImage(sprite, f.x * w - r, f.y * h - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }
  return { resize, draw };
}

export async function createPossibilityEngine(host, onFrame) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  if (!ctx || !('createImageBitmap' in window)) throw Error('Canvas unavailable');
  canvas.className = 'film-canvas'; canvas.setAttribute('aria-label', 'A scroll-controlled film through the Arctic, ending with a polar bear at sunset');
  const snowCanvas = document.createElement('canvas'); snowCanvas.className = 'film-snow'; snowCanvas.setAttribute('aria-hidden', 'true');
  host.append(canvas, snowCanvas);
  host.dataset.world = 'film';
  // The ending loop <video> is only created once you reach the bear: an idle video element in the page
  // makes download extensions attach overlays and watchers to it for the whole visit.
  let loopVideo = null;
  // Page attributes are written only when their value changes. Every write, even an identical one,
  // wakes anything observing the page (extensions, assistive tech) on the thread that keeps scrolling smooth.
  const shown = {};
  const mark = (key, value) => { if (shown[key] !== value) { shown[key] = value; host.dataset[key] = value; } };
  const fallback = host.querySelector('.engine-fallback');

  let mode = film.sets.landscape.video ? 'video' : 'image', video = null, videoReady = false, seeking = false, seekAt = 0, seeks = 0, slowSeeks = 0;
  let set = null, store = null, drawn = -1, target = 0, current = 0, frame = 0, paused = false, disposed = false, last = performance.now(), time = 0, velocity = 0, speed = 0;
  // Falling snow is switched off (the film carries its own weather); set SNOWFALL to true to bring it back.
  const snow = !SNOWFALL || reduced ? null : createSnow(snowCanvas, host.clientWidth < 700);
  if (!snow) snowCanvas.hidden = true;

  function chooseSet() {
    const next = host.clientWidth / Math.max(1, host.clientHeight) < 1 ? film.sets.portrait : film.sets.landscape;
    if (next === set) return;
    store?.dispose(); store = null; set = next; drawn = -1;
    host.dataset.set = next === film.sets.portrait ? 'portrait' : 'landscape';
    if (fallback) fallback.src = `${set.path}poster.webp`;
    if (loopVideo) { loopVideo.pause(); loopVideo.remove(); loopVideo = null; }
    if (mode === 'video' && set.video) startVideo(); else useImages();
  }

  /*
   * Main renderer: the whole film as one video holding every frame, seeked to the scroll position.
   * Seeks land in a few milliseconds on the graphics chip because the video has a keyframe every half
   * second and no B-frames. A new seek is only issued once the last one has landed, so they never queue up.
   */
  function startVideo() {
    video?.remove(); videoReady = false; seeking = false; seeks = 0; slowSeeks = 0;
    video = document.createElement('video');
    Object.assign(video, { muted: true, playsInline: true, preload: 'auto', disablePictureInPicture: true, src: set.video.src });
    video.className = 'film-video'; video.setAttribute('aria-hidden', 'true'); video.setAttribute('disableremoteplayback', '');
    canvas.before(video); canvas.hidden = true;
    const own = video;
    own.addEventListener('loadeddata', () => { if (own === video) { videoReady = true; request(); } });
    own.addEventListener('seeked', () => {
      if (own !== video) return;
      const ms = performance.now() - seekAt; seeking = false; seeks++;
      if (stats) { stats.decodes++; stats.decodeMs += ms; stats.maxDecodeMs = Math.max(stats.maxDecodeMs, ms); }
      if (ms > 120) slowSeeks++;
      if (seeks <= 40 && slowSeeks >= 6) { useImages(); return; }   // this browser seeks slowly: the image frames run smoother
      request();
    });
    own.addEventListener('error', () => { if (own === video) useImages(); });
    own.play?.().then(() => own.pause()).catch(() => {});   // phones only paint a video's frames after it has played once
    setTimeout(() => { if (own === video && !videoReady) useImages(); }, 9000);
  }
  function seekVideo(p) {
    if (!videoReady || seeking) return;
    const { frames, fps } = set.video, t = (clamp(p) * (frames - 1) + .5) / fps;   // aim mid-frame so rounding never picks the neighbour
    if (Math.abs(video.currentTime - t) < .5 / fps) return;
    seeking = true; seekAt = performance.now(); video.currentTime = t;
    mark('frame', String(Math.round(clamp(p) * (set.count - 1))));
  }
  // Backup renderer: every Nth frame as images, drawn and crossfaded on the canvas.
  function useImages() {
    mode = 'image';
    if (video) { video.removeAttribute('src'); video.load(); video.remove(); video = null; }
    canvas.hidden = false; drawn = -1;
    if (!store) { store = new FrameStore(i => frameUrl(set, i), set.count, () => request()); store.start(); }
    request();
  }
  function cover(bmp, alpha) {
    const cw = canvas.width, ch = canvas.height, s = Math.max(cw / bmp.width, ch / bmp.height), w = bmp.width * s, h = bmp.height * s;
    ctx.globalAlpha = alpha; ctx.drawImage(bmp, (cw - w) / 2, (ch - h) / 2, w, h); ctx.globalAlpha = 1;
  }
  /*
   * The scroll position usually falls between two frames, so both are drawn and crossfaded by the
   * exact fraction. The image then glides with the scroll instead of stepping from still to still.
   * If the next frame isn't ready yet, the nearest loaded one is shown on its own.
   */
  let lastIndex = 0;
  function warmAhead(i0, direction) {   // decode the next few frames before the scroll reaches them
    for (let k = 1; k <= 6; k++) { const j = i0 + direction * k + (direction > 0 ? 1 : 0); if (j >= 0 && j < set.count && store.loaded[j]) store.bitmap(j); }
  }
  function drawFrame(p) {
    const f = clamp(p) * (set.count - 1), i0 = Math.floor(f), i1 = Math.min(set.count - 1, i0 + 1);
    if (i0 !== lastIndex) { warmAhead(i0, i0 > lastIndex ? 1 : -1); lastIndex = i0; }
    const mix = Math.round((f - i0) * 24) / 24;   // 24 steps between frames is finer than the eye can tell
    if (store.loaded[i0] && store.loaded[i1]) {
      const key = i0 + mix / 2;
      const a = store.bitmap(i0), b = mix > 0 ? store.bitmap(i1) : a;
      if (a && b) {
        if (key === drawn) return;
        cover(a, 1); if (mix > 0) cover(b, mix);
        drawn = key; mark('frame', String(Math.round(f))); return;
      }
      // The pair is still decoding: show the closest frame that is ready instead of holding the old one.
      const near = nearestDecoded(f, store.decoded);
      if (near >= 0) {
        if (stats) stats.fallbacks++;
        if (near !== drawn) { cover(store.decoded.get(near), 1); drawn = near; mark('frame', String(near)); }
        return;
      }
    }
    const i = nearestLoaded(Math.round(f), store.loaded);
    if (i < 0 || i === drawn) return;
    const bmp = store.bitmap(i); if (!bmp) return;
    cover(bmp, 1); drawn = i; mark('frame', String(i));
  }
  function holdEnding(p) {   // the short living loop once you have arrived
    const on = !!set.loop && !reduced && !paused && p > .985;
    if (!loopVideo && !on) return;
    if (!loopVideo) {
      loopVideo = document.createElement('video'); Object.assign(loopVideo, { muted: true, loop: true, playsInline: true, preload: 'auto', src: set.loop });
      loopVideo.className = 'film-loop'; loopVideo.setAttribute('aria-hidden', 'true'); snowCanvas.before(loopVideo);
      return;   // switch it on next frame, so the fade-in transition actually runs
    }
    if (loopVideo.classList.contains('is-on') !== on) loopVideo.classList.toggle('is-on', on);
    if (on && loopVideo.paused) loopVideo.play().catch(() => {}); else if (!on && !loopVideo.paused) loopVideo.pause();
  }
  function draw() {
    frame = 0; if (disposed || document.hidden) return;
    const now = performance.now(), dt = Math.min(.25, Math.max(.001, (now - last) / 1000)); last = now;
    if (stats) { stats.frames++; if (dt > .034) stats.longFrames++; stats.maxFrameMs = Math.max(stats.maxFrameMs, dt * 1000); stats.mode = mode; stats.canvas = mode === 'video' ? `video ${set.width}w` : `${canvas.width}x${canvas.height}`; stats.loaded = () => store ? store.loaded.reduce((a, b) => a + b, 0) : set.count; stats.count = set.count; }
    const before = current;
    if (paused) { current = target; speed = 0; }       // motion off: cut straight to the frame, no easing
    else {
      /*
       * The camera follows the scroll like a real camera with weight (a critically damped spring):
       * it accelerates smoothly, keeps its momentum between wheel notches and settles without overshoot.
       * A plain ease jumps to top speed on every notch and brakes, so each notch played half a second of
       * footage in a lurch and stopped dead, which read as skipping parts of the clip.
       */
      const w = 4;   // responsiveness: a single notch eases in and settles over about a second and a half
      for (let left = dt; left > 0; left -= .02) {   // small steps keep the spring stable after a slow frame
        const h = Math.min(.02, left);
        speed += (w * w * (target - current) - 2 * w * speed) * h; current += speed * h;
      }
      time += dt;
    }
    velocity = velocity * .85 + ((current - before) / dt) * .15;
    const p = clamp(current);
    if (mode === 'video') seekVideo(p); else drawFrame(p);
    holdEnding(p);
    if (snow && !paused) snow.draw(dt, time, velocity * 4);
    mark('renderer', 'film'); mark('progress', p.toFixed(3)); mark('bear', p > .85 ? 'visible' : 'hidden');
    onFrame?.(p);
    const settling = Math.abs(target - current) > .0002 || Math.abs(speed) > .0005;
    if (!paused && (snow || settling)) frame = requestAnimationFrame(draw); else if (settling) frame = requestAnimationFrame(draw);
  }
  function request() { if (!frame && !disposed && !document.hidden) frame = requestAnimationFrame(draw); }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    chooseSet();
    // Never paint more pixels than the frames hold: past 1:1 the canvas only gets slower, not sharper.
    // CSS stretches the canvas to the screen on the GPU for free.
    const native = 1 / Math.max(w / set.width, h / set.height), scale = Math.min(devicePixelRatio, 2, native);
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); drawn = -1;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';   // resizing resets these
    snow?.resize(w, h); request();
  }
  const observer = new ResizeObserver(resize); observer.observe(host);
  const visible = () => { last = performance.now(); if (!document.hidden) store?.start(); else store?.pause(); request(); };
  document.addEventListener('visibilitychange', visible);
  resize();

  // Ready once the opening frame can be shown, so the film never fades in to nothing.
  const ready = () => mode === 'video' ? videoReady : drawn >= 0;
  await new Promise(resolve => {
    const t0 = performance.now();
    (function wait() { if (ready() || disposed || performance.now() - t0 > 15000) resolve(); else { request(); setTimeout(wait, 50); } })();
  });
  if (!ready()) { dispose(); throw Error('Film frames unavailable'); }   // experience.js falls back to the still

  function dispose() {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener('visibilitychange', visible);
    store?.dispose(); loopVideo?.pause(); loopVideo?.remove(); video?.remove(); canvas.remove(); snowCanvas.remove();
  }
  return {
    setProgress(value) { target = clamp(value); request(); },
    setPaused(value) { paused = value; last = performance.now(); if (paused) loopVideo?.pause(); request(); },
    setProgressImmediately(value) { target = current = clamp(value); speed = 0; request(); },
    dispose,
  };
}
