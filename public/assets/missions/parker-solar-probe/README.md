# Parker Solar Probe trajectory, model and stills

This folder holds the Parker Solar Probe page's path (`trajectory.json`), its
spacecraft (`parker-solar-probe.glb`) and its three stills. The page is
`public/missions/parker-solar-probe.html`.

## Trajectory (`trajectory.json`)

Built by `tools/build-parker-solar-probe-trajectory.ts` from JPL Horizons,
target `-96` (Parker Solar Probe), geometric states in the ecliptic-of-J2000
frame, times in UTC:

    bun tools/build-parker-solar-probe-trajectory.ts

Days count from 2018-08-12 00:00 UTC, the day of launch. Horizons' path
starts at 08:17 TDB, three quarters of an hour after the 07:31 UTC lift-off.

**How far the tracking goes, and what the page does about it.** Horizons'
record for `-96` (revised 3 November 2026,
<https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=-96&MAKE_EPHEM=NO>)
says: "Fit to post-launch tracking data through 2026-Sep-29. Reference
planning trajectory for subsequent times." It ends on 1 January 2030. The
build reads that date from the record and stores it as `tracking`. Every
position after 29 September 2026 is therefore a prediction, and the page
calls it one wherever it shows one:

- the figures the markup ships, for midnight UTC on 1 December 2026 ("Where
  JPL predicts it will be", "A forecast, not a measurement");
- the live "right now" figures, which `live()` in
  `parker-solar-probe-mission.js` marks `predicted` for any moment after the
  tracked day;
- the next close pass ("Next close pass, predicted") and the scene's "now,
  predicted" label;
- the science note, which gives the date.

The file is sampled to 22:00 UTC on 31 December 2029. After that `live()`
holds the last day and reports `ended`, and the page says "JPL's planned
path for the spacecraft ends on 31 Dec 2029. These figures are for that
day." Rebuild the file when Horizons has a new solution: the tracked day
moves forward with it. The markup ships dated figures because this
spacecraft's speed changes sixteen-fold over each orbit and a stale "right
now" would be wrong within the hour.

**Where JPL's path and the mission's reports differ.** The record lists the
files the trajectory is stitched from. From launch to 25 June 2025 it is
`spp_nom_20180812_20251001_v041_RO8`, and the files named `spp_pred_…_od…`
only start there. That is all the record says about it. Checked against
what the mission reported, that first file matches to the minute up to the
seventh Venus flyby (perihelion 17 at 23:28 UTC on 27 September 2023, 7.26
million km above the surface at 394,736 mph, as NASA's blog gave them) and
then differs: it passes Venus at 376 km, the figure NASA gave before the
flyby, where Johns Hopkins APL reported about 387 km afterwards, and it
reaches perihelia 22 and 23 at 11:40 and 22:25 UTC where NASA gave 11:53 and
22:42. Why is not known here: neither JPL's record nor the mission says.
The page states the same things and no more: its science note names the
file, gives both sets of numbers with their sources, and says its clock
shows JPL's path while its words give the mission's reports.

| Key | What | Sampling |
| --- | --- | --- |
| `path` | Heliocentric position (AU) and speed (km/s), launch to the end of 2029 | By angle round the Sun: a sample every five degrees, so minutes apart at closest approach and days apart at the far end. Each closest pass keeps its own moment. |
| `perihelia` | Every closest pass: number, day, distance from the Sun's centre (km), top speed | Found on a two-hour grid, refined on two-minute steps |
| `aphelia` | Every farthest point: day, distance (AU), speed | Two-hour grid |
| `venusFlybys` | The seven flybys: day, distance from Venus's centre and altitude (km), the orbit's period before and after (days) | One-minute steps for three hours either side |
| `orbits` | The seven orbits the flybys set up: first and last day, period, closest distance, top speed | |
| `venus` | The seventh flyby relative to Venus's centre (km) | One minute apart for half an hour either side, five minutes beyond, three hours each way |
| `passes.first`, `passes.closest` | Perihelion 8 (the first inside the corona) and perihelion 22 (the first at the final distance) relative to the Sun's centre (km), with speed | Ten minutes apart within twelve hours, an hour apart to two days |
| `launch` | Earth's and the spacecraft's speed round the Sun ten days after launch, and how fast and which way it had left Earth | |
| `tracking` | The last day of tracking the path is fitted to, the first mission day that is a prediction, and the date of Horizons' record | Read from Horizons' record for `-96` |
| `checks`, `planetChecks` | Horizons values the tests hold the page's arithmetic to | |

Far from the Sun two samples can be nine days apart, and a straight line
between them cuts inside the orbit. So `at()` in
`parker-solar-probe-mission.js` reads positions and speeds off the smooth
curve through the four samples round the moment asked for. Against Horizons
that is good to about 0.02 per cent in distance and 0.1 per cent in speed
(`checks`). The live figures use it, and the page draws the wide loops
through two extra points from it between each pair of samples, so a
five-degree chord does not show as a corner.

What it gives, against the published record:

| Event | This file | Published |
| --- | --- | --- |
| Venus flyby 1 | 2018-10-03 08:44 UTC, 2,429 km up | 3 October 2018, 08:44 UTC (Horizons' record) |
| Passes Helios 2's record | 2018-10-29 17:05 UTC | 29 October 2018, about 1:04 p.m. EDT (17:04 UTC), 26.55 million miles from the surface (NASA) |
| Perihelion 1 | 2018-11-06 03:27 UTC, 24.82 million km from the centre | 6 November 2018, 03:27 UTC |
| Venus flyby 3 | 2020-07-11 03:23 UTC, 833 km up | 11 July 2020, 834 km |
| Edge of the corona | 18.8 solar radii above the surface reached 2021-04-28 09:27 UTC | 28 April 2021, at 18.8 solar radii (NASA) |
| Perihelion 8 | 2021-04-29 08:46 UTC, 14.98 solar radii above the surface | "just beneath 15 solar radii" (NASA) |
| Edge of the corona, the paper | the same point, 13.08 million km above the surface | "At 09:33 UT on 28 April 2021 … 13 million km above the photosphere" (Phys. Rev. Lett. 127, 255101) |
| Perihelion 17 | 2023-09-27 23:28 UTC, 7.26 million km above the surface, 176.46 km/s | 27 September 2023, 7:28 p.m. EDT, 4.51 million miles (7.26 million km), 394,736 mph (NASA blog) |
| Venus flyby 7 | 2024-11-06 18:43 UTC, 376 km up | Planned: 233 miles (376 km) (NASA, 4 November 2024). Flown: "within 240 miles (about 387 kilometers)" (Johns Hopkins APL, 8 November 2024) |
| Perihelion 22 | 2024-12-24 11:40 UTC, 6,862,560 km from the centre, 6,166,860 km above the surface, 190.77 km/s | 24 December 2024, 6:53 a.m. EST (11:53 UTC), 3.8 million miles (NASA gives 6.1 million km in 2024 and 6.2 million km from June 2025) from the surface, about 430,000 mph (NASA gives both 692,000 and 687,000 km/h) |
| Perihelion 23 | 2025-03-22 22:25 UTC | 22 March 2025, 22:42 UTC (NASA blog) |
| Perihelion 29 | 2026-09-04 14:31 UTC | 4 September 2026 (NASA blog) |
| Perihelion 30 | 2026-12-02 00:44 UTC, a prediction | Not yet flown when this was written |

Where they differ:

- **The seventh Venus flyby.** The page's words say the mission "reported
  that it passed within about 387 kilometres". The scene's clock reads 376
  km at the lowest point, labelled "on JPL's path", because that is what
  JPL's file holds. The science note gives both, with their sources.
- **Time of the closest pass.** Horizons puts perihelion 22 at 11:40 UTC;
  the mission gave 11:53. The page gives the day in its text, lets the clock
  show Horizons' time, and gives both times in its science note.
- **Height of the closest pass.** NASA gives 3.8 million miles, converted
  to 6.1 million km in its 2024 posts and 6.2 million km from June 2025.
  Every pass on the final orbit in this file is 6.158 to 6.167 million km,
  which rounds to 3.8 million miles and 6.2 million km. The page says "six
  million km" in its heading and gives 6.2 million as "NASA's figure".
- **Top speed.** Horizons gives 190.8 km/s relative to the Sun (687,000
  km/h). NASA rounds to "430,000 miles per hour" and converts that to
  692,000 km/h in some posts and 687,000 in others. The page gives 191 km/s
  as "on JPL's path", and NASA's 430,000 miles an hour as "about 690,000
  kilometres an hour".
- **Shield width.** APL says about 2.3 m, NASA 2.4 m. The page says "more
  than two metres".
- **Live figures.** `at()` is good to about 14,000 km in distance from the
  Sun far out, and the distance from Earth, which uses approximate
  elements for Earth, to about 17,000 km. The page shows both to three
  figures and says why in its science note.
- **Fastest ever.** "NASA says nothing people have built has ever moved
  faster" is
  NASA's "faster than any human-made object has ever moved" (27 December
  2024).
- **Distances** are given from the Sun's centre in the wide views and the
  chart, and above the surface for the close passes, using a solar radius of
  695,700 km. The page says which each time.

## What the page draws that is not in this file

- **Planets in the wide views** use JPL's approximate orbital elements
  (`public/mission-orbits.js`), checked against `planetChecks`.
- **Venus** is the Grand Tour's NASA model
  (`public/assets/planet-models/venus.glb`), on its IAU pole, turning
  backwards. The thin glow round its edge is drawn so the night side has an
  outline; it is not a measurement.
- **The Sun's surface** is a shader: boiling cells and a darker, redder
  edge. It is an illustration and is not made from any image of the Sun.
- **The corona** is a shader on one sheet that always faces the camera:
  streamers gathered round the Sun's equator, fading with distance. The real
  corona is far fainter against the Sun than this.
- **The edge of the corona** on 28 April 2021 is three wavy hoops. They all
  pass through the one measured point, where the path was 18.8 solar radii
  above the surface. Everything else about their shape is a guess, and the
  label says so.
- **The field lines and switchbacks** in "What it found" are a drawing of
  the idea: no line is measured, and the scene carries a label saying so.
- **The shadow tube** behind the heat shield is as wide as the shield and
  runs straight back. The real shadow narrows very slightly, because the Sun
  is not a point. Its label reads "Edge of the shadow · a drawing".

The page's science note lists all of these as drawn, not measured, Venus's
glow and the shape of the shadow included, and the cards for the shield,
the corona, the closest pass and "What it found" each say what in their
scene is a drawing.

## Spacecraft model (`parker-solar-probe.glb`) and stills

Built by `tools/build-parker-solar-probe-model.py` from NASA's own model:

    curl -L -o /tmp/PSP.glb \
      https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/p/s/PSP.glb
    /opt/homebrew/bin/blender --background \
      --python tools/build-parker-solar-probe-model.py -- /tmp/PSP.glb

- Source: [Parker Solar Probe 3D Model](https://science.nasa.gov/resource/parker-solar-probe-3d-model/),
  NASA Science (6,600,152 bytes, SHA-256
  `d161bfdbff2d768d2d2ef6401312a1c1e573443e26dc937aa0c67557991bb88c`).
- Credit: NASA Visualization Technology Applications and Development (VTAD).
  The raw download is not kept in this repository.

### What was changed

- **Sorted into nine named parts.** NASA's file has thirteen meshes that do
  not line up with what the page talks about (one mesh, `Instruments`, holds
  the face of the heat shield, the cup, the solar cells and the camera). Each
  connected piece of every mesh is assigned to a part by which mesh it came
  from and where it sits. No vertex was moved.
- **Turned half a turn and re-centred**, so the shield faces glTF +Z and the
  origin sits on the shield's axis a third of a metre behind NASA's. Not
  rescaled.
- **Materials.** NASA's foil and bare metal are fully metallic, tuned for a
  reflection map, and draw black without one. They are set mostly diffuse
  here. On the page the foil and metal are given a small painted sky to
  reflect (`paintFoilSky` in `parker-solar-probe.js`).
- **Textures** kept once each (NASA's file carries two of them twice),
  the colour map halved to 1024 pixels, and all stored as WebP.
- **Geometry** quantized and Meshopt-packed with
  `gltf-transform meshopt --level medium`, as the planet models are. Nothing
  was thinned: 39,245 triangles, as NASA drew it.

### Parts

| Node | What it is | Triangles | How it was told apart |
| --- | --- | --- | --- |
| `HeatShield` | The thermal protection system and its mounting plate | 2,072 | NASA's `heatShield_Mounting` mesh and the one wide disc in front of it |
| `SolarProbeCup` | The Faraday cup and its bracket | 1,560 | Everything beyond the shield's edge on the cup's side |
| `SolarArrays` | Both panels, their backing and their arms | 2,144 | NASA's three solar-array meshes and the cell faces beside them |
| `CoolingSystem` | The radiators, their frame and the truss that carries the shield | 10,526 | NASA's two cooling-system meshes and the struts ahead of the body |
| `ElectricAntennas` | The four whip antennas and their hinges | 1,608 | NASA's `electricAntennas` mesh and the fittings at the shield's rim |
| `MagnetometerBoom` | The boom and the sensors along it | 1,470 | NASA's `boom` mesh and what lies along it |
| `HighGainAntenna` | The dish and its mount | 298 | NASA's `HGA` mesh and the piece that holds it |
| `WISPR` | The camera's opening | 294 | By position: see below |
| `Bus` | The body and everything else | 19,273 | The rest |

Each has a `Hotspot_<name>` anchor beside it for the page's markers.

**The page does not offer `WISPR` as a part.** NASA's mesh does not label
its instruments. The node named `WISPR` is a tilted opening in the foil
shroud beside the dish, picked out by position alone. Johns Hopkins APL's
two labelled pictures of the spacecraft
(<https://parkersolarprobe.jhuapl.edu/Spacecraft/PSP_InstrumentsRamFacing080218.jpg>,
<https://parkersolarprobe.jhuapl.edu/Spacecraft/PSP_InstrumentsAntiRamFacing080218.jpg>)
show the camera on the side facing the direction of travel and the dish on
the side facing away, so a piece beside the dish cannot be shown to be the
camera. The node stays in the file; `PARTS` leaves it out, and the page's
science note says the camera is not in the picker. The other eight parts
are each named and placed in those pictures (thermal protection system,
Solar Probe Cup, solar array wings, solar array cooling system, FIELDS
antennas, FIELDS magnetometers on the boom, high gain antenna; the body is
what they are fixed to), and the tests hold each anchor to that layout.
The other instruments on the body (the two SPAN analysers and the two
particle detectors) are left in `Bus`.

Solar panels are drawn spread out, as NASA's model has them. Near the Sun the
real ones fold back into the shield's shadow; the page says so.

### Axes

glTF, metres: the heat shield faces +Z and the boom trails along -Z; the
solar panels lie along X; the Solar Probe Cup is on -Y.

### Fidelity

| | Model | Published |
| --- | --- | --- |
| Heat shield, across | 2.25 m by 2.33 m | about 2.3 m (Johns Hopkins APL); "8 feet (2.4 meters)" (NASA) |
| Heat shield, thickness | 0.126 m | 0.114 m |
| Shield face to the back of the body | 3.2 m | "about 3 meters tall" |
| Body, across | about 1.0 m to 1.2 m | "about 1 meter in diameter below the cooling system" |
| Solar panel | 1.13 m by 0.69 m | 1.1 m by 0.7 m |

The page uses "more than two metres", the published 11.4 cm and "about
three metres". The figures in the Model column are the earlier builder's
measurements and are not quoted on the page.
NASA's two pages disagree on the launch mass (685 kg on NASA's mission page,
about 635 kg on APL's), so the page says "less than 700 kilograms". The
published temperatures for the Sun-facing side are of two kinds. Designed
for: "about 2,500 degrees Fahrenheit (about 1,400 degrees Celsius)" (NASA,
2018), 1,377 °C (APL), 2,600 °F or about 1,430 °C (NASA and APL, December
2024). Expected at the closest passes: "around 1,800 F (980 C)" (APL,
December 2024), "approximately 1,800 degrees Fahrenheit (1,000 degrees
Celsius)" (APL's spacecraft page), 870 to 930 °C (NASA, June 2025). None is
a reading taken on the shield. The page says "nearly 1,000 °C" at the
closest passes and "built to take about 1,400 °C", and calls them the
mission's estimates. The 30 °C behind the shield is NASA's 85 °F.

### Stills

`og-cover.png`, `poster.webp` and `poster-800.webp` are Cycles renders of the
model by the same script: 160 samples, denoised, AgX, over a flat `#050810`
sky with a star field of its own (seed 2018). The Sun lamp is dead ahead of
the shield, where the spacecraft keeps it, and orange; the rest of the
spacecraft is lit only by two blue lamps, so it reads as being in shadow.

| File | Size | Notes |
| --- | --- | --- |
| `trajectory.json` | 160 KB | |
| `parker-solar-probe.glb` | 606 KB | 39,245 triangles, three WebP textures |
| `og-cover.png` | 203 KB | 1200 x 630 |
| `poster.webp` | 30 KB | 1600 x 1000 |
| `poster-800.webp` | 14 KB | 800 x 500 |

## Sound

There is none. The mission has published its FIELDS instrument's
measurements of plasma waves played as sound ("Sounds of the Solar Wind",
Johns Hopkins APL, 2020), but only on a streaming site, with no file and no
licence that could be checked. NASA's Venus recording is a sonification made
for a video, not the measurement itself. So the page has no sound switch and
plays nothing, and its science note says so.

## People

The page names no individual, the probe's namesake included: the mission is
named after the scientist who predicted the solar wind, and the page leaves
the naming story out.
