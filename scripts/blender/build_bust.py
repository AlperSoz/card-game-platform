"""Generate sculpted tailored Art-Deco seated bust & arms (character-bust.glb).

Fixes all v2 defects:
- Seamless contoured shoulders/chest/clavicles (no detached balloon spheres).
- Shirt V-front recessed cleanly BEHIND sculpted peaked lapels (zero white 'M' Z-clipping!).
- Clean named objects/materials for all 6 outfits, turtleneck, tie, bow tie, pocket square & arm pivots.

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

from sculpt_utils import bake_vertex_ao_and_paint

OUT_DIR = os.path.abspath(
    os.path.join(SCRIPT_DIR, "..", "..", "apps", "web", "public", "models", "lounge")
)
os.makedirs(OUT_DIR, exist_ok=True)
OUT_PATH = os.path.join(OUT_DIR, "character-bust.glb")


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


def create_tailored_torso(mat_jacket):
    """Organic V-tapered seated torso with natural sloped shoulders (no ball joints)."""
    bm = bmesh.new()
    segs = 32
    # (z, width_x, depth_y, y_offset)
    rings_spec = [
        (-0.16, 0.295, 0.195, 0.02),
        (-0.08, 0.315, 0.205, 0.015),
        (0.04, 0.335, 0.215, 0.01),
        (0.18, 0.365, 0.225, 0.00),
        (0.32, 0.395, 0.215, 0.00),
        (0.41, 0.385, 0.19, 0.01),
        (0.47, 0.28, 0.155, 0.01),
        (0.51, 0.16, 0.125, 0.01),
    ]
    rings = []
    for z, rx, ry, yoff in rings_spec:
        row = []
        for i in range(segs):
            ang = (i / segs) * math.pi * 2.0
            ca = math.cos(ang)
            sa = math.sin(ang)
            # Flatten front chest slightly and give subtle pectoral contour
            front_flatten = 0.92 if sa < 0 else 1.0
            x = ca * rx
            y = sa * ry * front_flatten + yoff
            # Slight center lapel groove at front chest so shirt sits naturally inside
            if sa < -0.55 and 0.10 < z < 0.49 and abs(x) < 0.11:
                y += 0.032 * (1.0 - abs(x) / 0.11)
            row.append(bm.verts.new((x, y, z)))
        rings.append(row)

    for ir in range(len(rings) - 1):
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((rings[ir][i], rings[ir][ni], rings[ir + 1][ni], rings[ir + 1][i]))

    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Torso_Jacket")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Torso_Jacket", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_jacket)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    set_smooth(obj)
    return obj


def create_recessed_shirt_front(mat_shirt):
    """Recessed V-shaped shirt panel strictly BEHIND the peaked lapels (-Y front)."""
    bm = bmesh.new()
    # Flat wedge following torso front contour, recessed at y = -0.192 (behind lapels at -0.215!)
    pts = [
        (-0.085, -0.186, 0.49),
        (0.085, -0.186, 0.49),
        (0.055, -0.196, 0.16),
        (0.0, -0.200, 0.10),
        (-0.055, -0.196, 0.16),
    ]
    verts_front = [bm.verts.new(p) for p in pts]
    verts_back = [bm.verts.new((p[0], p[1] + 0.035, p[2])) for p in pts]
    bm.faces.new(verts_front)
    bm.faces.new(list(reversed(verts_back)))
    n = len(pts)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((verts_front[ni], verts_front[i], verts_back[i], verts_back[ni]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Shirt_Front")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Shirt_Front", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_shirt)
    set_smooth(obj)
    return obj


def create_peaked_lapels(mat_lapel, mat_trim):
    """Clean proud sculpted peaked lapels framing the recessed shirt V."""
    objs = []
    for side in (-1, 1):
        bm = bmesh.new()
        # Outer curve runs proud at y = -0.220..-0.236, completely covering shirt edges!
        pts_front = [
            (side * 0.012, -0.228, 0.13),
            (side * 0.088, -0.214, 0.49),
            (side * 0.168, -0.198, 0.47),
            (side * 0.195, -0.206, 0.36),
            (side * 0.145, -0.220, 0.28),
            (side * 0.058, -0.232, 0.13),
        ]
        if side < 0:
            pts_front = list(reversed(pts_front))
        verts_f = [bm.verts.new(p) for p in pts_front]
        verts_b = [bm.verts.new((p[0], p[1] + 0.042, p[2])) for p in pts_front]
        bm.faces.new(verts_f)
        bm.faces.new(list(reversed(verts_b)))
        n = len(pts_front)
        for i in range(n):
            ni = (i + 1) % n
            bm.faces.new((verts_f[ni], verts_f[i], verts_b[i], verts_b[ni]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"Lapel_{'L' if side < 0 else 'R'}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"Lapel_{'L' if side < 0 else 'R'}", mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(mat_lapel)
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.008
        bev.segments = 2
        set_smooth(obj)
        objs.append(obj)

        # Flush thin beveled gold inner-lapel piping strip (ZERO protruding chopstick rods!)
        bm_t = bmesh.new()
        t_pts = [
            (side * 0.020, -0.224, 0.15),
            (side * 0.088, -0.212, 0.455),
        ]
        if side < 0:
            t_pts = list(reversed(t_pts))
        w = 0.0055
        d = 0.008
        vf = [
            bm_t.verts.new((t_pts[0][0] - w, t_pts[0][1] - d, t_pts[0][2])),
            bm_t.verts.new((t_pts[0][0] + w, t_pts[0][1] - d, t_pts[0][2])),
            bm_t.verts.new((t_pts[1][0] + w, t_pts[1][1] - d, t_pts[1][2])),
            bm_t.verts.new((t_pts[1][0] - w, t_pts[1][1] - d, t_pts[1][2])),
        ]
        vb = [
            bm_t.verts.new((t_pts[0][0] - w, t_pts[0][1] + d, t_pts[0][2])),
            bm_t.verts.new((t_pts[0][0] + w, t_pts[0][1] + d, t_pts[0][2])),
            bm_t.verts.new((t_pts[1][0] + w, t_pts[1][1] + d, t_pts[1][2])),
            bm_t.verts.new((t_pts[1][0] - w, t_pts[1][1] + d, t_pts[1][2])),
        ]
        bm_t.faces.new(vf)
        bm_t.faces.new(list(reversed(vb)))
        for i in range(4):
            ni = (i + 1) % 4
            bm_t.faces.new((vf[ni], vf[i], vb[i], vb[ni]))
        bmesh.ops.recalc_face_normals(bm_t, faces=bm_t.faces)
        tm = bpy.data.meshes.new(f"Lapel_Trim_{'L' if side < 0 else 'R'}")
        bm_t.to_mesh(tm)
        bm_t.free()
        pipe = bpy.data.objects.new(f"Lapel_Trim_{'L' if side < 0 else 'R'}", tm)
        bpy.context.collection.objects.link(pipe)
        pipe.data.materials.append(mat_trim)
        set_smooth(pipe)
        objs.append(pipe)
    return objs


def create_sleeve_arm(name_prefix, side, mat_jacket, mat_shirt, mat_limb, mat_trim, force_rest=False):
    """Proportional larger seated arm (~1.4×) resting CLEANLY ON TOP of the 0.11 leather rail."""
    pivot = bpy.data.objects.new(f"Arm_{name_prefix}", None)
    pivot.location = (side * 0.295, 0.03, 0.355)
    bpy.context.collection.objects.link(pivot)

    # Lofted continuous sleeve tube — top tucked deep inside torso (no shoulder seam streaks!),
    # elbow & forearm lifted cleanly ABOVE the 0.128 leather bolster (zero arm clipping!)
    bm = bmesh.new()
    segs = 18
    spine = [
        (side * -0.052, 0.02, 0.010, 0.114),
        (side * 0.042, -0.02, -0.042, 0.110),
        (side * 0.072, -0.09, -0.118, 0.100),
        (side * 0.066, -0.19, -0.170, 0.090),  # elbow cleanly above rail
        (side * 0.022, -0.32, -0.144, 0.080),  # forearm clears bolster
        (side * -0.048, -0.425, -0.124, 0.070),  # wrist rests flush ON TOP of leather rail
    ]
    rings = []
    for x, y, z, r in spine:
        row = []
        for i in range(segs):
            ang = (i / segs) * math.pi * 2.0
            vx = x + math.cos(ang) * r
            vy = y + math.sin(ang) * r * 0.90
            vz = z + math.sin(ang) * r * 0.48
            row.append(bm.verts.new((vx, vy, vz)))
        rings.append(row)

    for ir in range(len(rings) - 1):
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((rings[ir][i], rings[ir][ni], rings[ir + 1][ni], rings[ir + 1][i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(f"Sleeve_{name_prefix}")
    bm.to_mesh(mesh)
    bm.free()
    sleeve = bpy.data.objects.new(f"Sleeve_{name_prefix}", mesh)
    sleeve.parent = pivot
    bpy.context.collection.objects.link(sleeve)
    sleeve.data.materials.append(mat_jacket)
    sub = sleeve.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    set_smooth(sleeve)

    # Flush refined shirt cuff seated snugly right at end of sleeve (zero detached floating wrist!)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16,
        radius=0.064,
        depth=0.032,
        location=(side * -0.056, -0.434, -0.123),
        rotation=(math.radians(82), 0.0, side * -0.38),
    )
    cuff = bpy.context.active_object
    cuff.name = f"Cuff_{name_prefix}"
    cuff.parent = pivot
    cuff.data.materials.append(mat_shirt)
    set_smooth(cuff)

    # Brass cufflink
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=10,
        ring_count=8,
        radius=0.013,
        location=(side * -0.098, -0.432, -0.105),
    )
    clink = bpy.context.active_object
    clink.name = f"Cufflink_{name_prefix}"
    clink.parent = pivot
    clink.data.materials.append(mat_trim)
    set_smooth(clink)

    # Larger proportional articulated hand (~1.4×) resting ON TOP of rail; Left hand grips cards!
    is_left = side < 0 and not force_rest
    hand_root = bpy.data.objects.new(f"Hand_{name_prefix}", None)
    hand_root.location = (
        (0.088, -0.478, -0.120) if is_left else (side * -0.088, -0.482, -0.120)
    )
    hand_root.rotation_euler = (
        (0.0, 0.0, 0.14)
        if is_left
        else (math.radians(8), side * 0.16, side * -0.28)
    )
    hand_root.parent = pivot
    bpy.context.collection.objects.link(hand_root)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    palm = bpy.context.active_object
    palm.name = f"Palm_{name_prefix}"
    palm.scale = (0.112, 0.088, 0.036) if is_left else (0.122, 0.104, 0.044)
    bpy.ops.object.transform_apply(scale=True)
    bev = palm.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.016 if is_left else 0.018
    bev.segments = 2
    palm.parent = hand_root
    palm.data.materials.append(mat_limb)
    set_smooth(palm)

    for fi in range(4):
        fx = -0.042 + fi * 0.028
        if is_left:
            # 4 supporting fingers strictly on outer/table side (inner face <= y -0.044)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8,
                radius=0.012,
                depth=0.072,
                location=(fx, -0.056, 0.046 + (fi % 2) * 0.004),
                rotation=(math.radians(10), 0.0, (1.5 - fi) * -0.04),
            )
        else:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8,
                radius=0.0155,
                depth=0.092,
                location=(fx, -0.078, 0.008),
                rotation=(math.radians(74), 0.0, (1.5 - fi) * -0.06),
            )
        fg = bpy.context.active_object
        fg.name = f"Finger_{name_prefix}_{fi}"
        fg.parent = hand_root
        fg.data.materials.append(mat_limb)
        set_smooth(fg)

    if is_left:
        # Thumb strictly on inner/opponent side (outer face >= y -0.004), leaving a clean 40mm card slot!
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8,
            radius=0.014,
            depth=0.064,
            location=(0.036, 0.012, 0.034),
            rotation=(math.radians(-14), 0.0, -0.36),
        )
        # Named anchor right at the bottom center of the 40mm slot between Thumb_Left and Finger_Left_0..3
        card_anchor = bpy.data.objects.new("Opponent_CardAnchor", None)
        card_anchor.location = (0.090, -0.502, -0.096)
        card_anchor.parent = pivot
        bpy.context.collection.objects.link(card_anchor)
    else:
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8,
            radius=0.018,
            depth=0.076,
            location=(side * -0.070, -0.036, 0.016),
            rotation=(math.radians(60), 0.0, side * 0.58),
        )
    th = bpy.context.active_object
    th.name = f"Thumb_{name_prefix}"
    th.parent = hand_root
    th.data.materials.append(mat_limb)
    set_smooth(th)

    return pivot


def create_smooth_neck(mat_limb):
    """Smooth contoured anatomical neck flaring softly into trapezius/collarbone base."""
    bm = bmesh.new()
    segs = 20
    # (z, rx, ry, y_offset)
    rings_spec = [
        (0.46, 0.145, 0.125, 0.006),
        (0.50, 0.122, 0.108, 0.002),
        (0.55, 0.104, 0.098, -0.003),
        (0.61, 0.095, 0.094, -0.008),
        (0.67, 0.092, 0.094, -0.012),
        (0.72, 0.090, 0.094, -0.015),
    ]
    rings = []
    for z, rx, ry, yoff in rings_spec:
        row = []
        for i in range(segs):
            ang = (i / segs) * math.pi * 2.0
            row.append(bm.verts.new((math.cos(ang) * rx, math.sin(ang) * ry + yoff, z)))
        rings.append(row)
    for ir in range(len(rings) - 1):
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((rings[ir][i], rings[ir][ni], rings[ir + 1][ni], rings[ir + 1][i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Neck")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Neck", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_limb)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    set_smooth(obj)
    return obj


def create_seated_lower_body(mat_trousers, mat_shoe):
    """Seated pelvis, tailored trouser legs & Oxford dress shoes resting on floor."""
    lower_root = bpy.data.objects.new("LowerBody", None)
    bpy.context.collection.objects.link(lower_root)

    # Contoured seated pelvis sitting flush on Chair_Seat
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.01, -0.15))
    pelvis = bpy.context.active_object
    pelvis.name = "Pelvis_Trousers"
    pelvis.scale = (0.54, 0.28, 0.16)
    bpy.ops.object.transform_apply(scale=True)
    bev = pelvis.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.055
    bev.segments = 3
    pelvis.parent = lower_root
    pelvis.data.materials.append(mat_trousers)
    set_smooth(pelvis)

    for side in (-1, 1):
        tag = "Left" if side < 0 else "Right"
        # Smooth lofted trouser leg: hip -> thigh across cushion -> knee -> shin -> ankle
        bm = bmesh.new()
        segs = 14
        spine = [
            ((side * 0.145, 0.02, -0.14), 0.112, 0.104),
            ((side * 0.165, -0.13, -0.16), 0.106, 0.098),
            ((side * 0.185, -0.28, -0.18), 0.098, 0.090),
            ((side * 0.205, -0.43, -0.26), 0.084, 0.082),
            ((side * 0.202, -0.43, -0.40), 0.075, 0.075),
            ((side * 0.198, -0.42, -0.54), 0.068, 0.068),
            ((side * 0.190, -0.39, -0.78), 0.054, 0.054),
        ]
        rings = []
        for idx, (pt, rx, ry) in enumerate(spine):
            p = Vector(pt)
            if idx == 0:
                tangent = (Vector(spine[1][0]) - p).normalized()
            elif idx == len(spine) - 1:
                tangent = (p - Vector(spine[idx - 1][0])).normalized()
            else:
                tangent = (Vector(spine[idx + 1][0]) - Vector(spine[idx - 1][0])).normalized()
            up = Vector((0, 0, 1)) if abs(tangent.z) < 0.9 else Vector((0, 1, 0))
            sx = tangent.cross(up).normalized()
            sy = sx.cross(tangent).normalized()
            row = []
            for i in range(segs):
                ang = (i / segs) * math.pi * 2.0
                row.append(bm.verts.new(p + sx * (math.cos(ang) * rx) + sy * (math.sin(ang) * ry)))
            rings.append(row)
        for ir in range(len(rings) - 1):
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((rings[ir][i], rings[ir][ni], rings[ir + 1][ni], rings[ir + 1][i]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        lmesh = bpy.data.meshes.new(f"Leg_{tag}")
        bm.to_mesh(lmesh)
        bm.free()
        leg = bpy.data.objects.new(f"Leg_{tag}", lmesh)
        leg.parent = lower_root
        bpy.context.collection.objects.link(leg)
        leg.data.materials.append(mat_trousers)
        sub = leg.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = 1
        sub.render_levels = 1
        set_smooth(leg)

        # Low-profile beveled Oxford dress shoe resting flat on floor (z = -0.88)
        bm_s = bmesh.new()
        shoe_rings = [
            ((0.0, 0.04, 0.042), 0.048, 0.042),   # heel back
            ((0.0, -0.02, 0.040), 0.052, 0.044),  # arch
            ((0.0, -0.10, 0.030), 0.054, 0.034),  # vamp
            ((0.0, -0.17, 0.022), 0.036, 0.024),  # tapered rounded toe
        ]
        s_segs = 12
        s_rows = []
        for (ox, oy, oz), rx, rz in shoe_rings:
            row = []
            for i in range(s_segs):
                ang = (i / s_segs) * math.pi * 2.0
                vx = ox + math.cos(ang) * rx
                vz = oz + math.sin(ang) * rz
                if vz < 0.0:
                    vz = 0.0
                row.append(bm_s.verts.new((vx, oy, vz)))
            s_rows.append(row)
        for ir in range(len(s_rows) - 1):
            for i in range(s_segs):
                ni = (i + 1) % s_segs
                bm_s.faces.new((s_rows[ir][i], s_rows[ir][ni], s_rows[ir + 1][ni], s_rows[ir + 1][i]))
        bm_s.faces.new(list(reversed(s_rows[0])))
        bm_s.faces.new(s_rows[-1])
        bmesh.ops.recalc_face_normals(bm_s, faces=bm_s.faces)
        smesh = bpy.data.meshes.new(f"Shoe_{tag}")
        bm_s.to_mesh(smesh)
        bm_s.free()
        shoe = bpy.data.objects.new(f"Shoe_{tag}", smesh)
        shoe.location = (side * 0.192, -0.39, -0.88)
        shoe.rotation_euler = (0.0, 0.0, side * -0.16)
        shoe.parent = lower_root
        bpy.context.collection.objects.link(shoe)
        shoe.data.materials.append(mat_shoe)
        set_smooth(shoe)

    return lower_root


def build_bust():
    reset_scene()
    mat_jacket = make_material("Mat_Jacket", (0.12, 0.14, 0.19), roughness=0.72)
    mat_lapel = make_material("Mat_Lapel", (0.07, 0.08, 0.11), roughness=0.55)
    mat_shirt = make_material("Mat_Shirt", (0.93, 0.90, 0.85), roughness=0.82)
    mat_tie = make_material("Mat_Tie", (0.14, 0.12, 0.15), roughness=0.5)
    mat_trim = make_material("Mat_Trim", (0.85, 0.67, 0.34), roughness=0.24, metallic=0.9)
    mat_limb = make_material("Mat_Limb", (0.78, 0.62, 0.49), roughness=0.72)
    mat_trousers = make_material("Mat_Trousers", (0.10, 0.11, 0.14), roughness=0.78)
    mat_shoe = make_material("Mat_Shoe", (0.06, 0.045, 0.04), roughness=0.30, coat=0.45)

    create_tailored_torso(mat_jacket)
    create_recessed_shirt_front(mat_shirt)
    create_peaked_lapels(mat_lapel, mat_trim)

    # Folded crisp shirt collar framing neck
    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(
            size=1.0,
            location=(side * 0.072, -0.105, 0.505),
            rotation=(0.22, side * -0.32, side * 0.58),
        )
        col = bpy.context.active_object
        col.name = f"Collar_{'L' if side < 0 else 'R'}"
        col.scale = (0.09, 0.025, 0.068)
        bpy.ops.object.transform_apply(scale=True)
        bev = col.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.006
        bev.segments = 2
        col.data.materials.append(mat_shirt)
        set_smooth(col)

    # Smooth 7-ring lofted knit turtleneck collar (replaces 3-torus tire stack)
    tn_root = bpy.data.objects.new("Turtleneck", None)
    bpy.context.collection.objects.link(tn_root)
    bm_tn = bmesh.new()
    tn_segs = 28
    tn_rings_count = 7
    tn_rows = []
    for ir in range(tn_rings_count):
        t = ir / (tn_rings_count - 1)
        z = 0.468 + t * (0.605 - 0.468)
        # Gentle inward taper near neck top + flared chest join + subtle knitted rib fold modulation
        chest_flare = 0.016 * (1.0 - t) ** 2
        base_r = 0.132 - 0.008 * t + chest_flare + 0.0045 * math.sin(t * math.pi * 2.0)
        row = []
        for s in range(tn_segs):
            ang = (s / tn_segs) * math.pi * 2.0
            rib = 0.003 * math.sin(ang * 14.0)
            r = base_r + rib
            row.append(
                bm_tn.verts.new(
                    (math.cos(ang) * r, math.sin(ang) * (r * 0.94) - 0.01, z)
                )
            )
        tn_rows.append(row)
    for ir in range(tn_rings_count - 1):
        for s in range(tn_segs):
            ns = (s + 1) % tn_segs
            bm_tn.faces.new(
                (tn_rows[ir][s], tn_rows[ir][ns], tn_rows[ir + 1][ns], tn_rows[ir + 1][s])
            )
    bm_tn.faces.new(list(reversed(tn_rows[0])))
    bm_tn.faces.new(tn_rows[-1])
    bmesh.ops.recalc_face_normals(bm_tn, faces=bm_tn.faces)
    tn_mesh = bpy.data.meshes.new("Turtleneck_Collar")
    bm_tn.to_mesh(tn_mesh)
    bm_tn.free()
    tn_obj = bpy.data.objects.new("Turtleneck_Collar", tn_mesh)
    tn_obj.parent = tn_root
    bpy.context.collection.objects.link(tn_obj)
    tn_obj.data.materials.append(mat_lapel)
    tn_sub = tn_obj.modifiers.new("Subsurf", "SUBSURF")
    tn_sub.levels = 1
    tn_sub.render_levels = 1
    set_smooth(tn_obj)

    # Necktie (toggled visible by outfit)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.205, 0.30))
    tie = bpy.context.active_object
    tie.name = "Tie"
    tie.scale = (0.044, 0.018, 0.31)
    bpy.ops.object.transform_apply(scale=True)
    bev = tie.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.005
    bev.segments = 2
    tie.data.materials.append(mat_tie)
    set_smooth(tie)

    # BowTie (toggled visible by outfit)
    bow_root = bpy.data.objects.new("BowTie", None)
    bpy.context.collection.objects.link(bow_root)
    for side in (-1, 1):
        bpy.ops.mesh.primitive_cone_add(
            vertices=8,
            radius1=0.044,
            radius2=0.016,
            depth=0.088,
            location=(side * 0.046, -0.215, 0.468),
            rotation=(0.0, side * math.pi / 2, 0.0),
        )
        bw = bpy.context.active_object
        bw.name = f"BowTie_Wing_{'L' if side < 0 else 'R'}"
        bw.parent = bow_root
        bw.data.materials.append(mat_tie)
        set_smooth(bw)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.022, location=(0, -0.222, 0.468))
    bk = bpy.context.active_object
    bk.name = "BowTie_Knot"
    bk.parent = bow_root
    bk.data.materials.append(mat_tie)
    set_smooth(bk)

    # Crisp folded silk pocket square
    bpy.ops.mesh.primitive_cone_add(
        vertices=4,
        radius1=0.044,
        radius2=0.005,
        depth=0.056,
        location=(0.205, -0.214, 0.28),
        rotation=(0.08, 0.16, 0.2),
    )
    ps = bpy.context.active_object
    ps.name = "PocketSquare"
    ps.data.materials.append(mat_trim)
    set_smooth(ps)

    # Brass jacket buttons
    for bz in (0.14, 0.02):
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=14,
            radius=0.015,
            depth=0.012,
            location=(0.02, -0.222, bz),
            rotation=(math.pi / 2, 0.0, 0.0),
        )
        bt = bpy.context.active_object
        bt.name = f"Button_{bz:.2f}"
        bt.data.materials.append(mat_trim)
        set_smooth(bt)

    # Smooth curved anatomical neck flaring into shoulders
    create_smooth_neck(mat_limb)

    # Seated pelvis, tailored trousers legs & Oxford dress shoes
    create_seated_lower_body(mat_trousers, mat_shoe)

    # Seamless tapered arms (plus relaxed palm-down Arm_Left_Rest for zero-card/dealer idle!)
    create_sleeve_arm("Left", -1, mat_jacket, mat_shirt, mat_limb, mat_trim)
    create_sleeve_arm("Left_Rest", -1, mat_jacket, mat_shirt, mat_limb, mat_trim, force_rest=True)
    create_sleeve_arm("Right", 1, mat_jacket, mat_shirt, mat_limb, mat_trim)

    # Bake grayscale garment AO across torso, lapels, shirt, collars, bow tie, sleeves & trousers
    # so EVERY outfit color in Three.js receives crisp tailored fold/crevice depth!
    torso_obj = bpy.data.objects.get("Torso_Jacket")
    ao_targets = [
        o for o in bpy.context.scene.objects
        if o.type == "MESH" and not o.name.startswith(("Button_", "Cufflink_", "PocketSquare", "Shoe_"))
    ]
    bpy.context.view_layer.update()
    for o in ao_targets:
        extra = [torso_obj] if o != torso_obj and torso_obj is not None else None
        bake_vertex_ao_and_paint(
            o,
            color_fn=None,
            ao_samples=12,
            ao_dist=0.22,
            ao_floor=0.52,
            extra_occluders=extra,
        )

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[build_bust] exported {OUT_PATH} ({os.path.getsize(OUT_PATH)} bytes)")


if __name__ == "__main__":
    build_bust()
