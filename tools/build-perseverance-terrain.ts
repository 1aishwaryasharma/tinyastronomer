// Builds the ground the Perseverance page drives on: Jezero's real relief
// and a real picture of it, cut from the U.S. Geological Survey's Mars 2020
// landing-site maps.
//
//   bun tools/build-perseverance-terrain.ts DIR
//
// DIR holds the two GeoTIFFs named below, downloaded outside the repository
// (public/assets/missions/perseverance/README.md says from where). Both are
// plain, uncompressed, one strip a row, on the same grid origin, so they are
// read here directly. Needs ffmpeg on PATH for the
// JPEGs.
//
// Output, in public/assets/missions/perseverance/:
//   terrain.bin        heights, 16-bit little-endian, row by row from the
//                      north-west corner, in half metres above the map's
//                      zero level (Mars's areoid)
//   jezero.jpg         the picture, north up, for laptops
//   jezero-1024.jpg    the same for phones
// and it prints the `TERRAIN` block that perseverance-mission.js carries.
import { closeSync, openSync, readSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2];
if (!dir) throw new Error("usage: bun tools/build-perseverance-terrain.ts DIR");
const DEM = "JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif";
const ORTHO = "JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0.tif";
// The same flat sheet as build-perseverance-trajectory.ts.
const FRAME = { lon: 77.35, lat: 18.46, radiusM: 3396190 };
// The window: from west of the crater rim the rover climbed to east of where
// it landed, and from south of its path to north of the delta.
const WINDOW = { west: 77.185, east: 77.525, south: 18.365, north: 18.595 };
const GRID = { width: 304, height: 208 };
const PICTURES = [["jezero.jpg", 1792, 5], ["jezero-1024.jpg", 1024, 5]] as const;
const RAD = Math.PI / 180;

// A baseline TIFF with one strip a row: its size, pixel size in metres, the
// map coordinates of its north-west corner, and a reader for one row.
function open(path: string) {
  const fd = openSync(path, "r");
  const read = (offset: number, length: number) => { const b = Buffer.alloc(length); readSync(fd, b, 0, length, offset); return b; };
  const head = read(0, 8);
  if (head.toString("latin1", 0, 2) !== "II" || head.readUInt16LE(2) !== 42) throw new Error(path + " is not a little-endian TIFF");
  const at = head.readUInt32LE(4), count = read(at, 2).readUInt16LE(0), entries = read(at + 2, count * 12);
  const tag = (id: number) => {
    for (let i = 0; i < count; i++) {
      const e = entries.subarray(i * 12, i * 12 + 12);
      if (e.readUInt16LE(0) !== id) continue;
      const type = e.readUInt16LE(2), n = e.readUInt32LE(4), size = { 3: 2, 4: 4, 12: 8 }[type]!;
      const data = n * size <= 4 ? e.subarray(8) : read(e.readUInt32LE(8), n * size);
      return Array.from({ length: n }, (_, k) => (type === 3 ? data.readUInt16LE(k * 2) : type === 4 ? data.readUInt32LE(k * 4) : data.readDoubleLE(k * 8)));
    }
    throw new Error(`${path} has no tag ${id}`);
  };
  const [width] = tag(256), [height] = tag(257), [bits] = tag(258), [compression] = tag(259), [rowsPerStrip] = tag(278);
  if (compression !== 1 || rowsPerStrip !== 1) throw new Error(path + " is not stored plainly, a row a strip");
  const offsets = tag(273), [pixelM] = tag(33550), tie = tag(33922);
  const bytes = bits / 8;
  return {
    width, height, pixelM, westM: tie[3], northM: tie[4],
    row(y: number): Float32Array | Uint8Array {
      const raw = read(offsets[y], width * bytes);
      return bits === 32 ? new Float32Array(raw.buffer, raw.byteOffset, width) : new Uint8Array(raw.buffer, raw.byteOffset, width);
    },
    close: () => closeSync(fd),
  };
}

// The part of a map inside the window, shrunk to `width` by `height` by
// averaging every source pixel that falls in each cell. Cells with nothing
// in them (the maps' own gaps) come back NaN.
function shrink(map: ReturnType<typeof open>, width: number, height: number, empty: (value: number) => boolean) {
  const x0 = (WINDOW.west * RAD * FRAME.radiusM - map.westM) / map.pixelM, x1 = (WINDOW.east * RAD * FRAME.radiusM - map.westM) / map.pixelM;
  const y0 = (map.northM - WINDOW.north * RAD * FRAME.radiusM) / map.pixelM, y1 = (map.northM - WINDOW.south * RAD * FRAME.radiusM) / map.pixelM;
  if (x0 < 0 || y0 < 0 || x1 > map.width || y1 > map.height) throw new Error("The window runs off the map");
  const sum = new Float64Array(width * height), n = new Uint32Array(width * height);
  for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
    const cy = Math.min(height - 1, Math.max(0, Math.floor(((y + 0.5 - y0) / (y1 - y0)) * height)));
    const row = map.row(y);
    for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
      const value = row[x];
      if (empty(value)) continue;
      const cx = Math.min(width - 1, Math.max(0, Math.floor(((x + 0.5 - x0) / (x1 - x0)) * width)));
      sum[cy * width + cx] += value; n[cy * width + cx]++;
    }
  }
  return Float64Array.from(sum, (total, i) => (n[i] ? total / n[i] : NaN));
}
// Fill gaps from their filled neighbours, working inward.
function fill(cells: Float64Array, width: number, height: number) {
  let gaps = 0;
  for (let again = true; again;) {
    again = false;
    const before = cells.slice();
    for (let i = 0; i < cells.length; i++) {
      if (!Number.isNaN(before[i])) continue;
      const x = i % width, y = (i - x) / width;
      let total = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || Number.isNaN(before[ny * width + nx])) continue;
        total += before[ny * width + nx]; n++;
      }
      if (n) { cells[i] = total / n; gaps++; } else again = true;
    }
    if (!again) break;
    again = cells.some(Number.isNaN);
  }
  return gaps;
}

const out = fileURLToPath(new URL("../public/assets/missions/perseverance/", import.meta.url));
const dem = open(join(dir, DEM));
const heights = shrink(dem, GRID.width, GRID.height, (value) => value < -1e30);
dem.close();
const filled = fill(heights, GRID.width, GRID.height);
const packed = new Int16Array(heights.length);
let low = Infinity, high = -Infinity;
heights.forEach((metres, i) => { packed[i] = Math.round(metres * 2); low = Math.min(low, metres); high = Math.max(high, metres); });
writeFileSync(out + "terrain.bin", Buffer.from(packed.buffer));

const ortho = open(join(dir, ORTHO));
// `quality` is ffmpeg's JPEG scale: 2 is finest, 31 coarsest.
for (const [file, width, quality] of PICTURES) {
  const height = Math.round(width * (WINDOW.north - WINDOW.south) / ((WINDOW.east - WINDOW.west) * Math.cos(FRAME.lat * RAD)));
  const grey = shrink(ortho, width, height, (value) => value === 0);
  const gaps = fill(grey, width, height);
  const run = Bun.spawnSync(["ffmpeg", "-hide_banner", "-nostdin", "-y", "-f", "rawvideo", "-pix_fmt", "gray", "-s", `${width}x${height}`, "-i", "-",
    "-frames:v", "1", "-c:v", "mjpeg", "-pix_fmt", "gray", "-q:v", String(quality), out + file], { stdin: Uint8Array.from(grey, Math.round), stderr: "pipe" });
  if (run.exitCode !== 0) throw new Error(run.stderr.toString());
  console.log(file, `${width}x${height}`, (statSync(out + file).size / 1024).toFixed(1) + " KB", gaps, "gap pixels filled");
}
ortho.close();

const eastM = (lon: number) => Math.round((lon - FRAME.lon) * RAD * FRAME.radiusM * Math.cos(FRAME.lat * RAD));
const northM = (lat: number) => Math.round((lat - FRAME.lat) * RAD * FRAME.radiusM);
console.log("terrain.bin", (statSync(out + "terrain.bin").size / 1024).toFixed(1) + " KB", filled, "gap cells filled");
console.log(`export const TERRAIN = {
  width: ${GRID.width}, height: ${GRID.height}, west: ${eastM(WINDOW.west)}, east: ${eastM(WINDOW.east)}, south: ${northM(WINDOW.south)}, north: ${northM(WINDOW.north)},
  lowM: ${Math.floor(low)}, highM: ${Math.ceil(high)},
};`);
