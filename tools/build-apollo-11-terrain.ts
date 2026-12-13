// Cuts the real ground of Tranquility Base for the Apollo 11 page.
//
//   bun tools/build-apollo-11-terrain.ts /path/to/NAC_DTM_APOLLO11.TIF [--cache DIR]
//
// Source: the Lunar Reconnaissance Orbiter Camera's terrain model of the
// Apollo 11 landing site, NAC_DTM_APOLLO11 (NASA/GSFC/Arizona State
// University), made from two pictures the orbiter took on 22 January 2011:
// heights every 2 metres, and the same pictures laid flat on them at 2 m and
// at 50 cm. The height file is given on the command line (118 MB; see
// public/assets/missions/apollo-11/README.md for the link). The two pictures
// are far bigger than the corner of them the page uses, so only those rows
// are fetched, by byte range; `--cache DIR` keeps them.
//
// Output, in public/assets/missions/apollo-11/:
//   terrain.bin        two grids of heights, one after the other, as 16-bit
//                      centimetres above the ground under the lander:
//                        wide   264 x 264 posts 8 m apart, 2.1 km a side
//                        near   192 x 192 posts 2 m apart, 384 m a side
//   tranquility.jpg    the 2 m picture over the wide grid, 1024 px
//   approach.webp      the 50 cm picture shared by both grids, 2048 px
//   slopes.webp        local normals from NASA SVS's LOLA elevation grid
//   mare.webp          matching colour crop from the 8K LROC composite
//   soil.webp          fine texture from Apollo 11 photograph AS11-40-5876
// The numbers that place them (TERRAIN in apollo-11-mission.js) are printed
// at the end and held to these files by the tests.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { MOON_RADIUS_KM, TERRAIN } from "../public/missions/apollo-11-mission.js";

const args = process.argv.slice(2);
const demPath = args.find((arg) => !arg.startsWith("--") && args[args.indexOf(arg) - 1] !== "--cache");
if (!demPath) { console.error("usage: bun tools/build-apollo-11-terrain.ts /path/to/NAC_DTM_APOLLO11.TIF [--cache DIR]"); process.exit(1); }
const cacheDir = args.includes("--cache") ? args[args.indexOf("--cache") + 1] : null;
if (cacheDir) mkdirSync(cacheDir, { recursive: true });
const scratch = cacheDir ?? mkdtempSync(`${tmpdir()}/apollo-11-`);
if (!cacheDir) process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
const OUT = fileURLToPath(new URL("../public/assets/missions/apollo-11/", import.meta.url));

const PDS = "https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/DATA/SDP/NAC_DTM/APOLLO11/";
// From each product's PDS label: an equirectangular map about latitude 1°,
// so many pixels a degree, with the line and sample where latitude 0 and
// longitude 180 would fall.
const COS = Math.cos(Math.PI / 180);
const DEM = { width: 2111, height: 13978, perDeg: 15161.67521207, line0: 18747.5, sample0: 2374376.5, metres: 2 };
const WIDE_PHOTO = { file: "NAC_DTM_APOLLO11_M150361817_2M.IMG", width: 2111, perDeg: 15161.67521207, line0: 18747.5, sample0: 2374376.5, dataAt: 4222 * 2, metres: 2 };
const NEAR_PHOTO = { file: "NAC_DTM_APOLLO11_M150361817_50CM.IMG", width: 8440, perDeg: 60646.7008483, line0: 74989.5, sample0: 9497505.5, dataAt: 16880, metres: 0.5 };
// Where NASA's record puts the lander (Apollo by the Numbers).
const SITE = { lat: 0.67408, lon: 23.47297 };
const pixelOf = (map: { perDeg: number; line0: number; sample0: number }, lat: number, lon: number) =>
  ({ line: map.line0 - lat * map.perDeg, sample: map.sample0 + (lon - 180) * map.perDeg * COS });

async function range(url: string, from: number, length: number) {
  const to = from + length - 1;
  const cached = cacheDir && `${cacheDir}/${url.split('/').pop()}.${from}-${to}.bin`;
  if (cached && existsSync(cached) && Bun.file(cached).size === length) return Bun.file(cached).arrayBuffer();
  const reply = await fetch(url, { headers: { Range: `bytes=${from}-${to}` } });
  if (reply.status !== 206) throw new Error(`${url}: expected a byte range, got ${reply.status}`);
  const bytes = new Uint8Array(await reply.arrayBuffer());
  if (bytes.length !== length) throw new Error(`${url}: incomplete range`);
  if (cached) writeFileSync(cached, bytes);
  console.log(`fetched ${url} bytes ${from}-${to}`);
  return bytes.buffer;
}

async function rows(photo: typeof WIDE_PHOTO, firstLine: number, count: number) {
  return new Int16Array(await range(PDS + photo.file, photo.dataAt + firstLine * photo.width * 2, count * photo.width * 2));
}

async function sourceImage(url: string, name: string, hash: string) {
  const path = `${scratch}/${name}`;
  if (!existsSync(path)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    await Bun.write(path, response);
  }
  if (createHash("sha256").update(readFileSync(path)).digest("hex") !== hash) {
    throw new Error(`Unexpected source image for ${name}`);
  }
  return path;
}

/* ── The lander, found in the 50 cm picture: the brightest thing near where
   the record puts it ── */
const guess = pixelOf(NEAR_PHOTO, SITE.lat, SITE.lon);
const SEARCH = 40;
const patchTop = Math.round(guess.line) - SEARCH, patchLeft = Math.round(guess.sample) - SEARCH;
const patch = await rows(NEAR_PHOTO, patchTop, SEARCH * 2);
let best = { value: -Infinity, line: 0, sample: 0 };
for (let r = 2; r < SEARCH * 2 - 2; r++) for (let c = 2; c < SEARCH * 2 - 2; c++) {
  // A 5 x 5 mean, so one hot pixel does not win.
  let sum = 0;
  for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) sum += patch[(r + dr) * NEAR_PHOTO.width + patchLeft + c + dc];
  if (sum > best.value) best = { value: sum, line: patchTop + r, sample: patchLeft + c };
}
const lander = {
  lat: (NEAR_PHOTO.line0 - best.line) / NEAR_PHOTO.perDeg,
  lon: 180 + (best.sample - NEAR_PHOTO.sample0) / (NEAR_PHOTO.perDeg * COS),
};
const offEast = (best.sample - guess.sample) * NEAR_PHOTO.metres, offNorth = (guess.line - best.line) * NEAR_PHOTO.metres;
console.log(`lander in the picture at ${lander.lat.toFixed(5)} N, ${lander.lon.toFixed(5)} E: ${offEast.toFixed(1)} m east and ${offNorth.toFixed(1)} m north of the published place`);

/* ── Heights ── */
// The height file is an uncompressed TIFF of 32-bit floats, one strip a row;
// tag 273 lists where each row starts.
const dem = new DataView(readFileSync(demPath).buffer);
const rowStarts = (() => {
  const ifd = dem.getUint32(4, true);
  for (let i = 0; i < dem.getUint16(ifd, true); i++) {
    const entry = ifd + 2 + i * 12;
    if (dem.getUint16(entry, true) === 273) return dem.getUint32(entry + 8, true);
  }
  throw new Error("no strip offsets in the height file");
})();
const demAt = (line: number, sample: number) => dem.getFloat32(dem.getUint32(rowStarts + line * 4, true) + sample * 4, true);
const here = pixelOf(DEM, lander.lat, lander.lon);
// Bilinear, in the height model's own pixels.
// Posts the model has no height for (a few, in deep shadow) return NaN.
function heightAt(line: number, sample: number) {
  const l = Math.max(0, Math.min(DEM.height - 2, Math.floor(line))), s = Math.max(0, Math.min(DEM.width - 2, Math.floor(sample)));
  const fl = line - l, fs = sample - s;
  const corners = [demAt(l, s), demAt(l, s + 1), demAt(l + 1, s), demAt(l + 1, s + 1)];
  if (corners.some((value) => value < -1e30)) return NaN;
  return (corners[0] * (1 - fs) + corners[1] * fs) * (1 - fl) + (corners[2] * (1 - fs) + corners[3] * fs) * fl;
}
const groundM = heightAt(here.line, here.sample);
// A grid of posts `step` metres apart covering `west`…`east`, `south`…`north`
// metres from the lander; the first post is half a step in from the north
// and west edges. Coarser grids average the 2 m posts they cover.
function grid(west: number, east: number, south: number, north: number, step: number) {
  const width = Math.round((east - west) / step), height = Math.round((north - south) / step);
  const out = new Int16Array(width * height);
  let low = Infinity, high = -Infinity, holes = 0, last = 0;
  const sub = Math.max(1, Math.round(step / DEM.metres));
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    let sum = 0, found = 0;
    for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) {
      const eastM = west + (c + (b + 0.5) / sub) * step, northM = north - (r + (a + 0.5) / sub) * step;
      const value = heightAt(here.line - northM / DEM.metres, here.sample + eastM / DEM.metres);
      if (!Number.isNaN(value)) { sum += value; found++; }
    }
    // A post with no height at all takes its neighbour's.
    if (!found) holes++;
    const metres = found ? sum / found - groundM : last;
    last = metres;
    low = Math.min(low, metres); high = Math.max(high, metres);
    out[r * width + c] = Math.round(metres * 100);
  }
  return { width, height, west, east, south, north, step, holes, lowM: Math.round(low * 10) / 10, highM: Math.round(high * 10) / 10, heights: out };
}
const WIDE = grid(-1200, 912, -1056, 1056, 8);
const NEAR = grid(-192, 192, -192, 192, 2);
const bin = new Uint8Array(WIDE.heights.byteLength + NEAR.heights.byteLength);
bin.set(new Uint8Array(WIDE.heights.buffer), 0);
bin.set(new Uint8Array(NEAR.heights.buffer), WIDE.heights.byteLength);
writeFileSync(OUT + "terrain.bin", bin);

/* ── Pictures ── */
function encode(...args: string[]) {
  const result = Bun.spawnSync(args);
  if (result.exitCode !== 0) throw new Error(result.stderr.toString());
}
function webp(input: string, name: string, quality: number) {
  encode("cwebp", "-quiet", "-m", "6", "-q", String(quality), input, "-o", OUT + name);
}

// The window of a picture over a grid, resampled to `size` pixels a side and
// stretched from its 0.5th to its 99.5th percentile.
async function picture(photo: typeof WIDE_PHOTO, g: typeof TERRAIN.detail, size: number, name: string, quality: number) {
  const at = pixelOf(photo, lander.lat, lander.lon);
  const top = Math.floor(at.line - g.north / photo.metres), count = Math.ceil((g.north - g.south) / photo.metres) + 2;
  const data = await rows(photo, top, count);
  const sample = (line: number, s: number) => {
    const l = Math.max(0, Math.min(count - 1, Math.round(line - top))), c = Math.max(0, Math.min(photo.width - 1, Math.round(s)));
    return data[l * photo.width + c];
  };
  const values = new Float32Array(size * size);
  const per = (g.east - g.west) / size / photo.metres, taps = Math.max(1, Math.round(per));
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    let sum = 0;
    for (let a = 0; a < taps; a++) for (let b = 0; b < taps; b++) {
      sum += sample(at.line - g.north / photo.metres + (r + (a + 0.5) / taps) * per, at.sample + g.west / photo.metres + (c + (b + 0.5) / taps) * per);
    }
    values[r * size + c] = sum / (taps * taps);
  }
  const sorted = Float32Array.from(values).sort();
  const lo = sorted[Math.floor(sorted.length * 0.005)], hi = sorted[Math.floor(sorted.length * 0.995)];
  const grey = Uint8Array.from(values, (v) => Math.max(0, Math.min(255, Math.round(((v - lo) / (hi - lo)) * 255))));
  const pgm = `${scratch}/${name}.pgm`;
  await Bun.write(pgm, new Blob([`P5\n${size} ${size}\n255\n`, grey]));
  if (name.endsWith(".webp")) webp(pgm, name, quality);
  else encode("ffmpeg", "-loglevel", "error", "-y", "-i", pgm, "-q:v", String(quality), OUT + name);
}
await picture(WIDE_PHOTO, WIDE, 1024, "tranquility.jpg", 5);
await picture(NEAR_PHOTO, TERRAIN.detail, 2048, "approach.webp", 68);

// The CGI Moon Kit's uncompressed TIFF starts at byte 8, in half-metres
// with a constant offset. Average 2x2 posts before taking central differences.
const { west, east, north, south } = TERRAIN.orbital;
const ppd = 64, stride = 360 * ppd;
const moonKit = "https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/";
const demRows = await range(moonKit + "ldem_64_uint.tif", 8 + (90 - north) * ppd * stride * 2, (north - south) * ppd * stride * 2);
const lola = new Uint16Array(demRows);
const width = (east - west) * ppd / 2, height = (north - south) * ppd / 2;
const elevations = new Float32Array(width * height);
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  const i = 2 * y * stride + (west + 180) * ppd + 2 * x;
  elevations[y * width + x] = (lola[i] + lola[i + 1] + lola[i + stride] + lola[i + stride + 1]) / 8;
}
const rgb = new Uint8ClampedArray(width * height * 3);
const step = MOON_RADIUS_KM * 1000 * Math.PI / (180 * ppd / 2);
for (let y = 0; y < height; y++) {
  const cosLat = Math.cos((north - (y + 0.5) * 2 / ppd) * Math.PI / 180);
  for (let x = 0; x < width; x++) {
    const i = y * width + x;
    // Fade to a flat normal at the crop edge. The latitude axis points
    // north in UV space, opposite to the order of the rows in the TIFF.
    const fade = Math.min(1, Math.min(x, y, width - 1 - x, height - 1 - y) / 128);
    const dx = fade ? (elevations[i - 1] - elevations[i + 1]) / (2 * step * cosLat) : 0;
    const dy = fade ? (elevations[i + width] - elevations[i - width]) / (2 * step) : 0;
    rgb[3 * i] = 127.5 * (1 + fade * dx);
    rgb[3 * i + 1] = 127.5 * (1 + fade * dy);
    rgb[3 * i + 2] = 255;
  }
}
const ppm = `${scratch}/slopes.ppm`;
await Bun.write(ppm, new Blob([`P6\n${width} ${height}\n255\n`, rgb]));
webp(ppm, "slopes.webp", 88);

// Scale the global 8192 px image slightly so each edge of the same
// geographic crop falls on a whole pixel.
const colorFile = "lroc_color_16bit_srgb_8k.tif";
const color = await sourceImage(moonKit + colorFile, colorFile, "db7808e878b6a55eb409bb231eab8deb477f84b5c9d7396d76ff73e5d54992d9");
const scale = 22.5;
const crop = [(east - west), (north - south), (west + 180), (90 - north)].map(n => n * scale).join(":");
const mare = `${scratch}/mare.ppm`;
encode("ffmpeg", "-v", "error", "-y", "-i", color, "-vf", `scale=${360 * scale}:-1:flags=lanczos,format=rgb24,crop=${crop}`, mare);
webp(mare, "mare.webp", 78);

// Remove the broad lighting gradient from an undisturbed patch of soil.
// Only this small-scale variation is reused below the orbiter's resolution.
const soil = await sourceImage("https://www.lpi.usra.edu/resources/apollo/images/print/AS11/40/5876.jpg",
  "soil5876.jpg", "135829ec2bbd6d6354841af1d214e1675671e16e3bb282adbfd11b065b5b23b3");
const grain = `${scratch}/grain.png`;
encode("ffmpeg", "-v", "error", "-y", "-i", soil, "-filter_complex",
  "crop=512:512:1320:2850,format=gray,split[a][b];[b]gblur=sigma=6[blur];[a][blur]blend=all_mode=grainextract,lut=y=(val-128)*3+128,scale=256:256:flags=lanczos", grain);
webp(grain, "soil.webp", 86);

const describe = ({ heights, ...rest }: typeof WIDE) => rest;
console.log("lander", { lat: Number(lander.lat.toFixed(5)), lon: Number(lander.lon.toFixed(5)), groundM: Math.round(groundM * 10) / 10, offEastM: Math.round(offEast * 10) / 10, offNorthM: Math.round(offNorth * 10) / 10 });
console.log("wide", describe(WIDE));
console.log("near", describe(NEAR));
console.log("height model sha256", createHash("sha256").update(readFileSync(demPath)).digest("hex"));
for (const name of ["terrain.bin", "tranquility.jpg", "approach.webp", "slopes.webp", "mare.webp", "soil.webp"]) console.log(name, readFileSync(OUT + name).length, "bytes");
