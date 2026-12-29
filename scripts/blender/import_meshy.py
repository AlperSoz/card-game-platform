"""Auto-import a high-poly Meshy AI (or any CC0) .glb character bust into Talo.

Usage (Windows PowerShell 5.1):
  & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python scripts/blender/import_meshy.py -- --input path\\to\\fox_meshy.glb --slot base-noir-fox --faces 20000

What it does:
1. Imports the source .glb (preserving PBR textures / base colors / normals).
2. Decimates smoothly to the target triangle budget (~20,000 faces by default so web loading stays fast!).
3. Normalizes scale to Talo's seated bust height (~1.05m), centers X/Y, aligns base to z=0.
4. Exports to `apps/web/public/models/lounge/custom/<slot>.glb`.
5. Registers `<slot>` in `apps/web/public/models/lounge/custom/manifest.json` so Talo auto-loads it!
"""
import argparse
import json
import math
import os
import re
import sys
import bpy
from mathutils import Vector

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "apps", "web", "public", "models", "lounge", "custom")
)
MANIFEST_PATH = os.path.join(OUT_DIR, "manifest.json")


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True, help="Path to source Meshy AI .glb")
    p.add_argument(
        "--slot",
        required=True,
        help="Avatar base ID slot, e.g. base-noir-fox, base-noir-hound, base-noir-panther",
    )
    p.add_argument("--faces", type=int, default=20000, help="Target triangle count")
    p.add_argument("--height", type=float, default=1.08, help="Normalized height in meters")
    p.add_argument("--yaw-deg", type=float, default=0.0, help="Optional Y-up yaw rotation offset in degrees")
    return p.parse_args(argv)


def main():
    args = parse_args()
    if not re.fullmatch(r"[a-z0-9-]+", args.slot):
        raise ValueError(f"Invalid --slot '{args.slot}'. Use lowercase letters, digits, and hyphens only.")
    if args.faces <= 0 or not math.isfinite(args.height) or args.height <= 0 or not math.isfinite(args.yaw_deg):
        raise ValueError("--faces and --height must be positive finite numbers, and --yaw-deg must be finite.")
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.input))

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No mesh objects found in input GLB.")

    total_faces = sum(len(m.data.polygons) for m in meshes)
    print(f"[import_meshy] loaded {len(meshes)} mesh(es), {total_faces} faces")

    if total_faces > args.faces:
        ratio = max(0.01, args.faces / total_faces)
        for m in meshes:
            mod = m.modifiers.new("Decimate_Meshy", "DECIMATE")
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = m
            bpy.ops.object.modifier_apply(modifier=mod.name)
        after_faces = sum(len(m.data.polygons) for m in meshes)
        print(f"[import_meshy] decimated to {after_faces} faces (ratio={ratio:.4f})")

    # Compute world bounding box
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for m in meshes:
        for corner in m.bound_box:
            wc = m.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)

    cur_h = max(1e-4, max_v.z - min_v.z)
    scale = args.height / cur_h
    cx = (min_v.x + max_v.x) * 0.5
    cy = (min_v.y + max_v.y) * 0.5
    bz = min_v.z

    root = bpy.data.objects.new(f"Meshy_{args.slot}", None)
    bpy.context.collection.objects.link(root)
    for m in meshes:
        if m.parent is None:
            m.parent = root
    root.scale = (scale, scale, scale)
    root.location = (-cx * scale, -cy * scale, -bz * scale)
    if args.yaw_deg:
        root.rotation_euler = (0.0, 0.0, math.radians(args.yaw_deg))

    out_path = os.path.join(OUT_DIR, f"{args.slot}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[import_meshy] exported {out_path} ({os.path.getsize(out_path)} bytes)")

    manifest = {"actors": {}}
    if os.path.exists(MANIFEST_PATH):
        try:
            with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
                manifest = json.load(f)
        except Exception:
            manifest = {"actors": {}}
    manifest.setdefault("actors", {})[args.slot] = f"/models/lounge/custom/{args.slot}.glb"
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"[import_meshy] updated {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
