"""Build the Perseverance deep-dive rover model, the Ingenuity helicopter
beside it, and the page's hero stills.

Imports NASA's own Perseverance model (NASA Science / VTAD, see
public/assets/missions/perseverance/README.md for the download links). NASA's
file already keeps the rover's assemblies as separate named meshes, so they
are gathered into the parts the page highlights by name, thinned, given
materials that read without a reflection map, and exported as a web-sized
GLB with label anchors. The helicopter is NASA's Ingenuity model, repacked
with its two rotors left free to turn. The stills are Cycles renders of the
two standing on a plain disc of dust-coloured ground.

    /opt/homebrew/bin/blender --background \
        --python tools/build-perseverance-model.py -- /path/to/25042_Perseverance.glb \
        --ingenuity /path/to/25043_Ingenuity_v3.glb

Options after the source path:
    --ingenuity FILE    NASA's Ingenuity model: writes ingenuity.glb and
                        stands the helicopter in the stills
    --no-renders        export the GLBs only
    --no-glb            render only
    --previews DIR      also write low-sample check renders from several angles
    --samples N         Cycles samples for the finals (default 160)
    --out DIR           write there instead of public/assets/missions/perseverance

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

# NASA's meshes, by name, in the part each belongs to. Anything not listed is
# the body. NASA's frame is kept: +Z up, the wheels on z = 0, the arm
# reaching forward along -Y and the power source at the back.
PART_MESHES = {
    'Mast': ['head', 'NavCams', 'Mastcam_Z_cams', 'top', 'bottom', 'bottom.001', 'bottom.002', 'bottom.003', 'base', 'probe.001'],
    'SuperCam': ['lens'],
    'Microphone': ['microphones', 'microphones.001'],
    'Arm': ['arm', 'arm.001', 'arm.002', 'arm.003', 'arm.004', 'arm_cable_etc'],
    'Turret': ['turret_obj', 'turret_obj.002', 'turret_obj.004', 'turret_obj.006', 'turret_parts', 'PIXL', 'PIXL_cover_01',
               'WATSON', 'cover_02', 'cover_03', 'corring_drill'],
    'SampleLab': ['lab', 'part_01', 'arm_01', 'arm_01_joint', 'arm_02', 'arm_02.001', 'arm_02_joint',
                  'calibration_target', 'calibration_target_bracket'],
    'Power': ['rtg'],
    'Wheels': ['Wheels_objs', 'suspension'],
    'Antennas': ['antenna_hg', 'antenna_uhf', 'antenna_lg'],
    'Radar': ['RIMFAX'],
}
PARTS = [*PART_MESHES, 'Body']
# Invisible helpers NASA's rig pivots on.
DROPPED = {'hinge', 'arm_01_pivot', 'arm_02_pivot'}

# The share of its triangles each of NASA's densest meshes keeps. The wheels'
# treads and the suspension's bolts are far finer than a page can show.
KEEP = {
    'Wheels_objs': 0.13, 'suspension': 0.22, 'turret_obj': 0.26, 'Body_Parts': 0.32, 'rtg': 0.3,
    'hazcams_front': 0.1, 'lab': 0.3, 'hazcams_rear': 0.12, 'bottom': 0.35, 'antenna_hg': 0.4,
    'Body': 0.7, 'arm': 0.45, 'head': 0.6, 'top': 0.5, 'Body_Parts.001': 0.35, 'NavCams': 0.5,
    'arm_cable_etc': 0.45, 'arm.002': 0.45, 'antenna_uhf': 0.4, 'arm.003': 0.45, 'Down_Look_Camera': 0.4,
    'PIXL': 0.5, 'box': 0.6, 'arm.001': 0.5, 'arm.004': 0.5, 'Mastcam_Z_cams': 0.6,
}

# NASA's metals are full mirrors, which draw black with nothing to reflect.
# The page gives them a painted sky, and these limits keep them legible
# without one.
METALLIC_MOST, ROUGHNESS_LEAST = 0.6, 0.42
TEXTURE_SIZE = 512
TEXTURE_QUALITY = 72

# Where each callout line attaches: a point in NASA's frame, snapped to the
# nearest vertex of the finished part.
HOTSPOT_TARGETS = {
    'Mast': (-0.56, -0.86, 1.97),
    'SuperCam': (-0.45, -0.85, 2.14),
    'Microphone': (-0.505, -0.85, 2.075),
    'Arm': (0.3, -1.75, 0.9),
    'Turret': (0.3, -2.25, 1.9),
    'SampleLab': (0.0, -1.2, 1.1),
    'Power': (0.0, 1.5, 1.6),
    'Wheels': (1.3, -1.2, 0.5),
    'Antennas': (0.42, 0.4, 1.43),
    'Radar': (0.0, 1.25, 0.75),
    'Body': (0.2, 0.3, 1.5),
}


def flatten(scene):
    """Free every mesh from NASA's rig, keeping it where the rig put it."""
    meshes = [o for o in scene.objects if o.type == 'MESH']
    placed = {o: o.matrix_world.copy() for o in meshes}
    for obj, world in placed.items():
        obj.parent = None
        obj.matrix_world = world
    for obj in [o for o in scene.objects if o.type != 'MESH']:
        bpy.data.objects.remove(obj)
    return meshes


def thin(obj, ratio):
    modifier = obj.modifiers.new('thin', 'DECIMATE')
    modifier.ratio = ratio
    with kit.override(obj):
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def plain_uvs(obj):
    """Keep texture coordinates only where a texture uses them.

    NASA's second and third layouts are used by no material, and most faces
    are plain metal or paint, whose coordinates only cost bytes."""
    mesh = obj.data
    for layer in list(mesh.uv_layers)[1:]:
        mesh.uv_layers.remove(layer)
    if not mesh.uv_layers:
        return
    textured = []
    for material in mesh.materials:
        bsdf = material.node_tree.nodes.get('Principled BSDF') if material and material.node_tree else None
        textured.append(bool(bsdf and bsdf.inputs['Base Color'].is_linked))
    uv = mesh.uv_layers[0].data
    for polygon in mesh.polygons:
        if textured[polygon.material_index]:
            continue
        for loop in polygon.loop_indices:
            uv[loop].uv = (0, 0)


def tune_materials():
    """Plain materials: colour maps only, at page size, and no mirrors."""
    seen = {}
    for image in list(bpy.data.images):
        base = image.name.split('.')[0]
        if base in seen:
            image.user_remap(seen[base])
        else:
            seen[base] = image
    for material in bpy.data.materials:
        if not material.use_nodes:
            continue
        tree = material.node_tree
        bsdf = tree.nodes.get('Principled BSDF')
        if not bsdf:
            continue
        for name in ('Normal', 'Metallic', 'Roughness'):
            socket = bsdf.inputs[name]
            for link in list(socket.links):
                tree.links.remove(link)
        bsdf.inputs['Metallic'].default_value = min(bsdf.inputs['Metallic'].default_value, METALLIC_MOST)
        bsdf.inputs['Roughness'].default_value = max(bsdf.inputs['Roughness'].default_value, ROUGHNESS_LEAST)
        used = {link.from_node for socket in bsdf.inputs for link in socket.links}
        for node in [n for n in tree.nodes if n.type in ('TEX_IMAGE', 'NORMAL_MAP') and n not in used]:
            tree.nodes.remove(node)
    for image in bpy.data.images:
        if image.users and image.size[0] > TEXTURE_SIZE:
            image.scale(TEXTURE_SIZE, round(TEXTURE_SIZE * image.size[1] / image.size[0]))


def build_rover(source_path):
    scene = kit.open_source(source_path)
    meshes = flatten(scene)
    part_of = {name: part for part, names in PART_MESHES.items() for name in names}
    missing = set(part_of) - {o.name for o in meshes}
    if missing:
        sys.exit(f'NASA file has no mesh named {sorted(missing)}')
    pieces = {part: [] for part in PARTS}
    for obj in meshes:
        if obj.name in DROPPED:
            bpy.data.objects.remove(obj)
            continue
        if obj.name in KEEP:
            thin(obj, KEEP[obj.name])
        plain_uvs(obj)
        pieces[part_of.get(obj.name, 'Body')].append(obj)
    tune_materials()
    parts = kit.settle_parts(pieces, Matrix.Identity(4))
    for part in PARTS:
        kit.add_hotspot(part, kit.nearest_vertex(parts[part], Vector(HOTSPOT_TARGETS[part])))
    return parts


def build_helicopter(source_path, target):
    """NASA's Ingenuity, each mesh baked where it stands so that the rotors,
    `rotors_01` and `rotors_02`, turn about the mast when the page spins them."""
    scene = kit.open_source(source_path)
    meshes = flatten(scene)
    for obj in meshes:
        with kit.override(obj):
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        print(f'HELICOPTER {obj.name}: {kit.triangles(obj)} triangles')
    tune_materials()
    kit.export_glb(target, export_image_format='WEBP', export_image_quality=TEXTURE_QUALITY, export_animations=False)


def ground(scene, radius):
    """A disc of dust under the wheels for the stills, fading out at its edge."""
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=radius, fill_type='NGON', location=(0, 0, 0))
    disc = bpy.context.active_object
    disc.name = 'Ground'
    material = bpy.data.materials.new('dust')
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    mix = tree.nodes.new('ShaderNodeMixShader')
    clear = tree.nodes.new('ShaderNodeBsdfTransparent')
    dust = tree.nodes.new('ShaderNodeBsdfDiffuse')
    dust.inputs['Color'].default_value = (0.2, 0.085, 0.045, 1)
    geometry = tree.nodes.new('ShaderNodeNewGeometry')
    length = tree.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    tree.links.new(geometry.outputs['Position'], length.inputs[0])
    ramp = tree.nodes.new('ShaderNodeMapRange')
    ramp.interpolation_type = 'SMOOTHSTEP'
    ramp.inputs['From Min'].default_value = radius * 0.78
    ramp.inputs['From Max'].default_value = radius * 0.98
    ramp.inputs['To Min'].default_value = 1
    ramp.inputs['To Max'].default_value = 0
    tree.links.new(length.outputs['Value'], ramp.inputs['Value'])
    tree.links.new(ramp.outputs['Result'], mix.inputs['Fac'])
    tree.links.new(clear.outputs['BSDF'], mix.inputs[1])
    tree.links.new(dust.outputs['BSDF'], mix.inputs[2])
    tree.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    disc.data.materials.append(material)
    return disc


def stand_helicopter(source_path, at):
    """NASA's Ingenuity as it comes, set down beside the rover for the stills."""
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source_path))
    for obj in set(bpy.context.scene.objects) - before:
        if obj.parent is None:
            obj.matrix_world = Matrix.Translation(at) @ obj.matrix_world


# name, direction the light travels, energy, colour, angular size
LAMPS = [
    ('Sun', Vector((0.5, 0.55, -0.6)), 4.6, (1.0, 0.93, 0.84), 1.2),
    ('Fill', Vector((-0.6, -0.5, -0.25)), 0.5, (0.72, 0.62, 0.56), 30),
    ('Rim', Vector((-0.7, 0.6, -0.25)), 1.0, (0.6, 0.72, 1.0), 6),
]

# position, target, up, lens mm, shift x, shift y
SHOT_COVER = ((-6.1, -7.5, 1.75), (-0.2, -0.2, 1.05), (0, 0, 1), 46, -0.15, -0.05)
SHOT_POSTER = ((-6.3, -7.7, 1.85), (-0.2, -0.2, 1.05), (0, 0, 1), 46, -0.12, -0.04)
PREVIEW_SHOTS = {
    'whole': ((-5.5, -6.5, 2.6), (0, -0.3, 1.0), (0, 0, 1), 40, 0, 0),
    'front': ((0.3, -7.5, 1.8), (0, -0.5, 1.1), (0, 0, 1), 45, 0, 0),
    'back': ((4.5, 6.0, 2.6), (0, 0.2, 1.0), (0, 0, 1), 45, 0, 0),
    'side': ((7.5, -0.8, 1.6), (0, -0.3, 1.0), (0, 0, 1), 45, 0, 0),
    'mast': ((-2.4, -3.4, 2.6), (-0.5, -0.8, 1.9), (0, 0, 1), 60, 0, 0),
    'above': ((-2.0, -3.0, 7.0), (0, -0.2, 1.0), (0, 0, 1), 40, 0, 0),
}
# Where the helicopter stands in the stills: a few steps ahead of the rover,
# on the side of the frame the page's opening words leave clear. The real
# one was carried under the rover's belly; the distance here is not real.
HELICOPTER_AT = Vector((-2.9, -2.6, 0.03))


def main():
    opts = kit.options(__doc__, 'perseverance')
    helicopter = None
    if '--ingenuity' in opts.flags:
        helicopter = Path(opts.flags[opts.flags.index('--ingenuity') + 1]).resolve()
        if opts.glb:
            build_helicopter(helicopter, opts.out / 'ingenuity.glb')

    parts = build_rover(opts.source)
    if opts.glb:
        kit.export_glb(opts.out / 'perseverance.glb', export_image_format='WEBP',
                       export_image_quality=TEXTURE_QUALITY, export_animations=False)

    scene = bpy.context.scene
    if opts.previews or opts.renders:
        ground(scene, 16)
        if helicopter:
            stand_helicopter(helicopter, HELICOPTER_AT)
        camera = kit.stage(scene, LAMPS, Vector((0, 0, 1)), sky_strength=0.35)
        # Dither is noise, and a frame half full of smooth ground would spend
        # most of its PNG on it.
        scene.render.dither_intensity = 0
    if opts.previews:
        opts.previews.mkdir(parents=True, exist_ok=True)
        for name, shot in PREVIEW_SHOTS.items():
            pixels = kit.render_still(scene, camera, shot, 1000, 700, 24, 1)
            kit.save_pixels(pixels, opts.previews / f'{name}.png', 'PNG')
    if opts.renders:
        kit.render_finals(scene, camera, opts.out, SHOT_COVER, SHOT_POSTER, opts.samples, 2021)

    for part in PARTS:
        print(f'PART {part}: {kit.triangles(parts[part])} triangles')
    print(f'TOTAL {sum(kit.triangles(parts[part]) for part in PARTS)} triangles')


main()
