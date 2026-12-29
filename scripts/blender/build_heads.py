"""Generate high-craft voxel-remeshed character heads (human, fox, doberman, panther) and 7 hairstyles.

v6 Upgrades:
- Voxel-remeshed seamless organic anatomy (ZERO ball-nose, glued-on tan spheres, or puffy pad seams).
- Raycast BVHTree crevice Ambient Occlusion + 3D noise-feathered fur/skin markings in glTF `COLOR_0`.
- Sculpted layered cheek fur blades, ear tufts, and curved whiskers on Fox & Panther.
- Layered brushed-wave strand texture & AO on all 7 hairstyles (especially `Hair_SilverPompadour`).

Blender axes: Z-up, -Y forward (maps to Three.js Y-up, +Z forward on glTF export).
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from sculpt_utils import (
    add_curved_whiskers,
    bake_vertex_ao_and_paint,
    clamp01,
    fbm,
    mix3,
    smoothstep,
    voxel_fuse_and_decimate,
)

OUT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", "apps", "web", "public", "models", "lounge"))
os.makedirs(OUT_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, roughness=0.72, metallic=0.04, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
    return mat


def set_smooth(obj):
    if obj.type == "MESH" and obj.data:
        for p in obj.data.polygons:
            p.use_smooth = True


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[build_heads] exported {path} ({os.path.getsize(path)} bytes)")


def add_sphere(name, loc, scale, segs=18, rings=14, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    return obj


def add_cone(name, loc, r1, r2, depth, rot=(0.0, 0.0, 0.0), scale=(1.0, 1.0, 1.0), verts=14):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    return obj


def build_human_head():
    """ONE seamless voxel-fused Art-Deco human face with subtle cheeks, brow, lips & facial AO."""
    reset_scene()
    mat_skin = make_material("Mat_Skin", (1.0, 1.0, 1.0), roughness=0.84)

    parts = []
    # Refined oval cranium sculpted with cheekbones, jawline, orbital hollows & brow ridge
    skull = add_sphere("Human_Skull_Src", (0.0, 0.01, 0.015), (0.196, 0.208, 0.238), 28, 22)
    bm = bmesh.new()
    bm.from_mesh(skull.data)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if z < -0.05:
            taper = clamp01((-z - 0.05) / 0.95)
            v.co.x *= 1.0 - 0.34 * taper
            if y < 0.0:
                v.co.y -= 0.14 * (1.0 - abs(x)) * (1.0 - taper * 0.4)
        # Soft orbital eye socket depressions (smooth Art-Deco planes)
        if 0.05 < z < 0.42 and y < -0.45 and 0.18 < abs(x) < 0.68:
            d2 = ((abs(x) - 0.42) / 0.22) ** 2 + ((z - 0.23) / 0.18) ** 2
            if d2 < 1.0:
                v.co.y += 0.085 * (1.0 - d2)
        # Cheekbone lift
        if -0.22 < z < 0.10 and y < -0.25 and abs(x) > 0.32:
            v.co.x *= 1.0 + 0.075 * math.exp(-((z + 0.06) / 0.18) ** 2)
    bm.to_mesh(skull.data)
    bm.free()
    parts.append(skull)

    # Smooth blended chin, jaw, neck transition & brow planes
    parts.append(add_sphere("Human_Jaw_Src", (0.0, -0.058, -0.126), (0.106, 0.118, 0.100)))
    parts.append(add_sphere("Human_Chin_Src", (0.0, -0.126, -0.162), (0.052, 0.050, 0.042)))
    parts.append(add_sphere("Human_NeckBlend_Src", (0.0, 0.015, -0.178), (0.098, 0.096, 0.072)))
    # Softened brow ridge
    parts.append(add_sphere("Human_Brow_Src", (0.0, -0.148, 0.098), (0.122, 0.036, 0.020)))
    # Continuous smooth nasal bridge + tip + nostril wings
    parts.append(add_sphere("Human_NoseBridge_Src", (0.0, -0.192, 0.024), (0.024, 0.036, 0.064), rot=(0.22, 0.0, 0.0)))
    parts.append(add_sphere("Human_NoseTip_Src", (0.0, -0.214, -0.022), (0.025, 0.024, 0.020)))
    for side in (-1, 1):
        parts.append(add_sphere(f"Human_Wing_{side}", (side * 0.018, -0.200, -0.030), (0.016, 0.014, 0.012)))
        # Soft smooth cheekbones blended cleanly into jaw/skull
        parts.append(add_sphere(f"Human_Cheek_{side}", (side * 0.106, -0.104, -0.014), (0.050, 0.048, 0.040)))
        parts.append(add_sphere(f"Human_Ear_{side}", (side * 0.184, 0.026, 0.008), (0.018, 0.032, 0.052), rot=(0.0, 0.0, side * -0.22)))

    # Clearly sculpted upper Cupid's-bow lips, fuller lower lip & recessed mouth corners
    for side in (-1, 1):
        parts.append(add_sphere(f"Human_UpperLip_{side}", (side * 0.017, -0.197, -0.082), (0.029, 0.022, 0.015)))
        parts.append(add_sphere(f"Human_MouthCorner_{side}", (side * 0.044, -0.184, -0.092), (0.014, 0.014, 0.011)))
    parts.append(add_sphere("Human_LowerLip_Src", (0.0, -0.195, -0.102), (0.042, 0.024, 0.016)))

    head = voxel_fuse_and_decimate(
        parts,
        "Human_Head",
        mat_skin,
        voxel_size=0.0058,
        smooth_iters=12,
        target_faces=5600,
        post_decimate_smooth_iters=3,
    )

    # Neutral-normalized AO + subtle warm facial blush (multiplied by skinColors.base in Three.js!)
    def human_color(co: Vector, n: Vector, ao: float):
        base = (ao, ao * 0.99, ao * 0.98)
        cheek_d = math.exp(-((abs(co.x) - 0.105) / 0.055) ** 2 - ((co.z + 0.012) / 0.048) ** 2) * smoothstep(-0.08, -0.17, co.y)
        nose_d = math.exp(-(co.x / 0.035) ** 2 - ((co.z + 0.024) / 0.032) ** 2) * smoothstep(-0.18, -0.23, co.y)
        blush = clamp01(cheek_d * 0.10 + nose_d * 0.06)
        col = mix3(base, (ao * 1.0, ao * 0.85, ao * 0.84), blush)
        lip_m = math.exp(-(co.x / 0.048) ** 2 - ((co.z + 0.092) / 0.020) ** 2) * smoothstep(-0.165, -0.200, co.y)
        col = mix3(col, (ao * 0.90, ao * 0.58, ao * 0.57), clamp01(lip_m * 0.42))
        mouth_line = math.exp(-(co.x / 0.042) ** 2 - ((co.z + 0.092) / 0.0045) ** 2) * smoothstep(-0.175, -0.200, co.y)
        col = (col[0] * (1.0 - 0.36 * mouth_line), col[1] * (1.0 - 0.42 * mouth_line), col[2] * (1.0 - 0.42 * mouth_line))
        jaw_shade = 1.0 - 0.04 * smoothstep(-0.08, -0.20, co.z) * smoothstep(0.0, -0.4, n.z)
        return (col[0] * jaw_shade, col[1] * jaw_shade, col[2] * jaw_shade)

    bake_vertex_ao_and_paint(head, color_fn=human_color, ao_samples=16, ao_dist=0.28, ao_floor=0.80)
    export_glb("head-human.glb")


def build_hair_styles():
    """Export 7 sculpted Art-Deco hairstyles with strand-wave relief & baked AO."""
    reset_scene()
    mat_hair = make_material("Mat_Hair", (1.0, 1.0, 1.0), roughness=0.56)

    def make_cap(name, scale=(0.97, 1.06, 1.12), z_cut=-0.04, lift=0.028):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=26, ring_count=18, radius=0.228, location=(0, 0.018, lift))
        obj = bpy.context.active_object
        obj.name = name
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        for v in bm.verts:
            v.co.x *= scale[0]
            v.co.y *= scale[1]
            v.co.z *= scale[2]
            # Taper side temples slightly inward so hair hugs skull naturally
            if abs(v.co.x) > 0.14 and -0.02 < v.co.z < 0.09 and v.co.y < 0.02:
                v.co.x *= 0.94
        # Arched hairline strictly ABOVE eyes (z=0.048), eyebrows (z=0.100) & glasses!
        to_del = []
        for v in bm.verts:
            wz = v.co.z + lift
            if v.co.y < -0.035 and wz < 0.118:
                to_del.append(v)
            elif -0.035 <= v.co.y < 0.01:
                t = smoothstep(0.01, -0.035, v.co.y)
                min_z = 0.02 + (0.118 - 0.02) * t
                if wz < min_z:
                    to_del.append(v)
            elif v.co.z < z_cut and v.co.y < -0.02:
                to_del.append(v)
        bmesh.ops.delete(bm, geom=to_del, context="VERTS")
        bm.to_mesh(obj.data)
        bm.free()
        sol = obj.modifiers.new("Solidify", "SOLIDIFY")
        sol.thickness = 0.018
        bpy.ops.object.modifier_apply(modifier=sol.name)
        obj.data.materials.append(mat_hair)
        set_smooth(obj)
        return obj

    def add_sculpt_sweep(parent, name, points, radii, rot_z=0.0):
        curve_data = bpy.data.curves.new(name=f"{name}_Curve", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.resolution_u = 5
        curve_data.bevel_depth = 1.0
        curve_data.bevel_resolution = 2
        curve_data.use_fill_caps = True
        spline = curve_data.splines.new("NURBS")
        spline.points.add(len(points) - 1)
        for i, (pt, rad) in enumerate(zip(points, radii)):
            spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
            spline.points[i].radius = rad
        spline.use_endpoint_u = True
        obj = bpy.data.objects.new(name, curve_data)
        obj.rotation_euler = (0.0, 0.0, rot_z)
        bpy.context.collection.objects.link(obj)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.convert(target="MESH")
        mesh_obj = bpy.context.active_object
        mesh_obj.data.materials.append(mat_hair)
        mesh_obj.parent = parent
        set_smooth(mesh_obj)
        return mesh_obj

    roots = []

    # 1. Hair_SlickedBack
    r1 = make_cap("Hair_SlickedBack", (0.95, 1.06, 1.08), -0.02, 0.028)
    for i, xoff in enumerate((-0.10, -0.05, 0.0, 0.05, 0.10)):
        add_sculpt_sweep(
            r1,
            f"Hair_SlickedBack_Ridge_{i}",
            [(xoff * 0.85, -0.145, 0.168), (xoff, -0.03, 0.242), (xoff * 1.05, 0.12, 0.198), (xoff * 0.9, 0.22, 0.05)],
            [0.026, 0.040, 0.038, 0.024],
        )
    roots.append(r1)

    # 2. Hair_CroppedFade
    roots.append(make_cap("Hair_CroppedFade", (0.94, 1.03, 1.06), 0.045, 0.026))

    # 3. Hair_WavyBob (eye-clear lifted bangs & flowing curved cheek locks)
    r3 = make_cap("Hair_WavyBob", (0.97, 1.06, 1.09), -0.02, 0.024)
    add_sculpt_sweep(
        r3,
        "Hair_WavyBob_Bangs",
        [(-0.148, -0.125, 0.172), (-0.055, -0.168, 0.204), (0.055, -0.166, 0.198), (0.148, -0.128, 0.168)],
        [0.024, 0.030, 0.028, 0.024],
    )
    for side in (-1, 1):
        add_sculpt_sweep(
            r3,
            f"Hair_WavyBob_Side_{side}",
            [
                (side * 0.166, -0.04, 0.14),
                (side * 0.184, -0.01, 0.04),
                (side * 0.168, 0.01, -0.07),
                (side * 0.118, -0.02, -0.155),
            ],
            [0.032, 0.038, 0.032, 0.018],
        )
        add_sculpt_sweep(
            r3,
            f"Hair_WavyBob_Back_{side}",
            [(side * 0.12, 0.14, 0.13), (side * 0.15, 0.19, 0.0), (side * 0.11, 0.16, -0.14)],
            [0.052, 0.058, 0.038],
        )
        # Layered side strand ridges to break up smooth bob shell silhouette
        add_sculpt_sweep(
            r3,
            f"Hair_WavyBob_StrandA_{side}",
            [(side * 0.145, -0.08, 0.165), (side * 0.188, -0.03, 0.06), (side * 0.175, 0.01, -0.06), (side * 0.132, -0.02, -0.14)],
            [0.016, 0.022, 0.020, 0.012],
        )
    roots.append(r3)

    # 4. Hair_SweptQuiff
    r4 = make_cap("Hair_SweptQuiff", (0.95, 1.05, 1.08), 0.01, 0.026)
    add_sculpt_sweep(
        r4,
        "Hair_SweptQuiff_CrestMain",
        [(-0.08, -0.152, 0.184), (0.0, -0.095, 0.250), (0.06, 0.03, 0.238), (0.05, 0.18, 0.14)],
        [0.038, 0.058, 0.052, 0.034],
    )
    add_sculpt_sweep(
        r4,
        "Hair_SweptQuiff_CrestSide",
        [(0.06, -0.142, 0.176), (0.11, -0.06, 0.220), (0.12, 0.08, 0.188), (0.09, 0.20, 0.08)],
        [0.030, 0.042, 0.038, 0.026],
    )
    roots.append(r4)

    # 5. Hair_ShoulderWaves
    r5 = make_cap("Hair_ShoulderWaves", (0.98, 1.07, 1.09), -0.02, 0.024)
    for side in (-1, 1):
        add_sculpt_sweep(
            r5,
            f"Hair_ShoulderWaves_Side_{side}",
            [
                (side * 0.175, -0.02, 0.13),
                (side * 0.212, 0.0, 0.0),
                (side * 0.195, 0.04, -0.16),
                (side * 0.215, 0.02, -0.32),
            ],
            [0.044, 0.054, 0.050, 0.034],
        )
    roots.append(r5)

    # 6. Hair_SilverPompadour (sleek flattened crown & diagonal swept Art-Deco waves above brow!)
    r6 = make_cap("Hair_SilverPompadour", (0.94, 1.05, 1.08), 0.015, 0.024)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=30, ring_count=20, radius=0.162, location=(0.0, 0.018, 0.138))
    pomp = bpy.context.active_object
    pomp.name = "Hair_SilverPompadour_Crest"
    bm = bmesh.new()
    bm.from_mesh(pomp.data)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if z < -0.015:
            v.co.z = -0.015 + (z + 0.015) * 0.06
        # Narrow temples smoothly toward forehead hairline
        temple_taper = 0.86 if (y < -0.06 and abs(x) > 0.09) else 0.96
        v.co.x *= temple_taper
        v.co.y *= 1.12
        if y < -0.04 and z > 0.0:
            lift = max(0.0, (-y - 0.04) / 0.16)
            v.co.z += 0.024 * math.cos(min(1.0, abs(x) / 0.18) * math.pi * 0.5) * lift
            v.co.y -= 0.010 * lift
        if z > 0.02:
            # Deeper combed Art-Deco wave relief breaking up swim-cap sheen
            v.co.z += 0.012 * math.cos(x * 58.0 - y * 38.0) + 0.0045 * math.cos(x * 110.0)
    bm.to_mesh(pomp.data)
    bm.free()
    pomp.data.materials.append(mat_hair)
    pomp.parent = r6
    set_smooth(pomp)
    # Combed strand ridges sweeping back across the silver pompadour crown
    for ix, xoff in enumerate((-0.075, -0.025, 0.025, 0.075)):
        add_sculpt_sweep(
            r6,
            f"Hair_SilverPompadour_Wave_{ix}",
            [(xoff * 0.85, -0.135, 0.175), (xoff, -0.04, 0.246), (xoff * 1.04, 0.10, 0.205)],
            [0.018, 0.024, 0.018],
        )
    # Tapered swept side wings
    for side in (-1, 1):
        add_sculpt_sweep(
            r6,
            f"Hair_SilverPompadour_Wing_{side}",
            [
                (side * 0.155, -0.06, 0.15),
                (side * 0.185, 0.02, 0.11),
                (side * 0.165, 0.15, 0.06),
            ],
            [0.026, 0.034, 0.026],
        )
    roots.append(r6)

    # 7. Hair_DecoWaves (lifted Art-Deco forehead wave cleanly above eyes/eyewear)
    r7 = make_cap("Hair_DecoWaves", (0.98, 1.07, 1.09), -0.02, 0.024)
    add_sculpt_sweep(
        r7,
        "Hair_DecoWaves_Front",
        [(-0.150, -0.120, 0.172), (-0.055, -0.168, 0.204), (0.045, -0.165, 0.194), (0.148, -0.124, 0.165)],
        [0.028, 0.034, 0.032, 0.026],
    )
    for side in (-1, 1):
        add_sculpt_sweep(
            r7,
            f"Hair_DecoWaves_Side_{side}",
            [
                (side * 0.178, -0.04, 0.135),
                (side * 0.208, -0.02, 0.04),
                (side * 0.182, 0.01, -0.06),
                (side * 0.198, 0.02, -0.145),
                (side * 0.142, -0.01, -0.20),
            ],
            [0.040, 0.052, 0.044, 0.046, 0.030],
        )
    roots.append(r7)

    # Bake gentle strand-valley AO (multiplied by HAIR_HEX in Three.js)
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            def hair_col(co: Vector, n: Vector, ao: float):
                strand = 0.90 + 0.10 * math.cos(co.x * 74.0 + co.y * 16.0)
                top_sheen = 0.92 + 0.12 * clamp01(n.z)
                v = clamp01(ao * strand * top_sheen)
                return (v, v, v)
            bake_vertex_ao_and_paint(obj, color_fn=hair_col, ao_samples=12, ao_dist=0.18, ao_floor=0.52)

    export_glb("hair-styles.glb")


def build_fox_head():
    """Seamless voxel-sculpted Red Fox with feathered russet/cream fur paint, blades & whiskers."""
    reset_scene()
    fur_mat = make_material("Mat_FurPrimary", (1.0, 1.0, 1.0), roughness=0.80)
    nose_mat = make_material("Mat_Nose", (0.06, 0.05, 0.05), roughness=0.14, coat=0.86)
    whisker_mat = make_material("Mat_Whisker", (0.85, 0.80, 0.72), roughness=0.45)

    parts = [
        # Broad vulpine cranium + forehead
        add_sphere("Fox_Cranium", (0.0, 0.015, 0.025), (0.242, 0.228, 0.195), 26, 20),
        # Flared zygomatic cheeks & jawline
        add_sphere("Fox_Cheek_L", (-0.155, -0.025, -0.042), (0.145, 0.132, 0.095)),
        add_sphere("Fox_Cheek_R", (0.155, -0.025, -0.042), (0.145, 0.132, 0.095)),
        # Tapering sculpted vulpine snout & nasal stop
        add_sphere("Fox_Bridge", (0.0, -0.175, -0.015), (0.088, 0.155, 0.068), rot=(0.14, 0.0, 0.0)),
        add_sphere("Fox_Muzzle", (0.0, -0.295, -0.046), (0.064, 0.118, 0.054)),
        add_sphere("Fox_Jaw", (0.0, -0.225, -0.088), (0.072, 0.132, 0.042)),
        # Smooth neck ruff blend
        add_sphere("Fox_Neck", (0.0, 0.025, -0.145), (0.152, 0.148, 0.125)),
    ]
    # Layered overlapping fur cheek tufts flanking the jaw (fused seamlessly!)
    for side in (-1, 1):
        parts.append(add_cone(f"Fox_RuffA_{side}", (side * 0.22, -0.03, -0.052), 0.082, 0.016, 0.21, rot=(0.15, side * 1.24, side * -0.18), scale=(0.68, 0.85, 1.0)))
        parts.append(add_cone(f"Fox_RuffB_{side}", (side * 0.20, -0.06, -0.105), 0.072, 0.014, 0.18, rot=(0.20, side * 1.15, side * -0.24), scale=(0.66, 0.82, 1.0)))
        # Tall cupped fox ears fused seamlessly into skull
        parts.append(add_cone(f"Fox_Ear_{side}", (side * 0.162, 0.02, 0.245), 0.095, 0.018, 0.30, rot=(-0.08, side * 0.24, 0.0), scale=(0.94, 0.56, 1.0)))

    # Sculpt subtle orbital recesses + micro fur displacement mask (smoother around snout/eyes)
    head = voxel_fuse_and_decimate(
        parts,
        "Fox_Head",
        fur_mat,
        voxel_size=0.0078,
        smooth_iters=4,
        target_faces=5200,
        noise_amp=0.0026,
        noise_scale=28.0,
        noise_mask_fn=lambda co, _n: 0.25 if co.y < -0.27 else 1.0,
    )

    # Feathered Meshy-inspired Red Fox fur paint + BVHTree crevice AO!
    def fox_color(co: Vector, n: Vector, ao: float):
        fur_n = fbm(co * 20.0, octaves=3) * 0.048
        # Rich burnt-sienna crown fading to warm golden-orange mid-cheeks
        russet_dark = (0.64, 0.22, 0.06)
        russet_mid = (0.86, 0.40, 0.12)
        gold_orange = (0.94, 0.55, 0.21)
        cream = (0.96, 0.91, 0.81)
        espresso = (0.14, 0.09, 0.07)

        crown_t = smoothstep(-0.02, 0.16, co.z + fur_n)
        col = mix3(gold_orange, mix3(russet_mid, russet_dark, crown_t), smoothstep(-0.08, 0.08, co.z + fur_n))

        # Feathered snowy cream lower cheeks, muzzle sides, chin & throat ruff
        cream_mask = (
            smoothstep(-0.015, -0.095, co.z + fur_n * 0.85) * smoothstep(0.08, -0.06, co.y)
            + smoothstep(0.16, 0.25, abs(co.x) + fur_n * 0.5) * smoothstep(0.02, -0.06, co.z)
        )
        col = mix3(col, cream, clamp01(cream_mask))

        # Subtle dark espresso eye-mask / tear lines shading for expressive eyes
        eye_mask = math.exp(-((abs(co.x) - 0.086) / 0.056) ** 2 - ((co.z - 0.052) / 0.042) ** 2) * smoothstep(-0.09, -0.17, co.y)
        col = mix3(col, espresso, clamp01(eye_mask * 0.48))

        # Dark charcoal-brown ear backs & upper ear tips + warm cream inner ear hollows!
        in_ear = smoothstep(0.12, 0.17, co.z) * smoothstep(0.07, 0.11, abs(co.x))
        ear_tip = smoothstep(0.28, 0.36, co.z + fur_n * 0.4) * in_ear
        ear_back = smoothstep(-0.05, 0.25, n.y) * in_ear
        ear_inner = smoothstep(0.05, -0.45, n.y) * in_ear * (1.0 - smoothstep(0.27, 0.33, co.z))
        col = mix3(col, cream, clamp01(ear_inner * 0.85))
        col = mix3(col, espresso, clamp01(ear_tip + ear_back * 0.65))

        return (col[0] * ao, col[1] * ao, col[2] * ao)

    bake_vertex_ao_and_paint(head, color_fn=fox_color, ao_samples=16, ao_dist=0.30, ao_floor=0.44)

    # Glossy sculpted wet nose + delicate curved whiskers
    nose = add_sphere("Fox_Nose", (0.0, -0.402, -0.038), (0.042, 0.032, 0.028), 14, 10)
    nose.data.materials.append(nose_mat)
    set_smooth(nose)
    for side in (-1, 1):
        add_curved_whiskers(head, "Fox_Whisker", side, (0.042, -0.32, -0.056), 0.028, 0.16, 0.045, whisker_mat, count=4)

    export_glb("head-fox.glb")


def build_doberman_head():
    """Seamless voxel-sculpted Doberman with feathered rust-tan & satin-black coat."""
    reset_scene()
    fur_mat = make_material("Mat_FurPrimary", (1.0, 1.0, 1.0), roughness=0.64)
    nose_mat = make_material("Mat_Nose", (0.05, 0.045, 0.045), roughness=0.14, coat=0.85)

    parts = [
        add_sphere("Dob_Skull", (0.0, 0.01, 0.02), (0.194, 0.228, 0.214), 26, 20),
        add_sphere("Dob_Forehead", (0.0, -0.105, 0.088), (0.132, 0.095, 0.072)),
        add_sphere("Dob_Bridge", (0.0, -0.195, -0.012), (0.088, 0.145, 0.076), rot=(0.12, 0.0, 0.0)),
        add_sphere("Dob_Muzzle", (0.0, -0.305, -0.038), (0.074, 0.118, 0.068)),
        add_sphere("Dob_Jaw", (0.0, -0.235, -0.086), (0.082, 0.142, 0.048)),
        add_sphere("Dob_Neck", (0.0, 0.03, -0.155), (0.148, 0.152, 0.135)),
    ]
    for side in (-1, 1):
        parts.append(add_cone(f"Dob_Ear_{side}", (side * 0.128, 0.025, 0.275), 0.064, 0.013, 0.33, rot=(-0.05, side * 0.10, 0.0), scale=(0.90, 0.52, 1.0)))

    head = voxel_fuse_and_decimate(
        parts,
        "Doberman_Head",
        fur_mat,
        voxel_size=0.0076,
        smooth_iters=4,
        target_faces=5000,
        noise_amp=0.0014,
        noise_scale=32.0,
    )

    def doberman_color(co: Vector, n: Vector, ao: float):
        fur_n = fbm(co * 22.0, octaves=2) * 0.024
        black_base = (0.13, 0.115, 0.14)
        black_sheen = (0.20, 0.18, 0.22)
        rust_tan = (0.68, 0.36, 0.17)
        rust_bright = (0.76, 0.44, 0.22)
        ear_in_col = (0.24, 0.15, 0.12)

        col = mix3(black_base, black_sheen, smoothstep(0.0, 0.65, n.z) * 0.7)

        # Seamless feathered tan muzzle sides, jaw & throat V (zero floating glued spheres!)
        muzzle_tan = (
            smoothstep(-0.10, -0.22, co.y + fur_n) * smoothstep(-0.008, -0.062, co.z + fur_n * 0.6)
            * (1.0 - smoothstep(-0.34, -0.40, co.y) * smoothstep(-0.05, 0.0, co.z))
        )
        # Rust cheek blazes sweeping back smoothly along jaw
        cheek_tan = math.exp(-((abs(co.x) - 0.118) / 0.055) ** 2 - ((co.z + 0.055) / 0.048) ** 2) * smoothstep(-0.04, -0.15, co.y)
        # Iconic Doberman rust eyebrow pips!
        brow_pip = math.exp(-((abs(co.x) - 0.072) / 0.032) ** 2 - ((co.z - 0.115) / 0.022) ** 2) * smoothstep(-0.11, -0.18, co.y)
        # Throat V-patch
        throat_v = math.exp(-(co.x / 0.068) ** 2) * smoothstep(-0.10, -0.18, co.z) * smoothstep(0.02, -0.12, co.y)

        tan_mask = clamp01(max(muzzle_tan, cheek_tan * 0.92, brow_pip * 0.95, throat_v * 0.85))
        tan_shade = mix3(rust_tan, rust_bright, clamp01(brow_pip * 0.6 + smoothstep(-0.10, 0.25, n.y * -1.0) * 0.35))
        col = mix3(col, tan_shade, tan_mask)

        # Soft ear interior shading
        in_ear = smoothstep(0.14, 0.20, co.z) * smoothstep(0.06, 0.10, abs(co.x))
        col = mix3(col, ear_in_col, clamp01(smoothstep(0.05, -0.4, n.y) * in_ear * 0.6))

        return (col[0] * ao, col[1] * ao, col[2] * ao)

    bake_vertex_ao_and_paint(head, color_fn=doberman_color, ao_samples=16, ao_dist=0.30, ao_floor=0.44)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.402, -0.028))
    nose = bpy.context.active_object
    nose.name = "Doberman_Nose"
    nose.scale = (0.072, 0.054, 0.050)
    bpy.ops.object.transform_apply(scale=True)
    bev = nose.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.02
    bev.segments = 3
    nose.data.materials.append(nose_mat)
    set_smooth(nose)

    export_glb("head-doberman.glb")


def build_panther_head():
    """Seamless voxel-sculpted sleek big-cat Noir Panther with feathered slate muzzle & whiskers."""
    reset_scene()
    fur_mat = make_material("Mat_FurPrimary", (1.0, 1.0, 1.0), roughness=0.68)
    nose_mat = make_material("Mat_Nose", (0.05, 0.05, 0.06), roughness=0.14, coat=0.84)
    whisker_mat = make_material("Mat_Whisker", (0.62, 0.66, 0.76), roughness=0.42)

    parts = [
        # Broad muscular feline cranium & flattened predatory crown
        add_sphere("Panther_Cranium", (0.0, 0.01, 0.008), (0.246, 0.232, 0.175), 26, 20),
        add_sphere("Panther_Brow", (0.0, -0.145, 0.072), (0.148, 0.078, 0.044)),
        # Broad angular cheekbones
        add_sphere("Panther_Cheek_L", (-0.155, -0.045, -0.022), (0.118, 0.128, 0.088)),
        add_sphere("Panther_Cheek_R", (0.155, -0.045, -0.022), (0.118, 0.128, 0.088)),
        # Sleek feline nose bridge & integrated muzzle pads (NO puffy clay spheres!)
        add_sphere("Panther_Bridge", (0.0, -0.178, 0.002), (0.068, 0.128, 0.054), rot=(0.18, 0.0, 0.0)),
        add_sphere("Panther_Pad_L", (-0.054, -0.232, -0.058), (0.064, 0.068, 0.048)),
        add_sphere("Panther_Pad_R", (0.054, -0.232, -0.058), (0.064, 0.068, 0.048)),
        add_sphere("Panther_Chin", (0.0, -0.218, -0.118), (0.072, 0.078, 0.044)),
        add_sphere("Panther_Neck", (0.0, 0.025, -0.145), (0.158, 0.152, 0.122)),
    ]
    for side in (-1, 1):
        parts.append(add_cone(f"Panther_Ear_{side}", (side * 0.182, 0.04, 0.168), 0.072, 0.028, 0.145, rot=(-0.22, side * 0.62, side * -0.18), scale=(0.94, 0.44, 1.0)))

    head = voxel_fuse_and_decimate(
        parts,
        "Panther_Head",
        fur_mat,
        voxel_size=0.0076,
        smooth_iters=4,
        target_faces=5000,
        noise_amp=0.0018,
        noise_scale=30.0,
    )

    def panther_color(co: Vector, n: Vector, ao: float):
        fur_n = fbm(co * 24.0, octaves=2) * 0.032
        obsidian = (0.14, 0.16, 0.22)
        indigo_sheen = (0.25, 0.29, 0.38)
        slate_muzzle = (0.34, 0.38, 0.48)

        col = mix3(obsidian, indigo_sheen, clamp01(smoothstep(0.0, 0.72, n.z) * 0.65 + smoothstep(-0.08, 0.22, co.z + fur_n) * 0.25))

        # Feathered slate-charcoal highlight across muzzle pads, chin & lower orbital rim
        pad_mask = math.exp(-((abs(co.x) - 0.055) / 0.078) ** 2 - ((co.z + 0.068) / 0.056) ** 2) * smoothstep(-0.14, -0.25, co.y)
        chin_mask = math.exp(-(co.x / 0.068) ** 2 - ((co.z + 0.122) / 0.045) ** 2) * smoothstep(-0.14, -0.24, co.y)
        col = mix3(col, slate_muzzle, clamp01(max(pad_mask * 0.85, chin_mask * 0.78)))

        # Crisp dark eye-socket & brow rim shadow contrast
        eye_d = math.exp(-((abs(co.x) - 0.086) / 0.048) ** 2 - ((co.z - 0.048) / 0.036) ** 2) * smoothstep(-0.10, -0.18, co.y)
        col = mix3(col, (0.06, 0.07, 0.10), clamp01(eye_d * 0.55))

        return (col[0] * ao, col[1] * ao, col[2] * ao)

    bake_vertex_ao_and_paint(head, color_fn=panther_color, ao_samples=16, ao_dist=0.30, ao_floor=0.40)

    nose = add_cone("Panther_Nose", (0.0, -0.285, -0.026), 0.042, 0.014, 0.038, rot=(math.pi / 2 + 0.18, 0.0, math.pi), verts=6)
    nose.data.materials.append(nose_mat)
    set_smooth(nose)
    for side in (-1, 1):
        add_curved_whiskers(head, "Panther_Whisker", side, (0.055, -0.258, -0.054), 0.030, 0.17, 0.042, whisker_mat, count=4)

    export_glb("head-panther.glb")


if __name__ == "__main__":
    build_human_head()
    build_hair_styles()
    build_fox_head()
    build_doberman_head()
    build_panther_head()
