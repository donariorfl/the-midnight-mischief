"""Build, light, bake and export the snow valley. Runs inside Blender via send.py.

Works in its own scene (BlindBox) and leaves every other scene untouched.
"""

import importlib
import math
import pathlib
import sys

import bpy
from mathutils import Vector

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import terrain

importlib.reload(terrain)

SCENE = "BlindBox"
RADIUS = 20.0
RINGS = 160
SEGMENTS = 192
BAKE_SIZE = 2048


def fresh_scene():
    old = bpy.data.scenes.get(SCENE)
    window = bpy.context.window_manager.windows[0]
    if old:
        for obj in list(old.collection.all_objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        scene = old
    else:
        scene = bpy.data.scenes.new(SCENE)
    window.scene = scene
    for mesh in [m for m in bpy.data.meshes if m.name.startswith("Lembah") and not m.users]:
        bpy.data.meshes.remove(mesh)
    return scene


def build_mesh(scene):
    verts = [(0.0, 0.0, terrain.height(0.0, 0.0))]
    for ring in range(1, RINGS + 1):
        r = RADIUS * ring / RINGS
        for seg in range(SEGMENTS):
            a = math.tau * seg / SEGMENTS
            x, y = r * math.cos(a), r * math.sin(a)
            verts.append((x, y, terrain.height(x, y)))

    def at(ring, seg):
        return 1 + (ring - 1) * SEGMENTS + seg % SEGMENTS

    faces = [(0, at(1, s), at(1, s + 1)) for s in range(SEGMENTS)]
    for ring in range(1, RINGS):
        faces += [(at(ring, s), at(ring + 1, s), at(ring + 1, s + 1), at(ring, s + 1)) for s in range(SEGMENTS)]

    mesh = bpy.data.meshes.new("Lembah")
    mesh.from_pydata(verts, [], faces)
    uv = mesh.uv_layers.new(name="UVMap")
    for loop in mesh.loops:
        co = mesh.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (co.x / (2 * RADIUS) + 0.5, co.y / (2 * RADIUS) + 0.5)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    obj = bpy.data.objects.new("Lembah", mesh)
    scene.collection.objects.link(obj)
    return obj


def new_material(name):
    old = bpy.data.materials.get(name)
    if old:
        bpy.data.materials.remove(old)
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    return material


def snow_material():
    material = new_material("Salju")
    nodes, links = material.node_tree.nodes, material.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.78, 0.82, 0.9, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.65

    coords = nodes.new("ShaderNodeTexCoord")
    bumps = []
    for scale, strength, distance in [(0.35, 0.7, 0.9), (2.5, 0.18, 0.1)]:
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 5.0
        links.new(coords.outputs["Object"], noise.inputs["Vector"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = strength
        bump.inputs["Distance"].default_value = distance
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        if bumps:
            links.new(bumps[-1].outputs["Normal"], bump.inputs["Normal"])
        bumps.append(bump)
    links.new(bumps[-1].outputs["Normal"], bsdf.inputs["Normal"])
    return material


def light(scene):
    sun = bpy.data.lights.new("Bulan", "SUN")
    sun.color = (0.55, 0.68, 1.0)
    sun.energy = 2.2
    sun.angle = math.radians(2.0)
    moon = bpy.data.objects.new("Bulan", sun)
    # Low moon, upper left and behind the valley, so drifts cast long soft shadows.
    moon.rotation_euler = Vector((0.5, -0.45, -0.66)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(moon)

    world = bpy.data.worlds.get("MalamBiru") or bpy.data.worlds.new("MalamBiru")
    world.use_nodes = True
    background = world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = (0.05, 0.095, 0.21, 1.0)
    background.inputs["Strength"].default_value = 0.9
    scene.world = world


def camera(scene):
    data = bpy.data.cameras.new("Preview")
    data.angle_y = math.radians(40)
    data.sensor_fit = "VERTICAL"
    cam = bpy.data.objects.new("Preview", data)
    # Same view as the web camera: three.js [0, 5.5, 12] looking at [0, 2, 0].
    cam.location = (0.0, -12.0, 5.5)
    cam.rotation_euler = (Vector((0.0, 0.0, 2.0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam


def bake(scene, obj, material):
    image = bpy.data.images.get("LembahBake")
    if image:
        bpy.data.images.remove(image)
    image = bpy.data.images.new("LembahBake", BAKE_SIZE, BAKE_SIZE)
    nodes = material.node_tree.nodes
    target = nodes.new("ShaderNodeTexImage")
    target.image = image
    nodes.active = target

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.device = "GPU"
    for other in scene.collection.all_objects:
        other.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT", "COLOR"}, margin=16)
    image.pack()
    return image


def baked_material(image):
    material = new_material("SaljuBaked")
    nodes, links = material.node_tree.nodes, material.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bsdf.inputs["Roughness"].default_value = 1.0
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    links.new(texture.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.0
    return material


def main():
    scene = fresh_scene()
    obj = build_mesh(scene)
    source = snow_material()
    obj.data.materials.append(source)
    light(scene)
    camera(scene)

    image = bake(scene, obj, source)
    obj.data.materials[0] = baked_material(image)

    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 1440, 900
    scene.render.filepath = str(HERE / "preview.png")
    scene.cycles.samples = 16
    bpy.ops.render.render(write_still=True)

    glb = ROOT / "public" / "models" / "lembah.glb"
    glb.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(glb),
        export_format="GLB",
        use_selection=True,
        use_active_scene=True,
        export_yup=True,
        export_image_format="JPEG",
        export_image_quality=88,
    )
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "blindbox.blend"), copy=True)
    return {"glb_bytes": glb.stat().st_size, "scenes": [s.name for s in bpy.data.scenes]}


result = main()
