"""Lighten the downloaded wolf for the web: keep the howl, shrink the texture. Runs inside Blender.

Source: "WOLF - Realistic 3D Model (DEMO FREE)" by WildMesh 3D, CC BY-NC 4.0 (see assets-src/wolf/license.txt).
Unzip the download into assets-src/wolf/ first.
"""

import pathlib

import bpy

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets-src" / "wolf" / "scene.gltf"
TARGET = ROOT / "public" / "models" / "serigala.glb"


def main():
    window = bpy.context.window_manager.windows[0]
    previous = window.scene
    scene = bpy.data.scenes.new("WolfPrep")
    window.scene = scene
    before = {name: set(getattr(bpy.data, name)) for name in ("objects", "actions", "meshes", "armatures", "materials", "images")}
    added = lambda name: [block for block in getattr(bpy.data, name) if block not in before[name]]
    try:
        bpy.ops.import_scene.gltf(filepath=str(SOURCE))
        for action in added("actions"):
            if "Howl" not in action.name:
                bpy.data.actions.remove(action)
        for image in added("images"):
            image.scale(512, 512)
            image.pack()
        for obj in scene.collection.all_objects:
            obj.select_set(True)
            if obj.animation_data:
                for track in list(obj.animation_data.nla_tracks):
                    if "Howl" not in track.name:
                        obj.animation_data.nla_tracks.remove(track)
        bpy.ops.export_scene.gltf(
            filepath=str(TARGET), export_format="GLB", use_selection=True, use_active_scene=True, export_yup=True,
            export_image_format="WEBP", export_image_quality=80, export_meshopt_compression_enable=True,
            export_animation_mode="ACTIONS",
        )
        info = {"bytes": TARGET.stat().st_size, "bones": [b.name for a in added("armatures") for b in a.bones],
                "actions": [a.name for a in added("actions")]}
    finally:
        # Leave the Blender file as it was found.
        for obj in added("objects"):
            bpy.data.objects.remove(obj, do_unlink=True)
        for name in ("actions", "meshes", "armatures", "materials", "images"):
            for block in added(name):
                getattr(bpy.data, name).remove(block)
        window.scene = previous
        bpy.data.scenes.remove(scene)
    return info


result = main()
