// scripts/capture.mjs — render design.html in a real Chromium (Playwright)
// into entry.png, 1024x1024. Build-time tooling only: the graded entry
// (main.ts) just copies the shipped entry.png. Run from the entry root:
//   node scripts/capture.mjs
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const HTML = join(ROOT, "design.html");
const OUT = join(ROOT, "entry.png");

function findPlaywrightCore() {
  const candidates = [];
  if (process.env.PLAYWRIGHT_CORE_PATH) candidates.push(process.env.PLAYWRIGHT_CORE_PATH);
  candidates.push(
    join(homedir(), "workspace", "makefun", "bounties", "node_modules", "playwright-core"),
    join(ROOT, "node_modules", "playwright-core"),
  );
  for (const dir of candidates) {
    if (existsSync(join(dir, "package.json"))) return dir;
  }
  return null;
}

const coreDir = findPlaywrightCore();
if (!coreDir) {
  console.error("capture: no playwright-core found (set PLAYWRIGHT_CORE_PATH)");
  process.exit(1);
}
const sharedRequire = createRequire(join(coreDir, "package.json"));
const { chromium } = sharedRequire("playwright-core");

function findChromiumExe() {
  const base = join(homedir(), ".cache", "ms-playwright");
  if (!existsSync(base)) return null;
  const dirs = readdirSync(base)
    .filter((d) => d.startsWith("chromium-"))
    .sort()
    .reverse();
  for (const dir of dirs) {
    for (const sub of ["chrome-linux64", "chrome-linux"]) {
      const p = join(base, dir, sub, "chrome");
      if (existsSync(p)) return p;
    }
  }
  return null;
}

async function launchBrowser() {
  try {
    return await chromium.launch({ args: ["--no-sandbox"] });
  } catch (err) {
    const exe = findChromiumExe();
    if (!exe) throw err;
    console.log(`capture: default launch failed, retrying with ${exe}`);
    return await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
  }
}

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  await page.goto("file://" + HTML, { waitUntil: "load" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: OUT });
} finally {
  await browser.close();
}

const buf = readFileSync(OUT);
const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
if (!buf.subarray(0, 8).equals(sig)) throw new Error("capture: not a PNG");
const width = buf.readUInt32BE(16);
const height = buf.readUInt32BE(20);
if (width !== 1024 || height !== 1024) {
  throw new Error(`capture: expected 1024x1024, got ${width}x${height}`);
}
if (buf.length > 1048576) throw new Error(`capture: ${buf.length} bytes exceeds 1 MiB`);
const sha = createHash("sha256").update(buf).digest("hex");
console.log(`capture: wrote ${OUT}`);
console.log(`capture: 1024x1024, ${buf.length} bytes, sha256 ${sha}`);
