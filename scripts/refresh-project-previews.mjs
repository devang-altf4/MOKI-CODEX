#!/usr/bin/env node
/**
 * Captures fresh 1440x900 WebP previews for all projects in site/projects-data.js
 * (or a single project slug passed on the command line), compares against existing
 * WebP previews to skip unchanged captures, and bumps cache-busting query versions
 * only when at least one preview actually changed.
 *
 * Usage:
 *   npm run refresh:projects
 *   npm run refresh:projects -- jj-equity
 *   npm run refresh:projects -- --force
 *   npm run refresh:projects -- --project jj-equity --force
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { projects } from '../site/projects-data.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'site', 'assets', 'projects');
const WIDTH = 1440;
const HEIGHT = 900;
const SETTLE_MS = 3500;
const DIFF_PIXEL_THRESHOLD = 24; // RGB channel delta > 24/255 counts as a real visual pixel change
const DIFF_PERCENT_MIN = 0.12;   // >= 0.12% (~1,550 pixels) triggers an update

function parseArgs(argv) {
  const filters = [];
  let force = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--force') {
      force = true;
    } else if (arg === '--project' && argv[i + 1]) {
      filters.push(...argv[++i].split(',').map(s => s.trim()).filter(Boolean));
    } else if (!arg.startsWith('--')) {
      filters.push(...arg.split(',').map(s => s.trim()).filter(Boolean));
    }
  }
  return { filters, force };
}

function makeVersionStamp() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
}

function bumpCacheVersions(version) {
  const files = [
    {
      path: join(ROOT, 'site', 'projects-data.js'),
      re: /(export const PROJECT_PREVIEW_VERSION = ')[^']+(')/,
      rep: `$1${version}$2`,
    },
    {
      path: join(ROOT, 'site', 'experience.js'),
      re: /(\.\/projects-data\.js\?v=)[^'"]+/,
      rep: `$1${version}`,
    },
    {
      path: join(ROOT, 'site', 'index.html'),
      re: /(\.\/experience\.js\?v=)[^"]+/,
      rep: `$1${version}`,
    },
  ];
  for (const { path, re, rep } of files) {
    const src = readFileSync(path, 'utf8');
    const next = src.replace(re, rep);
    if (next === src) throw new Error(`Failed to bump version token in ${path}`);
    writeFileSync(path, next, 'utf8');
  }
}

async function encodeAndCompare(helperPage, newPngBuf, existingWebpPath) {
  const newB64 = newPngBuf.toString('base64');
  const oldB64 = existsSync(existingWebpPath) ? readFileSync(existingWebpPath).toString('base64') : null;

  return helperPage.evaluate(async ({ newB64, oldB64, w, h, pixThresh }) => {
    const loadImg = src => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

    const newImg = await loadImg(`data:image/png;base64,${newB64}`);
    const cNew = document.createElement('canvas');
    cNew.width = w;
    cNew.height = h;
    const ctxNew = cNew.getContext('2d', { willReadFrequently: true });
    ctxNew.drawImage(newImg, 0, 0, w, h);

    // Reject accidental blank/monochrome failure captures
    const newData = ctxNew.getImageData(0, 0, w, h).data;
    let minL = 255, maxL = 0;
    for (let i = 0; i < newData.length; i += 64) {
      const l = (newData[i] + newData[i + 1] + newData[i + 2]) / 3;
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }
    const blank = (maxL - minL) < 8;

    const webpDataUrl = cNew.toDataURL('image/webp', 0.86);
    const webpB64 = webpDataUrl.slice(webpDataUrl.indexOf(',') + 1);

    if (!oldB64) {
      return { blank, webpB64, changedPct: 100, meanDiff: 255, hadExisting: false };
    }

    const oldImg = await loadImg(`data:image/webp;base64,${oldB64}`);
    const cOld = document.createElement('canvas');
    cOld.width = w;
    cOld.height = h;
    const ctxOld = cOld.getContext('2d', { willReadFrequently: true });
    ctxOld.drawImage(oldImg, 0, 0, w, h);
    const oldData = ctxOld.getImageData(0, 0, w, h).data;

    let changed = 0;
    let totalDiff = 0;
    const totalPixels = w * h;
    for (let i = 0; i < newData.length; i += 4) {
      const dr = Math.abs(newData[i] - oldData[i]);
      const dg = Math.abs(newData[i + 1] - oldData[i + 1]);
      const db = Math.abs(newData[i + 2] - oldData[i + 2]);
      const maxD = dr > dg ? (dr > db ? dr : db) : (dg > db ? dg : db);
      totalDiff += (dr + dg + db) / 3;
      if (maxD > pixThresh) changed++;
    }
    return {
      blank,
      webpB64,
      changedPct: +((changed / totalPixels) * 100).toFixed(3),
      meanDiff: +(totalDiff / totalPixels).toFixed(2),
      hadExisting: true,
    };
  }, { newB64, oldB64, w: WIDTH, h: HEIGHT, pixThresh: DIFF_PIXEL_THRESHOLD });
}

async function main() {
  const { filters, force } = parseArgs(process.argv.slice(2));
  const targets = filters.length
    ? projects.filter(p => filters.some(f => p.image === f || p.name.toLowerCase().includes(f.toLowerCase())))
    : projects;

  if (!targets.length) {
    throw new Error(`No projects matched filter(s): ${filters.join(', ')}. Available: ${projects.map(p => p.image).join(', ')}`);
  }

  mkdirSync(OUT_DIR, { recursive: true });

  const localChrome = process.env.PLAYWRIGHT_CHROME_PATH
    || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '');
  const launchOpts = {
    headless: true,
    args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist'],
    ...(localChrome && existsSync(localChrome) ? { executablePath: localChrome } : {}),
  };

  const browser = await chromium.launch(launchOpts);
  const helperCtx = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT } });
  const helperPage = await helperCtx.newPage();

  const updated = [];
  const unchanged = [];
  const failed = [];

  for (const proj of targets) {
    const outPath = join(OUT_DIR, `${proj.image}.webp`);
    const ctx = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    try {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

      const resp = await page.goto(proj.url, { waitUntil: 'networkidle', timeout: 45000 }).catch(err => ({ _err: err }));
      if (resp && !resp._err && typeof resp.status === 'function' && resp.status() >= 400) {
        throw new Error(`HTTP ${resp.status()}`);
      }
      await page.evaluate(() => document.fonts?.ready).catch(() => {});
      await page.waitForTimeout(SETTLE_MS);

      const pngBuf = await page.screenshot({ fullPage: false, type: 'png' });
      const cmp = await encodeAndCompare(helperPage, pngBuf, outPath);
      if (cmp.blank) {
        throw new Error('Captured frame appears blank/monochrome — refusing to overwrite');
      }

      const shouldWrite = force || !cmp.hadExisting || cmp.changedPct >= DIFF_PERCENT_MIN;
      if (shouldWrite) {
        const webpBuf = Buffer.from(cmp.webpB64, 'base64');
        writeFileSync(outPath, webpBuf);
        updated.push({ image: proj.image, bytes: webpBuf.length, changedPct: cmp.changedPct, meanDiff: cmp.meanDiff });
        console.log(`[UPDATED]   ${proj.image}.webp (${(webpBuf.length / 1024).toFixed(1)} KB, changed=${cmp.changedPct}%, meanDiff=${cmp.meanDiff})`);
      } else {
        unchanged.push({ image: proj.image, changedPct: cmp.changedPct, meanDiff: cmp.meanDiff });
        console.log(`[UNCHANGED] ${proj.image}.webp (changed=${cmp.changedPct}%, meanDiff=${cmp.meanDiff})`);
      }
    } catch (err) {
      failed.push({ image: proj.image, url: proj.url, error: err?.message || String(err) });
      console.error(`[FAILED]    ${proj.image} (${proj.url}): ${err?.message || err}`);
    } finally {
      await ctx.close();
    }
  }

  await helperCtx.close();
  await browser.close();

  let version = null;
  if (updated.length > 0) {
    version = makeVersionStamp();
    bumpCacheVersions(version);
    console.log(`[CACHEBUST] Bumped preview version to ${version}`);
  } else {
    console.log('[CACHEBUST] No previews changed; version untouched.');
  }

  console.log(JSON.stringify({ updated, unchanged, failed, version }));
  if (failed.length > 0 && updated.length === 0 && unchanged.length === 0) {
    process.exitCode = 1;
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
