"""Build the Parker Solar Probe deep-dive spacecraft model and its hero stills.

Imports NASA's own Parker Solar Probe model (NASA Science / VTAD, see
public/assets/missions/parker-solar-probe/README.md for the download link),
sorts the connected pieces of its thirteen meshes into the named parts the
page highlights, adds label anchors, re-orients it to the page contract,
exports a web-sized GLB, and renders the social card and poster in Cycles.

    /opt/homebrew/bin/blender --background \
        --python tools/build-parker-solar-probe-model.py -- /path/to/PSP.glb

Options after the source path:
    --no-renders        export the GLB only
    --no-glb            render only
    --previews DIR      also write low-sample check renders from several angles
    --tint              with --previews: colour each part differently, to check the sorting
    --samples N         Cycles samples for the finals (default 160)
    --out DIR           write there instead of public/assets/missions/parker-solar-probe

Needs Blender 5.x; `bunx` (for the gltf-transform Meshopt pass) on PATH.
Runs against the unmodified NASA file and is deterministic.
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
    'HeatShield', 'SolarProbeCup', 'SolarArrays', 'CoolingSystem', 'ElectricAntennas',
    'MagnetometerBoom', 'HighGainAntenna', 'WISPR', 'Bus',
]

# NASA's file has the heat shield on Blender +Y, the boom trailing along -Y,
# the solar arrays out along X and the Solar Probe Cup on -Z. The page wants
# the shield on glTF +Z (Blender -Y), the same contract as the other
# missions' main axis, so the model is turned half a turn about Z.
REORIENT = Matrix(((-1, 0, 0), (0, -1, 0), (0, 0, 1)))
# The origin sits on the shield's axis, a third of a metre behind NASA's, so
# the body and the root of the boom balance about it.
CENTRE = Vector((0, -0.3, 0))

# metallic, roughness per NASA material. No environment map ships with the
# file, so nothing is a mirror: NASA's foil is fully metallic and would draw
# black under one hard light.
SURFACES = {
    'foil_silver': (0.6, 0.38),
    'foil_antenna': (0.5, 0.4),
    'base_metal': (0.55, 0.42),
    'black_matte': (0.0, 0.7),
    'black_krinkle': (0.0, 0.62),
    'PSP': (0.05, 0.6),
    'shiny_panel': (0.35, 0.3),
}
TEXTURE_SIZES = {'PSP_Diff': 1024, 'foil_n': 512, 'foil_antenna_n': 256}
TEXTURE_QUALITY = 80

# Where each callout line attaches: a point in NASA's frame, snapped to the
# nearest vertex of the finished part.
HOTSPOT_TARGETS = {
    'HeatShield': (0.75, 1.48, 0.6),
    'SolarProbeCup': (0.0, 1.4, -1.3),
    'SolarArrays': (1.75, 0.0, 0.0),
    'CoolingSystem': (0.6, 0.67, 0.75),
    'ElectricAntennas': (-2.0, 1.22, -1.75),
    'MagnetometerBoom': (0.0, -3.5, -0.1),
    'HighGainAntenna': (-0.3, -0.45, -0.9),
    'WISPR': (-0.72, -0.5, -0.55),
    'Bus': (0.5, -0.9, 0.55),
}


def classify(name, lo, hi):
    """Name the part an island of NASA's mesh belongs to, from its mesh and bounds."""
    wide = hi[0] - lo[0]
    # The bracket that holds the cup out past the shield's edge, and the cup.
    past_edge = hi[2] <= -1.04 and lo[1] >= 1.0
    if name == 'heatShield_Mounting':
        return 'HeatShield'
    if name in ('solarArray_arms', 'solarWing_LeftBacking', 'solarWing_RightBacking'):
        return 'SolarArrays'
    if name == 'electricAntennas':
        return 'ElectricAntennas'
    if name == 'HGA':
        return 'HighGainAntenna'
    if name == 'CoolingSystem':
        return 'CoolingSystem'
    if name == 'CoolingSystem_frame':
        return 'SolarProbeCup' if hi[2] <= -1.08 else 'CoolingSystem'
    if name == 'boom':
        return 'MagnetometerBoom'
    if name == 'magnetometers':
        # The sensors along the boom; the rest are fittings on the body.
        return 'MagnetometerBoom' if hi[1] <= -1.7 else 'Bus'
    if name == 'Instruments':
        if lo[1] >= 1.3 and wide > 2:
            return 'HeatShield'
        if past_edge:
            return 'SolarProbeCup'
        # The four antenna hinges at the shield's rim.
        if lo[1] >= 1.2:
            return 'ElectricAntennas'
        # The panels' faces.
        if abs(lo[0]) >= 1.0 and abs(hi[0]) >= 1.0 and lo[1] >= -0.3 and hi[1] <= 0.3:
            return 'SolarArrays'
        if hi[0] <= -0.55 and lo[0] >= -0.75 and lo[1] >= -0.72 and hi[1] <= -0.25 and hi[2] <= -0.4:
            return 'WISPR'
        return 'Bus'
    if name == 'BUS':
        if past_edge or (lo[2] <= -1.07 and lo[1] >= 1.0):
            return 'SolarProbeCup'
        # The truss that carries the shield, and the plates under it.
        if lo[1] >= -0.05:
            return 'CoolingSystem'
        # The dish's mount.
        if hi[2] <= -0.33 and lo[0] >= -0.6 and hi[0] <= 0.05 and lo[1] >= -0.7 and hi[1] <= -0.1 and wide > 0.4:
            return 'HighGainAntenna'
        return 'Bus'
    return 'Bus'


def tune_materials():
    # NASA's file carries two of its textures twice; each is kept once.
    for image in list(bpy.data.images):
        first = bpy.data.images.get(image.name.rsplit('.', 1)[0]) if image.name[-4:-3] == '.' and image.name[-3:].isdigit() else None
        if first:
            image.user_remap(first)
            bpy.data.images.remove(image)
    for image in bpy.data.images:
        size = TEXTURE_SIZES.get(image.name.split('.')[0])
        if size and image.size[0] > size:
            image.scale(size, size)
    for name, (metallic, roughness) in SURFACES.items():
        bsdf = bpy.data.materials[name].node_tree.nodes['Principled BSDF']
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness


def build_model(source_path):
    scene = kit.open_source(source_path)
    tune_materials()
    measured = {}

    def part_of(src, faces, points, lo, hi):
        part = classify(src.name, lo, hi)
        if src.name == 'Instruments' and part == 'HeatShield':
            measured['shield'] = (lo, hi)
        return part

    pieces = kit.split_by_island(scene, PARTS, part_of, lambda old, part: old)
    to_final = REORIENT.to_4x4() @ Matrix.Translation(-CENTRE)
    parts = kit.settle_parts(pieces, to_final)
    for part in PARTS:
        kit.add_hotspot(part, kit.nearest_vertex(parts[part], to_final @ Vector(HOTSPOT_TARGETS[part])))
    lo, hi = measured['shield']
    print(f'SHIELD {hi[0] - lo[0]:.3f} m across, {hi[2] - lo[2]:.3f} m tall, {hi[1] - lo[1]:.3f} m thick')
    return parts


def from_nasa(vector):
    """A direction or camera position given as NASA drew it, shield on +Y."""
    return REORIENT @ (Vector(vector) - CENTRE) if len(vector) == 4 else REORIENT @ Vector(vector)


def view(shot):
    position, target, up, *lens = shot
    return (REORIENT @ (Vector(position) - CENTRE), REORIENT @ (Vector(target) - CENTRE), from_nasa(up), *lens)


# name, direction the light travels (NASA frame), energy, colour, angular
# size. The Sun is dead ahead of the shield, as it always is in flight, so
# everything behind the shield is lit only by the two blue lamps.
LAMPS = [
    ('Sun', (-0.12, -1.0, -0.1), 4.2, (1.0, 0.5, 0.2), 2.5),
    ('Fill', (-0.75, 0.3, -0.55), 1.5, (0.5, 0.66, 1.0), 20),
    ('Rim', (0.6, 0.5, 0.6), 3.2, (0.55, 0.7, 1.0), 4),
]

# position, target, up (NASA frame: +Y the shield, -Y the boom, X the solar
# arrays), lens mm, shift x, shift y
SHOT_COVER = ((8.4, 4.4, 3.3), (0.0, -1.3, -0.15), (0, 0, 1), 38, -0.09, 0.02)
SHOT_POSTER = ((8.4, 4.4, 3.3), (0.0, -1.3, -0.15), (0, 0, 1), 37, -0.07, 0.02)
PREVIEW_SHOTS = {
    'whole': ((6, 5, 2.6), (0, -0.9, 0), (0, 0, 1), 35, 0, 0),
    'behind': ((5, -8, 3), (0, -1.2, 0), (0, 0, 1), 35, 0, 0),
    'side': ((8, 0.3, 0.6), (0, -0.6, 0), (0, 0, 1), 35, 0, 0),
    'ram': ((-6, -1.5, -3), (0, -0.4, 0), (0, 0, 1), 50, 0, 0),
    'cup': ((1.5, 3.2, -4.5), (0, 0.9, -0.9), (0, 0, 1), 50, 0, 0),
    'front': ((0.8, 9, 1.2), (0, 0, 0), (0, 0, 1), 35, 0, 0),
}


def main():
    opts = kit.options(__doc__, 'parker-solar-probe')
    parts = build_model(opts.source)
    if opts.glb:
        kit.export_glb(opts.out / 'parker-solar-probe.glb', export_image_format='WEBP',
                       export_image_quality=TEXTURE_QUALITY, export_animations=False)

    scene = bpy.context.scene
    if opts.previews or opts.renders:
        lamps = [(name, from_nasa(toward), *rest) for name, toward, *rest in LAMPS]
        camera = kit.stage(scene, lamps, from_nasa((0, 0.3, 1)), sky_strength=0.25)
    if opts.previews:
        opts.previews.mkdir(parents=True, exist_ok=True)
        if '--tint' in opts.flags:
            # A check render with each part in its own colour.
            palette = [(1, 1, 1), (1, 0.1, 0.1), (0.1, 0.4, 1), (0.1, 0.8, 0.2), (1, 0.8, 0), (1, 0, 1), (0, 1, 1), (1, 0.4, 0), (0.35, 0.35, 0.35)]
            for part, colour in zip(PARTS, palette):
                material = bpy.data.materials.new('tint_' + part)
                material.diffuse_color = (*colour, 1)
                material.use_nodes = True
                material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*colour, 1)
                parts[part].data.materials.clear()
                parts[part].data.materials.append(material)
        for name, shot in PREVIEW_SHOTS.items():
            pixels = kit.render_still(scene, camera, view(shot), 1000, 700, 24, 1)
            kit.save_pixels(pixels, opts.previews / f'{name}.png', 'PNG')
    if opts.renders:
        kit.render_finals(scene, camera, opts.out, view(SHOT_COVER), view(SHOT_POSTER), opts.samples, 2018)

    for part in PARTS:
        print(f'PART {part}: {kit.triangles(parts[part])} triangles')


main()
