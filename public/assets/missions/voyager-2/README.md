# Voyager 2 trajectory, stills and recordings

Voyager 2 is the same hardware as Voyager 1, so its page draws the same model:
`/assets/missions/voyager-1/voyager.glb`. There is no second GLB here, and a
reader who has flown one twin already has the other's spacecraft cached. That
model's source, changes, fidelity table, axes and node names are in
[the Voyager 1 README](../voyager-1/README.md); they apply unchanged. What
differs between the twins is where they went and what failed on the way, and
that is in the page's text (`PARTS` in `public/missions/voyager-2-mission.js`
uses the same node keys with Voyager 2's own descriptions), not in the mesh.

This folder holds what is Voyager 2's own: its path, its stills and its
recordings.

## Trajectory (`trajectory.json`)

Built by `tools/build-voyager-2-trajectory.ts` from JPL Horizons, target `-32`
(Voyager 2), geometric states in the ecliptic-of-J2000 frame, times in UTC:

    bun tools/build-voyager-2-trajectory.ts

Days count from 1977-08-20 00:00 UTC, the day of launch.

| Key | What | Sampling |
| --- | --- | --- |
| `cruise` | Heliocentric position (AU) and speed (km/s), launch to October 1989 | Daily in 1977, then every 4 days |
| `deep` | The same, 1989 to 2040 | Every 30 days |
| `twin` | Voyager 1's heliocentric position (Horizons `-31`), AU | Every 120 days |
| `speed` | Heliocentric speed, launch to 1990, for the chart | Every 10 days; every 2 hours for 3 days either side of each flyby |
| `jupiter`, `saturn`, `uranus`, `neptune` | Path relative to the planet's centre (km), closest approach, and the moons | Path every 30 minutes for 1.75 days either side, every 5 minutes within 4 hours of closest approach |
| `flybys` | Speed and heading 30 days before and after each pass, peak speed, and the angle the path turned through | |
| `checks`, `planetChecks` | Horizons values the tests hold the page's arithmetic to | |

Each planet's `moons` are Horizons ephemerides too, relative to the planet:
Io, Europa, Ganymede and Callisto (501 to 504); Enceladus, Tethys and Titan
(602, 603, 606); Miranda, Ariel, Umbriel, Titania and Oberon (705, 701 to
704); Proteus and Triton (808, 801). A moon's rows start with the pass and
run on until they close its orbit, 72 samples a turn, so the page can draw
the orbit whole. `closestKm` and `closestDay` are Voyager 2's nearest
approach to that moon.

What it gives, against the published record:

| Pass | Closest approach (UTC) | From the planet's centre | Published |
| --- | --- | --- | --- |
| Jupiter | 1979-07-09 22:28 | 721,375 km | 9 July 1979, 721,670 km |
| Saturn | 1981-08-26 03:24 | 160,691 km | 26 August 1981, 161,000 km |
| Uranus | 1986-01-24 17:58 | 107,154 km | 24 January 1986, 107,000 km |
| Neptune | 1989-08-25 03:55 | 29,236 km | 25 August 1989, 29,240 km |

Triton follows Neptune by five hours at 39,734 km (published: 39,800 km), and
Miranda is passed at 28,240 km (published: about 29,000 km).

## What the page draws that is not in this file

- **Planets in the wide views** use JPL's approximate orbital elements
  (`public/mission-orbits.js`), checked against `planetChecks`.
- **Planet globes** are the Grand Tour's NASA models
  (`public/assets/planet-models/`), turned to their IAU poles. Uranus's
  rotation is retrograde about that pole.
- **Rings** of Jupiter, Uranus and Neptune are hairlines at published radii
  (`GIANTS` in `voyager-2-mission.js`): Jupiter's main ring; Uranus's rings 6,
  5, 4, alpha, beta, eta, gamma, delta, lambda and epsilon; Neptune's Galle,
  Le Verrier and Adams rings. Their widths and brightness are not to scale:
  real ones would be invisible at this size. Saturn's rings are part of its
  model.
- **The heliosphere** is the same guess the Voyager 1 page draws
  (`public/mission-heliosphere.js`), here sized to pass through the two
  points where Voyager 2 crossed, 84 and 119 AU out. It does not also pass
  through Voyager 1's crossings (94 and 122 AU): the real bubble is not that
  simple, and the page says the shape is a guess.

## Stills

`og-cover.png`, `poster.webp` and `poster-800.webp` are Cycles renders of the
shared model, made by the Voyager model builder in its Voyager 2 mode:

    curl -L -o /tmp/Voyager.glb \
      https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/v/Voyager.glb
    /Applications/Blender.app/Contents/MacOS/Blender --background \
      --python tools/build-voyager-model.py -- /tmp/Voyager.glb --voyager-2

Source and credit are the model's: the
[Voyager 3D model](https://science.nasa.gov/resource/voyager-3d-model/), NASA
Science, Visualization Technology Applications and Development (3,128,204
bytes, SHA-256
`5338241f2e89e9cfe3ebb82f519b4cad64c97e66883cccba6fdda98667aec731`), credit
NASA/JPL-Caltech. `--voyager-2` writes only the three stills, into this
folder, and leaves `voyager.glb` alone.

They differ from Voyager 1's so the two pages and their cards on Missions can
be told apart: the camera is on the other flank, with the scan platform that
photographed four planets nearest; the Sun is moved round to light that
side; the fill and rim lights are a deeper blue; and the star field has its
own seed (1989). Same settings otherwise: 160 samples, denoised, AgX, over a
flat `#050810` sky.

| File | Size | Notes |
| --- | --- | --- |
| `trajectory.json` | 174 KB | |
| `og-cover.png` | 193 KB | 1200 x 630 |
| `poster.webp` | 33 KB | 1600 x 1000 |
| `poster-800.webp` | 14 KB | 800 x 500 |

## Recordings (`audio/`)

Built by `tools/build-mission-audio.ts` from one University of Iowa original.
Nothing is changed but length, level and encoding (mono MP3).

- Source: "Voyager-2 PWS: Arrival at Jupiter",
  <https://space.physics.uiowa.edu/plasma-wave/voyager/v2pws_jupiter_arrival.html>,
  from the University of Iowa's Radio and Plasma Wave Group, which built the
  instrument. File used:
  `https://space.physics.uiowa.edu/voyager/V2PWS_Jupiter_1979-07-02T1556-1645.mp3`
  (12,889,685 bytes, SHA-256
  `8f1a05f936114a744cc36eda91a5f072fc29ab78a7bb81ff1b694bf9b255a4db`).
- What it is: everything Voyager 2's plasma wave instrument sent back between
  15:56 and 16:45 spacecraft time on 2 July 1979, a week before closest
  approach, near the bow shock ahead of Jupiter's magnetosphere. Iowa plays
  it at its original frequencies and closes up the gaps in the data, so 49
  minutes run 27. It is the electric field on the antenna played through a
  speaker, not sound, and the page says so.
- The three clips are stretches where the spectrogram shows the most going on:

  | File | Seconds into the source | What is in it |
  | --- | --- | --- |
  | `jupiter-arrival.mp3` | 160 to 172 | Scattered chirps |
  | `jupiter-tone.mp3` | 1016 to 1029 | One tone that slides up and down |
  | `jupiter-crackle.mp3` | 1144 to 1156 | A dense run of chirps |

  Iowa's page names the kinds of wave in the recording (Langmuir waves, ion
  acoustic waves and others) without saying where each is, so the page
  describes what each clip sounds like and does not name its wave. Iowa also
  says what is not Jupiter: the steady 2.4 kHz tone is the spacecraft's power
  supply, and the thumps are thrusters and another instrument's stepper
  motor. The page passes the first of those on.
- Licence: Creative Commons Attribution 3.0 Unported
  (<https://creativecommons.org/licenses/by/3.0/>), as that page states, "with
  clear citation" (<https://space-audio.org/citation.html>: "Original space
  audio recordings provided courtesy of NASA and The University of Iowa").
  The page credits NASA and the University of Iowa beside the buttons, and
  its sources list links to Iowa's page with the licence named and "shortened
  here" (the clips are trimmed, levelled and re-encoded), and to the licence.

Rebuild, with ffmpeg on PATH and the source file downloaded into a folder
outside the repository under its own name:

    bun tools/build-mission-audio.ts voyager-2 /tmp/voyager-2-audio

The three files total about 290 KB. None is fetched until it plays: on its
button, or, with Sound on, when the story reaches Jupiter. The page makes no
sound of its own: there is no background track.

No recording is used for Saturn, Uranus, Neptune or the edge of the Sun's
bubble: none of Voyager 2's own was found under a licence that could be
checked, and the page does not borrow its twin's.
