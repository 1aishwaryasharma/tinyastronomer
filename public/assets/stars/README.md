# Star data

## HYG catalogs

David Nash / Astronexus published [HYG Database v4.1](https://github.com/astronexus/HYG-Database/tree/c7f7f883fe678cc7680169a50ccd7dcc49b060ce/hyg). The source and both derived catalogs below use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [LICENSE](LICENSE). Both subsets exclude the Sun (ID 0). Regenerate them with `python3 tools/build-star-catalog.py` from the repository root.

### Sky Tonight and Hubble

`catalog.js` contains 925 stars through visual magnitude 4.5, sorted by magnitude then ID. Each row holds the HYG ID, proper name, J2000 right ascension (hours), declination (degrees), visual magnitude and tangential proper motion (mas/year).

Sky Tonight advances tangential proper motion from J2000, rotates into the observer’s horizon of date with precession and nutation, and applies standard refraction. The chart omits annual parallax, aberration, radial-velocity perspective effects and variable-star brightness. Symbol size and twilight fading are illustrative. The 360° panorama distorts sky shapes, especially near the zenith.

### 3D background

`field.bin` contains 6,681 stars through visual magnitude 6.25 in source order. The file has no header or padding. The builder writes each six-byte record with Python’s little-endian `struct` format `<HHbB`. The decoder in [starfield.js](../../starfield.js) reads record `i` at byte offset `6 * i`.

| Bytes | Type | Decoded value |
| --- | --- | --- |
| 0–1 | unsigned | J2000 right ascension in turns, divided by 65536 |
| 2–3 | unsigned | Declination in degrees, scaled by 180/65535 then offset by −90 |
| 4 | signed | Visual magnitude, divided by 20 |
| 5 | unsigned | B−V color index, divided by 64 then offset by −0.5 |

The renderer uses a neutral color index of 0.5 for the 30 entries without a measurement. The sky stays fixed at J2000 behind the teaching models. Stellar colors, magnitudes, diffraction spikes and the change in exposure toward the Sun are adapted for screen contrast. Use Sky Tonight for an observer’s local sky.

## Milky Way

`milky-way.webp` derives from Ernie Wright’s [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/) at NASA’s Scientific Visualization Studio, using star data from Hipparcos, Tycho and Gaia DR2 (Gaia team/ESA). The [4K celestial map](https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/starmap_2020_4k.exr) is centred on right ascension 0h, increasing to the left.

The build takes the median green-channel intensity of each 4 × 4 cell to suppress individual stars, then compresses the range into a 1024 × 512 grayscale texture. The shader adds tint and a fine, fixed grain to the diffuse light. Rebuild from the downloaded map with `bun tools/build-milky-way.ts /path/to/starmap_2020_4k.exr` with FFmpeg and cwebp on the path.
