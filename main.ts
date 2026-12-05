// main.ts — entrypoint for news-image-20261205.
// Copies the shipped entry.png (a real-browser render of design.html) to
// the output directory after checking it: PNG signature, 1024x1024, at
// most 1 MiB. Deterministic: no network, no clock, no randomness — two
// runs write the same bytes.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const IMAGE = new URL("./entry.png", import.meta.url);

const bytes: Buffer = readFileSync(IMAGE);

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
if (bytes.length < 33 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
  throw new Error("main.ts: entry.png is not a PNG file");
}
const width: number = bytes.readUInt32BE(16);
const height: number = bytes.readUInt32BE(20);
if (width !== 1024 || height !== 1024) {
  throw new Error(`main.ts: entry.png must be 1024x1024, got ${width}x${height}`);
}
if (bytes.length > 1048576) {
  throw new Error(`main.ts: entry.png is ${bytes.length} bytes, over the 1 MiB limit`);
}

mkdirSync(OUT_DIR, { recursive: true });
const target: string = join(OUT_DIR, "entry.png");
copyFileSync(IMAGE, target);

// Re-read what was written and confirm it matches the shipped image byte for byte.
const written: Buffer = readFileSync(target);
if (!written.equals(bytes)) {
  throw new Error("main.ts: written entry.png differs from the shipped image");
}
console.log(`main.ts: wrote ${target} (${bytes.length} bytes, 1024x1024 PNG)`);
