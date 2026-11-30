/*
 * Diagnostics overlay for the homepage film, loaded only with ?debug in the address.
 * It shows what this browser is really doing while you scroll: which graphics chip renders the page,
 * the real frame rate, slow frames, how long frames take to decode, and how often a frame had to stand in
 * for one still decoding. Take a screenshot after scrolling and the numbers explain any lag.
 */
const hud = document.createElement('pre');
hud.setAttribute('aria-hidden', 'true');
Object.assign(hud.style, {
  position: 'fixed', left: '12px', top: '90px', zIndex: 99, margin: 0, padding: '10px 12px', pointerEvents: 'none',
  font: '11px/1.5 ui-monospace,Consolas,monospace', color: '#d8ffe0', background: '#000c', borderRadius: '8px', whiteSpace: 'pre',
});
document.body.append(hud);

const gpu = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
  } catch { return 'unknown'; }
})();
const software = /swiftshader|llvmpipe|software|basic render/i.test(gpu);

// The page's own frame rate, measured independently of the film loop.
let ticks = 0, windowStart = performance.now(), fps = 0;
(function tick(now) { ticks++; if (now - windowStart >= 1000) { fps = Math.round(ticks * 1000 / (now - windowStart)); ticks = 0; windowStart = now; } requestAnimationFrame(tick); })(performance.now());

setInterval(() => {
  const s = window.__filmStats;
  if (!s) { hud.textContent = 'film not running'; return; }
  hud.textContent = [
    `GPU      ${gpu.replace(/^ANGLE \(|\)$/g, '').slice(0, 70)}${software ? '   <-- NO HARDWARE ACCELERATION' : ''}`,
    `screen   ${innerWidth}x${innerHeight} @${devicePixelRatio.toFixed(2)}x   canvas ${s.canvas}   ${s.decoder || ''}/${s.mode || ''}`,
    `fps      ${fps}   slow frames (>34ms) ${s.longFrames} of ${s.frames}   worst ${Math.round(s.maxFrameMs)}ms`,
    `decode   avg ${s.decodes ? (s.decodeMs / s.decodes).toFixed(1) : '-'}ms   worst ${Math.round(s.maxDecodeMs)}ms   (${s.decodes} decoded)`,
    `frames   ${s.loaded ? s.loaded() : 0}/${s.count} downloaded   stand-ins while decoding ${s.fallbacks}`,
  ].join('\n');
}, 500);
