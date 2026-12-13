# Earth textures

The surface and city-light maps are credited in the project README.

## Cloud cover

The two linear coverage masks come from NASA Earth Observatory's
[Blue Marble composite](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/).
The cloud shell and its sunward shadow sample the same map. The shell's
altitude, motion and extra variation at close range are illustrative.
The composite does not show the weather on a specific date.

To rebuild the masks from the project root, download
[`cloud_combined_2048.jpg`](https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/cloud_combined_2048.jpg)
(SHA-256 `daddaad84d7a33bbbc86cdda3f591099f57cee8607b7bcf3b67eb7e4f7a1c793`)
and run the following commands.

```sh
cwebp -quiet -q 36 -m 6 cloud_combined_2048.jpg -o public/assets/earth/cloud-cover-2k.webp
cwebp -quiet -q 32 -m 6 -resize 1024 512 cloud_combined_2048.jpg -o public/assets/earth/cloud-cover-1k.webp
```

The original `clouds-1k.png` from the MIT-licensed
[three.js r185 examples](https://raw.githubusercontent.com/mrdoob/three.js/r185/examples/textures/planets/earth_clouds_1024.png)
is retained for reference.

## Surface and preview

lights-2k.webp is a lossless WebP encoding of the previously bundled lights-2k.png.
Decoded RGBA pixels were verified identical; the file is 306,308 bytes instead
of 410,160 bytes. The original imagery credit remains in the project README.

home-preview.webp is a capture of the site's Earth renderer at 922 × 912,
encoded as WebP quality 89. The home deck displays it before a study opens.
The same NASA/three.js imagery credits apply.

day-2k.webp is a 2048 × 1024 downsample of day-4k.jpg using Lanczos resampling
and WebP quality 90. The small globes in Seasons, Scale Walk, and Grand Tour
use it. Light Study, Apollo and the selected Earth in Grand Tour use the 4K
day map on larger screens.

## Served derivatives (tools/build-texture-variants.py)

The script builds the following WebP derivatives from the bundled sources.

- Laptop tier uses normal-2k.webp (q90), specular-2k.webp (q85) and cloud-cover-2k.webp
  with day-4k.jpg and the lossless lights-2k.webp unchanged.
- Phone tier (coarse pointer or ≤ 820 px wide): day-2k.webp, normal-1k.webp,
  specular-1k.webp, lights-1k.webp (q90), cloud-cover-1k.webp.
- home-preview-320/480/720.webp are srcset sizes of home-preview.webp.

Sizes and the on-screen check are in docs/texture-variants.md.
