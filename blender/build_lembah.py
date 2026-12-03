"""Build the ground, the scanned rock library and the village, then export for the web.

Runs inside Blender via send.py, after fetch_assets.py. Works in its own scene (BlindBox) and
leaves every other scene untouched. Lighting happens live in the browser, so nothing is baked.
"""

import importlib
import json
import math
import pathlib
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import village
import terrain

importlib.reload(village)
importlib.reload(terrain)

SCENE = "BlindBox"
RADIUS = 20.0
RINGS = 160
SEGMENTS = 192
SOURCE = ROOT / "assets-src"
MODELS = ROOT / "public" / "models"
TEXTURES = ROOT / "public" / "tex"
DATA = ROOT / "src" / "data"
# (source asset, triangle budget). The last one is the pebble.
ROCKS = [("namaqualand_boulder_05", 7000), ("boulder_01", 5000),
         ("namaqualand_boulder_04", 7000), ("namaqualand_boulder_05", 4000), ("rock_09", 160)]
SURFACES = {"snow_02": "salju", "rocks_ground_02": "kerikil", "rustic_stone_wall_02": "dinding0",
            "medieval_blocks_05": "dinding1", "clay_roof_tiles_02": "atap"}


def fresh_scene():
    window = bpy.context.window_manager.windows[0]
    scene = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    for obj in list(scene.collection.all_objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    window.scene = scene
    for blocks in (bpy.data.meshes, bpy.data.lights, bpy.data.cameras, bpy.data.materials, bpy.data.images):
        for block in [b for b in blocks if b.get("blindbox") and not b.users]:
            blocks.remove(block)
    return scene


def link(scene, name, mesh):
    mesh["blindbox"] = True
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def select(objects):
    for other in bpy.context.scene.collection.all_objects:
        other.select_set(False)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def export(objects, name, **options):
    select(objects)
    MODELS.mkdir(parents=True, exist_ok=True)
    path = MODELS / name
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, use_active_scene=True,
                              export_yup=True, export_meshopt_compression_enable=True, **options)
    return path.stat().st_size


def build_ground(scene):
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
    mesh = bpy.data.meshes.new("Tanah")
    mesh.from_pydata(verts, [], faces)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    return link(scene, "Tanah", mesh)


def load_rock(scene, index, asset, budget):
    """Import one scan, lighten it, and fit it into a box of half-extent 1."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE / asset / f"{asset}.gltf"))
    added = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in added if o.type == "MESH"]
    for obj in meshes:
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.data.transform(world)
        obj.matrix_world = Matrix.Identity(4)
    select(meshes)
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    for extra in [o for o in added if o.type != "MESH"]:
        bpy.data.objects.remove(extra, do_unlink=True)

    # glTF splits vertices along every seam; weld them or the decimation tears the surface apart.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    span = max(obj.dimensions)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=span * 0.0008)
    bm.to_mesh(obj.data)
    bm.free()

    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    modifier = obj.modifiers.new("ringan", "DECIMATE")
    modifier.ratio = min(1.0, budget / tris)
    modifier.use_collapse_triangulate = True
    select([obj])
    bpy.ops.object.modifier_apply(modifier=modifier.name)

    points = [v.co for v in obj.data.vertices]
    low = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    high = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    middle, half = (low + high) / 2, (high - low) / 2
    wide = max(half.x, half.y)
    obj.data.transform(Matrix.Diagonal((1 / wide, 1 / wide, 1 / half.z, 1.0)) @ Matrix.Translation(-middle))
    obj.name = obj.data.name = f"Batu{index}"
    obj.data["blindbox"] = True
    return obj


def lighter(scene, obj, budget):
    """A copy of a rock for the distance, sharing the same material and textures."""
    copy = obj.copy()
    copy.data = obj.data.copy()
    scene.collection.objects.link(copy)
    modifier = copy.modifiers.new("jauh", "DECIMATE")
    modifier.ratio = min(1.0, budget / sum(len(p.vertices) - 2 for p in copy.data.polygons))
    select([copy])
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    copy.name = copy.data.name = f"{obj.name}Jauh"
    return copy


class Builder:
    """Collects faces per material, with world-scaled box-projected UVs."""

    def __init__(self):
        self.groups = {}

    def face(self, material, points):
        verts, faces = self.groups.setdefault(material, ([], []))
        base = len(verts)
        verts.extend(points)
        faces.append(list(range(base, base + len(points))))

    def box(self, material, origin, yaw, center, size):
        """A box given in the local frame of a house standing at origin and turned by yaw."""
        turn = Matrix.Translation(origin) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Translation(center)
        x, y, z = (s / 2 for s in size)
        c = [turn @ Vector(p) for p in ((-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z),
                                        (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z))]
        for quad in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)):
            self.face(material, [c[i] for i in quad])

    def objects(self, scene):
        made = []
        for name, (verts, faces) in self.groups.items():
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(verts, [], faces)
            mesh.update()
            uv = mesh.uv_layers.new(name="UVMap")
            for polygon in mesh.polygons:
                n = polygon.normal
                up = Vector((0, 0, 1))
                across = up.cross(n)
                across = across.normalized() if across.length > 1e-4 else Vector((1, 0, 0))
                along = n.cross(across).normalized()
                for loop in polygon.loop_indices:
                    co = mesh.vertices[mesh.loops[loop].vertex_index].co
                    uv.data[loop].uv = (co.dot(across) * 0.55, co.dot(along) * 0.55)
            material = bpy.data.materials.new(name)
            material["blindbox"] = True
            mesh.materials.append(material)
            made.append(link(scene, f"Desa_{name}", mesh))
        return made


def build_house(builder, house):
    floor = terrain.height(house.x, house.y)
    origin, yaw = (house.x, house.y, floor), house.yaw
    wall = f"Dinding{house.wall}"
    w, d, h = house.w, house.d, house.h
    builder.box(wall, origin, yaw, (0, 0, (h - 1.6) / 2), (w, d, h + 1.6))

    # Stone courses and corner quoins break up the flat walls.
    bands = [h - 0.05] + ([h * 0.36, h * 0.68] if house.tower else [])
    for z in bands:
        builder.box("Batu", origin, yaw, (0, 0, z), (w + 0.1, d + 0.1, 0.09))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for row in range(int(h / 0.24)):
                long = 0.28 if row % 2 else 0.18
                builder.box("Batu", origin, yaw, (sx * (w / 2 - long / 2 + 0.025), sy * (d / 2 - 0.09 + 0.025), 0.12 + row * 0.24),
                            (long, 0.18, 0.2))

    # Gabled roof (pyramid on the tower), with overhang.
    turn = Matrix.Translation(origin) @ Matrix.Rotation(yaw, 4, "Z")
    ox, oy = w / 2 + 0.2, d / 2 + 0.2
    rise = 1.1 if house.tower else d * 0.5
    eave = h
    if house.tower:
        apex = turn @ Vector((0, 0, eave + rise))
        ring = [turn @ Vector(p) for p in ((-ox, -oy, eave), (ox, -oy, eave), (ox, oy, eave), (-ox, oy, eave))]
        for i in range(4):
            builder.face("Atap", [ring[i], ring[(i + 1) % 4], apex])
    else:
        p = lambda x, y, z: turn @ Vector((x, y, z))
        builder.face("Atap", [p(-ox, -oy, eave), p(ox, -oy, eave), p(ox, 0, eave + rise), p(-ox, 0, eave + rise)])
        builder.face("Atap", [p(ox, oy, eave), p(-ox, oy, eave), p(-ox, 0, eave + rise), p(ox, 0, eave + rise)])
        for x in (-w / 2, w / 2):
            order = [(x, -d / 2, eave), (x, d / 2, eave), (x, 0, eave + rise * (d / 2) / oy)]
            builder.face(wall, [p(*point) for point in (order if x > 0 else order[::-1])])
        builder.box("Kayu", origin, yaw, (0, -oy + 0.03, eave - 0.01), (2 * ox, 0.07, 0.09))
        builder.box("Salju", origin, yaw, (0, 0, eave + rise + 0.02), (2 * ox, 0.2, 0.09))
        builder.box("Salju", origin, yaw, (0, -oy + 0.06, eave + 0.07), (2 * ox - 0.1, 0.14, 0.08))
        chimney_x = w * 0.27 * (1 if house.wall else -1)
        builder.box(wall, origin, yaw, (chimney_x, d * 0.12, eave + rise * 0.8), (0.2, 0.2, 0.62))
        builder.box("Salju", origin, yaw, (chimney_x, d * 0.12, eave + rise * 0.8 + 0.34), (0.27, 0.27, 0.07))
        # Front door under a heavy lintel.
        door_x = -w * 0.5 / max(2, int(w / 0.9)) * 0.05
        builder.box("Kayu", origin, yaw, (door_x, -d / 2 - 0.015, 0.1), (0.24, 0.04, 0.36))
        builder.box("Batu", origin, yaw, (door_x, -d / 2 - 0.04, 0.32), (0.36, 0.09, 0.07))


def frame_window(builder, window):
    """Stone surround, sill, mullions and sometimes shutters around one glass pane."""
    house = village.houses()[window.house]
    z = terrain.height(house.x, house.y) + window.lift
    origin, yaw, w, h = (window.x, window.y, z), window.yaw, window.w, window.h
    builder.box("Batu", origin, yaw, (0, -0.045, -h / 2 - 0.035), (w + 0.16, 0.13, 0.06))
    builder.box("Salju", origin, yaw, (0, -0.075, -h / 2 + 0.008), (w + 0.1, 0.08, 0.03))
    builder.box("Batu", origin, yaw, (0, -0.03, h / 2 + 0.045), (w + 0.14, 0.09, 0.08))
    for side in (-1, 1):
        builder.box("Batu", origin, yaw, (side * (w / 2 + 0.03), -0.025, 0), (0.06, 0.08, h + 0.04))
    builder.box("Kayu", origin, yaw, (0, -0.028, 0), (0.022, 0.02, h))
    builder.box("Kayu", origin, yaw, (0, -0.028, h * 0.12), (w, 0.02, 0.022))
    if window.seed % 4 == 0:
        for side in (-1, 1):
            builder.box("Kayu", origin, yaw, (side * (w / 2 + 0.14), -0.03, 0), (0.15, 0.035, h))


def convert_textures():
    TEXTURES.mkdir(parents=True, exist_ok=True)
    for asset, name in SURFACES.items():
        for kind, size in (("color", 1024), ("normal", 1024), ("rough", 512)):
            image = bpy.data.images.load(str(SOURCE / asset / f"{kind}.jpg"))
            if kind != "color":
                image.colorspace_settings.name = "Non-Color"
            image.scale(size, size)
            # Blender cannot write single-channel roughness maps as WEBP.
            image.file_format = "JPEG" if kind == "rough" else "WEBP"
            suffix = "jpg" if kind == "rough" else "webp"
            image.save(filepath=str(TEXTURES / f"{name}_{kind}.{suffix}"), quality=78)
            bpy.data.images.remove(image)


def main():
    scene = fresh_scene()
    ground = build_ground(scene)
    rocks = [load_rock(scene, i, asset, budget) for i, (asset, budget) in enumerate(ROCKS)]
    rocks += [lighter(scene, rock, 80 if i == 4 else 700) for i, rock in enumerate(rocks)]
    builder = Builder()
    for house in village.houses():
        build_house(builder, house)
    for window in village.windows():
        frame_window(builder, window)
    buildings = builder.objects(scene)

    sizes = {
        "tanah": export([ground], "tanah.glb", export_materials="NONE"),
        "batu": export(rocks, "batu.glb", export_image_format="WEBP", export_image_quality=75),
        "desa": export(buildings, "desa.glb"),
    }
    convert_textures()

    DATA.mkdir(parents=True, exist_ok=True)
    dump = lambda name, value: (DATA / name).write_text(json.dumps(value, separators=(",", ":")))
    dump("height.json", {"size": 161, "half": terrain.HALF, "heights": terrain.heightmap(161), "ground": terrain.groundmap(161)})
    dump("rocks.json", terrain.rock_instances())
    houses = village.houses()
    dump("windows.json", [
        [round(v, 3) for v in (w.x, terrain.height(houses[w.house].x, houses[w.house].y) + w.lift, -w.y, w.yaw, w.w, w.h)]
        + [int(w.arched), w.seed]
        for w in village.windows()
    ])
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "blindbox.blend"), copy=True)
    return sizes


result = main()
