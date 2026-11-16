import film from './film/manifest.js';

/*
 * The homepage film: a photoreal Arctic journey (Google Flow clips) scrubbed by scroll.
 * Phones and portrait screens get the vertical film, wider screens the wide one.
 * Frames download coarse to fine and only a small window is decoded at a time, so even
 * a long film never exhausts a phone's memory. Real falling snow is drawn on top, and an
 * optional short loop holds the ending (the polar bear breathing) once you arrive.
 * Same interface as the 3D engines it replaces, so experience.js only changes its import.
 */

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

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
  constructor(urlFor, count, onFrame, concurrency = 6, maxDecoded = 24) {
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
      const bmp = await createImageBitmap(blob);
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
const frameUrl = (set, i) => `${set.path}${String(i).padStart(4, '0')}.webp`;

/** Soft falling snow in three depths, drawn on its own canvas over the film. */
function createSnow(canvas, phone) {
  const ctx = canvas.getContext('2d'), flakes = [];
  let w = 1, h = 1, dpr = 1;
  const make = depth => ({ x: Math.random(), y: Math.random(), depth, r: (depth * 2.2 + .5) * (phone ? .9 : 1), speed: .018 + depth * .05, sway: Math.random() * 6.28, alpha: .25 + depth * .5 });
  function resize(cw, ch) {
    dpr = Math.min(devicePixelRatio, 1.5); w = cw; h = ch; canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    const count = Math.round(clamp((cw * ch) / (phone ? 3200 : 4200), 60, 320));
    flakes.length = 0; for (let i = 0; i < count; i++) flakes.push(make(i % 7 === 0 ? 1 : i % 3 === 0 ? .55 : .2));
  }
  function draw(dt, time, scrollVelocity) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += (f.speed + scrollVelocity * f.depth * .6) * dt; f.x += Math.sin(time * .6 + f.sway) * .006 * dt + .004 * dt * f.depth;
      if (f.y > 1.05) { f.y = -.05; f.x = Math.random(); } if (f.y < -.06) f.y = 1.04; if (f.x > 1.05) f.x = -.05;
      const x = f.x * w, y = f.y * h, r = f.r * (f.depth > .9 ? 1.8 : 1);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2);
      g.addColorStop(0, `rgba(255,255,255,${f.alpha})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, 6.2832); ctx.fill();
    }
  }
  return { resize, draw };
}

export async function createPossibilityEngine(host, onFrame) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  if (!ctx || !('createImageBitmap' in window)) throw Error('Canvas unavailable');
  canvas.className = 'film-canvas'; canvas.setAttribute('aria-label', 'A scroll-controlled film through the Arctic, ending with a polar bear at sunset');
  const snowCanvas = document.createElement('canvas'); snowCanvas.className = 'film-snow'; snowCanvas.setAttribute('aria-hidden', 'true');
  const loopVideo = document.createElement('video'); Object.assign(loopVideo, { muted: true, loop: true, playsInline: true, preload: 'none' }); loopVideo.className = 'film-loop'; loopVideo.setAttribute('aria-hidden', 'true');
  host.append(canvas, loopVideo, snowCanvas);
  host.dataset.world = 'film';
  const fallback = host.querySelector('.engine-fallback');

  let set = null, store = null, drawn = -1, target = 0, current = 0, frame = 0, paused = false, disposed = false, rendered = 0, last = performance.now(), time = 0, velocity = 0;
  const snow = reduced ? null : createSnow(snowCanvas, host.clientWidth < 700);

  function chooseSet() {
    const next = host.clientWidth / Math.max(1, host.clientHeight) < 1 ? film.sets.portrait : film.sets.landscape;
    if (next === set) return;
    store?.dispose(); set = next; drawn = -1;
    host.dataset.set = next === film.sets.portrait ? 'portrait' : 'landscape';
    if (fallback) fallback.src = `${set.path}poster.webp`;
    store = new FrameStore(i => frameUrl(set, i), set.count, () => request());
    store.start();
    loopVideo.removeAttribute('src'); loopVideo.dataset.ready = '';
  }
  function drawFrame(p) {
    const i = nearestLoaded(Math.round(clamp(p) * (set.count - 1)), store.loaded);
    if (i < 0 || i === drawn) return;
    const bmp = store.bitmap(i); if (!bmp) return;
    const cw = canvas.width, ch = canvas.height, s = Math.max(cw / bmp.width, ch / bmp.height), w = bmp.width * s, h = bmp.height * s;
    ctx.drawImage(bmp, (cw - w) / 2, (ch - h) / 2, w, h); drawn = i; host.dataset.frame = String(i);
  }
  function holdEnding(p) {   // the short living loop once you have arrived
    const on = !!set.loop && !reduced && !paused && p > .985;
    if (on && !loopVideo.dataset.ready) { loopVideo.src = set.loop; loopVideo.dataset.ready = '1'; }
    loopVideo.classList.toggle('is-on', on);
    if (on && loopVideo.paused) loopVideo.play().catch(() => {}); else if (!on && !loopVideo.paused) loopVideo.pause();
  }
  function draw() {
    frame = 0; if (disposed || document.hidden) return;
    const now = performance.now(), dt = Math.min(.25, Math.max(.001, (now - last) / 1000)); last = now;
    const before = current;
    if (paused) current = target;                    // motion off: cut straight to the frame, no easing
    else { current += (target - current) * (1 - Math.exp(-7 * dt)); time += dt; }
    velocity = velocity * .85 + ((current - before) / dt) * .15;
    const p = clamp(current);
    drawFrame(p); holdEnding(p);
    if (snow && !paused) snow.draw(dt, time, velocity * 4);
    rendered++;
    host.dataset.renderer = 'film'; host.dataset.progress = p.toFixed(4); host.dataset.frames = String(rendered); host.dataset.bear = p > .85 ? 'visible' : 'hidden';
    onFrame?.(p);
    const settling = Math.abs(target - current) > .0002;
    if (!paused && (snow || settling)) frame = requestAnimationFrame(draw); else if (settling) frame = requestAnimationFrame(draw);
  }
  function request() { if (!frame && !disposed && !document.hidden) frame = requestAnimationFrame(draw); }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight, dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); drawn = -1;
    snow?.resize(w, h); chooseSet(); request();
  }
  const observer = new ResizeObserver(resize); observer.observe(host);
  const visible = () => { last = performance.now(); if (!document.hidden) store?.start(); else store?.pause(); request(); };
  document.addEventListener('visibilitychange', visible);
  resize();

  // Ready once the opening frame is decoded, so the canvas never fades in to nothing.
  await new Promise(resolve => {
    const t0 = performance.now();
    (function wait() { if (drawn >= 0 || disposed || performance.now() - t0 > 12000) resolve(); else { request(); setTimeout(wait, 50); } })();
  });
  if (drawn < 0) { dispose(); throw Error('Film frames unavailable'); }   // experience.js falls back to the still

  function dispose() {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener('visibilitychange', visible);
    store?.dispose(); loopVideo.pause(); loopVideo.removeAttribute('src'); canvas.remove(); snowCanvas.remove(); loopVideo.remove();
  }
  return {
    setProgress(value) { target = clamp(value); request(); },
    setPaused(value) { paused = value; last = performance.now(); if (paused) loopVideo.pause(); request(); },
    setProgressImmediately(value) { target = current = clamp(value); request(); },
    dispose,
  };
}
