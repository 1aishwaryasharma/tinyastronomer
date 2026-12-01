"""Build the Hubble deep-dive telescope model and its hero stills.

Imports NASA's own Hubble Space Telescope model (NASA Science / VTAD, see
public/assets/missions/hubble/README.md for the download link), sorts the
connected pieces of its ten meshes into the named parts the page highlights,
adds label anchors, centres it, exports a web-sized GLB, and renders the
social card and poster in Cycles.

    /opt/homebrew/bin/blender --background \
        --python tools/build-hubble-model.py -- /path/to/Hubble.glb

Options after the source path:
    --no-renders        export the GLB only
    --no-glb            render only
    --previews DIR      also write low-sample check renders from several angles
    --tint              with --previews: colour each part differently, to check the sorting
    --samples N         Cycles samples for the finals (default 160)
    --out DIR           write there instead of public/assets/missions/hubble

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
    'ApertureDoor', 'Tube', 'SecondaryMirror', 'PrimaryMirror', 'SolarArrays', 'Antennas',
    'EquipmentSection', 'AftShroud',
]

# NASA's file has the telescope's open end on Blender +Z, the solar arrays
# out along X, the two dish antennas out along Y and the aperture door hinged
# on the +Y side. The export turns Blender +Z into glTF +Y, so on the page the
# telescope stands on its tail looking up. Nothing is turned or rescaled:
# the 2.4 m mirror in NASA's mesh is 2.4 m across.
# The origin is moved to the middle of the body, on the telescope's axis.
CENTRE = Vector((0, 0, 0.76))

# Where the body changes, along the axis, in NASA's frame: the back of the
# aft shroud, where it meets the equipment section, where that meets the
# light tube, and the rim of the open end.
AFT_END, SHROUD_TOP, SECTION_TOP, RIM = -5.65, -2.18, 0.9, 7.17

# metallic, roughness per NASA material. No environment map ships with the
# file, so nothing is left a perfect mirror: NASA's foil is fully metallic
# and would draw black under one hard light.
SURFACES = {
    'foil_silver': (0.6, 0.36),
    'shiny_panel': (0.55, 0.26),
    'shiny_panel_cylinder': (0.5, 0.34),
    'AO_1': (0.1, 0.6),
    'AO_light': (0.1, 0.55),
    'tex_01': (0.2, 0.55),
    'tex_02': (0.25, 0.5),
    'tex_03': (0.25, 0.5),
}
TEXTURE_SIZES = {'hubble_AO_1': 512, 'hubble_AO_light': 256, 'hubble_tex_01': 1024, 'hubble_tex_02': 1024, 'hubble_tex_03': 512, 'foil_n': 512}
TEXTURE_QUALITY = 80

# Where each callout line attaches: a point in NASA's frame, snapped to the
# nearest vertex of the finished part.
HOTSPOT_TARGETS = {
    'ApertureDoor': (0.0, 2.3, 9.4),
    'Tube': (1.2, -1.2, 4.6),
    'SecondaryMirror': (0.0, 0.0, 3.2),
    'PrimaryMirror': (0.6, -0.6, -1.82),
    'SolarArrays': (4.4, 0.13, 1.8),
    'Antennas': (0.0, -5.6, 0.4),
    'EquipmentSection': (1.6, -1.6, -1.2),
    'AftShroud': (1.6, -1.6, -4.2),
}


def classify(name, lo, hi):
    """Name the part an island of NASA's mesh belongs to, from its mesh and bounds."""
    reach_x, reach_y = max(abs(lo[0]), abs(hi[0])), max(abs(lo[1]), abs(hi[1]))
    across = max(reach_x, reach_y)
    # The door and its hinge and latch plates stand past the rim.
    if lo[2] >= RIM - 0.01 and (hi[2] > RIM + 0.5 or lo[1] > 1.5):
        return 'ApertureDoor'
    if name == 'AO_light' and lo[2] >= 7.0:
        return 'ApertureDoor'
    # The two wings: everything that reaches out along X past the body.
    if reach_x > 2.6 and reach_y < 1.0:
        return 'SolarArrays'
    # The arms that carry the wings, and their fittings at the body.
    if name == 'foil_silver' and reach_x > 1.9 and reach_y < 0.3 and lo[2] > -0.3 and hi[2] < 0.3:
        return 'SolarArrays'
    # The two dishes and their booms, out along Y.
    if reach_y > 2.6 and lo[2] > -0.6 and hi[2] < 1.2:
        return 'Antennas'
    if name == 'shiny_panel':
        return 'PrimaryMirror'
    if name == 'AO_1':
        # Inside the tube: the small mirror's housing and the four vanes that
        # hold it, then the rings of baffles and the tube down the middle.
        if across < 1.1 and lo[2] > 1.5 and hi[2] < 3.4:
            return 'SecondaryMirror'
        if across < 1.45 and lo[2] > SHROUD_TOP - 0.1:
            return 'Tube'
    if hi[2] <= SHROUD_TOP + 0.08:
        return 'AftShroud'
    if lo[2] >= SECTION_TOP - 0.1 and across < 2.1:
        return 'Tube'
    # The long seams and rails that run the length of the tube.
    if hi[2] > 2.5 and across < 2.3:
        return 'Tube'
    if name in ('AO_1', 'tex_02', 'tex_01', 'tex_03') and hi[2] < SHROUD_TOP + 0.6 and lo[2] < SHROUD_TOP - 0.2:
        return 'AftShroud'
    return 'EquipmentSection'


def tune_materials():
    # NASA's file carries some of its textures more than once; each is kept once.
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
        if part:
            box = measured.setdefault(part, [list(lo), list(hi)])
            box[0] = [min(a, b) for a, b in zip(box[0], lo)]
            box[1] = [max(a, b) for a, b in zip(box[1], hi)]
        if src.name == 'shiny_panel_cylinder':
            measured['shroud'] = [list(lo), list(hi)]
        if src.name == 'foil_silver' and len(faces) == 96:
            measured['shell'] = [list(lo), list(hi)]
        return part

    pieces = kit.split_by_island(scene, PARTS, part_of, lambda old, part: old)
    to_final = Matrix.Translation(-CENTRE)
    parts = kit.settle_parts(pieces, to_final)
    for part in PARTS:
        kit.add_hotspot(part, kit.nearest_vertex(parts[part], to_final @ Vector(HOTSPOT_TARGETS[part])))
    for key in PARTS + ['shroud', 'shell']:
        lo, hi = measured[key]
        print(f'SIZE {key}: {hi[0] - lo[0]:.2f} x {hi[1] - lo[1]:.2f} x {hi[2] - lo[2]:.2f} m, z {lo[2]:.2f} to {hi[2]:.2f}')
    return parts


def view(shot):
    position, target, up, *lens = shot
    return (Vector(position) - CENTRE, Vector(target) - CENTRE, Vector(up), *lens)


# name, direction the light travels (NASA frame), energy, colour, angular
# size. One hard Sun, as in orbit, with the blue of the Earth coming up from
# below as the fill.
LAMPS = [
    ('Sun', Vector((-0.55, 0.62, -0.45)), 4.4, (1.0, 0.95, 0.88), 1.5),
    ('Earth', Vector((0.5, 0.5, 0.75)), 1.6, (0.45, 0.62, 1.0), 30),
    ('Rim', Vector((0.8, -0.5, 0.3)), 2.6, (0.6, 0.72, 1.0), 4),
]

# position, target, up (NASA frame: +Z the open end, X the solar arrays, Y
# the dishes), lens mm, shift x, shift y. The telescope leans across the
# frame, open end toward the top right.
LEAN = (-0.42, 0.18, 1)
SHOT_COVER = ((21, -27, 9.5), (0.0, 0, 2.1), LEAN, 35, -0.2, 0.0)
SHOT_POSTER = ((21, -27, 9.5), (0.0, 0, 2.1), LEAN, 36, -0.17, 0.0)
PREVIEW_SHOTS = {
    'whole': ((20, -22, 9), (0, 0, 1.8), (0, 0, 1), 35, 0, 0),
    'back': ((-20, 20, 5), (0, 0, 1.8), (0, 0, 1), 35, 0, 0),
    'side': ((0.5, -34, 2), (0, 0, 1.8), (0, 0, 1), 35, 0, 0),
    'tail': ((9, -8, -22), (0, 0, -2), (0, 1, 0), 35, 0, 0),
    'mouth': ((1.5, -3.5, 22), (0, 0, 2), (0, 1, 0), 50, 0, 0),
}


def main():
    opts = kit.options(__doc__, 'hubble')
    parts = build_model(opts.source)
    if opts.glb:
        kit.export_glb(opts.out / 'hubble.glb', export_image_format='WEBP',
                       export_image_quality=TEXTURE_QUALITY, export_animations=False)

    scene = bpy.context.scene
    if opts.previews or opts.renders:
        camera = kit.stage(scene, LAMPS, Vector((0, 0.3, 1)), sky_strength=0.25)
    if opts.previews:
        opts.previews.mkdir(parents=True, exist_ok=True)
        if '--tint' in opts.flags:
            # A check render with each part in its own colour.
            palette = [(1, 0.1, 0.1), (1, 1, 1), (1, 0, 1), (1, 0.8, 0), (0.1, 0.4, 1), (0.1, 0.8, 0.2), (0, 1, 1), (1, 0.4, 0)]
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
        kit.render_finals(scene, camera, opts.out, view(SHOT_COVER), view(SHOT_POSTER), opts.samples, 1990)

    for part in PARTS:
        print(f'PART {part}: {kit.triangles(parts[part])} triangles')


main()
