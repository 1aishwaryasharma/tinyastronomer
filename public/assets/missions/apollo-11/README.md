# Apollo 11 flight path, ground, model, stills and recordings

Everything the Apollo 11 page draws. Unlike the other mission pages, the
flight path here is **rebuilt**, not downloaded: the reasons and the checks
are in the first section.

## Flight path (`trajectory.json`)

Built by `tools/build-apollo-11-trajectory.ts`:

    bun tools/build-apollo-11-trajectory.ts

### What exists, and what does not

JPL Horizons has no trajectory for the Apollo 11 spacecraft. It lists one
Apollo 11 object, `-399110`, the spent S-IVB third stage, as a reconstruction
that begins on 17 July 1969 at 16:40, a day after launch and long after the
spacecraft had left the stage behind. That is not the path the astronauts
flew, and the page does not use it.

So the path is rebuilt from the record NASA published after the flight:

- **Apollo 11 Mission Report**, MSC-00171, NASA Manned Spacecraft Center,
  1969, as republished by the NASA Technical Reports Server:
  <https://ntrs.nasa.gov/citations/19710015566> (PDF, 12,485,794 bytes,
  SHA-256 `8b7192503c5b74dc1bc9686b6bd84560f6bbbf14fa851449ddd8ddaad6137d5d`).
  Table 7-II gives, for each engine firing, the time, the latitude,
  longitude and altitude of the spacecraft, and its speed, flight-path angle
  and heading, "based on the best-estimate trajectory generated after the
  flight from Manned Space Flight Network tracking". Table 7-VII gives the
  same at entry interface. The table was read from the page image, not from
  the PDF's text layer, which garbles several rows.
- **Apollo by the Numbers**, NASA SP-2000-4029:
  <https://www.nasa.gov/wp-content/uploads/2023/04/sp-4029.pdf> (36,037,981
  bytes, SHA-256
  `2b8051684d39e0e8dfd914320908e3d67b3729b68ffc17d5ee96449fdeeb18af`), for
  the six points of the climb to orbit, Earth orbit insertion, the landing
  place and time, the events on the surface and the splashdown.
- **JPL Horizons** for where the Moon (`301`) and the Sun (`10`) were from
  Earth's centre, and for how the Earth and the Moon were turned: Horizons
  will give a body's centre as seen from a named latitude and longitude on
  its surface, which fixes the body's axes in space. The Moon's frame is
  Horizons' `MEAN_ME`, the frame the landing coordinates are in.

`tools/horizons.ts` needed one addition for 1969. Before 1972 UTC had no leap
seconds; it ran at a slightly different rate from atomic time. From
1 February 1968 to the end of 1971, TAI − UTC = 4.2131700 s + (MJD − 39126) ×
0.002592 s (US Naval Observatory,
<https://maia.usno.navy.mil/ser7/tai-utc.dat>): 7.56 s in July 1969. Dates
from 1972 on are handled exactly as before.

### How it is rebuilt

Between two firings the spacecraft was coasting. A coast is fixed completely
by where it starts, where it ends and how long it takes, so each one is the
path that leaves one published position at its published time and reaches
the next at its published time under the gravity of the Earth (with its
equatorial bulge), the Moon and the Sun. The published speeds and headings
are **not** used to make the path. They are what it is checked against:

| Published row | Published speed, climb, heading | Rebuilt |
| --- | --- | --- |
| Translunar injection, leaving | 10.8344 km/s, 7.37°, 60.07° | 10.8349, 7.36°, 60.08° |
| Evasive manoeuvre, arriving (1 h 50 min later) | 4.4745, 64.30°, 113.73° | 4.4748, 64.30°, 113.73° |
| Evasive manoeuvre, leaving | 4.4693, 64.25°, 113.74° | 4.4700, 64.24°, 113.73° |
| Midcourse correction, arriving (22 h later) | 1.5316, 77.05°, 120.88° | 1.5316, 77.05°, 120.88° |
| Midcourse correction, leaving | 1.5270, 76.88°, 120.87° | 1.5271, 76.89°, 120.83° |
| Lunar orbit insertion, arriving (49 h later), from the Moon | 2.5146, -9.99° | 2.5159, -10.01° |
| Transearth injection, leaving, from the Moon | 2.6179, 5.13° | 2.6190, 5.13° |
| Homeward midcourse, arriving (15 h later) | 1.2421, -80.34°, 129.30° | 1.2420, -80.32°, 129.38° |
| Homeward midcourse, leaving | 1.2418, -80.41°, 129.30° | 1.2418, -80.41°, 129.28° |
| Entry interface, arriving (44.5 h later) | 11.0321, -6.48°, 50.18° | 11.0321, -6.49°, 50.18° |

All of these are in `nodes` in the file, and `missions-apollo-11.test.ts`
holds each pair together.

One check uses a source the path was not built from. NASA's public affairs
commentary, as transcribed in the Apollo 11 PAO mission commentary
(<https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11transcript_pao.html>),
gave the spacecraft's state at 61:39:55: 186,437 nautical miles from Earth,
33,822 from the Moon, 2,990 ft/s relative to Earth. The rebuilt path is then
186,433 and 33,822 nautical miles above the two surfaces at 2,991 ft/s. At
57:44 the commentary gave 3,121 ft/s; the rebuilt path has 3,121.

### Calls made, and what does not fit

- **Three published rows are passed, not used.** The coast from translunar
  injection runs straight to the evasive manoeuvre at 4:40. The rows between,
  command module/S-IVB separation (3:17:04.6) and docking (3:24:03.1), give
  speeds the rebuilt path matches to 0.4 m/s, but places 68.9 km and 75.3 km
  from it. On the way home the coast runs straight to entry interface; the
  command module/service module separation row (194:49:12.7) is matched in
  speed to 0.1 m/s and missed in place by 30.2 km. With the long coasts on
  either side agreeing to a metre a second, those three places are taken to
  be the less exact, and the path goes by the rows that fit.
- **One row is a misprint.** Spacecraft/S-IVB separation (4:16:59.1) is
  printed at 3,506.5 miles altitude, lower than the row an hour before it.
  It is left out.
- **Round the Moon, the record's headings are not from the Moon's north.**
  They run from -53° to -108° for an orbit that never strays more than 1.3°
  from the Moon's equator, so they are in some other frame. The lunar coasts
  are compared in speed and climb only. The Moon's gravity is taken as a
  plain round body's, which is why the first orbit comes out 107 by 322 km
  where the record has 111 by 314 km. The page quotes the record's figures.
- **Thirty orbits between the same two ends.** A coast of ten or fourteen
  turns of the Moon has more than one solution. The one kept is the one that
  starts in the plane of the coast before it at the published speed, and it
  gives the published thirty turns (30.01).
- **The descent orbit** is half a turn of the Moon, which does not fix its
  plane, so the plane is kept from the coast before and only the speed is
  solved for. It ends 3.1 km to one side of the published place for powered
  descent initiation, and the landing is drawn from where it ends.
- **Terminal phase finalization** (127:46:09.8) is printed at 7.6 miles
  altitude, a quarter of an hour before docking at 60.6. It is not used; the
  lander coasts from terminal phase initiation to docking.
- **The "equigravisphere".** NASA's timeline gives 61:39:55 for it. The
  commentary of the day calls it the Moon's "sphere of influence", the line
  at which mission control's displays changed from Earth to Moon reference;
  on the rebuilt path the spacecraft is then 64,400 km from the Moon's
  centre, as NASA said it was. The page quotes that moment, and what the
  commentator said the speed was (2,990 ft/s, 0.91 km/s).
- **Figures the rebuilt path alone gives are kept off the page.** The file
  holds them (`checks`): the slowest point, 0.859 km/s at 70 hours; where
  the Moon's pull overtakes the Earth's, 40,700 km from the Moon; 30.01
  orbits; 43 to 47 minutes behind the Moon each orbit. No published figure
  exists for the first two, so the page states neither. For the others it
  gives NASA's: "30 lunar orbits" (Apollo by the Numbers) and "a little over
  45 minutes" out of contact (the commentary). The teacher's note works out
  where the two pulls are equal from the mass ratio in NASA's Moon fact
  sheet (<https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html>),
  and shows the arithmetic.
- **The clock.** Wherever the page's clock shows a height, a distance or a
  speed, it is read from the rebuilt path, and a line under it says "Figures
  from the rebuilt path". The page's accuracy note says the same.
- **Altitudes** in the report are in nautical miles ("miles"), above the
  Earth's ellipsoid or above the Moon's radius at the landing site, taken as
  1,735.472 km.

### What is drawn, not computed

While an engine was firing there is no coast to compute. `drawn` in the file
lists these stretches. While the page plays one its clock says "Path drawn"
and shows no height, distance or speed:

| Stretch | How it is drawn |
| --- | --- |
| Lift-off to Earth orbit, 11 min 49 s | Through the six published points of the ascent (time, altitude, latitude, longitude) |
| The burn for the Moon, 5 min 57 s | A smooth curve from the end of the parking orbit to the start of the coast, matching position and velocity at both ends |
| Braking into lunar orbit, 5 min 58 s | The same |
| Powered descent, 12 min 35 s | The same, from the low point of the descent orbit to rest at the landing site. The real descent was steeper at the end, and was flown by hand past a crater; none of that is in the curve |
| Lift-off from the Moon to orbit, 7 min 15 s | The same, from rest |
| The burn for home, 2 min 31 s | The same |
| Entry interface to splashdown, 15 min 29 s | Along the ground from the published place it met the air to the published splashdown, losing height early |

### In the file

Positions in km in the ecliptic-of-J2000 frame; times as days since range
zero, 1969-07-16 13:32:00 UTC.

| Key | What |
| --- | --- |
| `out`, `back` | The spacecraft from Earth's centre, launch to lunar orbit and lunar orbit to the sea, with its speed |
| `columbia` | The command ship from the Moon's centre, with its speed relative to the Moon |
| `eagle` | The lander from the Moon's centre, undocking to docking |
| `moon`, `moonAxes`, `sun`, `earth` | Where the Moon and Sun were, and how the Moon and the Earth were turned |
| `events` | The published times the story is told by, in seconds |
| `nodes`, `checks`, `drawn` | The comparisons above, figures the tests hold the page's sentences to, and the drawn stretches |

## The approach and the ground

Run `tools/build-apollo-11-terrain.ts` with Bun, FFmpeg and cwebp installed.
An optional `--cache DIR` keeps the source rows and photo for later runs.

    bun tools/build-apollo-11-terrain.ts /path/to/NAC_DTM_APOLLO11.TIF

- Product: `NAC_DTM_APOLLO11`, v1.9,
  <https://wms.lroc.asu.edu/lroc/view_rdr/NAC_DTM_APOLLO11>, in the Planetary
  Data System volume `LROLRC_2001`. Credit: NASA/GSFC/Arizona State University.
  LROC data are released to the public through NASA's Planetary Data System.
- Heights: `NAC_DTM_APOLLO11.TIF`, posts 2 m apart (118,142,727 bytes,
  SHA-256 `920da622e3d7c3f047c67a970b5429aaadf00f886804e3fc6c72f6e5298043e9`).
  Its README gives a precision of 0.77 m and a fit to laser altimeter tracks
  of 1.81 m.
- Pictures: the two orthophotos of image M150361817, taken on 22 January 2011:
  `NAC_DTM_APOLLO11_M150361817_2M.IMG` (59,023,560 bytes) and
  `NAC_DTM_APOLLO11_M150361817_50CM.IMG` (943,743,920 bytes). Only the rows
  the page uses are fetched, by byte range: bytes 33,776,000 to 38,242,875
  of the first and 561,665,120 to 596,269,119 of the second.
- Orbital shading uses Ernie Wright's [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/)
  from NASA's Scientific Visualization Studio. The script reads rows of
  `ldem_64_uint.tif` covering 16° S to 48° N. It takes 0° to 64° E,
  averages pairs of rows and columns, then computes east and north slopes
  at 32 samples per degree with longitude spacing adjusted for latitude.
  `slopes.webp` stores the resulting normals. They fade to flat at the
  edges of the region and affect only the lighting of the lunar globe.
  `mare.webp` covers the same region at 22.5 pixels per degree. Its source
  is the kit's 8K LROC colour map, `lroc_color_16bit_srgb_8k.tif`.

What was done to them:

- **The lander was found in the picture.** The brightest thing within 20 m
  of the 1969 record's place for it (0.67408° N, 23.47297° E) is the descent
  stage, at 0.67414° N, 23.47320° E: 6.8 m east and 1.9 m north of the record.
  Everything is measured from there.
- **Two grids of heights**, as 16-bit centimetres above the ground under the
  lander: 264 x 264 posts 8 m apart (each the mean of sixteen of the model's),
  2.1 km a side; and 192 x 192 posts at the model's own 2 m, 384 m a side.
  The page draws them at true height: no exaggeration.
- **Two pictures cover the approach.** `tranquility.jpg` spans the wide
  grid at about 2 m per pixel. `approach.webp` covers 1,024 m at 50 cm per
  pixel, including the entire near grid and the foreground to the south.
  Both use the same origin. Brightness is stretched between the 0.5th and
  99.5th percentiles. The two resolutions blend at the edge of the crop.
- **Finer detail is illustrative.** `soil.webp` isolates fine texture in
  NASA's [Apollo 11 frame AS11-40-5876](https://www.lpi.usra.edu/resources/apollo/images/print/AS11/40/5876.jpg)
  from the Lunar and Planetary Institute archive. Below the resolution of
  the orbital photograph, the shader repeats this texture at two scales.
  The positions of individual grains are illustrative. The measured
  heights stay the same. The present-day view omits this layer.
- **The light is 2011's.** From the landing site JPL Horizons puts the Sun
  at azimuth 270.5°, 27.4° up, at 18:56 UTC on 22 January 2011, when image
  M150361817 was taken: due west. At the landing (20:17:40 UTC on 20 July
  1969) it was at azimuth 88.8°, 10.7° up: due east. The page says both, in
  its accuracy note and on the card that shows the moonwalk, and lights its
  model of the lander from the west at 27° to match the picture it stands
  on. The moonwalk adds the full lander's shadow. The present-day view
  keeps the photographed shadow of the descent stage alone.
- **Three things are marked** from the 50 cm picture, in metres from the
  lander (`PLACES` in `apollo-11-mission.js`): the small crater 58 m east,
  which matches the record's "crater 108 feet in diameter" visited "200 feet"
  from the lander; the large blocky crater 490 m east, on the approach,
  which matches the record's "large crater" with "boulders of five to ten
  feet" that the commander flew beyond (the crater the gazetteer of the
  International Astronomical Union lists as West, 0.19 km across, at
  0.67° N, 23.49° E); and the pair of bright dots 21 m and
  28 m south, where the record puts the laser reflector and the seismometer
  ("deployed south of the LM"). The Apollo Lunar Surface Journal's map
  puts the reflector 18 m and the seismometer 24 m from the southern
  footpad, which agrees. The page does not say which dot is which.
- **The lander's heading**, facing west and turned 13° toward the south, is
  read from the record's "yaw 13° south". The Apollo Lunar Surface Journal
  (<https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html>,
  <https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.step.html>)
  has both halves: "The ladder is mounted on the west strut", and, from the
  Mission Report's figure 5-13, a yaw to the left that "decreased to 13
  degrees as the LM settled on the surface". The page draws it so and does
  not state it.
- **How far they walked.** Apollo by the Numbers gives the farthest point as
  "200 feet (60 m)", at the small crater; NASA's archive record says "up to
  about 100 meters". The page's ring is 60 m, labelled as the distance to
  the crater, and the card says the two records differ and links both.

## Model (`apollo.glb`)

Built by `tools/build-apollo-11-model.py` from two files in NASA 3D
Resources, <https://github.com/nasa/NASA-3D-Resources> ("These assets are
free and without copyright"):

    /opt/homebrew/bin/blender --background \
      --python tools/build-apollo-11-model.py -- "/path/to/Apollo Lunar Module.glb" \
      --csm "/path/to/Apollo Soyuz.glb"

- `3D Models/Apollo Lunar Module/Apollo Lunar Module.glb` (716,840 bytes,
  SHA-256 `379101dfcee399267addf771709107c35e826b0b9e5233272f123e4c8a585c4e`).
- `3D Models/Apollo Soyuz/Apollo Soyuz.glb` (952,608 bytes, SHA-256
  `4d7d37c8ee02c6649b578900fa3533d92b89e125380a2efaa75f5a66e81d43db`): the
  command and service module of the 1975 Apollo-Soyuz flight. NASA 3D
  Resources has no model of the command and service module by itself.
- Credit: NASA. The raw downloads are not kept in this repository.

What was changed:

- **Sorted into 11 named parts** in two groups, so the page can show the pair
  docked, the lander alone on the Moon, or only what stayed there:

  | Group | Part | From |
  | --- | --- | --- |
  | `Columbia` | `CommandModule` | The cone of the Apollo-Soyuz mesh |
  | `Columbia` | `ServiceModule` | Its cylinder and aft bulkhead |
  | `Columbia` | `Engine` | Its engine bell |
  | `Columbia` | `Thrusters` | Its four clusters of four jets |
  | `Eagle` | `AscentStage` | The cabin, its tanks and its steering jets |
  | `Eagle` | `Hatch` | The forward hatch |
  | `Eagle` | `Radar` | The dishes and aerials on the roof |
  | `Eagle` | `DescentStage` | The box under the cabin |
  | `Eagle` | `LandingEngine` | The engine bell under it |
  | `Eagle` | `Legs` | The four legs and footpads |
  | `Eagle` | `Ladder` | The ladder and the porch above it |

- **The Soyuz and the docking adapter are left out** of the Apollo-Soyuz mesh.
- **The command ship is rescaled**, by 0.929 along its length and 0.761
  across, to the published 11.0 m and 3.9 m. NASA's mesh is a third too fat.
- **The lander is not rescaled.** Its body is already in metres.
- **Docked nose to roof**: the command module's nose is set on the docking
  ring in the lander's roof, as the two flew to the Moon.
- **Thinned** with Blender's collapse decimation: the lander comes as
  97,588 triangles, and the finished pair is 44,202 triangles. Rivet-sized
  meshes (under 7 cm) are dropped.
- **Materials** keep NASA's colours and the three texture maps in use, at
  512 px, with nothing more than half metallic.
- **Geometry** quantized and Meshopt-packed with
  `gltf-transform meshopt --level medium`, as the planet models are.

Fidelity, against NASA's Space Science Data Coordinated Archive records
(1969-059A and 1969-059C):

| | Model | Published |
| --- | --- | --- |
| Command and service module, length | 11.0 m (rescaled to it) | 11.0 m |
| Command and service module, width | 3.9 m (rescaled to it) | 3.9 m |
| Command module, height | 3.3 m | 3.65 m |
| Lander's descent stage, thickness | 1.6 m | 1.7 m |
| Lander's ascent stage, height | 2.5 m | 2.8 m |
| Lander's base off the ground | 0.7 m | 1.5 m |
| Footpads on opposite legs | 6.4 m apart | 9.4 m apart |

The lander's body is close to true size, but **its legs are too short and
too tucked in**: it stands lower and narrower than the real one. The page
says so in three places (the accuracy note, the card that shows the lander
on the Moon, and the `Legs` part) and quotes the published 9.4 m, not the
model's. It does not say the lander is at real size. The legs are also shown let
down; on the way to the Moon they were folded. The command ship is the 1975
one: it has no high-gain antenna in NASA's mesh, which Apollo 11's had. The
page's accuracy note says both things. Which piece of the lander's roof is which
aerial is not labelled in NASA's mesh, so they are one part, `Radar`, and
its card says what the two dishes did without saying which is which.

Each part and its label anchor was checked against the labelled diagrams in
NASA's archive records
(<https://nssdc.gsfc.nasa.gov/image/spacecraft/apollo_lm_diagram.gif>,
<https://nssdc.gsfc.nasa.gov/image/spacecraft/apollo_csm_diagram.gif>) by
decoding the model and plotting it: the hatch mesh is a 0.7 m square on the
ladder's side directly above the ladder's top; the engine bell is under the
middle of the descent stage; the four jet clusters are 90° apart on the
forward half of the service module; the `Radar` anchor is on the dish at the
front of the roof. The test holds these.

**No Saturn V is drawn.** NASA 3D Resources has a Saturn V model, but it is
painted with a blue band that Apollo 11's rocket did not have, so the launch
is shown as the path from the pad, and the rocket is described in words from
NASA's own account of it.

Axes and scale: metres; +Y (glTF) from the lander's footpads, at 0, up
through its roof and along the command ship to the engine bell at 15.5; the
lander's ladder toward +Z.

## Stills

`og-cover.png`, `poster.webp` and `poster-800.webp` are Cycles renders of the
model by the same script: 160 samples, denoised, AgX, over a flat `#050810`
sky with a seeded star field (1969).

| File | Size | Notes |
| --- | --- | --- |
| `trajectory.json` | 144 KB | |
| `terrain.bin` | 208 KB | Fetched when the Moon comes near |
| `tranquility.jpg` | 207 KB | Fetched with it |
| `approach.webp` | 463 KB | Fetched with the ground |
| `soil.webp` | 18 KB | Fetched with the ground |
| `slopes.webp` | 320 KB | Fetched with the orbital Moon |
| `mare.webp` | 160 KB | Fetched with the orbital Moon |
| `apollo.glb` | 579 KB | |
| `og-cover.png` | 373 KB | 1200 x 630 |
| `poster.webp` | 43 KB | 1600 x 1000 |
| `poster-800.webp` | 21 KB | 800 x 500 |

The Earth and the Moon are the Light Study's own maps
(`public/assets/earth/`, `public/assets/moon/`), the smaller set on phones,
turned to where Horizons says each body faced. The launch and splashdown
views omit modern city lights. Earth's cloud pattern is a later satellite
composite and illustrates cloud cover rather than the weather in July 1969.

That turning is measured, not judged by eye (`missions-apollo-11.test.ts`):

- Run on three.js's own sphere, the page's `turnGlobe` puts every point of a
  map centred on longitude 0 within 0.01° of where Horizons' axes put that
  latitude and longitude, for the Earth at five times and the Moon at four.
- Both maps are of that kind. Sampled at half a degree a pixel, the Earth map
  has land at the Sahara, Australia, the Amazon and Florida and sea at the
  splashdown point and off the launch pad; the Moon map is dark at Mare
  Tranquillitatis, Mare Crisium, Mare Serenitatis, Mare Imbrium, Grimaldi and
  Plato and bright at Tycho, Copernicus and Aristarchus, at the coordinates
  the International Astronomical Union's gazetteer gives
  (<https://planetarynames.wr.usgs.gov/SearchResults?Target=16_Moon>). This
  one test needs `ffmpeg` to read the maps and is skipped without it.
- The launch pad's dot is over 80.604° W; in latitude it is placed by the
  angle at Earth's centre, 0.16° (18 km) from the map's 28.608° N. The
  landing site's dot is over 0.674° N, 23.473° E.
- The point with the Sun overhead matches Horizons to 0.01° on the Earth and
  0.02° on the Moon. The Moon's scenes use the Sun's direction from the
  Moon, not from the Earth, which differs by up to 0.15°. The file's Sun
  samples are daily, with one more at the end: without it the Sun stood
  still through the last five hours of the flight, 0.2° out at splashdown.
  That row was added from Horizons by hand, and the builder now writes it.

The live figures on the page (the Moon's distance now, and the laser's time
there and back) come from Astronomy Engine on the reader's device. Against
Horizons at sixteen moments from 2026 to 2036 the distance is within 60 km
(51 at worst), so the page shows it to the nearest thousand kilometres and
the laser time to a tenth of a second.

## Recordings (`audio/`)

Built by `tools/build-mission-audio.ts` from three files on NASA's
Historical Sounds page, <https://www.nasa.gov/historical-sounds/>:

    bun tools/build-mission-audio.ts apollo-11

| Clip | NASA's file | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `lift-off.mp3` | `590320main_ringtone_apollo11_countdown.mp3` ("Apollo 11: We Have a Lift-Off") | 400,398 | `9f14d326e95356e096b181c807136dd460f5a30afae02d55135e84d5e3c0a6f0` |
| `eagle-has-landed.mp3` | `590333main_ringtone_eagleHasLanded_extended.mp3` ("Apollo 11: Eagle Has Landed Extended") | 240,687 | `e1c47957a46fced583e9d8b61a0c377f8ad46300137b0bfb59f9f3a95c836c51` |
| `one-small-step.mp3` | `590331main_ringtone_smallStep.mp3` ("Apollo 11: That's One Small Step for (a) Man") | 211,497 | `324691d7b1891959672567b0e6e7d43b659ba7af5e09e7883a473a27448380ac` |

All are under `https://www.nasa.gov/wp-content/uploads/2015/01/`. Each is
used whole; nothing is changed but level and encoding (mono MP3). The three
total about 285 KB and none is fetched until it plays.

What is said in each was checked by transcribing the file, and against
NASA's transcripts: the air-to-ground technical transcript
(<https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11transcript_tec.html>)
for the two from the Moon, and the Apollo Flight Journal
(<https://apollojournals.org/afj/ap11fj/01launch.html>) for the launch. The
cards quote only words on which the recording and a NASA transcript agree.
NASA's commentary transcript prints "ignition sequence starts" and "all
engines running" where the recording has "ignition sequence start" and "all
engine running", so the launch card quotes neither and begins at "We have a
lift-off". The first step is quoted as Apollo by the Numbers prints it,
without the "(a)" the air-to-ground transcript adds in brackets. Each
shipped clip was checked against a fresh download of NASA's file: the
SHA-256 sums above match the downloads, the lengths agree to a tenth of a
second (24.76 s, 14.78 s, 12.95 s) and both transcribe to the same words.
The speakers are not named, on the page or here.

Terms: NASA's media usage guidelines,
<https://www.nasa.gov/nasa-brand-center/images-and-media/>: "NASA content –
images, audio, video, and media files used in the rendition of 3-dimensional
models … – generally are not subject to copyright in the United States. You
may use this material for educational or informational purposes, including
… Internet Web pages." The page credits NASA beside each button and links
the Historical Sounds page in its sources.

No recording of the splashdown is used: NASA's page has no excerpt of it, and
the page does not cut one of its own from the day-long flight recordings.
