"""Build, light, bake and export the snow valley. Runs inside Blender via send.py.

Works in its own scene (BlindBox) and leaves every other scene untouched.
"""

import importlib
import json
import math
import pathlib
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import terrain

importlib.reload(terrain)

SCENE = "BlindBox"
RADIUS = 20.0
RINGS = 220
SEGMENTS = 256
BAKE_SIZE = int(globals().get("BAKE", 4096))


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
    for blocks in (bpy.data.meshes, bpy.data.lights, bpy.data.cameras):
        for block in [b for b in blocks if b.name.startswith(("Lembah", "Batu", "Bulan", "Preview")) and not b.users]:
            blocks.remove(block)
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


def noise_node(nodes, links, coords, scale, detail=6.0):
    node = nodes.new("ShaderNodeTexNoise")
    node.inputs["Scale"].default_value = scale
    node.inputs["Detail"].default_value = detail
    node.inputs["Roughness"].default_value = 0.65
    links.new(coords.outputs["Object"], node.inputs["Vector"])
    return node


def ramp(nodes, links, source, low, high):
    node = nodes.new("ShaderNodeMapRange")
    node.clamp = True
    node.inputs["From Min"].default_value = low
    node.inputs["From Max"].default_value = high
    links.new(source, node.inputs["Value"])
    return node.outputs["Result"]


def math_node(nodes, links, operation, a, b):
    node = nodes.new("ShaderNodeMath")
    node.operation = operation
    for index, value in enumerate((a, b)):
        if isinstance(value, float):
            node.inputs[index].default_value = value
        else:
            links.new(value, node.inputs[index])
    return node.outputs[0]


def mix_color(nodes, links, factor, a, b):
    node = nodes.new("ShaderNodeMix")
    node.data_type = "RGBA"
    links.new(factor, node.inputs["Factor"])
    node.inputs[6].default_value = (*a, 1.0)
    node.inputs[7].default_value = (*b, 1.0)
    return node.outputs[2]


def bump_chain(nodes, links, coords, layers):
    previous = None
    for scale, strength, distance in layers:
        texture = noise_node(nodes, links, coords, scale)
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = strength
        bump.inputs["Distance"].default_value = distance
        links.new(texture.outputs["Fac"], bump.inputs["Height"])
        if previous:
            links.new(previous.outputs["Normal"], bump.inputs["Normal"])
        previous = bump
    return previous.outputs["Normal"]


SNOW = (0.8, 0.84, 0.92)
STONE = (0.045, 0.05, 0.065)


def snow_material():
    material = new_material("Salju")
    nodes, links = material.node_tree.nodes, material.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.6
    coords = nodes.new("ShaderNodeTexCoord")

    # Wind-scoured patches where gravel shows through the snow.
    patches = noise_node(nodes, links, coords, 0.6)
    grit = noise_node(nodes, links, coords, 8.0)
    exposed = math_node(nodes, links, "ADD", patches.outputs["Fac"],
                        math_node(nodes, links, "MULTIPLY", grit.outputs["Fac"], 0.35))
    cover = ramp(nodes, links, exposed, 0.76, 0.86)
    links.new(mix_color(nodes, links, cover, SNOW, (0.2, 0.215, 0.27)), bsdf.inputs["Base Color"])
    links.new(bump_chain(nodes, links, coords, [(0.5, 0.6, 0.7), (2.2, 0.55, 0.22), (9.0, 0.5, 0.05)]),
              bsdf.inputs["Normal"])
    return material


def rock_material():
    material = new_material("Batuan")
    nodes, links = material.node_tree.nodes, material.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.75
    coords = nodes.new("ShaderNodeTexCoord")
    geometry = nodes.new("ShaderNodeNewGeometry")
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(geometry.outputs["Normal"], split.inputs["Vector"])

    # Snow settles on whatever faces up, with a ragged edge.
    ragged = noise_node(nodes, links, coords, 2.6)
    settle = math_node(nodes, links, "ADD", split.outputs["Z"],
                       math_node(nodes, links, "MULTIPLY",
                                 math_node(nodes, links, "SUBTRACT", ragged.outputs["Fac"], 0.5), 1.4))
    cover = ramp(nodes, links, settle, 0.66, 0.76)
    links.new(mix_color(nodes, links, cover, STONE, SNOW), bsdf.inputs["Base Color"])
    links.new(bump_chain(nodes, links, coords, [(1.6, 0.35, 0.18), (6.0, 0.3, 0.05), (22.0, 0.25, 0.012)]),
              bsdf.inputs["Normal"])
    return material


def rock_shape(rock):
    """One chiselled boulder as (vertices, faces) in world space."""
    detail = 5 if rock.size >= 1.4 else 4 if rock.size >= 0.8 else 3 if rock.size >= 0.3 else 2
    rng = random.Random(rock.seed)
    offset = Vector((rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(-50, 50)))
    cuts = [(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.4, 1))).normalized(),
             rng.uniform(0.62, 0.9)) for _ in range(11)]
    place = (Matrix.Translation((rock.x, rock.y, terrain.height(rock.x, rock.y) + rock.size * rock.squash * 0.2))
             @ Matrix.Rotation(rock.yaw, 4, "Z")
             @ Matrix.Diagonal((rock.size, rock.size * 0.8, rock.size * rock.squash, 1.0)))

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1.0)
    for vert in bm.verts:
        p = vert.co.copy()
        # Radial moves only, so the surface can never fold over itself and bake black.
        scale = 1.0
        for normal, reach in cuts:
            facing = p.dot(normal)
            if facing * scale > reach:
                scale = reach / facing
        scale *= (1.0 + 0.24 * noise.noise(p * 1.3 + offset) + 0.1 * noise.noise(p * 3.1 + offset)
                  + 0.045 * noise.noise(p * 7.5 + offset) + 0.02 * noise.noise(p * 15.0 + offset))
        p *= scale
        vert.co = place @ p
    bm.verts.index_update()
    verts = [v.co.copy() for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return verts, faces


def build_rocks(scene):
    verts, faces = [], []
    for rock in terrain.rock_layout():
        shape_verts, shape_faces = rock_shape(rock)
        base = len(verts)
        verts += shape_verts
        faces += [[base + i for i in f] for f in shape_faces]
    mesh = bpy.data.meshes.new("Batu")
    mesh.from_pydata(verts, [], faces)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.set_sharp_from_angle(angle=math.radians(42))
    mesh.uv_layers.new(name="UVMap")
    mesh.update()
    obj = bpy.data.objects.new("Batu", mesh)
    scene.collection.objects.link(obj)

    only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.001)
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def only(obj):
    for other in bpy.context.scene.collection.all_objects:
        other.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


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
    # Same view as the web camera: three.js [0, 5.5, 12] looking at [0, 2.5, 0].
    cam.location = (0.0, -12.0, 5.5)
    cam.rotation_euler = (Vector((0.0, 0.0, 2.5)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam


def bake(scene, obj, material):
    name = f"{obj.name}Bake"
    image = bpy.data.images.get(name)
    if image:
        bpy.data.images.remove(image)
    image = bpy.data.images.new(name, BAKE_SIZE, BAKE_SIZE)
    nodes = material.node_tree.nodes
    target = nodes.new("ShaderNodeTexImage")
    target.image = image
    nodes.active = target

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.device = "GPU"
    only(obj)
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT", "COLOR"}, margin=8)
    image.pack()
    return image


def baked_material(name, image):
    material = new_material(name)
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
    ground = build_mesh(scene)
    rocks = build_rocks(scene)
    ground_source, rock_source = snow_material(), rock_material()
    ground.data.materials.append(ground_source)
    rocks.data.materials.append(rock_source)
    light(scene)
    camera(scene)

    ground_image = bake(scene, ground, ground_source)
    rock_image = bake(scene, rocks, rock_source)
    ground.data.materials[0] = baked_material("LembahBaked", ground_image)
    rocks.data.materials[0] = baked_material("BatuBaked", rock_image)

    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 1440, 900
    scene.render.filepath = str(HERE / "preview.png")
    scene.cycles.samples = 16
    bpy.ops.render.render(write_still=True)

    glb = ROOT / "public" / "models" / "lembah.glb"
    glb.parent.mkdir(parents=True, exist_ok=True)
    for obj in scene.collection.all_objects:
        obj.select_set(obj.type == "MESH")
    bpy.ops.export_scene.gltf(
        filepath=str(glb),
        export_format="GLB",
        use_selection=True,
        use_active_scene=True,
        export_yup=True,
        export_image_format="WEBP",
        export_image_quality=60,
        export_meshopt_compression_enable=True,
    )
    data = ROOT / "src" / "data" / "height.json"
    data.parent.mkdir(parents=True, exist_ok=True)
    data.write_text(json.dumps({"size": 161, "half": terrain.HALF, "heights": terrain.heightmap(161)}, separators=(",", ":")))
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "blindbox.blend"), copy=True)
    return {"glb_bytes": glb.stat().st_size, "tris": sum(len(p.vertices) - 2 for o in (ground, rocks) for p in o.data.polygons)}


result = main()
