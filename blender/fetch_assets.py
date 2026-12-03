"""Download the CC0 scans used by the scene from Poly Haven into assets-src/.

Usage: python3 blender/fetch_assets.py
"""

import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets-src"
MODELS = ["namaqualand_boulder_05", "boulder_01", "namaqualand_boulder_04", "coast_rocks_05", "rock_09"]
TEXTURES = ["snow_02", "rocks_ground_02", "rustic_stone_wall_02", "medieval_blocks_05", "clay_roof_tiles_02"]
MAPS = {"Diffuse": "color", "nor_gl": "normal", "Rough": "rough"}
ALLOWED = {".gltf", ".bin", ".jpg", ".jpeg", ".png"}


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "asset-fetch/1.0"})
    with urllib.request.urlopen(request, timeout=180) as response:
        return response.read()


def save(url, target):
    if target.suffix.lower() not in ALLOWED or SOURCE.resolve() not in target.resolve().parents:
        raise ValueError(f"refusing to write {target}")
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(fetch(url))


def main():
    for asset in MODELS:
        entry = json.loads(fetch(f"https://api.polyhaven.com/files/{asset}"))["gltf"]["1k"]["gltf"]
        save(entry["url"], SOURCE / asset / f"{asset}.gltf")
        for relative, item in entry["include"].items():
            save(item["url"], SOURCE / asset / relative)
    for asset in TEXTURES:
        files = json.loads(fetch(f"https://api.polyhaven.com/files/{asset}"))
        for key, name in MAPS.items():
            save(files[key]["1k"]["jpg"]["url"], SOURCE / asset / f"{name}.jpg")
    print("done")


if __name__ == "__main__":
    main()
