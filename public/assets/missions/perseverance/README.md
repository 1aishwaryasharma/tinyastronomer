# Perseverance: flight, drive, ground, models, stills and recordings

Everything the Perseverance page draws or plays, where it came from, and what
was done to it. Nothing here is kept in the repository in its original form:
each builder reads NASA's or the USGS's file from outside it.

| File | Size | Built by |
| --- | --- | --- |
| `trajectory.json` | 62 KB | `tools/build-perseverance-trajectory.ts` |
| `terrain.bin` | 124 KB | `tools/build-perseverance-terrain.ts` |
| `jezero.jpg` | 231 KB, 1792 x 1278 | the same |
| `jezero-1024.jpg` | 95 KB, 1024 x 730 | the same |
| `perseverance.glb` | 1,054 KB | `tools/build-perseverance-model.py` |
| `ingenuity.glb` | 202 KB | the same |
| `og-cover.png`, `poster.webp`, `poster-800.webp` | 1200 x 630, 1600 x 1000, 800 x 500 | the same |
| `audio/*.mp3` | 450 KB in five clips | `tools/build-mission-audio.ts` |

The page fetches `trajectory.json`, `terrain.bin` and the rover model when it
opens. The picture of the ground, the helicopter and each recording are
fetched as their chapters come near; phones get `jezero-1024.jpg`.

## The flight (`trajectory.json`, first half)

    bun tools/build-perseverance-trajectory.ts

JPL Horizons, target `-168` (Mars 2020), geometric states in the
ecliptic-of-J2000 frame, times in UTC. Days count from 2020-07-30 00:00 UTC,
the day of launch. Lift-off was at 11:50 UTC; Horizons' trajectory begins at
12:53, an hour later.

| Key | What | Sampling |
| --- | --- | --- |
| `cruise` | Heliocentric position (AU) and speed (km/s), launch to arrival | 13:00 UTC on launch day, then daily, then the moment of entry |
| `pathKm` | Length of that path | Summed from hourly steps |
| `arrival.path` | The last day, relative to Mars's centre (km), with speed | Every 10 minutes, every minute for the last hour, every 10 seconds for the last five minutes |
| `arrival.entry` | Where it met the top of the atmosphere | |
| `checks`, `planetChecks` | Horizons values the tests hold the page's arithmetic to | |

What it gives, against the published record:

| | This file | Published |
| --- | --- | --- |
| Distance flown | 470.8 million km | 471 million km (293 million miles), landing press kit |
| Days in flight | 203 | 203, landing press kit |
| Height at entry, 20:36:50 UTC | 130.3 km above the landing site (3,522.2 km from Mars's centre) | not given in the press kit |
| Speed at entry | 5.555 km/s past Mars's centre (20,000 km/h); 5.33 km/s over the turning ground (19,200 km/h) | "about 19,500 kph" (press kit, before landing); "20,100 kph" (JPL, 22 February 2021) |
| Light time on landing day | 11 min 22 s | "about 11 minutes, 22 seconds", press kit |

NASA's two entry speeds differ, and Horizons sits between them. The page
says "more than 19,000 kilometres an hour", which all three support, and
gives all three in its accuracy note.

**Where Horizons stops being the flight.** After entry, Horizons' trajectory
is not the real descent. It carries on with no parachute, reaches the ground
at 20:42:00 UTC, nearly two minutes before the real touchdown (NASA's press
kit expected word of it on Earth "at around 3:55 p.m. EST", 20:55 UTC,
which is about 20:44 at Mars), and does so at
about 77.66 E, 18.57 N: about 14 km from where the rover really landed (77.4509 E,
18.4446 N on NASA's map). So `arrival.path` ends at entry, and the page draws
the seven minutes after it as a plain curve from the entry point to the real
landing site. That curve is drawn, not measured, and the page says so. The
figures the page quotes for the parachute and the sky crane are NASA's
published ones, not readings from this file: a parachute 21.5 m across,
"the largest ever sent to Mars", opened at about 11 km; and a descent
stage that had slowed to 2.7 km/h (0.75 m/s) by about 20 m up, where it
began lowering the rover on cords. It was still sinking, not hovering, so
the page says it "slowed almost to a stop". The page gives no
touchdown time: it counts NASA's "seven minutes" from the entry time.

The page turns Mars with the IAU pole and prime meridian (`MARS` in
`public/missions/perseverance-mission.js`). The same arithmetic, run on
Horizons' own end point, gives the longitude and latitude Horizons reports
for it, which is how the 14 km was found. Planets in the wide views use
JPL's approximate orbital elements (`public/mission-orbits.js`), checked
against `planetChecks`; the Earth to Mars distance from them is within 0.02%
of Horizons on every date in `checks`.

## The drive and the flights (`trajectory.json`, second half)

The map layers behind NASA's "Where is Perseverance?"
(<https://science.nasa.gov/mission/mars-2020-perseverance/location-map/>),
fetched on 30 November 2026, when they ran to sol 2022 (28 October 2026):

| Layer | Bytes | SHA-256 |
| --- | --- | --- |
| <https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_traverse.json> | 1,723,218 | `6ddd0ece913d75b45d105946082f95ed84e68f4718b68d32a4421dc30877e7e6` |
| <https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json> | 603,126 | `bd143ee69241229926abd373e6305b8bbb326d6b5a7b4a8d6935262696f93dc4` |
| <https://mars.nasa.gov/mmgis-maps/M20/Layers/json/m20_heli_flight_path.json> | 2,303,889 | `f0b19df6290a4d26c6618188d8986774b01c509e3d98841e410e8168f868240a` |
| <https://mars.nasa.gov/mmgis-maps/M20/Layers/json/m20_heli_waypoints.json> | 65,499 | `457b536b6851259d2dfd1ee75c076ca95f4ad7f5f1cbd49c880564c3cf5d787b` |

Credit NASA/JPL-Caltech. The same hashes are written into the file under
`snapshot.layers`, so a rebuild that picks up a newer map shows as a change.

- `frame`: the layers give longitude and latitude on a sphere of 3,396.19 km.
  The page works in metres east and north of 77.35 E, 18.46 N.
- `drive`: one row per driving sol, `[sol, day it began, x0, y0, x1, y1, …]`.
  Corners within 2.5 m of the straight line between their neighbours are
  dropped: 36,661 points become 2,307. The drawn path is 44.86 km long.
  Five drives on the map start 40 to 300 metres from where the one before
  ended (sols 351, 352, 359, 381 and 1897); the page joins them with a
  straight line.
- `odometer`: `[sol, km driven, metres above the landing site]` at the end of
  each drive, from the waypoints' own running total and height. Waypoints
  with no total or no height are left out. It ends at 45.246 km on sol 2022.
  NASA's 11 October 2026 (sol 2006) figure of 45.22 km, after a 91.31 m
  drive, is the map's own row for sol 2006: 45.217 km, after 91.313 m.
- `flights`: Ingenuity's 72 flights, `[number, sol, day, seconds in the air,
  highest point in metres, x0, y0, …]`, thinned the same way and put in
  order (the layer lists flight 13 before flight 12, with their clock times
  swapped). Clock times are UTC, so the last flight, which NASA dates 18
  January 2024 by California's clock, is at 00:57 on the 19th here. The page
  gives NASA's dates.
- `landing`: the map's first waypoint: where the rover first stood.

Two calls where sources differ:

- **How far Ingenuity flew.** The map's flight lines add up to 18.14 km.
  NASA's mission page says 17.0 km (10.5 miles). The page gives NASA's 17
  as NASA's, with the map's 18 beside it, and "129 minutes", which both
  NASA's 128.8 and the map's 128.9 round to. Its accuracy note has all four.
- **Which sol a drive was on.** The page works out the sol from the clock
  with the Mars Sol Date formula (Allison and McEwen 2000, as NASA's Mars24
  uses it) and the landing site's longitude. That puts 548 of the map's 559
  drives on the sol the map gives; the other eleven carry a start time from
  an earlier sol. The page places every drive by the map's sol number, and
  uses the formula only for dates on the clock and for today's sol.

Every place the page marks is where the map has the rover on a sol NASA
names. The page lists them in its accuracy note.

| Label | Sol | Map position | What NASA says of that sol |
| --- | --- | --- | --- |
| Landing site | 0 to 13 | 77.45089 E, 18.44463 N | The map's first waypoint; the first drive, on sol 14, leaves from it |
| Crater floor · the old lake bed | 190 | 77.44437 E, 18.43074 N | The second sampling site, pictured on "the 190th sol" in "the 'Crater Floor Fractured Rough' geologic unit" (rover components page) |
| The delta | 509 | 77.40592 E, 18.45865 N | Wildcat Ridge core "Sol Sealed: 509", campaign "Delta Front" (sample catalogue) |
| Sample depot | 660 | 77.40806 E, 18.45267 N | First tube dropped "Dec. 21, 2022" at "Three Forks"; depot "completed Jan. 28, 2023" (JPL). Between those days every waypoint is within 110 m of this one |
| Old river channel, Cheyava Falls | 1215 | 77.30519 E, 18.49748 N | Cheyava Falls core "Sol Sealed: 1215"; the rock is beside "Neretva Vallis, an ancient river valley" (NASA). The USGS Gazetteer centres Neretva Vallis at 18.55 N, 77.20 E, 17 km long |
| Crater rim, highest point | 1354 | 77.26853 E, 18.45753 N | First view over the rim on "Dec. 10, 2024, the 1,354th Martian day" (JPL) |

On the globe, "Jezero Crater" is at the landing site's longitude and
latitude, which lie inside the Gazetteer's Jezero (18.01 to 18.81 N, 77.27 to
78.11 E). The globe is the Grand Tour's Mars (`assets/planet-models/mars.glb`),
a cube blown up into a ball with its picture laid out as six faces, so where
its longitudes fall was measured on 30 November 2026: five volcanoes (Olympus,
Elysium, Arsia, Pavonis and Ascraeus Mons) were found on the picture and
compared with the Gazetteer, and put longitude 0 on the model's -X, 180.4
degrees from +X, give or take two. The dark and bright regions the Gazetteer
lists fit that way round and no other. The page had turned the model 135
degrees, which put the dot over 123 E, about 2,500 km east of Jezero; it now
turns it 180 (`LON_ZERO`), which puts the dot over the picture's 77.9 E, on
the edge between dark Syrtis Major and bright Isidis. The test repeats the
measurement from the model file. The Gazetteer gives Jezero's diameter as 47.52 km; NASA says 45 km.
The page gives 45 as NASA's measure and both in its accuracy note.

## The ground (`terrain.bin`, `jezero.jpg`)

    bun tools/build-perseverance-terrain.ts DIR

Two maps the U.S. Geological Survey made for the landing itself, from Context
Camera (CTX) images taken by NASA's Mars Reconnaissance Orbiter:

- Heights: [Mars 2020 Terrain Relative Navigation CTX DTM Mosaic](https://astrogeology.usgs.gov/search/map/mars_2020_terrain_relative_navigation_ctx_dtm_mosaic),
  20 m a pixel, <https://doi.org/10.5066/P906QQT8>. File
  `JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif`
  from `https://planetarymaps.usgs.gov/mosaic/mars2020_trn/CTX/` (9,662,387
  bytes, SHA-256
  `16a1aa66c3f48c1bca252795827db7b417876217aff0f5e1aff18027fab2327b`).
- Picture: [Mars 2020 Terrain Relative Navigation Context Camera Orthorectified Image Mosaic](https://astrogeology.usgs.gov/search/map/mars_2020_terrain_relative_navigation_context_camera_orthorectified_image_mosaic),
  6 m a pixel, <https://doi.org/10.5066/P9GV1ND3>. File
  `JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0.tif` from the same folder
  (36,269,402 bytes, SHA-256
  `842b457afee7c2672022b66e3f60be836c6d52e99474015bfd9ced60099b8615`).
- Credit: USGS Astrogeology Science Center; images NASA/JPL-Caltech/MSSS.
  Both pages give "Access constraints: none" and "Use constraints: please
  cite authors". The page links the USGS record in its sources.

What was done:

- **Cut** to one window, 77.185 to 77.525 E and 18.365 to 18.595 N: 19.1 km
  east to west and 13.6 km north to south, from west of the rim the rover
  climbed to east of where it landed.
- **Heights shrunk** to a grid of 304 by 208 cells, each the average of the
  20 m pixels in it (about 63 m by 66 m), and stored as 16-bit half-metres.
  The window had no gaps to fill.
- **Picture shrunk** the same way to 1792 and 1024 pixels wide and saved as
  JPEG.
- **On the page** the ground is drawn twice as tall as it is
  (`TERRAIN.exaggeration`), so that a 780 m climb over 19 km reads as a
  climb. The page says so. The picture is black-and-white because the camera
  was; the page tints it rust. Its light and shadow are the Sun's on the day
  each image was taken, not the page's lighting. The slab's faded edge is a
  cut-out, not a cliff.

The drive is laid on these heights, not on the heights in NASA's traverse
file, so that the path sits on the ground as drawn. The climb chart uses the
waypoints' own heights.

## The rover (`perseverance.glb`)

    /opt/homebrew/bin/blender --background \
      --python tools/build-perseverance-model.py -- /path/to/25042_Perseverance.glb \
      --ingenuity /path/to/25043_Ingenuity_v3.glb

- Source: [Mars Perseverance Rover, 3D Model](https://science.nasa.gov/resource/mars-perseverance-rover-3d-model/),
  NASA Science. Direct file:
  `https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/25042_Perseverance.glb`
  (11,687,880 bytes, SHA-256
  `484f00aa5d3739b127b6d413e77149a2d74ae87b76ae57463c4b91965ffb4990`).
- Credit: NASA/JPL-Caltech, made by NASA Visualization Technology
  Applications and Development (VTAD).

NASA's file is the rover at true size with its arm raised: 199,307 triangles
in 65 named meshes. What was changed:

- **Grouped into 11 named parts** by NASA's own mesh names. No vertex was
  moved, and the model was not rescaled or turned: it stands on its wheels,
  +Y up, with the arm reaching toward +Z.
- **Thinned** with Blender's collapse decimation, mesh by mesh, to 55,629
  triangles. The wheels (68,016 triangles in NASA's file) and the suspension
  took most of it.
- **Dropped:** three invisible helper meshes NASA's rig pivots on.
- **Materials:** NASA's metals are full mirrors, tuned for a reflection map.
  Metalness is capped at 0.6 and roughness floored at 0.42 so that they read
  without one. Normal and roughness maps are dropped; colour maps are kept at
  512 pixels as WebP. Texture coordinates are zeroed on faces whose material
  has no texture.
- **Packed** with `gltf-transform meshopt --level medium`, as the planet
  models are.

| Part | NASA's meshes | Triangles |
| --- | --- | --- |
| `Mast` | `head`, `NavCams`, `Mastcam_Z_cams`, `top`, `bottom` and its parts, `base`, `probe.001` | 6,953 |
| `SuperCam` | `lens` | 524 |
| `Microphone` | `microphones`, `microphones.001` | 44 |
| `Arm` | `arm` to `arm.004`, `arm_cable_etc` | 3,687 |
| `Turret` | `turret_obj` and its parts, `PIXL`, `WATSON`, `corring_drill`, covers | 7,946 |
| `SampleLab` | `lab`, `part_01`, `arm_01`, `arm_02`, `calibration_target` | 4,636 |
| `Power` | `rtg` | 3,433 |
| `Wheels` | `Wheels_objs`, `suspension` | 14,415 |
| `Antennas` | `antenna_hg`, `antenna_uhf`, `antenna_lg` | 2,601 |
| `Radar` | `RIMFAX` | 114 |
| `Body` | everything else | 11,276 |

Fidelity, from NASA's mesh against NASA's published figures:

| | Model | Published |
| --- | --- | --- |
| Width across the wheels | 2.70 m | 2.7 m |
| Height to the top of the mast | 2.23 m | 2.2 m |
| Wheel diameter | 0.53 m | 52.5 cm |

At 1,054 KB this is the heaviest spacecraft file on the site: it is a rover
with wheels, an arm and a deck full of equipment, and it went soft below
about 55,000 triangles. Not identified, and so left in `Body`: the oxygen
experiment (it is inside), the weather sensors, and the cameras under the
deck. The page points at none of them.

Which parts the page offers. Each button's marker (`Hotspot_<key>` in the
file) was checked on 30 November 2026 to sit inside the mesh NASA's own
file names for that part: `head` (with `Mastcam_Z_cams` and `NavCams`),
`lens`, `microphones.001`, `arm.002`, `turret_obj` (with `corring_drill`,
`PIXL` and `WATSON`), `rtg`, `Wheels_objs`, `antenna_hg`, `RIMFAX` and
`Body`. NASA's captions agree with where those meshes are: SuperCam's lens
"in the large circular opening" of the mast head, Mastcam-Z "in the gray
boxes beneath", the generator at the "aft end", the radar antenna "on the
lower rear". `SampleLab` is in the model but has no button: NASA's mesh is
named only `lab`, the builder grouped a calibration target and two small
unnamed arms with it, and nothing NASA publishes says it is the sample
store. The page says where the tubes are (the rover's belly) in words, on
the Body card, without pointing. On the
page the rover's metal reflects a painted sky, butterscotch over dark ground,
which is not a picture of any real place, and its metalness is lowered
again (to 0.45 at most) so that polished aluminium does not glint brighter
than everything else.

## The helicopter (`ingenuity.glb`)

- Source: [Mars Ingenuity Helicopter, 3D Model](https://science.nasa.gov/resource/mars-ingenuity-helicopter-3d-model/),
  NASA Science. Direct file:
  `https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/25043_Ingenuity_v3.glb`
  (1,809,044 bytes, SHA-256
  `d9ebff90d0475d0be0f9dc241e69bb1700d86c702a1f289578c35f4fefc9f19f`).
- Credit: NASA/JPL-Caltech (VTAD).

All 9,060 triangles are kept, in NASA's eleven meshes. Each mesh is baked
where it stands so that the two rotors, `rotors_01` and `rotors_02`, turn
about the mast. Materials and textures are treated as the rover's are. Rotor
span in the model: 1.18 m (published: 1.2 m). On the page the rotors turn a
few times a second, far slower than the real 2,400 or so turns a minute, and the
page says so; the helicopter rises 3 m, the height of its first flight.

## Stills

`og-cover.png`, `poster.webp` and `poster-800.webp` are Cycles renders of the
two models standing on a plain disc of dust-coloured ground over a drawn
star field (320 samples, denoised, AgX, no dither: dither is noise, and half
of each frame is smooth ground, which would double the size of the PNG). The
ground is a colour, not a place, and the helicopter stands a few steps ahead
of the rover, not at any real distance from it. Star field seed: 2021.

## Recordings (`audio/`)

    bun tools/build-mission-audio.ts perseverance

Every clip was recorded on Mars by one of the rover's two microphones, and is
cut from NASA's own file, read straight from NASA's server. Nothing is
changed but length, level and encoding (mono MP3). Where NASA had already
filtered a recording, the page says so in the clip's own words.

| File | NASA resource | File used (bytes, SHA-256) | Seconds | Credit |
| --- | --- | --- | --- | --- |
| `mars-wind.mp3` | [NASA's Perseverance Rover Microphone Captures Sounds from Mars](https://science.nasa.gov/resource/nasas-perseverance-rover-microphone-captures-sounds-from-mars/), 20 February 2021 | `45704_1st_Sounds_from_Mars_filters_out_rover_self-noise.wav` (3,474,680; `91fa1e9312217bf6da367ea280a8cf9f5e59cfd1be74f3bdab8784fbf51a11fc`) | 3.5 to 15 | NASA/JPL-Caltech |
| `laser-zaps.mp3` | [First Acoustic Recording of Laser Shots on Mars](https://science.nasa.gov/resource/first-acoustic-recording-of-laser-shots-on-mars/), 2 March 2021 | `45831_SCAM_MIC_SOL012_RUN001.mp3` (361,078; `9666bd9702c1e503c5dccbeb16c2c8b2049bbadda0ea2b79b33f67dbed7ce175`) | 0 to 9.6 | NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaero |
| `wheels.mp3` | [Sounds of Perseverance Mars Rover Driving, Sol 16 (90-second highlights)](https://science.nasa.gov/resource/sounds-of-perseverance-mars-rover-driving-sol-16-90-second-highlights/), 7 March 2021 | `45857_FILTERED_HIGHLIGHTS_-_Sol16RoverDriveHighlights.mp3` (2,725,522; `fb95abc9f886f73432af301ea2af2352a35cc5b0122f55d96a5452247c9fb258`) | 33.5 to 46.5 | NASA/JPL-Caltech |
| `helicopter.mp3` | [Listen to NASA's Ingenuity Mars Helicopter in Flight](https://science.nasa.gov/resource/listen-to-nasas-ingenuity-mars-helicopter-in-flight/), 30 April 2021 | `46085_20210507_HelicopterFliesOnMars-640.mp4` (37,416,078; `3caf8a5fe34f9764cce1ceebe5d8e38e1e6e3a3bd5c36312da44930b697b8e94`) | 40 to 53 | NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaéro |
| `dust-devil.mp3` | [NASA's Perseverance Records a Martian Dust Devil](https://science.nasa.gov/resource/nasas-perseverance-records-a-martian-dust-devil/), 27 September 2021 | `47821_PIA25657.wav` (5,191,640; `0ab0f15fd0d60e00e14068c9d64b77111c5687055e9cdc86af177703834109f8`) | 7.4 to 17.6 | NASA/JPL-Caltech/LANL/CNES/CNRS/INTA-CSIC/Space Science Institute/ISAE-Supaero |

The files are under
`https://assets.science.nasa.gov/content/dam/science/psd/mars/downloadable_items/4/`,
in folders `5/` (wind, laser, driving), `6/` (helicopter) and `7/` (dust
devil); each NASA resource page above links its file there.
Cut times were chosen from each file's loudness second by second: the
loudest stretch of the wind recording, the loudest stretch of the drive, the steadiest
stretch of the helicopter's hum, and the whole of the dust devil's pass.
They were not checked by ear.

Checked by computer on 30 November 2026: each source was downloaded from the
link on its NASA page, its size and SHA-256 matched the table above, and
each shipped clip was compared, sample by sample, with the stated stretch of
the decoded source (the correlation is 1 for identical sound).

| Clip | Seconds of the source | Match | What else was measured |
| --- | --- | --- | --- |
| `mars-wind.mp3` | 3.5 to 15 | 1.0000 | The source is 18.0 s long; this is its loudest stretch |
| `laser-zaps.mp3` | 0 to 9.6 | 0.9875 | The source has thirty shots, the last at 9.71 s, so the clip plays twenty-nine. Its caption says so. A cut to 10 s would take all thirty |
| `wheels.mp3` | 33.5 to 46.5 | 0.9999 | |
| `helicopter.mp3` | 40 to 53 | 1.0000 | 97% of the clip's energy is between 80 and 90 hertz, peaking at 84: the hum NASA describes |
| `dust-devil.mp3` | 7.4 to 17.6 | 0.9999 | The source is silent before 7 s; the loud pass is from 8 to 15 s |

Each caption says only what NASA says of the whole recording, apart from
the laser's count of shots and the helicopter's hum, which were measured.

What NASA says it did to them, which the page passes on: in the wind
recording "rover noise has been reduced", and NASA says only that "you can
hear a little wind" in it; the driving highlights are "processed
and edited to filter out some of the noise"; and for the helicopter,
scientists isolated the 84 hertz hum of the blades, cut the frequencies below
80 and above 90 hertz, and turned the rest up. NASA's pages for the laser
and dust devil recordings mention no processing.

- Rights: NASA's media guidelines
  (<https://www.nasa.gov/nasa-brand-center/images-and-media/>) say NASA
  audio is generally not subject to copyright in the United States and may be
  used for educational or informational purposes, with NASA acknowledged as
  the source. The mast microphone belongs to SuperCam, an instrument built
  with French and Spanish partners, and NASA's credit lines for those clips
  name them; the page repeats each credit beside its buttons and in its
  sources, where each resource is linked and marked "shortened here". No
  person is named.
- Left out: the sound of the oxygen experiment's compressor, which would
  have needed a part of the rover the model does not show; and NASA's
  produced videos that mix several recordings with music or a voice.

The five files total about 450 KB. None is fetched until it plays. The page
makes no sound of its own: there is no background track.

## What the page says that is not in these files

Checked on 30 November 2026 against the pages below. Where NASA's own pages
differ, the choice is recorded here.

| The page says | NASA says | Where |
| --- | --- | --- |
| 30 samples in 38 sample tubes: 29 of rock and soil, one of air. The rover came with 43 tubes | "Samples Collected 30 of 38", "Witness Tubes 3 of 5"; 43 tubes, 38 for samples and five witness tubes. Sample 1 is atmospheric. Page last updated 20 June 2026; the 12 October 2026 post below still says "29 rock and regolith samples" | <https://science.nasa.gov/mission/mars-2020-perseverance/mars-rock-samples/> |
| Ten tubes in the depot: nine samples and one witness tube | Nine samples are listed as "Sample Depot", and the third witness tube "was placed in the rover's backup sample depot" | the same |
| 11 October 2026: 45.22 km, past Opportunity's 45.16 km, farther than any vehicle on another world | "28.10 miles (45.22 kilometers)" on sol 2006, past "28.06 miles (45.16 km)"; "farther than any vehicle ever has on the surface of another world" | <https://science.nasa.gov/blogs/perseverance-mars-rover/2026/10/12/nasas-perseverance-sets-off-world-record-for-total-distance-driven/> |
| A radio fault on 30 October 2026 paused the rover's science; on 19 November it was stable and in touch | The primary UHF radio stopped answering on 30 October and the backup sent at half power; "science activities are temporarily paused", "the rover is stable and communicating with the team" | <https://science.nasa.gov/blogs/mars/2026/11/19/nasas-perseverance-odyssey-teams-investigate-technical-issues/> |
| Cheyava Falls holds a possible sign of ancient life, a "potential biosignature", published in 2025 and still needing study | "contains potential biosignatures"; abiotic explanations "less likely" but "we cannot rule them out". In July 2024: a "possible indicator of ancient life", and "the most puzzling, complex, and potentially important rock yet investigated by Perseverance" | <https://www.nasa.gov/news-release/nasa-says-mars-rover-discovered-potential-biosignature-last-year/>, <https://www.jpl.nasa.gov/news/nasas-perseverance-rover-scientists-find-intriguing-mars-rock/> |
| The climb: 500 m in three and a half months, to the top on 10 December 2024 | "about 3½ months", "1,640 vertical feet (500 vertical meters)"; first view over the rim on 10 December 2024, sol 1354. The map gives 512 m from sol 1250 to sol 1354 | <https://www.jpl.nasa.gov/news/nasas-perseverance-rover-reaches-top-of-jezero-crater-rim/> |
| Mars Sample Return is a plan that was proposed; NASA's page names no mission and no date | "was a proposed multi-mission campaign by NASA and ESA" (page last updated 17 September 2026) | <https://science.nasa.gov/mission/mars-sample-return/> |
| Wheels roll over stones up to 40 cm | The components page gives both "as large as the rover's wheel (20.7 inches, or 52.5 centimeters)" and "knee-high rocks up to 15.75 inches (40 centimeters)". The page uses the smaller | <https://science.nasa.gov/mission/mars-2020-perseverance/rover-components/> |
| Ingenuity's rotors: roughly 2,400 turns a minute, 2,537 on flight four | "roughly 2,400 rpm" in the helicopter's press kit; "2,537 rpm" in flight, on the helicopter recording's page. The page gives both | <https://www.jpl.nasa.gov/news/press_kits/mars_2020/download/ingenuity_landing_press_kit.pdf>, <https://science.nasa.gov/resource/listen-to-nasas-ingenuity-mars-helicopter-in-flight/> |
| Landing: more than 19,000 km/h, parachute, sky crane, 11 min 22 s | see "The flight" above | <https://www.jpl.nasa.gov/news/press_kits/mars_2020/download/mars_2020_landing_press_kit.pdf>, <https://www.jpl.nasa.gov/news/nasas-mars-perseverance-rover-provides-front-row-seat-to-landing-first-audio-recording-of-red-planet/> |

The press kit also says, in one place, that the descent stage "slows down
until it's hovering over the surface". Its own timeline gives 2.7 km/h at
20 m, and that is the one the page follows.

The Earth to Mars distance on the "Right now" card and clock is shown in
whole millions of kilometres, because the approximate orbits it comes from
are good to a few tens of thousands of kilometres, not better. On 30 November
2026 at 00:00 UTC Horizons gives 177,465,478 km and a light time of 592.0 s;
the page works out 177,449,000 km and 591.9 s. On the way to Mars the clock
gives the spacecraft's distance from Earth to one decimal of a million
kilometres: on eight dates checked it was within 5,000 km of Horizons.

The sol the page shows for today is worked out, not read from NASA. It agrees
with NASA's own count where NASA gives one: 11 October 2026 was sol 2006.

More of what the page says, and where it was read on 30 November 2026:

| The page says | Source |
| --- | --- |
| Earth laps Mars about once every 26 months | landing press kit: "Earth laps Mars about once every 26 months. Launch opportunities to Mars occur at the same frequency" |
| A signal takes between 3 and 22 minutes | Horizons, Mars from Earth's centre, daily 2020 to 2040: 189.8 s (12 September 2035) to 1,334.9 s (20 August 2034) |
| Earth and Mars never more than 205 million km apart on the way | Horizons, daily from launch to landing: at most 204,732,142 km |
| A sol is about 24 hours 40 minutes | Ingenuity press kit: "24 hours, 39 minutes, 35 seconds" |
| The dash to the delta: about 5 km in 31 sols, March and April 2022 | JPL, 19 April 2022: "31-Martian-day (or sol) dash across about 3 miles (5 kilometers)", arriving "April 13". The map has 4.75 km over those 31 sols |
| The climb began in August 2024 | JPL, 14 August 2024: "scheduled to start the week of Aug. 19" |
| NGSS 4-ESS1-1, MS-ESS1-3, MS-ESS2-2 | each standard's page at nextgenscience.org. MS-LS4-1 (the fossil record) was listed before and is removed: the rover has found no fossils |
| The size of a small SUV | Ingenuity press kit: "The size of a small SUV" |

The cruise swept 143 degrees round the Sun, so the page no longer calls it
"halfway round". Read through a fetch tool, not downloaded directly, because
jpl.nasa.gov refuses plain downloads: the JPL news releases cited here (the
rim, the depot, the first tube, the delta, the driving sounds, the first
audio, the first flight, the Cheyava Falls rock and the start of the climb).
The press kits, every science.nasa.gov and nasa.gov page, the map layers,
the models, the audio files, Horizons, the Gazetteer and the standards were
downloaded and read directly.
