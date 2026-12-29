"""Generate forward-facing, sculpted First-Person Left & Right Hands + Sleeves (fp-hands.glb).

v7 CRITICAL ORIENTATION FIX:
Blender axes: Z-up, +Y = Three.js -Z (AWAY from player, forward INTO the table!),
              -Y = Three.js +Z (BACK toward the player's camera/body).
- Sleeves enter from lower-outer rear (`y = -0.36` = behind camera bottom edge)
- Wrists sit around `y = -0.02..+0.02`
- Palms & sculpted fingers extend FORWARD into Blender `+Y` (`+0.12..+0.19` = onto the table!)
- `FP_*_LeftHold`: forearm rises from lower-left; 4 fingers wrap FAR (`+Y`) back of cards;
  thumb pins NEAR-LEFT lower bezel edge (ZERO center-card claw piercing!).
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

from sculpt_utils import bake_vertex_ao_and_paint, voxel_fuse_and_decimate

OUT_DIR = os.path.abspath(
    os.path.join(SCRIPT_DIR, "..", "..", "apps", "web", "public", "models", "lounge")
)
os.makedirs(OUT_DIR, exist_ok=True)
OUT_PATH = os.path.join(OUT_DIR, "fp-hands.glb")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, roughness=0.78, metallic=0.03, coat=0.0):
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


def add_lofted_tube(name, stations, mat, segs=8, subsurf=1, close_ends=True):
    bm = bmesh.new()
    rings = []
    for idx, (pt, rx, ry) in enumerate(stations):
        p = Vector(pt)
        if idx == 0:
            tangent = (Vector(stations[1][0]) - p).normalized()
        elif idx == len(stations) - 1:
            tangent = (p - Vector(stations[idx - 1][0])).normalized()
        else:
            tangent = (Vector(stations[idx + 1][0]) - Vector(stations[idx - 1][0])).normalized()

        up = Vector((0, 0, 1))
        if abs(tangent.dot(up)) > 0.92:
            up = Vector((1, 0, 0))
        side = tangent.cross(up).normalized()
        ortho_up = side.cross(tangent).normalized()

        row = []
        for s in range(segs):
            ang = (s / segs) * math.pi * 2.0
            vpos = p + side * (math.cos(ang) * rx) + ortho_up * (math.sin(ang) * ry)
            row.append(bm.verts.new(vpos))
        rings.append(row)

    for ir in range(len(rings) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[ir][s], rings[ir][ns], rings[ir + 1][ns], rings[ir + 1][s]))

    if close_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if subsurf > 0:
        sub = obj.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = subsurf
        sub.render_levels = subsurf
    set_smooth(obj)
    return obj


def add_claw_tip(parent, name, p_base, p_tip, radius, mat):
    bm = bmesh.new()
    segs = 6
    b = Vector(p_base)
    t_raw = Vector(p_tip)
    # Shorten & softly blunt tips so animal claws read velvety/upscale rather than needle cones
    t = b.lerp(t_raw, 0.72)
    axis = (t - b).normalized()
    up = Vector((0, 0, 1))
    if abs(axis.dot(up)) > 0.92:
        up = Vector((1, 0, 0))
    side = axis.cross(up).normalized()
    ortho = side.cross(axis).normalized()
    ring_base = [
        bm.verts.new(b + side * (math.cos(i / segs * math.pi * 2) * radius) + ortho * (math.sin(i / segs * math.pi * 2) * radius * 0.74))
        for i in range(segs)
    ]
    ring_tip = [
        bm.verts.new(t + side * (math.cos(i / segs * math.pi * 2) * radius * 0.36) + ortho * (math.sin(i / segs * math.pi * 2) * radius * 0.28))
        for i in range(segs)
    ]
    tip_v = bm.verts.new(t + axis * (radius * 0.22))
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((ring_base[i], ring_base[ni], ring_tip[ni], ring_tip[i]))
        bm.faces.new((ring_tip[i], ring_tip[ni], tip_v))
    bm.faces.new(list(reversed(ring_base)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = parent
    set_smooth(obj)
    return obj


def build_joined_sleeve_cuff_wrist(root, prefix, sign, mats):
    """Collinear C1-smooth forearm/cuff/wrist telescoping deeply so ZERO gap or ring appears."""
    sleeve = add_lofted_tube(
        f"{prefix}_Sleeve",
        [
            ((sign * 0.140, -0.44, -0.190), 0.072, 0.062),
            ((sign * 0.070, -0.26, -0.105), 0.058, 0.050),
            ((sign * 0.022, -0.135, -0.044), 0.048, 0.041),
            ((sign * 0.008, -0.095, -0.026), 0.046, 0.039),
        ],
        mats["sleeve"],
        segs=12,
        subsurf=1,
    )
    sleeve.parent = root

    cuff = add_lofted_tube(
        f"{prefix}_Cuff",
        [
            ((sign * 0.018, -0.128, -0.041), 0.045, 0.038),
            ((sign * 0.006, -0.095, -0.026), 0.043, 0.036),
            ((sign * 0.001, -0.072, -0.016), 0.041, 0.034),
        ],
        mats["cuff"],
        segs=12,
        subsurf=1,
    )
    cuff.parent = root

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=8,
        radius=0.0075,
        depth=0.009,
        location=(sign * 0.044, -0.090, -0.022),
        rotation=(0.0, math.pi / 2, -0.18 * sign),
    )
    clink = bpy.context.active_object
    clink.name = f"{prefix}_Cufflink"
    clink.data.materials.append(mats["brass"])
    clink.parent = root
    set_smooth(clink)

    wrist = add_lofted_tube(
        f"{prefix}_Wrist",
        [
            ((sign * 0.028, -0.155, -0.052), 0.041, 0.034),
            ((sign * 0.008, -0.100, -0.028), 0.039, 0.032),
            ((0.0, -0.045, -0.008), 0.038, 0.028),
            ((0.0, 0.015, 0.004), 0.044, 0.024),
        ],
        mats["skin"],
        segs=12,
        subsurf=0,
    )
    return wrist


def build_palm_down_hand(name, is_left, animal, mats):
    """Forward-facing palm-down resting hand fused into ONE seamless organic HandMesh."""
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)

    sign = -1.0 if is_left else 1.0
    skin_parts = [build_joined_sleeve_cuff_wrist(root, name, sign, mats)]

    palm = add_lofted_tube(
        f"{name}_Palm",
        [
            ((0.0, -0.020, 0.0), 0.040, 0.022),
            ((0.0, 0.032, 0.008), 0.048, 0.022),
            ((0.0, 0.078, 0.004), 0.045, 0.017),
        ],
        mats["skin"],
        segs=10,
        subsurf=0,
    )
    skin_parts.append(palm)

    inward = -sign  # +1 for left hand thumb (points right toward center), -1 for right hand
    thumb = add_lofted_tube(
        f"{name}_Thumb",
        [
            ((inward * 0.032, 0.006, 0.002), 0.016, 0.014),
            ((inward * 0.064, 0.048, 0.006), 0.013, 0.0115),
            ((inward * 0.084, 0.090, -0.008), 0.0095, 0.0085),
        ],
        mats["skin"],
        segs=8,
        subsurf=0,
    )
    skin_parts.append(thumb)
    if animal:
        add_claw_tip(root, f"{name}_ThumbClaw", (inward * 0.084, 0.090, -0.008), (inward * 0.096, 0.114, -0.020), 0.007, mats["claw"])

    fingers = [
        ("Index", inward * 0.030, 0.068, 0.122, 0.162, -0.018, 0.0114),
        ("Middle", inward * 0.008, 0.072, 0.132, 0.174, -0.020, 0.0120),
        ("Ring", -inward * 0.014, 0.070, 0.126, 0.164, -0.020, 0.0110),
        ("Pinky", -inward * 0.034, 0.062, 0.108, 0.138, -0.022, 0.0096),
    ]
    # Subtle dorsal knuckle bumps along the metacarpal ridge for crisp dark-avatar anatomy
    for fname, fx, y0, y1, y2, z_tip, r in fingers:
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8,
            ring_count=6,
            radius=r * 1.12,
            location=(fx * 1.01, 0.068, 0.014),
        )
        knuckle = bpy.context.active_object
        knuckle.name = f"{name}_{fname}Knuckle"
        knuckle.scale = (0.95, 1.05, 0.72)
        knuckle.data.materials.append(mats["skin"])
        skin_parts.append(knuckle)
        fmesh = add_lofted_tube(
            f"{name}_{fname}",
            [
                ((fx, y0, 0.006), r, r * 0.88),
                ((fx * 1.05, y1, 0.002), r * 0.84, r * 0.78),
                ((fx * 1.08, y2, z_tip), r * 0.66, r * 0.62),
            ],
            mats["skin"],
            segs=7,
            subsurf=0,
        )
        skin_parts.append(fmesh)
        if animal:
            add_claw_tip(root, f"{name}_{fname}Claw", (fx * 1.08, y2, z_tip), (fx * 1.09, y2 + 0.024, z_tip - 0.016), r * 0.50, mats["claw"])

    fused_hand = voxel_fuse_and_decimate(
        skin_parts,
        f"{name}_HandMesh",
        mats["skin"],
        voxel_size=0.0040,
        smooth_iters=8,
        target_faces=900,
        post_decimate_smooth_iters=3,
    )
    fused_hand.parent = root
    return root


def build_hold_sleeve_cuff_wrist(root, prefix, sign, mats):
    """Collinear C1-smooth forearm/cuff/wrist telescoping deeply into the vertical hold palm."""
    sleeve = add_lofted_tube(
        f"{prefix}_Sleeve",
        [
            ((sign * 0.175, -0.44, -0.175), 0.072, 0.064),
            ((sign * 0.095, -0.26, -0.098), 0.058, 0.052),
            ((sign * 0.034, -0.135, -0.042), 0.046, 0.045),
            ((sign * 0.018, -0.096, -0.026), 0.043, 0.043),
        ],
        mats["sleeve"],
        segs=12,
        subsurf=1,
    )
    sleeve.parent = root

    cuff = add_lofted_tube(
        f"{prefix}_Cuff",
        [
            ((sign * 0.030, -0.128, -0.039), 0.043, 0.043),
            ((sign * 0.016, -0.095, -0.026), 0.040, 0.042),
            ((sign * 0.008, -0.070, -0.016), 0.038, 0.041),
        ],
        mats["cuff"],
        segs=12,
        subsurf=1,
    )
    cuff.parent = root

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=8,
        radius=0.0072,
        depth=0.009,
        location=(sign * 0.048, -0.090, -0.022),
        rotation=(0.0, math.pi / 2, -0.22 * sign),
    )
    clink = bpy.context.active_object
    clink.name = f"{prefix}_Cufflink"
    clink.data.materials.append(mats["brass"])
    clink.parent = root
    set_smooth(clink)

    wrist = add_lofted_tube(
        f"{prefix}_Wrist",
        [
            ((sign * 0.038, -0.152, -0.048), 0.038, 0.040),
            ((sign * 0.018, -0.100, -0.028), 0.036, 0.040),
            ((sign * 0.006, -0.052, -0.012), 0.033, 0.040),
            ((0.0, -0.016, 0.0), 0.030, 0.042),
        ],
        mats["skin"],
        segs=12,
        subsurf=0,
    )
    return wrist


def build_hold_hand(name, is_left, animal, mats):
    """Forward-facing left or right hand fused into ONE seamless organic HandMesh."""
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)

    sign = -1.0 if is_left else 1.0
    inward = -sign
    skin_parts = [build_hold_sleeve_cuff_wrist(root, name, sign, mats)]

    palm = add_lofted_tube(
        f"{name}_Palm",
        [
            ((0.0, -0.016, 0.0), 0.029, 0.042),
            ((inward * 0.010, 0.032, 0.016), 0.024, 0.046),
            ((inward * 0.019, 0.070, 0.028), 0.020, 0.042),
        ],
        mats["skin"],
        segs=10,
        subsurf=0,
    )
    skin_parts.append(palm)

    thumb = add_lofted_tube(
        f"{name}_Thumb",
        [
            ((inward * 0.016, 0.004, 0.014), 0.015, 0.013),
            ((inward * 0.022, 0.026, 0.028), 0.012, 0.0105),
            ((inward * 0.029, 0.044, 0.042), 0.0095, 0.0085),
        ],
        mats["skin"],
        segs=8,
        subsurf=0,
    )
    skin_parts.append(thumb)
    if animal:
        add_claw_tip(root, f"{name}_ThumbClaw", (inward * 0.029, 0.044, 0.042), (inward * 0.037, 0.054, 0.049), 0.0064, mats["claw"])

    fingers = [
        ("Index", 0.052, 0.072, 0.046, 0.086, 0.0110),
        ("Middle", 0.034, 0.080, 0.040, 0.084, 0.0114),
        ("Ring", 0.014, 0.078, 0.034, 0.075, 0.0106),
        ("Pinky", -0.004, 0.070, 0.026, 0.062, 0.0092),
    ]
    for fname, z_off, y_mid, z_mid, z_tip, r in fingers:
        fmesh = add_lofted_tube(
            f"{name}_{fname}",
            [
                ((inward * 0.018, 0.062, z_off * 0.42), r * 1.05, r * 0.92),
                ((inward * 0.026, y_mid + 0.028, z_mid * 0.72), r * 0.84, r * 0.78),
                ((inward * 0.040, y_mid + 0.036, z_tip), r * 0.66, r * 0.62),
            ],
            mats["skin"],
            segs=7,
            subsurf=0,
        )
        skin_parts.append(fmesh)
        if animal:
            add_claw_tip(root, f"{name}_{fname}Claw", (inward * 0.040, y_mid + 0.036, z_tip), (inward * 0.050, y_mid + 0.032, z_tip + 0.015), r * 0.48, mats["claw"])

    fused_hand = voxel_fuse_and_decimate(
        skin_parts,
        f"{name}_HandMesh",
        mats["skin"],
        voxel_size=0.0040,
        smooth_iters=8,
        target_faces=900,
        post_decimate_smooth_iters=3,
    )
    fused_hand.parent = root

    if is_left:
        anchor = bpy.data.objects.new(f"{name}_CardAnchor", None)
        anchor.location = (0.056, 0.066, 0.090)
        anchor.parent = root
        bpy.context.collection.objects.link(anchor)

    return root


def build_all():
    reset_scene()
    mats = {
        "skin": make_material("Mat_FPSkin", (0.84, 0.68, 0.54), roughness=0.78),
        "claw": make_material("Mat_FPClaw", (0.10, 0.09, 0.11), roughness=0.36, coat=0.28),
        "sleeve": make_material("Mat_FPSleeve", (0.14, 0.16, 0.22), roughness=0.78),
        "cuff": make_material("Mat_FPCuff", (0.88, 0.84, 0.78), roughness=0.72),
        "brass": make_material("Mat_FPBrass", (0.86, 0.66, 0.30), roughness=0.22, metallic=0.92),
    }

    build_hold_hand("FP_Human_LeftHold", is_left=True, animal=False, mats=mats)
    build_hold_hand("FP_Human_RightHold", is_left=False, animal=False, mats=mats)
    build_palm_down_hand("FP_Human_LeftRest", is_left=True, animal=False, mats=mats)
    build_palm_down_hand("FP_Human_Right", is_left=False, animal=False, mats=mats)

    build_hold_hand("FP_Animal_LeftHold", is_left=True, animal=True, mats=mats)
    build_hold_hand("FP_Animal_RightHold", is_left=False, animal=True, mats=mats)
    build_palm_down_hand("FP_Animal_LeftRest", is_left=True, animal=True, mats=mats)
    build_palm_down_hand("FP_Animal_Right", is_left=False, animal=True, mats=mats)

    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o.type == "MESH" and not o.name.endswith(("Claw", "Cufflink")):
            bake_vertex_ao_and_paint(o, color_fn=None, ao_samples=12, ao_dist=0.14, ao_floor=0.42)

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[build_fp_hands] exported {OUT_PATH} ({os.path.getsize(OUT_PATH)} bytes)")


if __name__ == "__main__":
    build_all()
