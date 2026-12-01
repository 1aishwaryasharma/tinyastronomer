# Hubble orbit, pictures, model and stills

This folder holds the Hubble page's orbit and height history
(`trajectory.json`), the six pictures it shows (`pictures/`), its telescope
(`hubble.glb`) and its three stills. The page is `public/missions/hubble.html`.

## Orbit and height (`trajectory.json`)

Built by `tools/build-hubble-trajectory.ts` from JPL Horizons, target `-48`
(Hubble Space Telescope), geometric states from Earth's centre in the
ecliptic-of-J2000 frame, times in UTC:

    bun tools/build-hubble-trajectory.ts

Days count from 1990-04-24 00:00 UTC, the day of launch.

**What Horizons has for Hubble.** Not a path reconstructed from tracking, as
it has for a deep-space probe. Its record says: "The trajectory here is a
concatenation of publicly released JSpOC two-line elements. These can usually
only be propagated reliably 'days' into the future, and are updated
frequently to maintain accuracy", and that the data "can be unreliable" during
the five Shuttle visits. It begins at 02:01 TDB on 25 April 1990, the day the
telescope was let go, and runs a few days past the present. So this is the
orbit as the US military's space operations centre (JSpOC) released it, and the page calls it
"JPL's record of the orbit", not a flight path. The page's "Accuracy &
sources" note says all of this in plain words: what the record is, that JPL
calls it unreliable during the visits, and that every height, lap time, lift
and lap count is worked out from it for the page and is not NASA's figure.

| Key | What | Sampling |
| --- | --- | --- |
| `height` | Mean height above Earth's equator (6,378.137 km from the centre), 1990 to the day before the build | One state a day, averaged thirty days at a time: 446 rows |
| `visits` | The mean height over the twenty days before each Shuttle visit and the twenty after, and the difference | |
| `orbits.deploy`, `orbits.recent` | Two stretches of the real path, km from Earth's centre, each with the Sun's direction, Earth's axes at the first row, the lap time and the tilt of the orbit | One minute apart for 400 minutes: from 12:00 UTC on 26 April 1990, and from 00:00 UTC on 30 November 2026 |
| `jupiter1994` | Where Jupiter stood in the sky at 12:00 UTC on 22 July 1994 (Horizons `599` from Earth's centre), and how far away | |
| `events`, `checks` | Launch and the start of the first stretch; values the tests hold the page to | |

**How the height is worked out.** Each daily state gives the size of the
orbit it is on (the semi-major axis, from position and speed). Thirty of
those are averaged. Because the Earth bulges at the equator, that figure
reads more than the telescope's real mean distance from Earth's centre: by 6.5 km,
measured on the two minute-by-minute stretches (the same in 1990 and in
2026), and that is taken off. The telescope's distance itself is not
averaged, because it swings by several kilometres within each lap and one
sample a day catches that swing unevenly. Four days of the 13,369 are left
out as impossible (an axis under 6,700 or over 7,100 km).

What it gives, against the published record:

| | From Horizons | Published (NASA) |
| --- | --- | --- |
| Height when set free | 614.6 km on 26 April 1990 | "a 380-statute-mile orbit": 612 km |
| Tilt of the orbit to the equator | 28.47° | 28.5° |
| Once round, 1990 | 96.84 minutes, measured equator to equator | "about 95 minutes" (a round figure given for all years) |
| Speed, 1990 | 7.55 km/s: 27,200 km/h | "about 27,000 kph" |
| Height now | 466.3 km on 30 November 2026 | "approximately 300 miles (483 km)", on pages dated 2024 |

**The visits.** The record shows a rise at three of the five visits and none at the other two,
and the page says it in those words, without the record's figures: +8.1 km in December 1993, +14.7 km in February
1997, +3.8 km in March 2002, and no rise in December 1999 (−1.4 km) or May
2009 (−0.5 km). These are read from a record JPL calls unreliable during the
visits (they compare the twenty days before with the twenty after), and the
page says so. NASA's own mission pages bear out the two largest: in 1993
Hubble "was also re-boosted to a slightly higher orbit of 321 nautical miles
(595 kilometers)" (<https://www.nasa.gov/mission/sts-61/>; the data has
594.2 km after), and in 1997 Discovery's jets fired "to reboost the
telescope's orbit by eight nautical miles", 14.8 km
(<https://www.nasa.gov/mission/sts-82/>). NASA's page for the 2002 flight
gives no figure, and none could be found for the visits of 1999 and 2009, so
the page gives no number for those three: only that the record shows a rise
in 2002 and none in 1999 and 2009. The visits' dates are
NASA's ("Astronaut Missions to Hubble"); Horizons' own warning dates end a
day later for three of them (visits 1, 3A and 4).

**Laps: not counted.** An earlier version of this file carried a count of
laps summed from the orbit's size, and the page showed it running ("about
201,000") with a distance flown. It gave 185,778 laps on 1 March 2024, where
NASA's "Hubble by the Numbers" says "> 195,000" orbits "as of 3/1/2024", and
it passed 100,000 about 22 hours before the moment NASA gives for the
100,000th orbit. An estimate that contradicts NASA's published figure is not
proved, so the count, the distance and the `laps` rows were removed (from the
builder and from `trajectory.json`, which was edited in place, not rebuilt).
The page now gives one lap count only, NASA's timed one: the 100,000th
orbit "At 11:42:05 UTC" on 11 August 2008. NASA's "> 195,000" is not on the
page at all: 95,000 more laps in the 5,681 days between the two would be
16.7 a day, where this record shows about 15, so it may be wrong, and it is
not taught. NASA's "> 5 billion miles (8 billion km)" for 1 March 2024 is
kept, as NASA's and dated, because it follows from this record: 33.9 years
at the 7.55 to 7.64 km/s measured on the two stretches is 8.07 to 8.16
billion km, and the test reproduces that. The lap time is still measured equator to
equator on the two stretches, 0.3% shorter than the orbit's size alone
implies (ratio 0.99702 on both), and is used only for the lap times and laps
a day the page gives for those two days.

**Right now.** The page never shows where Hubble is at this moment. A lap
takes an hour and a half and the published orbit drifts out of step within
days, so any position worked out from this file would be made up. The only
live figure is the years in orbit, counted from the launch time (exact). The
markup ships that for 1 December 2026 and says so; the script relabels it
"right now". The last chapter draws the ring of 30 November 2026 with no
telescope on it and says why.

## What the page draws that is not in this file

- **The Earth** is the Light Study's maps (`public/assets/earth/`, the
  smaller ones on a phone): daylight where the Sun really was, and the
  night-lights map on the dark side. It is a ball one equatorial radius
  across: its flattening, 21 km at the poles, is not drawn. The blue rim is
  drawn, not measured. Earth is turned with Horizons' own axes for the first
  row of each stretch and its rate of turn after that.
- **In sunlight or in shadow** is worked out on the page: the telescope is in
  shadow when it is behind the Earth and inside a straight-sided shadow one
  Earth radius across. Sunrise and sunset are marked where the path crosses
  that edge. This gives 35 of the 97 minutes of a lap in the dark on 26 April
  1990. The real edge is soft, and the time in shadow changes through the
  year; the page gives the figure for the day drawn.
- **The telescope** is a dot in the Earth scenes: at that scale 13 metres is
  far less than a pixel.
- **"Its height in 1990"**, the faint ring in the last Earth chapters, is one
  lap of the 2026 path drawn 148 km farther out, in the same plane. The real
  1990 orbit lay in a different plane; the ring is there for the height
  only, and its label says so.
- **The sky** is the site's own bright-star catalogue (`public/assets/stars/`,
  925 stars from the HYG database, CC BY-SA 4.0), each star at its J2000
  place. Each picture hangs at its target's right ascension and declination
  as NASA's page for the picture gives them; Jupiter hangs where Horizons
  puts it on 22 July 1994. The pictures are **not** at their true size (the
  page says they are drawn far larger) and **not** turned to their true angle on the sky: each hangs
  upright as released. The places of the Ultra Deep Field and the Pillars
  are from NASA's pages for those pictures; NASA's page for the M100
  pictures gives none, so M100's is from the NASA/IPAC Extragalactic
  Database (185.72859°, +15.82164°, <https://ned.ipac.caltech.edu/>). The telescope in these scenes is drawn 150 metres from
  the pictures; nothing about that distance means anything.
- **How large a picture really is on the sky** is not stated anywhere on the
  page. An earlier version's clock said how many times larger than life each
  was drawn; the widths behind that (a pixel count for Jupiter, "3 arc
  minutes" for the Ultra Deep Field, 8 light-years at a disputed distance
  for the Pillars) could not each be tied to a page fetched for this review,
  so the line was removed. The one size the page gives is NASA's own: the
  Ultra Deep Field's patch is "just one-tenth the diameter of the full
  Moon".

## Placement, proved by measurement

`missions-hubble.test.ts` reproduces each of these without a browser.

- **The Earth's map.** `day-4k.jpg` and `day-2k.webp` run from 180° west at
  the left edge to 180° east at the right, north at the top, longitude 0 in
  the middle. Measured: at one pixel per degree, twelve places (Sahara,
  Australia, Amazon, Greenland, Siberia, North America, Antarctica; mid-
  Pacific, South and North Atlantic, Indian Ocean, North Pacific) are land
  or sea where the convention puts them. The test needs `ffmpeg` to read the
  pixels and is skipped without it.
- **The globe's turn.** With the page's own transform (three.js sphere, the
  `turnGlobe` basis, the scene frame), the mesh vertex that carries the
  map's pixel for a latitude and longitude points, to within 0.05°, where
  Horizons' axes in the data put that place, at four moments on the two
  stretches. The Sun stands over the latitude Horizons gives for it (+13.52°
  on 26 April 1990, −21.61° on 30 November 2026), and the same direction
  lights the globe and decides "in sunlight" or "in the Earth's shadow". So
  the land under the drawn path and the day and night line are the real
  ones for the times on the clock. No card or label says what Hubble is
  passing over.
- **The sky.** The mapping from right ascension and declination is a turn,
  not a reflection, and it carries Horizons' own right ascension and
  declination for Jupiter on 22 July 1994 (213.53241°, −12.30285°) onto
  Horizons' ecliptic direction for it to within 0.02°. Through the page's
  camera, with north up, east is to the left as in the real sky: Denebola
  falls west and Arcturus east of M100, Spica west and Antares east of
  Jupiter, Achernar west and Rigel east of the Ultra Deep Field, Antares
  west and Altair east of the Pillars.
- **The pictures.** Each sheet faces the viewer unmirrored, the way up NASA
  released it (checked on the sheet's own transform, and by eye against the
  file in a headless browser for Jupiter). Which way is north in each
  release was not established, and the sheets stand upright to the plane of
  the planets, not to the sky's north; the page says the pictures are not at
  their true angle and that it does not show which way is north in them.
- **The distance flown.** NASA's "8 billion km" by 1 March 2024 is checked
  by summing, day by day from launch, the speed that the stored height
  history gives (a circular orbit's speed from its size): 8.1 billion km.
  The history covers 2024, so nothing is assumed about that year.

## Pictures (`pictures/`)

Built by `tools/build-hubble-pictures.ts` from four NASA releases. Nothing is
changed but the frame, the size and the encoding: each picture is cut out of
its release, scaled down and saved as a JPEG (this machine's ffmpeg has no
WebP encoder). `pictures.json` records the frames cut and the sizes made.

    bun tools/build-hubble-pictures.ts /path/to/downloads

| File | Size | Cut from | What it is |
| --- | --- | --- | --- |
| `m100-before.jpg` | 506 x 506, 23 KB | `m100-pair.jpg`, left square | The core of galaxy M100 through the original Wide Field and Planetary Camera, 27 November 1993 |
| `m100-after.jpg` | 506 x 506, 43 KB | `m100-pair.jpg`, right square | The same through the new camera, 31 December 1993 |
| `jupiter-1994.jpg` | 430 x 430, 14 KB | `jupiter.jpg`, the whole planet | Jupiter on 22 July 1994, with the marks left by a comet's pieces |
| `deep-field.jpg` | 1024 x 1024, 98 KB | `udf.jpg`, all of it | The Hubble Ultra Deep Field, exposed 24 September 2003 to 16 January 2004 |
| `pillars-hubble.jpg` | 744 x 720, 52 KB | `pillars-pair.png`, left half | The Pillars of Creation, Hubble, September 2014 |
| `pillars-webb.jpg` | 744 x 720, 141 KB | `pillars-pair.png`, right half | The same, James Webb Space Telescope, 14 August 2022 |

The six total 370 KB. None is fetched until the chapter before its own.

The releases, each saved under the name the tool expects:

- **`m100-pair.jpg`**: "Images of Spiral Galaxy M100 Before and After
  Hubble's First Servicing Mission",
  <https://science.nasa.gov/asset/hubble/images-of-spiral-galaxy-m100-before-and-after-hubbles-first-servicing-mission/>.
  File:
  `https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/1995/11/STScI-01EVVFZ75K3S6MB5H3J5A2AHHW.jpg`
  (107,790 bytes, SHA-256
  `ca8bd11b488e3678d70fa0d4884783317902970963347250c58cd79c72647635`).
  Credit: NASA and STScI. That page dates the picture "Image Released:
  January 1994" and its own release 29 November 1995, and gives no dates for
  the two exposures. Those are from NASA's page for the original release,
  <https://science.nasa.gov/asset/hubble/pictures-of-galaxy-m100-with-hubbles-old-and-new-optics/>:
  the right-hand one "was taken on December 31, 1993", the left "on November
  27, 1993, just a few days prior to the STS-61 servicing mission", and
  "Both Hubble images are 'raw'". The release sets the two pictures side by side
  under a caption; the two squares are cut out of it. It is a 1994 graphic
  and its pictures are soft by today's standard. A sharper 2018 reprocessing
  exists, but it is credited to a named person, so the original is used.
- **`jupiter.jpg`**: "'Bruised' Jupiter as Seen on Last Day of Comet
  P/Shoemaker-Levy 9 Impacts",
  <https://science.nasa.gov/asset/hubble/bruised-jupiter-as-seen-on-last-day-of-comet-pshoemaker-levy-9-impacts/>.
  File:
  `https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/1994/07/STScI-01EVVMP1H305A7QMD846RK0BE7.tif/jcr:content/renditions/841x768.jpg`
  (66,305 bytes, SHA-256
  `4c8b5e06e1c430ec5f172e3abce3ba5febbafa827e581ed37f367348a39dbd2e`).
  Credit: NASA, ESA, and the Hubble Space Telescope Comet Team. The whole
  planet on the right of the release is used; the inset close-up and the
  lettering are left out.
- **`udf.jpg`**: "The Hubble Ultra Deep Field",
  <https://science.nasa.gov/asset/hubble/the-hubble-ultra-deep-field/>. File:
  `https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2006/09/STScI-01EVT7KG76K1KYW4P3KFEC8YS4.tif/jcr:content/renditions/2101x2100.jpg`
  (1,459,686 bytes, SHA-256
  `7cbd476f19ca8580b000b997f1f91f6d3ae1e30a4ab796cfa45611a3e640cb55`).
  Credit, by organisation: NASA, ESA, STScI and the HUDF Team.
- **`pillars-pair.png`**: "Pillars of Creation (Hubble and Webb Images Side
  by Side)",
  <https://science.nasa.gov/asset/webb/pillars-of-creation-hubble-and-webb-images-side-by-side/>.
  File:
  `https://assets.science.nasa.gov/content/dam/science/missions/webb/science/2022/10/STScI-01GFNQZAFP4YXE5X0JB9SXBFD9.png/jcr:content/renditions/2000x966.png`
  (3,560,194 bytes, SHA-256
  `831c5181b42ff5d7fd5112b5645f8cdf9fd5238900c185005f3b37c8490b96a8`).
  Credit, by organisation: NASA, ESA, CSA, STScI and the Hubble Heritage
  Project. STScI set the two pictures at one scale and turned the same way,
  which is why the page can fade from one to the other. The dark corners of
  Webb's half are the edge of what Webb photographed.

**Terms.** All four come from NASA's own pages. NASA: its images "generally
are not subject to copyright in the United States"
(<https://www.nasa.gov/nasa-brand-center/images-and-media/>). The Space
Telescope Science Institute, which produced them: "Unless otherwise
specifically stated, no claim to copyright is being asserted by STScI and
material on this site may be freely used as in the public domain in
accordance with NASA's contract. However, it is requested that in any
subsequent use of this work, NASA and STScI be given appropriate
acknowledgement" (<https://www.stsci.edu/copyright>). The page credits each
picture in its sources list, linked to NASA's page for it. Two of NASA's
credit lines also name individual people; this site credits organisations
only, and the linked pages carry the full lines.

Not used, and why: the original 1995 Hubble Deep Field (NASA's page for it
credits a named person first, and the 2004 Ultra Deep Field is the deeper
picture; the page tells the 1995 story in words); ESA/Hubble's copies of
these pictures (CC BY 4.0, whose credit lines must be given as written).

## Telescope model (`hubble.glb`) and stills

Built by `tools/build-hubble-model.py` from NASA's own model:

    /opt/homebrew/bin/blender --background \
        --python tools/build-hubble-model.py -- /path/to/Hubble.glb

- Source: [Hubble Space Telescope 3D Model](https://science.nasa.gov/resource/hubble-space-telescope-3d-model/),
  NASA Science, Visualization Technology Applications and Development.
  Direct file:
  `https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/h/Hubble.glb`
  (11,463,124 bytes, SHA-256
  `e6a40640d6846e8f5d9438821ebe2d7de730c8dadba1cc9dfdbcc148ff1052cd`). The
  file offered on NASA's second page for the model
  (`.../hubble-space-telescope-3d-model-2/`, `Hubble-1.glb`) is byte for byte
  the same.
- Credit: NASA. NASA's terms for its 3D models are the ones quoted above. The
  raw download is not kept in this repository.

### What was changed

- **Sorted into 8 named meshes.** NASA's file is ten meshes, one per
  material, not per part. The builder splits each into its connected pieces
  and sorts them by where they are. No vertex is moved.
- **Dropped:** the transparent helper cube `_root` that NASA's exports carry.
- **Re-centred**, not turned and not rescaled: the origin is moved 0.76 m up
  the telescope's axis to the middle of the body.
- **Textures:** duplicates in NASA's file are merged (it carries one texture
  three times and another twice); three of the maps are shrunk (to 512 or 256 pixels); all are saved
  as WebP at quality 80.
- **Materials:** metalness and roughness are set per material (silver foil
  0.6 and 0.36; the mirror 0.55 and 0.26). NASA's foil is fully metallic and
  would draw black without a reflection map. On the page a painted sky is
  reflected in the metal, the foil is capped at 0.5 metalness, and the main
  mirror is made shinier; that sky is drawn.
- **Geometry** quantized and Meshopt-packed with
  `gltf-transform meshopt --level medium`, as the planet models are. 21,117
  triangles, 533 KB.

### Parts

Each is a mesh node with a `Hotspot_<key>` anchor beside it.

| Node | What it is | Triangles |
| --- | --- | --- |
| `ApertureDoor` | The lid over the open end, with its hinge and latch | 210 |
| `Tube` | The light tube, with the rings of baffles inside it and the rails outside | 6,517 |
| `SecondaryMirror` | The small mirror's housing and the four vanes that hold it | 308 |
| `PrimaryMirror` | The main mirror | 540 |
| `SolarArrays` | Both panels and their arms | 1,808 |
| `Antennas` | Both dish antennas and their booms | 4,084 |
| `EquipmentSection` | The ring round the middle | 3,404 |
| `AftShroud` | The widest part, at the back, where the instruments are | 4,246 |

NASA's file has no labels, so each piece was first sorted by shape, and then
checked for this review against NASA's labelled cutaway on its design page
(<https://science.nasa.gov/mission/hubble/observatory/design/>, image
`https://science.nasa.gov/wp-content/uploads/2023/04/hstcutout-labels.gif`,
which marks the aperture door, communication antennas, solar panels, support
systems, secondary mirror, primary mirror and the instruments at the back)
and its pointing-control diagram (`.../2023/04/hstcutawayblackbackground.png`,
which shows the dishes on masts at right angles to the panels). Positions
read from `hubble.glb` (metres; +Y is the open end), and what the diagram
shows:

| Node | Where it is in the file | NASA's diagram |
| --- | --- | --- |
| `ApertureDoor` | y 6.3 to 9.8, beyond the tube's rim at 6.7, off to one side | "Aperture door": a flap at the open end, attached at one side of the rim |
| `Tube` | y −2.9 to 6.7, about 2 m in radius | The long forward cylinder; NASA's Hubble and Webb page calls it the light shield that gives the telescope its "tube" shape |
| `SecondaryMirror` | on the axis, y 1.1 to 2.5: 3.7 to 5.1 m in front of the main mirror | "Secondary mirror": on the axis inside the tube, well forward of the primary |
| `PrimaryMirror` | a disc 2.40 m across on the axis at y −2.6 | "Primary mirror", 2.4 m, where the tube meets the wide rear part |
| `SolarArrays` | flat, reaching ±5.5 m along X | "Solar panels": two flat panels on opposite sides |
| `Antennas` | reaching ±6 m along Z, at right angles to the panels | "Communication antennas": two dishes on masts at right angles to the panels |
| `EquipmentSection` | a ring, y −2.9 to 0.4, wider than the tube, round the main mirror's level | "Support systems": the band between the tube and the instruments |
| `AftShroud` | y −7.0 to −2.4, behind the main mirror | The rear part holding the instruments the diagram names |

The test reads the same positions from the file and checks each of these
relations. `Hotspot_` anchors sit on or beside their own piece.
The mesh has no separate instruments, gyroscopes or handrails that could be
named, so the page's cards describe those in words on the part they sit in.

### Fidelity

| | Model | Published (NASA) |
| --- | --- | --- |
| Main mirror | 2.40 m across | 2.4 m |
| Small mirror's housing | 0.72 m across | Mirror 0.3 m (the housing is wider than the mirror) |
| Length, back to the rim of the open end | 12.8 m | 13.2 m |
| Widest, at the back | 4.51 m | 4.2 to 4.3 m |
| Light tube, outside | 3.23 m | not given on NASA's pages |
| Solar panels, tip to tip | 11.1 m | each panel 2.44 m x 7.54 m |
| Main mirror to the small mirror's housing | 3.7 m to 5.1 m in front | not given on NASA's pages |

The model is close to true size but not exact: about 5% too wide at the back
and 3% short by the builder's measurements above. The bounding boxes in the
packed file, which include rails and fittings, give 13.7 m from the back to
the tube's rim (NASA: 13.2) and 4.66 m across the back (NASA: 4.2 to 4.3).
The page says the mirror is true and the length and width are within a tenth
of NASA's figures, which both sets of measurements bear out. It shows the telescope as it has been since 2002, with the
rigid solar panels fitted that year. The aperture door is open. There is no
Space Shuttle model: in the chapters about the Shuttle the page shows the
orbit, or the telescope alone.

### Axes

glTF, as the page loads it: +Y is the open end of the telescope, the solar
panels lie along X, and the dish antennas along Z. The origin is on the
telescope's axis, 6.4 m below the rim of the open end. Metres.

### Stills

`og-cover.png` (1200 x 630, 223 KB), `poster.webp` (1600 x 1000, 38 KB) and
`poster-800.webp` (800 x 500, 16 KB) are Cycles renders of the same model by
the same script: 160 samples, denoised, AgX, over a flat `#050810` sky with a
seeded star field (seed 1990). One hard Sun, a wide blue lamp from below
standing in for the light of the Earth, and a blue rim lamp. The stills use
the file's plain materials, so the foil is a little duller than on the live
page, which adds reflections.

## Sound

None, and no sound controls on the page; the page says only that it has no
sound. NASA publishes "sonifications" of Hubble pictures, but those
are music composed from the pictures, not recordings, so they are not used.

## People

The page names no individual: not the astronomer the telescope is named
after, not the astronauts, not the people in NASA's credit lines. "Hubble" is
the telescope throughout. The comet that struck Jupiter in 1994 is named
after people and is called "a comet that had broken into pieces".

## Sources for the page's words

Every figure on the page is either worked out from `trajectory.json` (and
held to it by `missions-hubble.test.ts`) or taken from one of these NASA
pages, all fetched on 30 November 2026:

- <https://science.nasa.gov/mission/hubble/overview/hubble-by-the-numbers/>:
  size and weight, mirror, 40,000 times the eye, 32 astronauts, 171 hours of
  spacewalks, 1.7 million observations, 0.1% of the sky, 23,000 papers.
- <https://science.nasa.gov/mission/hubble/overview/about-hubble/>: 13.2 m,
  the mirrors, the solar panels, light from ultraviolet to near-infrared
  (115 to 2,500 nanometres). It gives the panels' power as "about 5,500
  watts" and By the Numbers as "> 5,200 watts"; the page says "more than
  5,000".
- <https://science.nasa.gov/mission/hubble/overview/hubble-timeline/hubble-history-timeline-full-text/>:
  the dates; the flaw of 2 microns, "1/50th the width of a human hair"; the
  comet ("the first time astronomers had witnessed the collision of two
  astronomical objects"); the first Deep Field; the age of the universe
  (estimated at 10 to 20 billion years in 1993, 13.8 billion today); the
  black hole in M87; the Nobel Prize; one-gyroscope pointing from June 2024.
- <https://science.nasa.gov/mission/hubble/observatory/design/optics/hubbles-mirror-flaw/>:
  the measuring tool and its 1.3 mm error; the box "about the size of a
  large refrigerator".
- <https://science.nasa.gov/mission/hubble/observatory/missions-to-hubble/>:
  the five visits and their dates; the lid closed for each; the Shuttle
  "often" carrying Hubble higher; the camera removed in 2002 was "the
  telescope's last original instrument".
- <https://science.nasa.gov/mission/hubble/observatory/design/>: insulation,
  the dish antennas and the relay satellites; parts expected to work
  "through the latter part of the 2020s and possibly into the 2030s"; views
  "in the ultraviolet, visible, and near-infrared".
- <https://science.nasa.gov/missions/hubble/nasa-to-change-how-it-points-hubble-space-telescope/>
  (4 June 2024) and
  <https://science.nasa.gov/mission/hubble/observatory/design/hubble-one-gyro-mode/>:
  three of the six gyroscopes have failed; of the three left, one returns
  faulty readings; Hubble points with one "while keeping another gyro
  available for future use".
- <https://science.nasa.gov/missions/hubble/nasa-explores-potential-commercial-servicing-for-hubble-telescope/>
  (30 October 2026): "analysis predicts Hubble is likely to re-enter the
  atmosphere in the 2033 to 2034 timeframe. As such, NASA anticipates that a
  mission would need to take place by 2032"; the request to industry for a
  boost, servicing, or a controlled re-entry.
- <https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-100/>:
  M100 is 56 million light-years away.
- <https://science.nasa.gov/resource/two-comet-shoemaker-levy-9-impact-sites-on-jupiter-1994/>:
  the ring round one impact site (fragment G, 18 July 1994) "about the size
  of the Earth". That site is not among those NASA lists in the picture the
  page shows, and the page does not say it is.
- <https://science.nasa.gov/missions/hubble/how-historic-jupiter-comet-impact-led-to-planetary-defense/>:
  "The best images, though, came from Hubble".
- <https://science.nasa.gov/missions/hubble/hubble-goes-high-def-to-revisit-the-iconic-pillars-of-creation/>:
  the pillars "about 5 light-years tall".
- <https://science.nasa.gov/missions/hubble/hubbles-deepest-view-ever-of-the-universe-unveils-earliest-galaxies/>:
  the Ultra Deep Field's patch is "just one-tenth the diameter of the full
  Moon".
- <https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubble-deep-fields/>:
  "roughly 3,000" galaxies in the first Deep Field, where NASA's timeline
  says "at least 1,500"; the page says "at least 1,500".
- <https://science.nasa.gov/mission/hubble/overview/faqs/>: turning "at about
  the speed of a minute hand on a clock"; no way to service it now; mirrors
  deep in the tube to keep particles off.
- <https://science.nasa.gov/mission/hubble/overview/why-have-a-telescope-in-space/>
  and <https://science.nasa.gov/mission/hubble/observatory/hubble-vs-webb/>:
  why above the air; Hubble and Webb compared.
- <https://www.nasa.gov/mission/sts-31/>: the launch time, the crew of five,
  the 380-statute-mile orbit (the timeline's "about 610 km up").
- <https://science.nasa.gov/mission/hubble/observatory/missions-to-hubble/deployment/>:
  after the release "Discovery and Hubble orbited Earth together for about
  two days". So the stretch drawn for 26 April 1990 is Hubble flying free
  with the Shuttle nearby, not the release itself, and the page says so.
  NASA's pages give no time of day for the release.

Where NASA's pages disagree, the page uses words every one of them supports,
or names the figure's owner and date:

- **Lap and height.** NASA: "about 95 minutes" and "about 483 km", undated.
  The page gives 97 minutes and 615 km "from JPL's record of the orbit on 26
  April 1990" and 94 minutes and 466 km for 30 November 2026, and quotes
  NASA's 95 beside the first.
- **Turning.** NASA's FAQs: "about the speed of a minute hand on a clock",
  with "14 minutes" and "about 15 minutes" for a quarter turn; By the
  Numbers: "~1 degree per minute". The page gives no time: "NASA ... says it
  turns to a new target about as fast as the minute hand of a clock".
- **Size.** Length 13.2 m or "43 feet (13 m)"; width 4.3 m or 4.2 m; mirror
  828 kg or "1,800 pounds (818 kg)". The page says "about 13 metres", "a
  little over 4 metres" and "more than 800 kilograms".
- **Solar power.** "about 5,500 watts" or "> 5,200 watts": "more than 5,000".
- **Gyroscopes.** The 4 June 2024 release keeps "another gyro available for
  future use"; the undated design page says "The other two are held in
  reserve". The page reports the release, with its date.
- **The end.** NASA's FAQs still say "not expected to re-enter ... until the
  mid 2030s at the earliest" and that "A propulsion module will eventually be
  attached". The 30 October 2026 release says 2033 to 2034. The page reports
  the release, with its date, and the design page's forecast with the date
  it was read.
- **Orbits so far.** See "Laps: not counted", above.
- **The first Deep Field.** "roughly 3,000" galaxies (deep-fields page) or
  "at least 1,500" (timeline): the page says "at least 1,500".
- **The Ultra Deep Field.** "nearly 10,000", "an estimated 10,000" or
  "10,000" galaxies: "about 10,000". Its smallest, reddest galaxies "may be"
  from 800 million years after the start: the page keeps the "may".
- **Papers.** "23,000", "More than 23,000", "almost 23,000": "about 23,000".
- **M100's distance.** 56 million light-years on NASA's Messier page; "tens
  of millions" in the 1994 release. The page says 56 million and links the
  Messier page.
- **The Pillars.** "about 5 light-years tall" (2015 release) or "roughly 4 to
  5" (NASA's Messier 16 page,
  <https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-16/>);
  6,500 light-years (the picture's page) or
  7,000 (Messier 16). The page says "four or five" and "6,500 to 7,000 ...
  (NASA's pages give both figures)" and links both.

The teacher box cites one standard, NGSS MS-PS4-2: "Develop and use a model
to describe that waves are reflected, absorbed, or transmitted through
various materials"
(<https://www.nextgenscience.org/pe/ms-ps4-2-waves-and-their-applications-technologies-information-transfer>).
Two others in an earlier draft were dropped: 4-PS4-2 is about light entering
the eye, and MS-ESS1-2 about gravity, neither of which this page teaches.
