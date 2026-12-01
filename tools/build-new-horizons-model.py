"""Build the New Horizons deep-dive spacecraft model, its hero stills, and
the two small worlds the page shows that the Grand Tour has no model of.

Imports NASA's own New Horizons model (NASA Science / VTAD, see
public/assets/missions/new-horizons/README.md for the download links), splits
its five fused meshes into the named parts the page highlights, scales the
craft to its published 2.1 m dish, adds label anchors, re-orients it to the
page contract, exports a web-sized GLB, and renders the social card and
poster in Cycles.

    /opt/homebrew/bin/blender --background \
        --python tools/build-new-horizons-model.py -- /path/to/New_Horizons.glb \
        --charon /path/to/Charon_1_2.glb --arrokoth /path/to/Arrokoth.glb

Options after the source path:
    --charon FILE       also write charon.glb from NASA's Charon model
    --arrokoth FILE     also write arrokoth.glb from NASA's Arrokoth model
    --no-renders        export the GLBs only
    --no-glb            render only
    --previews DIR      also write low-sample check renders from several angles
    --samples N         Cycles samples for the finals (default 160)
    --out DIR           write there instead of public/assets/missions/new-horizons

Needs Blender 5.x; `bunx` (for the gltf-transform Meshopt pass) on PATH.
Runs against the unmodified NASA files and is deterministic.
"""
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

# The kit sits beside this file; importing it must not leave a __pycache__ here.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mission_model_kit as kit

PARTS = [
    'HighGainAntenna', 'RTG', 'LORRI', 'Ralph', 'Alice', 'SWAP', 'PEPSSI',
    'DustCounter', 'Thrusters', 'Bus',
]

# The published size NASA's mesh is scaled to: it is drawn about a tenth small.
DISH_DIAMETER = 2.1

# NASA's file has the dish boresight on Blender +Z, the RTG on -Y and the
# cameras looking out along +Y. The page wants boresight on glTF +Z (Blender
# -Y), the cameras on +X and the RTG on -X: the same contract as Voyager.
REORIENT = Matrix(((0, 1, 0), (0, 0, -1), (-1, 0, 0)))
# Height of the middle of the body in NASA's frame (its side walls run from
# z = -0.28 to z = 0.40); the dish axis gives the other two.
BUS_MID_Z = 0.06

# metallic, roughness per NASA material. No environment map on the page, so
# nothing is a mirror: NASA's foil is fully metallic and would draw black.
SURFACES = {
    'foil_gold': (0.55, 0.42),
    'tex_01': (0.15, 0.6),
    'tex_02': (0.15, 0.6),
    'AO_dish': (0.0, 0.62),
    'AO_1': (0.2, 0.55),
}
FOIL_COLOR = (1.0, 0.6, 0.1, 1.0)
TEXTURE_SIZES = {'newhorizons_tex_01': 1024, 'newhorizons_tex_02': 512, 'newhorizons_AO_dish': 512,
                 'newhorizons_AO_1': 256, 'foil_n': 512}
TEXTURE_QUALITY = 80

# Where each callout line attaches: a point in NASA's frame, snapped to the
# nearest vertex of the finished part.
HOTSPOT_TARGETS = {
    'HighGainAntenna': (0.55, 0.5, 0.75),
    'RTG': (0.15, -1.45, 0.12),
    'LORRI': (0.32, 0.97, 0.13),
    'Ralph': (-1.2, 0.7, 0.09),
    'Alice': (-1.05, 0.75, 0.36),
    'SWAP': (1.28, 0.8, 0.33),
    'PEPSSI': (0.88, 0.64, 0.68),
    'DustCounter': (-0.28, 0.73, -0.29),
    'Thrusters': (0.7, -0.03, 0.47),
    'Bus': (0.94, 0.2, 0.1),
}


def classify(lo, hi):
    """Name the part an island of NASA's mesh belongs to, from its bounds."""
    cx, cy, cz = ((a + b) / 2 for a, b in zip(lo, hi))
    extent = max(b - a for a, b in zip(lo, hi))
    reach = max(abs(lo[0]), abs(hi[0]), abs(lo[1]), abs(hi[1]))
    # The dish, its foil-backed cone, the feed, the subreflector and its
    # struts, and the two small antennas stacked above them.
    if lo[2] >= 0.5 and reach < 0.6:
        return 'HighGainAntenna'
    if lo[2] >= 0.3 and hi[0] - lo[0] > 1.5:
        return 'HighGainAntenna'
    # The generator, its mount and the heat shield between it and the body.
    if hi[1] <= -0.83:
        return 'RTG'
    # Out on the body's two flanks.
    if hi[0] <= -0.93:
        return 'Alice' if lo[2] >= 0.13 else 'Ralph'
    if lo[0] >= 0.93:
        return 'SWAP'
    if lo[0] >= 0.75 and lo[2] >= 0.39 and hi[1] <= 0.8:
        return 'PEPSSI'
    # The telescope looks out through the wall the RTG points away from; its
    # door hangs open beside it.
    if lo[1] >= 0.6 and lo[0] >= 0.1 and hi[0] <= 0.8 and -0.2 <= lo[2] and hi[2] <= 0.2:
        return 'LORRI'
    # Two panels side by side on the lower deck.
    if abs(cz + 0.285) < 0.01 and extent < 0.5 and hi[0] <= -0.05 and lo[1] >= 0.5:
        return 'DustCounter'
    # Thruster pods, top and bottom, at the body's corners.
    if 0.5 <= abs(cx) <= 0.8 and (hi[2] <= -0.24 or lo[2] >= 0.37) and extent < 0.3:
        return 'Thrusters'
    return 'Bus'


def tune_materials():
    for image in bpy.data.images:
        size = TEXTURE_SIZES.get(image.name.split('.')[0])
        if size and image.size[0] > size:
            image.scale(size, size)
    for name, (metallic, roughness) in SURFACES.items():
        material = bpy.data.materials[name]
        bsdf = material.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        if name == 'foil_gold':
            bsdf.inputs['Base Color'].default_value = FOIL_COLOR


def build_model(source_path):
    scene = kit.open_source(source_path)
    tune_materials()
    dish = {}

    def part_of(src, faces, points, lo, hi):
        if src.name == 'AO_dish' and hi[0] - lo[0] > 1.5:
            dish['lo'], dish['hi'] = lo, hi
        return classify(lo, hi)

    pieces = kit.split_by_island(scene, PARTS, part_of, lambda old, part: old)

    lo, hi = dish['lo'], dish['hi']
    scale = DISH_DIAMETER / (hi[0] - lo[0])
    centre = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, BUS_MID_Z))
    to_final = REORIENT.to_4x4() @ Matrix.Scale(scale, 4) @ Matrix.Translation(-centre)
    parts = kit.settle_parts(pieces, to_final)
    for part in PARTS:
        kit.add_hotspot(part, kit.nearest_vertex(parts[part], to_final @ Vector(HOTSPOT_TARGETS[part])))
    print(f'SCALE {scale:.4f}')
    return parts


def build_world(source_path, target):
    """One of NASA's small textured worlds, repacked for the web unchanged."""
    scene = kit.open_source(source_path)
    for obj in [o for o in scene.objects if o.type == 'MESH']:
        print(f'WORLD {target.name}: {obj.name} {kit.triangles(obj)} triangles')
    for image in bpy.data.images:
        if image.size[0] > 1024:
            image.scale(1024, round(1024 * image.size[1] / image.size[0]))
    kit.export_glb(target, export_image_format='WEBP', export_image_quality=82, export_animations=False)


def from_nasa(vector):
    """A direction or camera position given boresight-up, as NASA drew it."""
    return REORIENT @ Vector(vector)


def view(shot):
    position, target, up, *lens = shot
    return (from_nasa(position), from_nasa(target), from_nasa(up), *lens)


# name, direction the light travels (NASA frame), energy, colour, angular size
LAMPS = [
    ('Sun', (-0.55, 0.5, -0.62), 5.2, (1.0, 0.97, 0.92), 0.6),
    ('Fill', (0.5, -0.7, 0.5), 0.3, (0.5, 0.66, 1.0), 20),
    ('Rim', (0.85, 0.2, 0.5), 1.1, (0.55, 0.7, 1.0), 4),
]

# position, target, up (NASA frame: +Z boresight, +Y the cameras, -Y the
# RTG), lens mm, shift x, shift y
SHOT_COVER = ((7.4, 5.4, 3.6), (0.0, -0.35, 0.45), (0, 0, 1), 50, -0.14, 0.02)
SHOT_POSTER = ((7.8, 5.7, 3.8), (0.0, -0.35, 0.45), (0, 0, 1), 50, -0.1, 0.02)
PREVIEW_SHOTS = {
    'whole': ((6, 5, 3.5), (0, -0.4, 0.5), (0, 0, 1), 35, 0, 0),
    'cameras': ((0.6, 5.5, 0.6), (0, 0.4, 0.2), (0, 0, 1), 50, 0, 0),
    'ralph': ((-4.5, 3.5, 0.8), (-0.6, 0.6, 0.2), (0, 0, 1), 50, 0, 0),
    'swap': ((4.5, 3.0, 1.6), (0.7, 0.6, 0.3), (0, 0, 1), 50, 0, 0),
    'rtg': ((-3.5, -5.0, 2.0), (0, -1.0, 0.2), (0, 0, 1), 50, 0, 0),
    'below': ((-2.5, 3.5, -4.5), (0, 0.1, 0), (0, 0, 1), 50, 0, 0),
}


def main():
    opts = kit.options(__doc__, 'new-horizons')
    if opts.glb:
        for flag, name in (('--charon', 'charon.glb'), ('--arrokoth', 'arrokoth.glb')):
            if flag in opts.flags:
                build_world(Path(opts.flags[opts.flags.index(flag) + 1]).resolve(), opts.out / name)

    parts = build_model(opts.source)
    if opts.glb:
        kit.export_glb(opts.out / 'new-horizons.glb', export_image_format='WEBP',
                       export_image_quality=TEXTURE_QUALITY, export_animations=False)

    scene = bpy.context.scene
    if opts.previews or opts.renders:
        lamps = [(name, from_nasa(toward), *rest) for name, toward, *rest in LAMPS]
        camera = kit.stage(scene, lamps, from_nasa((0, 0.3, 1)), sky_strength=0.25)
    if opts.previews:
        opts.previews.mkdir(parents=True, exist_ok=True)
        for name, shot in PREVIEW_SHOTS.items():
            pixels = kit.render_still(scene, camera, view(shot), 1000, 700, 24, 1)
            kit.save_pixels(pixels, opts.previews / f'{name}.png', 'PNG')
    if opts.renders:
        kit.render_finals(scene, camera, opts.out, view(SHOT_COVER), view(SHOT_POSTER), opts.samples, 2015)

    for part in PARTS:
        print(f'PART {part}: {kit.triangles(parts[part])} triangles')


main()
