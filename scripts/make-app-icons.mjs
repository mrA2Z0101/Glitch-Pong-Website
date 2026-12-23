#!/usr/bin/env node
// Writes the picture files for the iPhone app's extra Home Screen icons (the
// Store's APP ICONS tab, docs/app-icons.md).
//
//   node scripts/make-app-icons.mjs
//
// The icons are drawn by drawAppIcon() in glitchpong-cosmetics.js, the same
// function the Store's cards use. This runs it in a browser at full size and
// saves each result where Xcode looks for it:
//
//   ios-app/ios/App/App/Assets.xcassets/AppIcon-<id>.appiconset/
//
// It also writes assets/app_icon.png, a small copy of the app's standard icon
// (which is a picture, not a drawing) for that icon's card in the Store.
//
// Run it again after changing a drawing or adding an icon to APP_ICONS, then
// commit the pictures. It needs Playwright with its Chromium (`npm i playwright`,
// not a dependency of the game). tests/app-icons.test.mjs fails while an icon in
// the Store has no picture.

import { deflateSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = 'ios-app/ios/App/App/Assets.xcassets';
const STANDARD = `${CATALOG}/AppIcon.appiconset/AppIcon-512@2x.png`;
const CARD = 'assets/app_icon.png';
const CARD_SIZE = 256;

// The icon set's name in Xcode for a Store id. GlitchAppIconPlugin.swift builds
// the same name.
export const setName = (id) => `AppIcon-${id}`;

// ── A PNG writer ────────────────────────────────────────────────────────────
// An App Store icon may not have an alpha channel, and a canvas only saves PNGs
// that do. So the pixels come out of the browser raw and are packed here as RGB.
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++) crc = CRC[(crc ^ out[i]) & 0xff] ^ (crc >>> 8);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
  return out;
}
const paeth = (a, b, c) => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};
// `rgba` is width × height × 4 bytes. Each row is stored with whichever of the
// five PNG filters leaves the smallest numbers, which is what makes it pack well.
export function encodePng(rgba, width, height) {
  const row = width * 3;
  const raw = Buffer.alloc((row + 1) * height);
  const cur = Buffer.alloc(row), prev = Buffer.alloc(row), tries = [0, 1, 2, 3, 4].map(() => Buffer.alloc(row));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 4;
      cur[x * 3] = rgba[s]; cur[x * 3 + 1] = rgba[s + 1]; cur[x * 3 + 2] = rgba[s + 2];
    }
    let best = 0, bestSum = Infinity;
    for (let f = 0; f < 5; f++) {
      let sum = 0;
      for (let i = 0; i < row; i++) {
        const a = i >= 3 ? cur[i - 3] : 0, b = prev[i], c = i >= 3 ? prev[i - 3] : 0;
        const v = (cur[i] - (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c))) & 0xff;
        tries[f][i] = v;
        sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) { bestSum = sum; best = f; }
    }
    raw[y * (row + 1)] = best;
    tries[best].copy(raw, y * (row + 1) + 1);
    cur.copy(prev);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8;    // bits per channel
  head[9] = 2;    // colour type: RGB, no alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('sRGB', Buffer.from([0])),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// What Xcode needs beside the picture: one 1024 × 1024 image for every size.
export function contentsJson(file) {
  return `${JSON.stringify({
    images: [{ filename: file, idiom: 'universal', platform: 'ios', size: '1024x1024' }],
    info: { author: 'xcode', version: 1 }
  }, null, 2)}\n`;
}

async function main() {
  let chromium;
  try { ({ chromium } = await import('playwright')); }
  catch (e) {
    // An `import` doesn't look where a globally installed package lives. `require` does.
    try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
    catch (e2) { throw new Error('Playwright was not found. Install it (npm i playwright) and run this again.'); }
  }

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><title>icons</title>');
    await page.addScriptTag({ content: readFileSync(join(root, 'glitchpong-cosmetics.js'), 'utf8') });
    const pixels = (bytes) => Buffer.from(bytes, 'base64');
    // Runs in the page. Hands back a canvas's pixels as base64.
    const grab = `(canvas) => {
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let text = '';
      for (let i = 0; i < data.length; i += 0x8000) text += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
      return btoa(text);
    }`;

    const { ids, size } = await page.evaluate(() => ({
      ids: window.GlitchCosmetics.APP_ICONS.map((it) => it.id), size: window.GlitchCosmetics.APP_ICON_SIZE
    }));
    let total = 0;
    for (const id of ids.filter((x) => x !== 'default')) {
      const bytes = await page.evaluate(`(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = ${size};
        if (!window.GlitchCosmetics.drawAppIcon(canvas.getContext('2d'), ${JSON.stringify(id)})) throw new Error('no drawing for ${id}');
        return (${grab})(canvas);
      })()`);
      const dir = join(root, CATALOG, `${setName(id)}.appiconset`);
      mkdirSync(dir, { recursive: true });
      const png = encodePng(pixels(bytes), size, size);
      writeFileSync(join(dir, `${setName(id)}.png`), png);
      writeFileSync(join(dir, 'Contents.json'), contentsJson(`${setName(id)}.png`));
      total += png.length;
      console.log(`${setName(id).padEnd(24)} ${(png.length / 1024).toFixed(0).padStart(5)} KB`);
    }

    // The standard icon's card: the real picture, made small.
    const standard = readFileSync(join(root, STANDARD)).toString('base64');
    const small = await page.evaluate(`(async () => {
      const img = new Image();
      img.src = 'data:image/png;base64,${standard}';
      await img.decode();
      let pic = img, at = img.naturalWidth;
      const shrink = (to) => {
        const next = document.createElement('canvas');
        next.width = next.height = to;
        const ctx = next.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(pic, 0, 0, to, to);
        pic = next; at = to;
      };
      while (at / 2 >= ${CARD_SIZE}) shrink(at / 2);
      if (at !== ${CARD_SIZE}) shrink(${CARD_SIZE});
      return (${grab})(pic);
    })()`);
    const card = encodePng(pixels(small), CARD_SIZE, CARD_SIZE);
    writeFileSync(join(root, CARD), card);
    console.log(`${CARD.padEnd(24)} ${(card.length / 1024).toFixed(0).padStart(5)} KB`);

    console.log(`\n${ids.length - 1} icons, ${(total / 1048576).toFixed(1)} MB in ${CATALOG}`);
    const stray = readdirSync(join(root, CATALOG))
      .filter((d) => /^AppIcon-.+\.appiconset$/.test(d) && !ids.includes(d.replace(/^AppIcon-|\.appiconset$/g, '')));
    if (stray.length) console.log(`Not in the Store any more (delete them by hand): ${stray.join(', ')}`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(join(root, STANDARD))) throw new Error(`Missing ${STANDARD}`);
  main().catch((e) => { console.error(e.message || e); process.exit(1); });
}
