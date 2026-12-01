# New Horizons model, worlds, trajectory and stills

`new-horizons.glb`, `charon.glb`, `arrokoth.glb`, `og-cover.png`,
`poster.webp` and `poster-800.webp` are built by
`tools/build-new-horizons-model.py` from NASA's own models.
`trajectory.json` has its own builder, `tools/build-new-horizons-trajectory.ts`.

## Sources and credit

All three models are from NASA Science, made by NASA Visualization Technology
Applications and Development (VTAD). The raw downloads are not kept in this
repository.

| Model | Page | Direct file | Bytes | SHA-256 |
| --- | --- | --- | --- | --- |
| Spacecraft | [New Horizons 3D Model](https://science.nasa.gov/resource/new-horizons-3d-model/) | `https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/n/New_Horizons.glb` | 3,293,532 | `cf152d8cea17c4a83711041cb0d29ca1d980bfafa084ada2656569ea92cdd73f` |
| Charon | [Charon 3D Model](https://science.nasa.gov/resource/charon-3d-model/) | `https://science.nasa.gov/wp-content/uploads/2023/09/Charon_1_2.glb` | 473,760 | `3677525ff10e15f3d9cd0f0152801ed27ac3c277f8aad15056fe01cba20b2dbe` |
| Arrokoth | [Arrokoth 3D Model](https://science.nasa.gov/resource/arrokoth-3d-model/) | `https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/a/Arrokoth.glb` | 302,124 | `80486a1be95bcecc8deabb9767837bf00969a36c6f10175c91a905d7bfe85ac0` |

Pluto itself is the Grand Tour's model, `public/assets/planet-models/pluto.glb`,
from the same NASA team.

Rebuild everything but the trajectory:

    /opt/homebrew/bin/blender --background \
      --python tools/build-new-horizons-model.py -- /tmp/New_Horizons.glb \
      --charon /tmp/Charon_1_2.glb --arrokoth /tmp/Arrokoth.glb

## The spacecraft (`new-horizons.glb`)

NASA's mesh is small and clean: 8,268 triangles in five meshes, one per
material. Nothing was thinned or redrawn.

What was changed:

- **Split into ten named parts** by sorting each connected piece of NASA's
  meshes by where it sits. No vertex was moved within a part.
- **Scaled up by 1.1124** so the dish is its published 2.1 m across; NASA's
  file draws it 1.89 m.
- **Re-oriented and re-centred** to the axes below.
- **Materials.** NASA's gold foil is fully metallic, which draws black
  without surroundings to reflect. In the file it is 55% metallic so that it
  still reads as gold anywhere. The page goes further: `new-horizons.js`
  gives the foil alone a small painted sky to reflect (dark, with a warm Sun
  and a cool glow) and turns its metalness back up, so the crinkles catch the
  light as foil does. That sky is invented; it is the only thing the foil
  reflects.
- **Textures** resized (1024 px for the main sheet, 512 and 256 for the
  others) and stored as WebP at quality 80.
- **Geometry** quantized and Meshopt-packed with
  `gltf-transform meshopt --level medium`, as the planet models are.

Which piece is which instrument follows the labelled drawings on the
mission's own site, <https://pluto.jhuapl.edu/Mission/Spacecraft.php#Payload>
(`images/Payload-FULL.jpg` and one drawing per instrument). The last column
says whether the page offers the part in its picker:

| Node | What it is | Triangles | On the page |
| --- | --- | --- | --- |
| `HighGainAntenna` | The dish, its foil-backed cone, feed, subreflector and struts, and the two smaller antennas stacked above | 3,778 | yes |
| `RTG` | The generator, its mount and the heat shield between it and the body | 707 | yes |
| `LORRI` | The telescope's opening in the wall opposite the RTG, with its door open beside it | 607 | yes |
| `Ralph` | The box with the large round cover, on one flank | 345 | yes |
| `Alice` | The box above Ralph | 104 | yes |
| `SWAP` | The box on the other flank | 374 | yes |
| `PEPSSI` | The small bracket on the top deck above SWAP | 100 | yes |
| `DustCounter` | Two panels side by side on the lower deck | 20 | no: not proved |
| `Thrusters` | The thruster pods at the body's corners | 940 | no: not proved |
| `Bus` | Everything else: the body, its louvres, the launch ring, the star trackers | 1,293 | yes |

Each has a `Hotspot_<name>` empty on its surface for the page's markers.

**How each offered part was proved (30 November 2026).** NASA's mesh carries
no labels, so every part was named by where it sits. To check that, NASA's
file was downloaded again (same SHA-256 as above), split by the builder,
each part painted a flat colour and rendered from the viewpoint of the
mission's drawing. Seen from the camera wall with the dish up, the drawing
and the render agree: SWAP on the left flank and PEPSSI on the top deck above
it; LORRI's opening in the camera wall, left of centre; Ralph, with its large
round cover, on the right flank and Alice above it; the dish on top; and the
finned generator out of the back, which NASA's own caption calls "a large
cylinder, a radioisotope thermoelectric generator, [that] sticks out of the
side" (<https://science.nasa.gov/resource/new-horizons-radioisotope-thermoelectric-generator-2>).
The test holds each hotspot to those places.

**Not proved, so not on the page.**

- `DustCounter`. The mission's drawing puts the Student Dust Counter on the
  lower deck near the camera wall, towards Ralph. NASA's model has several
  slatted panels on that deck and the builder picked one pair of them; the
  drawings do not show which panel is the dust counter and which are heat
  vents. The node stays in the file, but the page has no button or marker
  for it. The page still says, in words, that students built a dust counter.
- `Thrusters`. The mission says there are 16 thrusters in eight places, but
  no labelled drawing of where was found, so the pods the builder picked are
  not confirmed. The thrusters are described in the body's card instead.
- The star trackers are not picked out either: the mesh does not say which
  pieces they are.

The mission's pages give no dimensions for the body or the instruments, so
only the dish is held to a published size. The page says so in its science
note.

### Axes and units

glTF space, right-handed, 1 unit = 1 metre, origin on the dish axis at the
middle of the body's height.

- `+Z`: the dish's boresight.
- `+X`: the wall the cameras look out of.
- `-X`: the RTG.

The page stands the model up (`rotation.x = -90 degrees`) so the dish faces
the light.

## Charon and Arrokoth (`charon.glb`, `arrokoth.glb`)

NASA's meshes and maps unchanged in shape: 5,184 and 5,576 triangles. Their
maps are stored as WebP (Charon 1024 x 512, Arrokoth 1024 x 1024) and the
geometry is Meshopt-packed. 60 KB each.

- **Pluto** is the Grand Tour's model, tilted to the IAU pole (right
  ascension 132.993, declination -6.163 degrees) and turned so that longitude
  0 faces Charon (`FACING.pluto`). Checked on 30 November 2026:
  - NAIF's `pck00011.tpc` gives Pluto's prime meridian as
    302.695 + 56.3625225 degrees a day. With Horizons' positions that puts
    Charon over longitude 1.46, latitude 0.00 at the flyby, so "longitude 0
    faces Charon" is the IAU frame to within a degree and a half.
  - The model's map has longitude 0 at its centre and 180 at its edges, north
    up (read from the mesh's texture coordinates, which the test decodes).
  - The USGS Gazetteer puts Sputnik Planitia at 19.51 N, 178.69 E and
    Tombaugh Regio at 7.62 N, 183.22 E. Sampled in headless Chrome, the map
    is bright there (about 204 of 255) and dark across Belton Regio on the
    equator to its west (38 to 48), as the real Pluto is.
  - From Horizons, New Horizons flew in over longitudes 159 to 182 at about
    40 N during its last twelve hours: the heart's side.
- **Charon** is drawn as a plain grey ball, 606 km in radius beside Pluto's
  1,188.3 km. `charon.glb` is still in this folder but the page no longer
  loads it. Checked on 30 November 2026:
  - Longitude looked right. Several named features (USGS Gazetteer) fall on
    matching marks if the middle of the map is longitude 0 with east to the
    right: Butler Mons (9.48 S, 38.74 E) is a bright patch within 5 pixels of
    where that puts it. The page's old turn put the middle of the map toward
    Pluto to within a degree, and NAIF's frame puts Pluto over Charon's
    longitude 1.46.
  - Latitude did not. NASA's mesh maps the picture by the sine of latitude
    (v = (1 - sin lat) / 2, in NASA's original file as well as ours), while
    the features sit in the picture where a map with evenly spaced latitudes
    would put them. If so the model draws mid-latitude features up to about
    18 degrees too near the equator. Only one or two features could be
    measured cleanly, which is not enough to prove the picture's projection
    and re-wrap it, so the map is not shown at all.
- **Arrokoth** is scaled to 35 km long, the length the mission gives. NASA's
  map of it is black and white; the
  page tints it red-brown, since the mission describes it as red, and the
  exact colour is ours. The page does not turn it or light it as it really
  was: its spin and the direction of the Sun are not drawn. The camera moves
  round a still model in a light chosen to show its shape.

## Trajectory (`trajectory.json`)

Built from JPL Horizons, target `-98` (New Horizons), geometric states in the
ecliptic-of-J2000 frame, times in UTC:

    bun tools/build-new-horizons-trajectory.ts

Days count from 2006-01-19 00:00 UTC, the day of launch. Horizons' path
starts at 19:50 UTC, fifty minutes after lift-off, and runs to 2050.

**Measured, then predicted.** Horizons' trajectory for `-98` is the mission's
own navigation solutions joined end to end. Its record
(<https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=-98&MAKE_EPHEM=NO>)
reads "tracking data cut-off July 20, 2026"; the builder reads that date from
the record and writes it to `trackedTo`. Every position after it is a
prediction. The page says so in its science note, beside the hero figure and
under the "right now" figures.

| Key | What | Sampling |
| --- | --- | --- |
| `cruise` | Heliocentric position (AU) and speed (km/s), launch to September 2015 | Six-hourly for four days, daily to April 2006, then every 4 days |
| `deep` | The same, 2015 to December 2049 | Every 30 days |
| `speed` | Heliocentric speed, launch to September 2015, for the chart | Six-hourly for ten days, then every 10 days; every 2 hours for 3 days either side of Jupiter |
| `departure` | Path relative to Earth's centre (km) and speed, the Moon's orbit, the moment the spacecraft was as far away as the Moon, and the direction of the Sun | Path every 10 minutes for six hours, then every 30 minutes to 12:00 on 21 January |
| `jupiter` | Path relative to Jupiter's centre (km), closest approach, and Io, Europa, Ganymede and Callisto (501 to 504) | Path hourly for 2.75 days either side |
| `flybys` | Speed and heading relative to the Sun 30 days before and after Jupiter, peak speed, and the angle between those two headings | |
| `encounter` | The flight through the Pluto system, relative to the system's barycentre (km): the path; Pluto (999), Charon (901), Styx (905), Nix (902), Kerberos (904) and Hydra (903); closest approaches; when the spacecraft was in Pluto's and Charon's shadows | Path every 30 minutes from 27 hours before to 5 hours after, every 5 minutes within 4 hours of closest approach |
| `pluto`, `arrokoth` | Each world's heliocentric position through the mission (AU, every 60 days) and one whole orbit of it (180 points). `arrokoth.meet` is the closest approach, from the mission's flyby solution | |
| `trackedTo` | The last day of tracking data in Horizons' trajectory | |
| `checks`, `planetChecks` | Horizons values the tests hold the page's arithmetic to | |

A moon's rows, and Pluto's and Charon's, run on until they close an orbit, 72
samples a turn, so the page can draw each orbit whole. Everything in
`encounter` is measured from the barycentre, the point Pluto and Charon both
circle, which lies 2,132 km from Pluto's centre: outside Pluto.

`shadows` is geometry, worked out by the builder from Horizons' positions:
the Sun is so far away that each body's shadow is a cylinder of the body's own
radius, and the spacecraft is in it while it is behind the body and inside
that cylinder.

What it gives, against the published record:

| Event | This file (UTC) | Published |
| --- | --- | --- |
| As far from Earth as the Moon was that night (403,068 km) | 20 January 2006 04:21, 9.35 hours after lift-off | "in just nine hours" (NASA) |
| Jupiter, closest | 28 February 2007 05:43:43, 2,304,505 km from the centre | 05:43:40, 2.3 million km |
| Pluto, closest | 14 July 2015 11:48:28, 13,676 km from the centre: 12,488 km above the surface | 11:49, 12,500 km; 13,691 km from the centre in the mission's first paper |
| Charon, closest | 12:02:21, 29,432 km from the centre: 28,826 km above the surface | 28,800 km |
| In Pluto's shadow | 12:44:20 to 12:55:22 | not checked |
| In Charon's shadow | 14:14:27 to 14:17:49 | not checked |
| Arrokoth, closest | 1 January 2019 05:33:22, 3,537 km, passing at 14.44 km/s | 05:33, about 3,500 km; Horizons' record for the solution says 3,537.7 km at 05:33:22 |

**Two times for Pluto.** NASA's mission page gives 11:49 UT, and Horizons'
own schedule note gives 11:49:57, the planned time. The trajectory Horizons
now serves was rebuilt after the flyby and passes closest at 11:48:28. The
page uses 11:48 and says in its science note that NASA's page says 11:49.

**How far Jupiter bent the path.** There is no single number. The headings
relative to the Sun 30 days before and after differ by 12.9 degrees
(`flybys.jupiter.turnDeg`), but that grows with the window (14.4 degrees at 60
days) because the Sun bends the path too. Against the same flight coasting
with no Jupiter, the heading changes by 11.6 to 11.8 degrees; relative to
Jupiter itself the path turns 15.9 degrees. The page says "more than ten
degrees", which all three support. The speed the pass added, about 14,000
km/h, and the three years it saved are NASA's figures, and the page says so.

NASA's mission page also says, in one place, that the spacecraft flew
"about 4,800 miles (7,800 kilometers) above the surface of Pluto"; the same
page gives 7,800 miles (12,500 kilometres) elsewhere, which is what Horizons
gives and what the page uses.

**Worked out here, and said to be on the page.** The shadow times, the
Jupiter bend, the fourteen minutes between Pluto and Charon, the speed
through the Pluto system, the time to cross the moons' orbits, the signal
times, the strength of sunlight at Pluto, the crossing marks on the speed
chart and the "right now" figures are arithmetic on Horizons' path with no
figure from the mission to hold them to. The page's science note lists them
under "Worked out here", and the test repeats each sum from this file.

**Crossing the planets' orbits.** These are not in the file: `orbitCrossing`
in `new-horizons-mission.js` finds the day the spacecraft was as far from the
Sun as a planet's orbit is in the direction it was flying, using JPL's
approximate elements. It gives 7 April 2006 for Mars, 18 March 2011 for
Uranus and 25 August 2014 for Neptune, the dates the mission gives, and 6
June 2008 for Saturn where the mission gives 8 June; the page says only
"2008".

**Arrokoth.** Horizons holds two orbits for Arrokoth, (486958) 2014 MU69.

- Target `486958` is JPL's orbit fitted to telescope sightings. It runs for
  centuries, so the page uses it for Arrokoth's path round the Sun. At the
  moment of the flyby it is 22,040 km from the spacecraft: the same place at
  the scale of the solar system, and no good for a close-up.
- Centre `@2486958` is the mission's own reconstruction of the flyby
  (`NavSBE_2014MU69_od159`, 1993 to 2034). The spacecraft relative to it
  passes closest at 05:33:22 UTC, 3,537 km away, at 14.44 km/s. The builder
  takes the time and distance from this, and the page's "05:33 UTC" and
  "about 3,500 kilometres" rest on it; the mission's own pages give the same.

A real close-up path past Arrokoth could therefore be drawn from Horizons.
The page does not draw one yet: the Arrokoth chapter is a portrait of the
model, with no flight path, and the page says so.

## What the page draws that is not in these files

- **Planets in the wide views** use JPL's approximate orbital elements
  (`public/mission-orbits.js`), checked against `planetChecks`.
- **Earth** is a ball with the Light Study's day map
  (`public/assets/earth/day-2k.webp`, NASA imagery), tilted 23.44 degrees and
  turned to Greenwich sidereal time, so the right side of it faces the Sun at
  launch. Checked on 30 November 2026: the map is plate carree centred on
  Greenwich (sampled in headless Chrome: Florida, the Sahara, the Amazon,
  Australia and Greenland are land where they should be, with sea either side
  of Florida), the page's sphere puts Greenwich on its +X with east toward
  -Z, and the sidereal-time formula is the US Naval Observatory's
  (<https://aa.usno.navy.mil/faq/GAST>). The test repeats the geometry and
  pins the map by its SHA-256. There is no dot for the launch site: no NASA
  page gives the pad's coordinates, so the marker was removed. Its blue rim
  is drawn, not measured.
- **Jupiter** is the Grand Tour's model on its IAU pole. It spins at its
  real rate from an arbitrary start, so its clouds are not where they really
  were; no card or label points at a feature on it, and the page says so. Its main ring is
  two hairlines at NASA's radii for it, 123,000 and 128,940 km
  (<https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupringfact.html>).
- **Radii and poles.** Earth 6,371 km, Jupiter 71,492 km, Pluto 1,188.3 km
  and Charon 606 km are the values in Horizons' records for each body; the
  poles of Jupiter and Pluto are those in NAIF's `pck00011.tpc`.
- **The live range from Earth** is rounded to the nearest 10,000 km. Worked
  out between thirty-day samples, with Earth from approximate elements, it is
  within about 1,500 km of Horizons' own figure in 2026 and 2027 and within
  about 5,000 km by 2035.
- **The Kuiper Belt** is 2,600 dots from a fixed random seed, thickest
  between 39 and 48 AU and thinning beyond 50. They are not real objects, and
  the page says so.
- **Pluto's haze** is two thin shells that glow when the Sun is behind them.
  The real haze does this, and is blue, but it is far fainter than drawn.
- **The shadows** of Pluto and Charon are faint tubes. A shadow in space
  cannot be seen from outside.
- **The Sun from Pluto** is a glow many times wider than its real disc, which
  from there is a point.

## Stills

`og-cover.png`, `poster.webp` and `poster-800.webp` are Cycles renders of the
finished spacecraft model over a star field (seed 2015): 160 samples,
denoised, AgX, over a flat `#050810` sky. Cycles uses the file's own
materials, so the foil is less mirror-like than on the page.

| File | Size | Notes |
| --- | --- | --- |
| `new-horizons.glb` | 222 KB | |
| `charon.glb` | 58 KB | not loaded by the page |
| `arrokoth.glb` | 59 KB | |
| `trajectory.json` | 130 KB | |
| `og-cover.png` | 242 KB | 1200 x 630 |
| `poster.webp` | 34 KB | 1600 x 1000 |
| `poster-800.webp` | 16 KB | 800 x 500 |

## Sound

There is none. New Horizons carried no microphone, and no recording made by
it was found under a licence that could be checked, so the page has no sound
switch and plays nothing.
