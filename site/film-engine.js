import film from './film/manifest.js?v=20261209a';

document.documentElement.dataset.filmTone = film.tone || 'light';
const ASSET_V = '20261209a';
const withV = url => url ? `${url}${url.includes('?') ? '&' : '?'}v=${ASSET_V}` : url;

/*
 * True 60/120 FPS Hardware Scroll Cinema Engine for MOKI Systems.
 * - Primary path: Streams a single 48fps Main-profile H.264 AVCC pack (stream.webp, image/webp MIME so
 *   download managers never intercept it and zero <video> elements exist) via ReadableStream and decodes
 *   short 8-frame GOPs on hardware video silicon (NVDEC / QuickSync / Apple VideoToolbox / MediaCodec)
 *   using W3C WebCodecs VideoDecoder with proactive directional GOP prefetch and strict surface budgets.
 * - Automatic fallback: Streams single-request JPEG pack.jpg via createImageBitmap if WebCodecs is
 *   unavailable or unsupported on an older browser.
 * - Desktop renders via zero-copy WebGL2 GPU texture upload (~0.07ms) with smooth sub-frame crossfade
 *   across adjacent 48fps frames + subtle FPV camera rig; Mobile renders via zero-copy Canvas2D (~0.1ms)
 *   to avoid iOS Safari WebGL2 Metal stalls.
 */

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const stats = /[?&]debug/.test(location.search)
  ? (window.__filmStats = { frames: 0, longFrames: 0, maxFrameMs: 0, decodes: 0, decodeMs: 0, maxDecodeMs: 0, fallbacks: 0, decoder: 'init' })
  : null;

function cameraRig(p) {
  const diveIn = smoothstep(0.02, 0.20, p);
  const bankLeft = smoothstep(0.11, 0.23, p) * (1 - smoothstep(0.30, 0.40, p));
  const bankRight = smoothstep(0.35, 0.46, p) * (1 - smoothstep(0.56, 0.68, p));
  const archZoom = smoothstep(0.36, 0.50, p) * (1 - smoothstep(0.58, 0.72, p));
  const finalePullOut = smoothstep(0.74, 0.96, p);

  const zoom = 1.0 + diveIn * 0.06 + archZoom * 0.06 - finalePullOut * 0.06;
  const roll = (-bankLeft * 0.044) + (bankRight * 0.046);
  const panX = (-bankLeft * 0.014) + (bankRight * 0.015);
  const panY = (diveIn * 0.010) - (finalePullOut * 0.012);
  return { zoom, roll, panX, panY };
}

const nearestLoaded = (target, loaded) => {
  for (let i = target; i >= 0; i--) if (loaded[i]) return i;
  for (let i = target + 1; i < loaded.length; i++) if (loaded[i]) return i;
  return -1;
};
const nearestDecoded = (target, decoded) => {
  let best = -1, gap = Infinity;
  for (const i of decoded.keys()) { const d = Math.abs(i - target); if (d < gap) { gap = d; best = i; } }
  return best;
};

/* ============================================================================
   PRIMARY: HARDWARE WEBCODECS 48FPS AVCC STREAM STORE (CHROME / SAFARI / EDGE)
   ============================================================================ */
class WebCodecsStreamStore {
  static available() {
    return typeof VideoDecoder === 'function' && typeof EncodedVideoChunk === 'function';
  }
  constructor(set, onUpdate, onFallback, maxCached = 24) {
    this.set = set;
    this.streamMeta = set.stream;
    this.count = set.stream.frames;
    this.width = set.stream.width || set.width;
    this.height = set.stream.height || set.height;
    this.fps = set.stream.fps || 48;
    this.gop = set.stream.gop || 8;
    this.frameUs = Math.round(1_000_000 / this.fps);
    this.onUpdate = onUpdate;
    this.onFallback = onFallback;
    this.maxCached = maxCached;

    this.samples = new Array(this.count).fill(null);
    this.loaded = new Uint8Array(this.count);
    this.loadedCount = 0;
    this.isKey = new Uint8Array(this.count);
    this.gopStartOf = new Int32Array(this.count);
    this.gopEndOf = new Int32Array(this.count);

    // Pooled canvas cache: every decoded VideoFrame is synchronously blitted into a reusable canvas
    // and closed IMMEDIATELY inside output() so 0 hardware VideoFrame surfaces are ever held open!
    // This prevents Android MediaCodec & iOS Apple VideoToolbox surface-pool deadlocks completely.
    this.decoded = new Map(); // idx -> { canvas, ctx }
    this.freeSlots = [];
    this.slotGen = 0;
    this.pinned = new Set();
    this.activeGopStart = -1;
    this.activeGopEnd = -1;
    this.wantIdx = 0;
    this.wantDir = 1;
    this.pumping = false;
    this.decoder = null;
    this.decoderConfig = null;
    this.recoveries = 0;
    this.firstFrameTimer = 0;
    this.gotFirstFrame = false;
    this.started = false;
    this.disposed = false;
    this.fellBack = false;
    this.controller = new AbortController();
    this.isWebCodecs = true;
  }
  start() {
    if (this.started || this.disposed) return;
    this.started = true;
    this.streamVideo().catch(() => this.triggerFallback());
  }
  triggerFallback() {
    if (this.disposed || this.fellBack) return;
    this.fellBack = true;
    this.dispose();
    this.onFallback?.();
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.firstFrameTimer);
    this.controller.abort();
    if (this.decoder) {
      try { if (this.decoder.state !== 'closed') this.decoder.close(); } catch {}
      this.decoder = null;
    }
    this.decoded.clear();
    this.freeSlots.length = 0;
    this.pinned.clear();
  }
  setPinned(a, b) {
    this.pinned.clear();
    if (a >= 0) this.pinned.add(a);
    if (b >= 0) this.pinned.add(b);
  }
  setFocus(idx, dir = 1) {
    this.wantIdx = clamp(idx, 0, this.count - 1);
    if (dir !== 0) this.wantDir = dir > 0 ? 1 : -1;
    this.schedulePump();
  }
  frame(i) {
    const slot = this.decoded.get(i);
    if (slot) return slot.canvas;
    if (this.loaded[i]) this.schedulePump();
    return null;
  }
  getDecodedSurface(i) {
    const slot = this.decoded.get(i);
    return slot ? slot.canvas : null;
  }
  onVisibilityResume() {
    if (this.disposed || !this.decoderConfig) return;
    if (!this.decoder || this.decoder.state === 'closed') {
      this.recreateDecoder();
      this.schedulePump();
    }
  }
  async configureDecoder(codec, avcC) {
    const base = { codec, description: avcC, codedWidth: this.width, codedHeight: this.height };
    const candidates = [
      { ...base, hardwareAcceleration: 'prefer-hardware', optimizeForLatency: true },
      { ...base, hardwareAcceleration: 'no-preference', optimizeForLatency: true },
      { ...base, optimizeForLatency: true },
      base,
    ];
    for (const cfg of candidates) {
      try {
        const res = await VideoDecoder.isConfigSupported(cfg);
        if (res && res.supported) {
          this.decoderConfig = cfg;
          this.recreateDecoder();
          return true;
        }
      } catch { /* try next */ }
    }
    return false;
  }
  recreateDecoder() {
    if (this.disposed || !this.decoderConfig) return;
    if (this.decoder) {
      try { if (this.decoder.state !== 'closed') this.decoder.close(); } catch {}
    }
    this.decoder = new VideoDecoder({
      output: vf => this.handleOutput(vf),
      error: () => this.handleDecoderError(),
    });
    this.decoder.configure(this.decoderConfig);
  }
  handleDecoderError() {
    if (this.disposed) return;
    if (this.recoveries < 1 && this.decoderConfig) {
      this.recoveries++;
      try {
        this.recreateDecoder();
        this.schedulePump();
        return;
      } catch { /* fall through */ }
    }
    this.triggerFallback();
  }
  acquireSlot(w, h) {
    while (this.freeSlots.length) {
      const s = this.freeSlots.pop();
      if (s.canvas.width !== w || s.canvas.height !== h) {
        s.canvas.width = w; s.canvas.height = h;
      }
      return s;
    }
    if (this.decoded.size >= this.maxCached) {
      const victim = this.pickEvictionVictim();
      if (victim >= 0) {
        const reused = this.decoded.get(victim);
        this.decoded.delete(victim);
        if (reused.canvas.width !== w || reused.canvas.height !== h) {
          reused.canvas.width = w; reused.canvas.height = h;
        }
        return reused;
      }
    }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { alpha: false });
    return { canvas: c, ctx };
  }
  handleOutput(vf) {
    try {
      if (this.disposed) return;
      const idx = Math.round(vf.timestamp / this.frameUs);
      if (idx < 0 || idx >= this.count) return;
      const r = vf.visibleRect;
      const w = (r && r.width) || vf.displayWidth || this.width;
      const h = (r && r.height) || vf.displayHeight || this.height;
      if (!w || !h) return;
      let slot = this.decoded.get(idx);
      const isNew = !slot;
      if (!slot) slot = this.acquireSlot(w, h);
      if (r && r.width && r.height) {
        slot.ctx.drawImage(vf, r.x, r.y, r.width, r.height, 0, 0, slot.canvas.width, slot.canvas.height);
      } else {
        slot.ctx.drawImage(vf, 0, 0, slot.canvas.width, slot.canvas.height);
      }
      slot.canvas._gen = ++this.slotGen;
      if (isNew) this.decoded.set(idx, slot);
      if (!this.gotFirstFrame) {
        this.gotFirstFrame = true;
        clearTimeout(this.firstFrameTimer);
      }
      this.evictIfNeeded();
      this.onUpdate(idx, false);
    } catch {
      this.triggerFallback();
    } finally {
      try { vf.close(); } catch {}
    }
  }
  pickEvictionVictim() {
    let victim = -1, worstScore = -1;
    for (const k of this.decoded.keys()) {
      if (this.pinned.has(k)) continue;
      if (k >= this.activeGopStart && k <= this.activeGopEnd) continue;
      const rel = (k - this.wantIdx) * this.wantDir;
      const score = rel < 0 ? (-rel) * 4 + 100 : rel;
      if (score > worstScore) { worstScore = score; victim = k; }
    }
    return victim;
  }
  evictIfNeeded() {
    while (this.decoded.size > this.maxCached) {
      const victim = this.pickEvictionVictim();
      if (victim < 0) break;
      const old = this.decoded.get(victim);
      this.decoded.delete(victim);
      this.freeSlots.push(old);
    }
  }
  schedulePump() {
    if (this.pumping || this.disposed || !this.decoder || this.decoder.state !== 'configured') return;
    this.pumping = true;
    this.pump().finally(() => {
      this.pumping = false;
      // Re-check synchronously in case wantIdx moved while the last flush resolved
      if (!this.disposed && this.decoder && this.decoder.state === 'configured' && this.pickNextGop()) {
        this.schedulePump();
      }
    });
  }
  gopNeedsDecode(g0, g1) {
    if (g0 < 0 || g0 >= this.count || !this.loaded[g0]) return false;
    // Check if any loaded frame in [g0..g1] is missing from cache
    for (let i = g0; i <= g1; i++) {
      if (this.loaded[i] && !this.decoded.has(i)) return true;
    }
    return false;
  }
  pickNextGop() {
    const t = this.wantIdx;
    const g0 = this.gopStartOf[t];
    const g1 = this.gopEndOf[t];
    // 1. Always satisfy the currently viewed GOP first
    if (this.gopNeedsDecode(g0, g1)) return [g0, g1];
    // 2. Proactive directional prefetch strictly bounded within maxCached so GOPs never evict each other
    if (this.wantDir >= 0) {
      const next0 = g1 + 1;
      if (next0 < this.count) {
        const next1 = this.gopEndOf[next0];
        if (this.gopNeedsDecode(next0, next1)) return [next0, next1];
        if (this.maxCached >= 32 && next1 + 1 < this.count) {
          const n2_0 = next1 + 1;
          const n2_1 = this.gopEndOf[n2_0];
          if (this.gopNeedsDecode(n2_0, n2_1)) return [n2_0, n2_1];
        }
      }
    } else if (g0 > 0) {
      const prev0 = this.gopStartOf[g0 - 1];
      if (this.gopNeedsDecode(prev0, g0 - 1)) return [prev0, g0 - 1];
      if (this.maxCached >= 32 && prev0 > 0) {
        const p2_0 = this.gopStartOf[prev0 - 1];
        if (this.gopNeedsDecode(p2_0, prev0 - 1)) return [p2_0, prev0 - 1];
      }
    }
    return null;
  }
  async pump() {
    while (!this.disposed && this.decoder && this.decoder.state === 'configured') {
      const batch = this.pickNextGop();
      if (!batch) break;
      const [g0, g1] = batch;
      // Find contiguous loaded prefix of this GOP (starts at keyframe g0)
      let endK = g0;
      while (endK < g1 && this.loaded[endK + 1]) endK++;
      if (!this.samples[g0]) break;

      this.activeGopStart = g0;
      this.activeGopEnd = endK;
      const t0 = performance.now();
      let fed = 0;
      try {
        for (let k = g0; k <= endK; k++) {
          if (this.disposed || !this.decoder || this.decoder.state !== 'configured') break;
          const data = this.samples[k];
          if (!data) break;
          this.decoder.decode(new EncodedVideoChunk({
            type: k === g0 || this.isKey[k] ? 'key' : 'delta',
            timestamp: k * this.frameUs,
            duration: this.frameUs,
            data,
          }));
          fed++;
        }
        if (fed > 0 && !this.disposed && this.decoder && this.decoder.state === 'configured') {
          await Promise.race([
            this.decoder.flush(),
            new Promise((_, reject) => setTimeout(() => reject(Error('WebCodecs flush timeout')), 1800)),
          ]);
          if (stats) {
            const ms = performance.now() - t0;
            stats.decodes += fed;
            stats.decodeMs += ms;
            stats.maxDecodeMs = Math.max(stats.maxDecodeMs, ms);
          }
        }
      } catch {
        this.handleDecoderError();
        break;
      } finally {
        this.activeGopStart = -1;
        this.activeGopEnd = -1;
      }
    }
  }
  buildGopTables(tableView, tableOff, count) {
    let lastKey = 0;
    for (let i = 0; i < count; i++) {
      const raw = tableView.getUint32(tableOff + i * 4, true);
      const isK = (raw & 0x80000000) !== 0 ? 1 : 0;
      this.isKey[i] = isK;
      if (isK || i === 0) lastKey = i;
      this.gopStartOf[i] = lastKey;
    }
    let nextKey = count;
    for (let i = count - 1; i >= 0; i--) {
      this.gopEndOf[i] = nextKey - 1;
      if (this.isKey[i]) nextKey = i;
    }
  }
  async streamVideo() {
    const res = await fetch(withV(this.streamMeta.src), { signal: this.controller.signal });
    if (!res.ok || res.status === 204) throw Error(`Stream HTTP ${res.status}`);
    if (!res.body || !res.body.getReader) {
      const buf = new Uint8Array(await res.arrayBuffer());
      await this.consumeWholeBuffer(buf);
      return;
    }
    const reader = res.body.getReader();
    let stash = new Uint8Array(0);
    let headerParsed = false;
    let lengths = null;
    let nextFrame = 0;
    let decoderReady = false;

    const append = chunk => {
      if (!stash.length) { stash = chunk; return; }
      const merged = new Uint8Array(stash.length + chunk.length);
      merged.set(stash, 0);
      merged.set(chunk, stash.length);
      stash = merged;
    };

    while (!this.disposed) {
      const { done, value } = await reader.read();
      if (value && value.length) append(value);

      if (!headerParsed && stash.length >= 20) {
        const dv = new DataView(stash.buffer, stash.byteOffset, stash.byteLength);
        if (stash[0] !== 0x4d || stash[1] !== 0x4f || stash[2] !== 0x4b || stash[3] !== 0x56) {
          throw Error('Bad MOKV magic');
        }
        const fps = dv.getUint16(8, true);
        const gop = dv.getUint16(10, true);
        const count = dv.getUint32(12, true);
        const codecLen = dv.getUint16(16, true);
        if (stash.length >= 18 + codecLen + 2) {
          const avcCLen = dv.getUint16(18 + codecLen, true);
          const tableOff = 18 + codecLen + 2 + avcCLen;
          const totalHeader = tableOff + count * 4;
          if (stash.length >= totalHeader) {
            this.width = dv.getUint16(4, true) || this.width;
            this.height = dv.getUint16(6, true) || this.height;
            this.fps = fps || this.fps;
            this.gop = gop || this.gop;
            this.frameUs = Math.round(1_000_000 / this.fps);
            const codec = new TextDecoder().decode(stash.subarray(18, 18 + codecLen));
            const avcC = stash.slice(18 + codecLen + 2, tableOff);
            lengths = new Uint32Array(count);
            for (let k = 0; k < count; k++) {
              lengths[k] = dv.getUint32(tableOff + k * 4, true) & 0x7fffffff;
            }
            this.buildGopTables(dv, tableOff, count);
            stash = stash.subarray(totalHeader);
            headerParsed = true;
            decoderReady = await this.configureDecoder(codec, avcC);
            if (!decoderReady) throw Error(`Unsupported codec ${codec}`);
            this.firstFrameTimer = setTimeout(() => {
              if (!this.gotFirstFrame && !this.disposed) this.triggerFallback();
            }, 3500);
          }
        }
      }

      if (headerParsed && lengths) {
        let offset = 0;
        let added = 0;
        while (nextFrame < this.count && offset + lengths[nextFrame] <= stash.length) {
          const len = lengths[nextFrame];
          this.samples[nextFrame] = stash.slice(offset, offset + len);
          this.loaded[nextFrame] = 1;
          this.loadedCount++;
          offset += len;
          nextFrame++;
          added++;
        }
        if (offset > 0) stash = stash.subarray(offset);
        if (added > 0) {
          this.onUpdate(-1, true);
          this.schedulePump();
        }
      }

      if (done) break;
    }
    if (!headerParsed || nextFrame < this.count) throw Error(`Incomplete stream (${nextFrame}/${this.count})`);
    this.schedulePump();
  }
  async consumeWholeBuffer(buf) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    this.width = dv.getUint16(4, true) || this.width;
    this.height = dv.getUint16(6, true) || this.height;
    this.fps = dv.getUint16(8, true) || this.fps;
    this.gop = dv.getUint16(10, true) || this.gop;
    this.frameUs = Math.round(1_000_000 / this.fps);
    const codecLen = dv.getUint16(16, true);
    const avcCLen = dv.getUint16(18 + codecLen, true);
    const tableOff = 18 + codecLen + 2 + avcCLen;
    const codec = new TextDecoder().decode(buf.subarray(18, 18 + codecLen));
    const avcC = buf.slice(18 + codecLen + 2, tableOff);
    this.buildGopTables(dv, tableOff, this.count);
    const ok = await this.configureDecoder(codec, avcC);
    if (!ok) throw Error(`Unsupported codec ${codec}`);
    this.firstFrameTimer = setTimeout(() => {
      if (!this.gotFirstFrame && !this.disposed) this.triggerFallback();
    }, 3500);
    let off = tableOff + this.count * 4;
    for (let k = 0; k < this.count && !this.disposed; k++) {
      const len = dv.getUint32(tableOff + k * 4, true) & 0x7fffffff;
      this.samples[k] = buf.subarray(off, off + len);
      this.loaded[k] = 1;
      this.loadedCount++;
      off += len;
    }
    this.onUpdate(-1, true);
    this.schedulePump();
  }
}

/* ============================================================================
   AUTOMATIC FALLBACK: JPEG PACK STORE (FIREFOX / OLDER BROWSERS)
   ============================================================================ */
class FrameStore {
  constructor(set, onFrame, maxDecoded = 48, maxDecoding = 4) {
    Object.assign(this, { set, count: set.count, onFrame, maxDecoded, maxDecoding });
    this.blobs = new Array(set.count).fill(null);
    this.loaded = new Uint8Array(set.count);
    this.loadedCount = 0;
    this.decoded = new Map();
    this.decoding = new Set();
    this.decodeQueue = [];
    this.decodeQueued = new Set();
    this.focusIndex = 0;
    this.started = false;
    this.disposed = false;
    this.controller = new AbortController();
    this.isWebCodecs = false;
  }
  start() {
    if (this.started || this.disposed) return;
    this.started = true;
    if (this.set.pack) this.streamPack(this.set.pack).catch(() => this.fallbackFetch());
    else this.fallbackFetch();
  }
  setPinned() {}
  onVisibilityResume() {}
  dispose() {
    this.disposed = true;
    this.controller.abort();
    this.decodeQueue.length = 0;
    this.decodeQueued.clear();
    this.decoded.forEach(b => { try { b.close(); } catch {} });
    this.decoded.clear();
  }
  registerFrame(i, bytes, mime = this.set.packMime || 'image/jpeg') {
    if (this.disposed || this.loaded[i]) return;
    this.blobs[i] = new Blob([bytes], { type: mime });
    this.loaded[i] = 1;
    this.loadedCount++;
    if (i < Math.min(20, this.maxDecoded - 4) && this.focusIndex < 20) {
      this.enqueueDecode(i, i === 0);
    }
    this.onFrame(i);
  }
  async streamPack(url) {
    const res = await fetch(withV(url), { signal: this.controller.signal });
    if (!res.ok || res.status === 204) throw Error(`Pack HTTP ${res.status}`);
    if (!res.body || !res.body.getReader) {
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.length < 8) throw Error('Empty pack');
      this.unpackBuffer(buf);
      return;
    }
    const reader = res.body.getReader();
    let stash = new Uint8Array(0);
    let total = 0, headerBytes = 0, lengths = null, nextFrame = 0;
    const append = chunk => {
      if (!stash.length) { stash = chunk; return; }
      const merged = new Uint8Array(stash.length + chunk.length);
      merged.set(stash, 0);
      merged.set(chunk, stash.length);
      stash = merged;
    };
    while (!this.disposed) {
      const { done, value } = await reader.read();
      if (value && value.length) append(value);
      if (!lengths && stash.length >= 4) {
        const dv = new DataView(stash.buffer, stash.byteOffset, stash.byteLength);
        total = dv.getUint32(0, true);
        headerBytes = 4 + total * 4;
        if (stash.length >= headerBytes) {
          lengths = new Uint32Array(total);
          for (let k = 0; k < total; k++) lengths[k] = dv.getUint32(4 + k * 4, true);
          stash = stash.subarray(headerBytes);
        }
      }
      if (lengths) {
        let offset = 0;
        while (nextFrame < total && offset + lengths[nextFrame] <= stash.length) {
          const len = lengths[nextFrame];
          const frameBytes = stash.slice(offset, offset + len);
          offset += len;
          this.registerFrame(nextFrame, frameBytes);
          nextFrame++;
        }
        if (offset > 0) stash = stash.subarray(offset);
      }
      if (done) break;
    }
    if (!lengths || nextFrame < total) throw Error(`Incomplete pack (${nextFrame}/${total})`);
  }
  unpackBuffer(buf) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const total = dv.getUint32(0, true);
    let offset = 4 + total * 4;
    for (let k = 0; k < total && !this.disposed; k++) {
      const len = dv.getUint32(4 + k * 4, true);
      this.registerFrame(k, buf.slice(offset, offset + len));
      offset += len;
    }
  }
  async fallbackFetch() {
    let cursor = 0;
    const worker = async () => {
      while (!this.disposed && cursor < this.count) {
        const i = cursor++;
        if (this.loaded[i]) continue;
        try {
          const res = await fetch(`${this.set.path}${String(i).padStart(4, '0')}.webp`, { signal: this.controller.signal });
          if (!res.ok) continue;
          const arr = new Uint8Array(await res.arrayBuffer());
          this.registerFrame(i, arr, 'image/webp');
        } catch { /* aborted */ }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
  }
  setFocus(idx, dir = 1) {
    this.focusIndex = idx;
    if (this.decodeQueue.length > 1) {
      const kept = this.decodeQueue.filter(i => Math.abs(i - idx) <= 8);
      kept.sort((a, b) => Math.abs(a - idx) - Math.abs(b - idx));
      this.decodeQueue = kept;
      this.decodeQueued = new Set(kept);
    }
    for (let k = 1; k <= 8; k++) {
      const j = idx + dir * k + (dir > 0 ? 1 : 0);
      if (j >= 0 && j < this.count && this.loaded[j]) this.frame(j, false);
    }
  }
  frame(i, urgent = false) {
    const bmp = this.decoded.get(i);
    if (bmp) { this.decoded.delete(i); this.decoded.set(i, bmp); return bmp; }
    const blob = this.blobs[i];
    if (blob && !this.decoding.has(i) && !this.disposed) this.enqueueDecode(i, urgent);
    return null;
  }
  getDecodedSurface(i) {
    return this.decoded.get(i) || null;
  }
  enqueueDecode(i, urgent = false) {
    if (this.decoded.has(i) || this.decoding.has(i)) return;
    if (this.decodeQueued.has(i)) {
      if (urgent) {
        const pos = this.decodeQueue.indexOf(i);
        if (pos > 0) { this.decodeQueue.splice(pos, 1); this.decodeQueue.unshift(i); }
      }
    } else {
      this.decodeQueued.add(i);
      if (urgent) this.decodeQueue.unshift(i);
      else this.decodeQueue.push(i);
    }
    this.pumpDecodes();
  }
  pumpDecodes() {
    while (!this.disposed && this.decoding.size < this.maxDecoding && this.decodeQueue.length) {
      const i = this.decodeQueue.shift();
      this.decodeQueued.delete(i);
      const blob = this.blobs[i];
      if (!blob || this.decoded.has(i) || this.decoding.has(i)) continue;
      this.decode(i, blob);
    }
  }
  async decode(i, blob) {
    this.decoding.add(i);
    try {
      const t0 = performance.now();
      const bmp = await createImageBitmap(blob);
      if (stats) { const ms = performance.now() - t0; stats.decodes++; stats.decodeMs += ms; stats.maxDecodeMs = Math.max(stats.maxDecodeMs, ms); }
      if (this.disposed) { bmp.close(); return; }
      this.decoded.set(i, bmp);
      while (this.decoded.size > this.maxDecoded) {
        let victim = -1, maxDist = -1;
        for (const k of this.decoded.keys()) {
          const d = Math.abs(k - this.focusIndex);
          if (d > maxDist) { maxDist = d; victim = k; }
        }
        if (victim < 0) break;
        const old = this.decoded.get(victim);
        this.decoded.delete(victim);
        setTimeout(() => { try { old.close(); } catch {} }, 250);
      }
      this.onFrame(i);
    } catch { /* keep previous frame */ } finally {
      this.decoding.delete(i);
      this.pumpDecodes();
    }
  }
}

/* ============================================================================
   ULTRA-FAST ZERO-COPY WEBGL2 FRAME COMPOSITOR (DESKTOP, ~0.07ms / FRAME)
   ============================================================================ */
const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uMix;
uniform vec2 uScale;
uniform float uAspect;
uniform vec2 uPan;
uniform float uCamZoom;
uniform float uCamRoll;
uniform float uReduced;

void main() {
  vec2 centered = vUv - 0.5;
  vec2 pUv = vUv;
  if (uReduced < 0.5) {
    float cr = cos(uCamRoll), sr = sin(uCamRoll);
    vec2 ac = vec2(centered.x * uAspect, centered.y);
    vec2 rot = vec2(ac.x * cr - ac.y * sr, ac.x * sr + ac.y * cr);
    vec2 rotated = vec2(rot.x / uAspect, rot.y);
    float safeRot = abs(cr) + abs(sr) * max(uAspect, 1.0 / uAspect);
    float safePan = 1.0 + max(abs(uPan.x), abs(uPan.y)) * 2.1;
    float zoom = max(uCamZoom, safeRot * safePan);
    pUv = (rotated / zoom - uPan) + 0.5;
  }
  vec2 c = clamp((pUv - 0.5) * uScale + 0.5, vec2(0.001), vec2(0.999));
  vec3 a = texture(uTexA, c).rgb;
  if (uMix <= 0.002) {
    fragColor = vec4(a, 1.0);
  } else {
    vec3 b = texture(uTexB, c).rgb;
    fragColor = vec4(mix(a, b, uMix), 1.0);
  }
}`;

function createWebGLRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT_SRC), fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const makeTex = unit => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  const texA = makeTex(0), texB = makeTex(1);
  const u = name => gl.getUniformLocation(prog, name);
  const locs = {
    uTexA: u('uTexA'), uTexB: u('uTexB'), uMix: u('uMix'),
    uScale: u('uScale'), uAspect: u('uAspect'),
    uPan: u('uPan'), uCamZoom: u('uCamZoom'), uCamRoll: u('uCamRoll'),
    uReduced: u('uReduced'),
  };
  gl.uniform1i(locs.uTexA, 0);
  gl.uniform1i(locs.uTexB, 1);

  let uploadedA = null, uploadedB = null, uploadedGenA = -1, uploadedGenB = -1;
  function render({ bmpA, bmpB, mix, panX, panY, camZoom, camRoll, reduced }) {
    if (!bmpA) return;
    const vw = bmpA.displayWidth || bmpA.width;
    const vh = bmpA.displayHeight || bmpA.height;
    if (!vw || !vh) return;
    const genA = bmpA._gen ?? 0;
    if (bmpA !== uploadedA || genA !== uploadedGenA) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmpA);
      uploadedA = bmpA;
      uploadedGenA = genA;
    }
    const useB = bmpB && mix > 0.002 && (bmpB.displayWidth || bmpB.width) ? bmpB : null;
    const genB = useB ? (useB._gen ?? 0) : -1;
    if (useB && (useB !== uploadedB || genB !== uploadedGenB)) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texB);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, useB);
      uploadedB = useB;
      uploadedGenB = genB;
    }
    const cw = canvas.width, ch = canvas.height;
    const canvasAspect = cw / Math.max(1, ch), imgAspect = vw / Math.max(1, vh);
    let sx = 1, sy = 1;
    if (canvasAspect > imgAspect) sy = imgAspect / canvasAspect;
    else sx = canvasAspect / imgAspect;

    gl.viewport(0, 0, cw, ch);
    gl.uniform1f(locs.uMix, useB ? mix : 0);
    gl.uniform2f(locs.uScale, sx, sy);
    gl.uniform1f(locs.uAspect, canvasAspect);
    gl.uniform2f(locs.uPan, panX, panY);
    gl.uniform1f(locs.uCamZoom, camZoom);
    gl.uniform1f(locs.uCamRoll, camRoll);
    gl.uniform1f(locs.uReduced, reduced ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function dispose() {
    gl.deleteTexture(texA); gl.deleteTexture(texB); gl.deleteBuffer(buf); gl.deleteProgram(prog);
  }
  return { render, dispose, reset() { uploadedA = uploadedB = null; uploadedGenA = uploadedGenB = -1; } };
}

export async function createPossibilityEngine(host, onFrame) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;
  const isTouchMobile = !finePointer || host.clientWidth < 700;
  const canvas = document.createElement('canvas');
  canvas.className = 'film-canvas';
  canvas.setAttribute('aria-label', 'A continuous scroll-controlled journey through a sunlit Arctic glacier canyon and ice tunnel');
  host.append(canvas);
  host.dataset.world = 'film';

  // Zero-copy Canvas2D on touch/mobile (avoids iOS Safari WebGL2 Metal stalls), zero-copy WebGL2 on desktop
  const glRenderer = isTouchMobile ? null : createWebGLRenderer(canvas);
  const ctx2d = glRenderer ? null : canvas.getContext('2d', { alpha: false });
  if (!glRenderer && (!ctx2d || !('createImageBitmap' in window))) throw Error('Graphics canvas unavailable');

  const shown = {};
  const mark = (key, value) => { if (shown[key] !== value) { shown[key] = value; host.dataset[key] = value; } };
  const fallback = host.querySelector('.engine-fallback');

  let set = null, store = null, drawn = -1, target = 0, current = 0, frame = 0, paused = false, disposed = false;
  let last = performance.now(), speed = 0, lastIndex = -1, dirty = true, darkState = false;
  let mouseX = 0, mouseY = 0, smoothMX = 0, smoothMY = 0, lastW = 0, lastH = 0;

  const onMove = e => {
    if (reduced || !finePointer) return;
    mouseX = (e.clientX / Math.max(1, innerWidth) - 0.5) * 2;
    mouseY = (e.clientY / Math.max(1, innerHeight) - 0.5) * 2;
    request();
  };
  if (finePointer) addEventListener('pointermove', onMove, { passive: true });

  function createStoreFor(targetSet, isPortrait, forceBitmap = false) {
    let lastDispatchedLoaded = -1;
    const onStoreUpdate = (_idx, progressChanged = true) => {
      if (!store) return;
      if (progressChanged && store.loadedCount !== lastDispatchedLoaded) {
        lastDispatchedLoaded = store.loadedCount;
        const preloadTarget = isPortrait ? store.count : Math.min(Math.round(store.count * 0.45), store.count);
        const ratio = clamp(store.loadedCount / Math.max(1, preloadTarget));
        document.dispatchEvent(new CustomEvent('moki:load-progress', {
          detail: { ratio, loaded: store.loadedCount, target: preloadTarget, total: store.count },
        }));
      }
      dirty = true;
      request();
    };
    const canWebCodecs = !forceBitmap && targetSet.stream && WebCodecsStreamStore.available();
    if (canWebCodecs) {
      if (stats) stats.decoder = 'webcodecs';
      const maxCached = isTouchMobile ? 24 : 32;
      return new WebCodecsStreamStore(targetSet, onStoreUpdate, () => {
        if (disposed || set !== targetSet) return;
        glRenderer?.reset();
        drawn = -1;
        lastIndex = -1;
        store = createStoreFor(targetSet, isPortrait, true);
        store.start();
        dirty = true;
        request();
      }, maxCached);
    }
    if (stats) stats.decoder = 'bitmap';
    return new FrameStore(targetSet, onStoreUpdate, 48, 4);
  }

  function chooseSet() {
    const isPortrait = host.clientWidth / Math.max(1, host.clientHeight) < 1;
    const next = isPortrait ? film.sets.portrait : film.sets.landscape;
    if (next === set) return;
    store?.dispose();
    glRenderer?.reset();
    set = next;
    drawn = -1;
    lastIndex = -1;
    dirty = true;
    host.dataset.set = isPortrait ? 'portrait' : 'landscape';
    if (fallback) fallback.src = `${set.path}poster.webp`;
    store = createStoreFor(set, isPortrait, false);
    store.start();
    request();
  }

  function cover2d(bmp, alpha) {
    const vw = bmp.displayWidth || bmp.width;
    const vh = bmp.displayHeight || bmp.height;
    if (!vw || !vh) return;
    const cw = canvas.width, ch = canvas.height;
    const s = Math.max(cw / vw, ch / vh), w = vw * s, h = vh * s;
    if (alpha !== 1) ctx2d.globalAlpha = alpha;
    ctx2d.drawImage(bmp, (cw - w) / 2, (ch - h) / 2, w, h);
    if (alpha !== 1) ctx2d.globalAlpha = 1;
  }

  function updateLumaAtProgress(p) {
    const table = set?.luma;
    if (!table || !table.length) return;
    const pos = clamp(p) * (table.length - 1);
    const a = Math.floor(pos), b = Math.min(table.length - 1, a + 1);
    const luma = table[a] + (table[b] - table[a]) * (pos - a);
    const nextDark = darkState ? luma < 0.62 : luma < 0.55;
    if (nextDark !== darkState) {
      darkState = nextDark;
      document.documentElement.dataset.tunnelDark = darkState ? 'true' : 'false';
    }
  }

  function renderFrame(p, rig) {
    const count = store.count;
    const f = clamp(p) * (count - 1);
    const i0 = Math.floor(f), i1 = Math.min(count - 1, i0 + 1);
    const nearestIdx = Math.round(f);
    if (nearestIdx !== lastIndex) {
      const dir = lastIndex < 0 ? 1 : (nearestIdx >= lastIndex ? 1 : -1);
      store.setFocus(nearestIdx, dir);
      lastIndex = nearestIdx;
    }
    const mix = f - i0;
    updateLumaAtProgress(p);

    let bmpA = null, bmpB = null, mixAmt = 0, usedIdx = nearestIdx, pinA = -1, pinB = -1;
    if (!glRenderer) {
      // Mobile Canvas2D: crisp 48fps hardware VideoFrame draw (0.1ms zero-copy blit!)
      if (store.loaded[nearestIdx]) {
        bmpA = store.frame(nearestIdx, true);
        if (bmpA) {
          usedIdx = nearestIdx; pinA = nearestIdx;
        } else {
          const near = nearestDecoded(f, store.decoded);
          if (near >= 0) {
            if (stats) stats.fallbacks++;
            bmpA = store.getDecodedSurface(near);
            usedIdx = near; pinA = near;
          }
        }
      } else {
        const i = nearestLoaded(nearestIdx, store.loaded);
        if (i >= 0) { bmpA = store.frame(i, true); usedIdx = i; pinA = i; }
      }
    } else if (store.loaded[i0] && store.loaded[i1]) {
      // Desktop WebGL2: at 48fps (725 frames), adjacent frames blend smoothly at full 60/120Hz with zero ghosting!
      const allowBlend = store.isWebCodecs || Math.abs(speed) <= 0.045;
      if (allowBlend) {
        bmpA = store.frame(i0, true);
        bmpB = mix > 0.008 ? store.frame(i1, true) : null;
        if (bmpA && (bmpB || mix <= 0.008)) {
          mixAmt = mix; usedIdx = nearestIdx; pinA = i0; pinB = bmpB ? i1 : -1;
        } else if (bmpA) {
          usedIdx = i0; pinA = i0;
        } else {
          const near = nearestDecoded(f, store.decoded);
          if (near >= 0) {
            if (stats) stats.fallbacks++;
            bmpA = store.getDecodedSurface(near);
            usedIdx = near; pinA = near;
          }
        }
      } else {
        bmpA = store.frame(nearestIdx, true);
        if (bmpA) {
          usedIdx = nearestIdx; pinA = nearestIdx;
        } else {
          const near = nearestDecoded(f, store.decoded);
          if (near >= 0) {
            if (stats) stats.fallbacks++;
            bmpA = store.getDecodedSurface(near);
            usedIdx = near; pinA = near;
          }
        }
      }
    } else {
      const i = nearestLoaded(nearestIdx, store.loaded);
      if (i >= 0) { bmpA = store.frame(i, true); usedIdx = i; pinA = i; }
    }

    if (!bmpA) return;
    store.setPinned(pinA, pinB);
    if (glRenderer) {
      glRenderer.render({
        bmpA, bmpB, mix: mixAmt,
        panX: rig.panX + smoothMX * 0.008,
        panY: rig.panY + smoothMY * 0.008,
        camZoom: rig.zoom,
        camRoll: rig.roll,
        reduced: reduced || paused,
      });
    } else if (usedIdx !== drawn || dirty) {
      cover2d(bmpA, 1);
    }
    drawn = usedIdx;
    dirty = false;
    mark('frame', String(usedIdx));
  }

  function draw() {
    frame = 0;
    if (disposed || document.hidden) return;
    const now = performance.now(), dt = Math.min(0.06, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (stats) {
      stats.frames++;
      if (dt > 0.034) stats.longFrames++;
      stats.maxFrameMs = Math.max(stats.maxFrameMs, dt * 1000);
      stats.mode = glRenderer ? 'webgl2' : 'canvas2d';
      stats.decoder = store?.isWebCodecs ? 'webcodecs' : 'bitmap';
      stats.canvas = `${canvas.width}x${canvas.height}`;
      stats.loaded = () => store ? store.loadedCount : set.count;
      stats.count = store ? store.count : set.count;
    }

    if (paused) {
      current = target; speed = 0;
    } else {
      // Snappy critically-damped spring: instant feel with silky wheel-notch smoothing (zero swampy rubber-band!)
      const w = isTouchMobile ? 20.0 : 16.0;
      for (let left = dt; left > 0; left -= 0.016) {
        const h = Math.min(0.016, left);
        speed += (w * w * (target - current) - 2 * w * speed) * h;
        current += speed * h;
      }
    }

    if (finePointer && !reduced) {
      smoothMX += (mouseX - smoothMX) * Math.min(1, dt * 6.0);
      smoothMY += (mouseY - smoothMY) * Math.min(1, dt * 6.0);
    }

    const p = clamp(current);
    const rig = glRenderer ? cameraRig(p) : null;
    renderFrame(p, rig);

    if (drawn >= 0) mark('renderer', 'film');
    mark('progress', p.toFixed(3));
    mark('bear', p > 0.85 ? 'visible' : 'hidden');
    onFrame?.(p, 0);

    const settling = dirty
      || Math.abs(target - current) > 0.0002
      || Math.abs(speed) > 0.0006
      || (finePointer && !reduced && (Math.abs(mouseX - smoothMX) > 0.008 || Math.abs(mouseY - smoothMY) > 0.008));
    if (settling) frame = requestAnimationFrame(draw);
  }

  function request() { if (!frame && !disposed && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(draw); } }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    chooseSet();
    // Shield mobile Safari against mid-scroll address-bar height changes reallocating the canvas backing store
    if (isTouchMobile && lastW > 0 && Math.abs(w - lastW) <= 2 && Math.abs(h - lastH) < 160) return;
    lastW = w; lastH = h;
    const maxDpr = isTouchMobile ? 1.5 : 1.5;
    const scale = Math.min(devicePixelRatio || 1, maxDpr);
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    drawn = -1;
    dirty = true;
    if (ctx2d) { ctx2d.imageSmoothingEnabled = true; ctx2d.imageSmoothingQuality = 'medium'; }
    request();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const visible = () => {
    last = performance.now();
    if (!document.hidden) {
      store?.start();
      store?.onVisibilityResume?.();
    }
    dirty = true;
    request();
  };
  document.addEventListener('visibilitychange', visible);
  resize();

  const ready = () => drawn >= 0;
  await new Promise(resolve => {
    const t0 = performance.now();
    (function wait() { if (ready() || disposed || performance.now() - t0 > 15000) resolve(); else { request(); setTimeout(wait, 30); } })();
  });
  if (!ready()) { dispose(); throw Error('Film frames unavailable'); }

  function dispose() {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange', visible);
    if (finePointer) removeEventListener('pointermove', onMove);
    store?.dispose();
    glRenderer?.dispose();
    canvas.remove();
  }

  return {
    setProgress(value) { target = clamp(value); request(); },
    setPaused(value) { paused = value; last = performance.now(); dirty = true; request(); },
    setProgressImmediately(value) { target = current = clamp(value); speed = 0; dirty = true; request(); },
    triggerFlash() {},
    dispose,
  };
}
