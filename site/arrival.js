/*
 * MOKI Systems — Luxury Editorial Architectural Curtain & Kinetic Counter Loader.
 * Tracks real font readiness (Unbounded + Instrument Serif), WebGL2 engine boot,
 * and opening 1080p frame preload progress, syncing an editorial word reel and
 * monumental tabular counter before lifting 5 staggered porcelain-ice columns
 * to unveil the live sunlit snow world.
 */
(() => {
  const loader = document.querySelector('#arrival-loader');
  if (!loader) return;

  const start = performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const surfaces = [...document.querySelectorAll('.skip-link,.engine-header,main,.engine-contact,.experience-controls,.chapter-navigation,#concierge-dock')];
  const previousInert = surfaces.map(el => el.inert);
  const previousOverflow = document.body.style.overflow;

  const pctEl = loader.querySelector('#arrival-pct');
  const barFill = loader.querySelector('#arrival-bar-fill');
  const reelEl = loader.querySelector('#arrival-reel');
  const phaseEl = loader.querySelector('#arrival-phase');

  let fontsReady = false;
  let engineReady = false;
  let frameRatio = 0;
  let shownProgress = 0;
  let finished = false;
  let exiting = false;
  let skipRequested = false;
  let rafId = 0;
  let releaseTimer = 0;

  document.body.classList.add('is-arriving');
  document.body.style.overflow = 'hidden';
  surfaces.forEach(el => { el.inert = true; });
  loader.hidden = false;

  const updateUI = ratio => {
    const clamped = Math.max(0, Math.min(1, ratio));
    const pct = Math.round(clamped * 100);
    if (pctEl) pctEl.textContent = String(pct).padStart(2, '0');
    if (barFill) barFill.style.transform = `scaleX(${clamped.toFixed(4)})`;

    // Sync the 3-word luxury editorial slot-reel smoothly to real progress
    const step = pct >= 76 ? 2 : pct >= 38 ? 1 : 0;
    if (reelEl) reelEl.style.setProperty('--step', String(step));
    if (phaseEl) {
      phaseEl.textContent = pct >= 98
        ? 'Ready'
        : pct >= 70
          ? 'Entering the snow world'
          : pct >= 35
            ? 'Loading alpine cinema'
            : 'Preparing the experience';
    }
  };

  if (!reduced) {
    let lastT = performance.now();
    const tick = now => {
      if (finished && loader.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;

      const realTarget = exiting ? 1 : Math.min(
        0.99,
        (fontsReady ? 0.24 : 0.08) +
        (engineReady ? 0.26 : 0) +
        frameRatio * 0.50
      );
      const choreoPace = Math.min(1, (now - start) / 1450);
      const desired = exiting ? 1 : Math.min(realTarget, 0.12 + choreoPace * 0.88);
      shownProgress += (desired - shownProgress) * Math.min(1, dt * (exiting ? 16 : 7.2));
      if (exiting && shownProgress > 0.992) shownProgress = 1;
      updateUI(shownProgress);

      if (!(exiting && shownProgress >= 1)) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
  } else {
    updateUI(1);
  }

  function finish(skip = false) {
    if (finished) return;
    skipRequested = skipRequested || skip;
    const minDuration = skipRequested || reduced ? 0 : 1620;
    const delay = Math.max(0, minDuration - (performance.now() - start));
    clearTimeout(releaseTimer);

    releaseTimer = setTimeout(() => {
      if (finished) return;
      finished = true;
      exiting = true;
      clearTimeout(failOpen);
      cancelAnimationFrame(rafId);
      updateUI(1);

      const liftCurtains = () => {
        document.body.style.overflow = previousOverflow;
        surfaces.forEach((el, i) => { el.inert = previousInert[i]; });
        document.body.classList.remove('is-arriving');
        document.body.classList.add('is-revealing');
        loader.classList.add('is-leaving');
        loader.setAttribute('aria-hidden', 'true');
        loader.inert = true;
        document.documentElement.dataset.arrival = 'revealing';
        document.dispatchEvent(new Event('moki:arrival-burst'));

        setTimeout(() => {
          loader.hidden = true;
          document.body.classList.remove('is-revealing');
          document.documentElement.dataset.arrival = 'complete';
        }, skipRequested || reduced ? 0 : 1120);
      };

      if (skipRequested || reduced) {
        liftCurtains();
      } else {
        // 1. Typography & counter glide cleanly up into their masks (240ms)
        // 2. Then the 5 architectural porcelain-ice columns lift in a silky staggered wave
        loader.classList.add('is-clearing');
        setTimeout(liftCurtains, 240);
      }
    }, delay);
  }

  const maybeRelease = () => {
    if (fontsReady && engineReady && (frameRatio >= 0.40 || performance.now() - start > 2200)) {
      finish(false);
    }
  };

  document.addEventListener('moki:load-progress', e => {
    frameRatio = Math.max(frameRatio, e.detail?.ratio || 0);
    maybeRelease();
  });
  document.addEventListener('moki:engine-ready', () => {
    engineReady = true;
    maybeRelease();
  });
  loader.querySelector('[data-skip-arrival]')?.addEventListener('click', () => finish(true));

  const failOpen = setTimeout(() => finish(true), 6500);
  Promise.all([
    document.fonts.load('700 1em "Unbounded"'),
    document.fonts.load('italic 400 1em "Instrument Serif"'),
  ]).catch(() => {}).then(() => {
    fontsReady = true;
    maybeRelease();
  });
})();
