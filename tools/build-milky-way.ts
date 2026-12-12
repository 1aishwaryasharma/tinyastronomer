// Build the diffuse light field from NASA's J2000 Deep Star Map. Requires ffmpeg and cwebp.
import { createHash } from 'node:crypto';

// Download the celestial EXR linked in public/assets/stars/README.md.
const source = Bun.argv[2] ?? 'starmap_2020_4k.exr';
const survey = await Bun.file(source).bytes();
if (createHash('sha256').update(survey).digest('hex') !== '69b841cd048c2ef35543eb1c5819b322530e78aa4b0cab97ec1de3ef56a4ddcd') {
  throw new Error('Expected NASA SVS 4851, celestial 4096 × 2048');
}

function convert(cmd: string[], stdin?: Uint8Array) {
  const { exitCode, stdout, stderr } = Bun.spawnSync(cmd, { stdin });
  if (exitCode) throw new Error(stderr.toString());
  return stdout;
}

// Use linear green as a proxy for visual intensity. Taking the median in
// each cell rejects resolved stars, which the point renderer draws separately.
const raw = convert(['ffmpeg', '-v', 'error', '-i', source, '-vf', 'format=gbrpf32le,extractplanes=g',
  '-pix_fmt', 'grayf32le', '-f', 'rawvideo', 'pipe:1']);
const samples = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
if (samples.length !== 4096 * 2048) throw new Error('Incomplete survey');
const cell = new Float32Array(16);
const field = new Uint8ClampedArray(1024 * 512);
for (let y = 0; y < 512; y++) {
  for (let x = 0; x < 1024; x++) {
    for (let j = 0; j < 4; j++) {
      const offset = (4 * y + j) * 4096 + 4 * x;
      for (let i = 0; i < 4; i++) cell[4 * j + i] = samples[offset + i];
    }
    cell.sort();
    // Keep the survey background black and compress the bright Galactic centre.
    const median = (cell[7] + cell[8]) * 0.5;
    field[y * 1024 + x] = 255 * (Math.max(0, median - 0.008) / 0.15) ** 0.65;
  }
}

const pgm = Buffer.concat([Buffer.from('P5\n1024 512\n255\n'), Buffer.from(field.buffer)]);
const texture = convert(['cwebp', '-quiet', '-q', '58', '-m', '6', '-o', '-', '--', '-'], pgm);
await Bun.write(new URL('../public/assets/stars/milky-way.webp', import.meta.url), texture);
console.log('Milky Way texture:', texture.length, 'bytes');
