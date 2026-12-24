// Builds www/, the folder Capacitor packs into the iPhone app.
//
// The app is Glitch Pong only, so this copies just what Glitch Pong loads: its page
// (src/index.html), its scripts, and the images and sounds those scripts name. The
// rest of the Glitchcade (the 3D floor, the other cabinets, their music) stays out.
//
// Run it with `npm run build`, or `npm run sync` to build and hand www/ to Xcode.

import { cp, mkdir, readFile, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");
const out = join(here, "www");

// The scripts src/index.html loads, in any order.
const SCRIPTS = [
  "glitchpong-p2p.js",
  "glitchpong-cosmetics.js",
  "glitchpong-arenas.js",
  "glitchpong-ai.js",
  "glitchcade-power.js",
  "glitchpong-daily.js",
  "glitchpong-native.js",
  "glitchpong-beats.js",
  "glitchpong-music.js",
  "glitchpong-eye.js",
  "glitchpong-eye-sound.js",
  "glitchpong-cloud.js",
  "glitchpong-site.js"
];

// Fetched by glitchpong-p2p.js the first time someone opens online play.
const ONLINE = [
  "vendor/peerjs.min.js",
  "vendor/peerjs.LICENSE",
  "server/authoritative-pong.js",
  "server/session-manager.js",
  "server/online-host.js"
];

// Every image and sound a script names, e.g. "assets/blue_paddle.png".
function mediaIn(source) {
  const found = new Set();
  for (const match of source.matchAll(/["'`]((?:assets|sounds)\/[^"'`]+\.(?:png|jpg|webp|mp3|ogg|wav))["'`]/g)) {
    found.add(match[1]);
  }
  return found;
}

async function exists(path) {
  try { await stat(path); return true; } catch { return false; }
}

async function copy(file) {
  const to = join(out, file);
  await mkdir(dirname(to), { recursive: true });
  await cp(join(repo, file), to);
  return (await stat(to)).size;
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(join(here, "src", "index.html"), join(out, "index.html"));

const media = new Set();
for (const script of SCRIPTS) {
  for (const file of mediaIn(await readFile(join(repo, script), "utf8"))) media.add(file);
}

let bytes = 0;
let copied = 0;
const missing = [];
for (const file of [...SCRIPTS, ...ONLINE, ...[...media].sort()]) {
  if (!(await exists(join(repo, file)))) {
    // A script or an online-play file the app can't run without.
    if (!media.has(file)) throw new Error(`Missing ${file}: the app needs it.`);
    missing.push(file);
    continue;
  }
  bytes += await copy(file);
  copied += 1;
}

console.log(`Built www/: ${copied} files, ${(bytes / 1048576).toFixed(1)} MB.`);
if (missing.length) {
  console.log(`Named by the game but not in the repository (left out, as on the website):\n  ${missing.join("\n  ")}`);
}
