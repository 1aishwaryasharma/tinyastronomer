"""Build the Apollo 11 deep-dive spacecraft model and the page's hero stills.

Two of NASA's own models, from NASA 3D Resources (see
public/assets/missions/apollo-11/README.md for the download links), put
together as they flew to the Moon: the command and service module docked
nose to roof with the lunar module.

- The lunar module is NASA's "Apollo Lunar Module". Its meshes are sorted
  into the parts the page highlights by where each one sits.
- The command and service module is cut out of NASA's "Apollo Soyuz" model,
  the same kind of spacecraft on its 1975 flight; the docking adapter and
  the Soyuz are left out.

    /opt/homebrew/bin/blender --background \
        --python tools/build-apollo-11-model.py -- "/path/to/Apollo Lunar Module.glb" \
        --csm "/path/to/Apollo Soyuz.glb"

Options after the source path:
    --csm FILE          NASA's Apollo Soyuz model (required)
    --no-renders        export the GLB only
    --no-glb            render only
    --previews DIR      also write low-sample check renders from several angles
    --samples N         Cycles samples for the finals (default 160)
    --out DIR           write there instead of public/assets/missions/apollo-11

The GLB is one file with two groups, `Columbia` and `Eagle`, so the page can
show the pair docked, or the lander alone on the Moon, or only its top half
flying back up. Lengths are metres; +Z runs from the lander's feet, on
z = 0, up through its roof and on along the command ship to its engine.

Needs Blender 5.x; `bunx` (for the gltf-transform Meshopt pass) on PATH.
Runs against the unmodified NASA files and is deterministic.
"""
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

# The kit sits beside this file; importing it must not leave a __pycache__ here.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mission_model_kit as kit

COLUMBIA = ['CommandModule', 'ServiceModule', 'Engine', 'Thrusters']
EAGLE = ['AscentStage', 'Hatch', 'Radar', 'DescentStage', 'LandingEngine', 'Legs', 'Ladder']
PARTS = COLUMBIA + EAGLE

# Published sizes (NASA Space Science Data Coordinated Archive, 1969-059A and
# 1969-059C). The command and service module is brought to its published
# length and width: 11.0 m long and 3.9 m across. NASA's lunar module is
# already in metres where its body is concerned (its base is 4.2 m across,
# as published) and is left at that size; its legs are shorter than the real
# ones, which the README's fidelity table says.
CSM_LENGTH, CSM_DIAMETER = 11.0, 3.9

TEXTURE_SIZE = 512
TEXTURE_QUALITY = 74
METALLIC_MOST, ROUGHNESS_LEAST = 0.5, 0.45


def lander_part(name, lo, hi):
    """The part one of NASA's lunar module meshes belongs to, from its name
    and where it sits (NASA's frame: +Z up, the ladder toward -Y), or None
    for rivet-sized detail."""
    size = max(hi[i] - lo[i] for i in range(3))
    if size < 0.07:
        return None
    if name.startswith('polySurfa1'):
        return 'Ladder'
    if name in ('pCube3', 'pCylinde11', 'pCylinder2'):
        return 'Ladder'  # the porch at its top
    if name == 'pCube27':
        return 'Hatch'
    if name == 'group13 pC':
        return 'LandingEngine'
    if name in ('group31 15', 'group31 16', 'group31 19', 'group31 20'):
        return 'Legs'
    if name.startswith('group31') or name in ('pCylinder1', 'pCylinder3', 'group13 p2', 'pPlane1', 'pPlane2'):
        return 'DescentStage'
    if name.startswith(('group51', 'group61', 'polySurfa3', 'polySurfa4', 'polySurfa2', 'pCone', 'pCube28', 'pCube29', 'pPipe2', 'group32')):
        return 'Radar'
    return 'AscentStage'


# The share of its triangles each dense lunar module mesh keeps.
def lander_keep(name, triangles, lo, hi):
    size = max(hi[i] - lo[i] for i in range(3))
    if name in ('group31 15', 'group31 16'):
        return 0.45
    if name in ('group31 19', 'group31 20', 'group31 21', 'group31 22'):
        return 0.3
    if name.startswith(('polySurfa3', 'polySurfa4')):
        return 0.14
    if triangles >= 600 and size < 0.6:
        return 0.3
    return 1


def flatten(objects):
    """Free meshes from NASA's rig, keeping each where the rig put it."""
    meshes = [o for o in objects if o.type == 'MESH']
    placed = {o: o.matrix_world.copy() for o in meshes}
    for obj, world in placed.items():
        obj.parent = None
        obj.matrix_world = world
    for obj in [o for o in objects if o.type != 'MESH']:
        bpy.data.objects.remove(obj)
    return meshes


def thin(obj, ratio):
    modifier = obj.modifiers.new('thin', 'DECIMATE')
    modifier.ratio = ratio
    with kit.override(obj):
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def world_bounds(obj):
    return kit.bounds([obj.matrix_world @ Vector(corner) for corner in obj.bound_box])


def csm_part(src, faces, points, lo, hi):
    """The part a connected piece of NASA's Apollo Soyuz mesh belongs to.
    The command ship lies along -X; the adapter and the Soyuz, from about
    x = -0.75 on, are left out."""
    if lo[0] > -0.8:
        return None
    if hi[0] < -9.4 and lo[0] < -11:
        return 'Engine'
    radius = max(abs(hi[1]), abs(lo[1]), abs(hi[2]), abs(lo[2]))
    if lo[0] > -4.2 and radius > 2.2:
        return 'CommandModule'
    if hi[0] - lo[0] < 1.3 and lo[0] > -7 and hi[0] < -4.5:
        return 'Thrusters'
    return 'ServiceModule'


def tune_materials():
    """Colour maps only, at page size, and nothing mirror-bright."""
    for material in bpy.data.materials:
        if not material.use_nodes:
            continue
        tree = material.node_tree
        bsdf = tree.nodes.get('Principled BSDF')
        if not bsdf:
            continue
        for name in ('Normal', 'Metallic', 'Roughness'):
            for link in list(bsdf.inputs[name].links):
                tree.links.remove(link)
        bsdf.inputs['Metallic'].default_value = min(bsdf.inputs['Metallic'].default_value, METALLIC_MOST)
        bsdf.inputs['Roughness'].default_value = max(bsdf.inputs['Roughness'].default_value, ROUGHNESS_LEAST)
    for image in bpy.data.images:
        if image.users and image.size[0] > TEXTURE_SIZE:
            image.scale(TEXTURE_SIZE, round(TEXTURE_SIZE * image.size[1] / image.size[0]))


def build_command_ship(source_path):
    """The four parts of the command and service module, still in NASA's
    frame and at NASA's size."""
    scene = kit.open_source(source_path)
    pieces = kit.split_by_island(scene, COLUMBIA, csm_part, lambda old, part: old)
    for part, group in pieces.items():
        if not group:
            sys.exit(f'NASA Apollo Soyuz file gave no pieces for {part}')
    # The sixteen thruster bells are far finer than the page can show.
    for obj in pieces['Thrusters']:
        thin(obj, 0.3)
    return kit.settle_parts(pieces, Matrix.Identity(4))


def build_lander(source_path):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source_path))
    meshes = flatten([o for o in bpy.context.scene.objects if o not in before])
    pieces = {part: [] for part in EAGLE}
    for obj in meshes:
        lo, hi = world_bounds(obj)
        part = lander_part(obj.name, lo, hi)
        if part is None:
            bpy.data.objects.remove(obj)
            continue
        ratio = lander_keep(obj.name, kit.triangles(obj), lo, hi)
        if ratio < 1:
            thin(obj, ratio)
        pieces[part].append(obj)
    return pieces


def move(parts, matrix):
    for obj in parts.values():
        obj.matrix_world = matrix @ obj.matrix_world
        with kit.override(obj):
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def group(name, parts):
    empty = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(empty)
    for obj in parts.values():
        obj.parent = empty
    return empty


# Where each callout attaches, in the finished frame (metres), snapped to the
# nearest vertex of its part.
HOTSPOT_TARGETS = {
    'CommandModule': (1.0, -1.0, 6.4),
    'ServiceModule': (1.4, -1.4, 10.6),
    'Engine': (0.9, -0.9, 15.4),
    'Thrusters': (1.5, -1.5, 9.5),
    'AscentStage': (1.15, -0.45, 3.3),
    'Hatch': (0.0, -1.3, 3.05),
    'Radar': (0.1, -1.7, 4.9),
    'DescentStage': (1.7, -1.3, 1.55),
    'LandingEngine': (0.0, -0.35, 0.55),
    'Legs': (2.8, -1.6, 0.2),
    'Ladder': (0.0, -2.55, 1.15),
}


def build(lander_path, csm_path):
    ship = build_command_ship(csm_path)
    lo, hi = kit.bounds([ship[p].matrix_world @ Vector(c) for p in COLUMBIA for c in ship[p].bound_box])
    body_lo, body_hi = world_bounds(ship['ServiceModule'])
    axis_y, axis_z = (body_lo[1] + body_hi[1]) / 2, (body_lo[2] + body_hi[2]) / 2
    along = CSM_LENGTH / (hi[0] - lo[0])
    across = CSM_DIAMETER / (body_hi[1] - body_lo[1])
    print(f'CSM as NASA has it: {hi[0] - lo[0]:.2f} long, {body_hi[1] - body_lo[1]:.2f} across; scaled {along:.3f} along, {across:.3f} across')

    pieces = build_lander(lander_path)
    tune_materials()
    lander = kit.settle_parts(pieces, Matrix.Identity(4))
    l_lo, l_hi = kit.bounds([lander[p].matrix_world @ Vector(c) for p in EAGLE for c in lander[p].bound_box])
    base_lo, base_hi = world_bounds(lander['DescentStage'])
    print(f'Lander as NASA has it: {l_hi[2] - l_lo[2]:.2f} m tall, {l_hi[0] - l_lo[0]:.2f} m across the footpads, '
          f'base {base_hi[0] - base_lo[0]:.2f} m across and {base_lo[2] - l_lo[2]:.2f} m off the ground')
    move(lander, Matrix.Translation((0, 0, -l_lo[2])))
    # The docking ring on the lander's roof, which the command module's nose
    # meets.
    roof = max(v.co.z for v in lander['AscentStage'].data.vertices if abs(v.co.x) < 0.3 and abs(v.co.y) < 0.3)
    print(f'Docking ring at {roof:.2f} m')

    # NASA's command ship lies along -X with its nose at the +X end. Stand it
    # on its nose over the lander's roof: x → up, and its girth squeezed to
    # the published diameter.
    to_stack = (Matrix.Translation((0, 0, roof))
                @ Matrix(((0, 0, across, 0), (0, across, 0, 0), (-along, 0, 0, 0), (0, 0, 0, 1)))
                @ Matrix.Translation((-hi[0], -axis_y, -axis_z)))
    move(ship, to_stack)

    parts = {**ship, **lander}
    columbia, eagle = group('Columbia', ship), group('Eagle', lander)
    for part in PARTS:
        at = kit.nearest_vertex(parts[part], Vector(HOTSPOT_TARGETS[part]))
        kit.add_hotspot(part, at, columbia if part in COLUMBIA else eagle)
    return parts


# name, direction the light travels, energy, colour, angular size
LAMPS = [
    ('Sun', Vector((0.45, 0.6, -0.5)), 4.4, (1.0, 0.96, 0.9), 0.6),
    ('Fill', Vector((-0.6, -0.4, 0.3)), 0.35, (0.55, 0.66, 1.0), 40),
    ('Rim', Vector((-0.5, 0.75, 0.2)), 1.1, (0.62, 0.74, 1.0), 6),
]

# The pair is shown lying across the frame, the lander on the right, so the
# camera's "up" is the model's -X. position, target, up, lens mm, shift x,
# shift y.
MIDDLE = (0, 0, 7.6)
SHOT_COVER = ((-8.0, -24.0, 12.0), MIDDLE, (-1, 0, 0.25), 60, -0.2, 0.0)
SHOT_POSTER = ((-8.4, -25.0, 12.3), MIDDLE, (-1, 0, 0.25), 58, -0.17, 0.0)
PREVIEW_SHOTS = {
    'pair': ((-8.0, -24.0, 12.0), MIDDLE, (-1, 0, 0.25), 50, 0, 0),
    'lander': ((5.0, -9.3, 3.9), (0, 0, 2.4), (0, 0, 1), 50, 0, 0),
    'lander-back': ((-5.7, 8.6, 4.6), (0, 0, 2.4), (0, 0, 1), 50, 0, 0),
    'ship': ((10.0, -14.0, 14.0), (0, 0, 10.0), (0, 0, 1), 50, 0, 0),
    'under': ((4.3, -6.4, -2.1), (0, 0, 2.1), (0, 0, 1), 45, 0, 0),
}


def main():
    opts = kit.options(__doc__, 'apollo-11')
    if '--csm' not in opts.flags:
        sys.exit(__doc__)
    parts = build(opts.source, Path(opts.flags[opts.flags.index('--csm') + 1]).resolve())
    if opts.glb:
        kit.export_glb(opts.out / 'apollo.glb', export_image_format='WEBP',
                       export_image_quality=TEXTURE_QUALITY, export_animations=False)

    scene = bpy.context.scene
    if opts.previews or opts.renders:
        camera = kit.stage(scene, LAMPS, Vector((0, 0, 1)), sky_strength=0.3)
    if opts.previews:
        opts.previews.mkdir(parents=True, exist_ok=True)
        for name, shot in PREVIEW_SHOTS.items():
            pixels = kit.render_still(scene, camera, shot, 1000, 700, 24, 1)
            kit.save_pixels(pixels, opts.previews / f'{name}.png', 'PNG')
    if opts.renders:
        kit.render_finals(scene, camera, opts.out, SHOT_COVER, SHOT_POSTER, opts.samples, 1969)

    for part in PARTS:
        lo, hi = world_bounds(parts[part])
        print(f'PART {part}: {kit.triangles(parts[part])} triangles, z {lo[2]:.2f} to {hi[2]:.2f}')
    print(f'TOTAL {sum(kit.triangles(parts[part]) for part in PARTS)} triangles')


main()
