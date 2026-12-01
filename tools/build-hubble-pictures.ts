// Cuts the pictures the Hubble page shows out of NASA's own releases.
//
//   bun tools/build-hubble-pictures.ts DIR
//
// DIR holds the four files named below, each downloaded outside the
// repository under the name given here
// (public/assets/missions/hubble/README.md says from where). Needs ffmpeg on
// PATH. Nothing is changed but the frame, the size and the encoding: each
// picture is cut out of its release (which carries captions, or two pictures
// side by side), scaled down and saved as a JPEG.
//
// Output, in public/assets/missions/hubble/pictures/, and the `sizes` block
// the tests read from pictures.json beside them.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2];
if (!dir) throw new Error("usage: bun tools/build-hubble-pictures.ts DIR");
const OUT = fileURLToPath(new URL("../public/assets/missions/hubble/pictures/", import.meta.url));
mkdirSync(OUT, { recursive: true });

// The releases, by the name each is saved under, with the SHA-256 of the
// file this was written against.
const SOURCES = {
  "m100-pair.jpg": "ca8bd11b488e3678d70fa0d4884783317902970963347250c58cd79c72647635",
  "jupiter.jpg": "4c8b5e06e1c430ec5f172e3abce3ba5febbafa827e581ed37f367348a39dbd2e",
  "udf.jpg": "7cbd476f19ca8580b000b997f1f91f6d3ae1e30a4ab796cfa45611a3e640cb55",
  "pillars-pair.png": "831c5181b42ff5d7fd5112b5645f8cdf9fd5238900c185005f3b37c8490b96a8",
} as const;

// name, release, the frame cut from it [x, y, width, height] in the
// release's pixels, the size it is saved at, and ffmpeg's JPEG quality
// (2 finest, 31 coarsest).
const PICTURES: [string, keyof typeof SOURCES, [number, number, number, number], [number, number], number][] = [
  // The release sets the two pictures of the galaxy's core side by side
  // under a caption: the left square is the old camera, the right the new.
  ["m100-before", "m100-pair.jpg", [17, 222, 506, 506], [506, 506], 4],
  ["m100-after", "m100-pair.jpg", [541, 222, 506, 506], [506, 506], 4],
  // The whole planet from the right of the release; the inset close-up and
  // the lettering round it are left out.
  ["jupiter-1994", "jupiter.jpg", [386, 148, 430, 430], [430, 430], 3],
  ["deep-field", "udf.jpg", [0, 0, 2100, 2100], [1024, 1024], 6],
  // The release has Hubble's picture on the left and Webb's on the right,
  // at one scale and turned the same way, with a white rule between.
  ["pillars-hubble", "pillars-pair.png", [1, 1, 996, 964], [744, 720], 5],
  ["pillars-webb", "pillars-pair.png", [1000, 1, 996, 964], [744, 720], 5],
];

for (const [name, sha] of Object.entries(SOURCES)) {
  const got = createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  if (got !== sha) throw new Error(`${name} is not the file this was written against: ${got}`);
}
const sizes: Record<string, { width: number; height: number; bytes: number; from: string; frame: number[] }> = {};
for (const [name, source, [x, y, w, h], [width, height], quality] of PICTURES) {
  const target = OUT + name + ".jpg";
  const made = Bun.spawnSync(["ffmpeg", "-loglevel", "error", "-y", "-i", join(dir, source),
    "-vf", `crop=${w}:${h}:${x}:${y},scale=${width}:${height}:flags=lanczos`, "-frames:v", "1", "-q:v", String(quality), "-pix_fmt", "yuvj420p", target]);
  if (made.exitCode !== 0) throw new Error(made.stderr.toString());
  sizes[name] = { width, height, bytes: statSync(target).size, from: source, frame: [x, y, w, h] };
}
writeFileSync(OUT + "pictures.json", JSON.stringify({ sources: SOURCES, sizes }, null, 1) + "\n");
const total = Object.values(sizes).reduce((sum, s) => sum + s.bytes, 0);
for (const [name, s] of Object.entries(sizes)) console.log(name, `${s.width}x${s.height}`, (s.bytes / 1024).toFixed(1) + " KB");
console.log("total", (total / 1024).toFixed(1) + " KB");
