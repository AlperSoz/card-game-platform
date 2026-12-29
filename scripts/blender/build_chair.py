"""Generate a watertight, sculpted diamond-tufted Art-Deco wingback club chair (club-chair.glb).

Blender axes: Z-up, -Y forward (maps to Three.js Y-up, +Z forward on glTF export).
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from sculpt_utils import bake_vertex_ao_and_paint

OUT_DIR = os.path.abspath(
    os.path.join(SCRIPT_DIR, "..", "..", "apps", "web", "public", "models", "lounge")
)
os.makedirs(OUT_DIR, exist_ok=True)
OUT_PATH = os.path.join(OUT_DIR, "club-chair.glb")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, roughness=0.5, metallic=0.0, coat=0.0):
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


def create_curved_shell(name, mat, outer_mat):
    """Build a solid thick curved wingback backrest + side wings as ONE closed watertight mesh."""
    bm = bmesh.new()
    segs_u = 28
    segs_v = 12
    z_bot = -0.18
    z_top = 0.88
    inner_r = 0.46
    base_thick = 0.11

    inner_verts = []
    outer_verts = []

    for iv in range(segs_v + 1):
        v = iv / segs_v  # 0 = bottom, 1 = top
        z = z_bot + (z_top - z_bot) * v
        # Gentle ergonomic recline backward (+Y) and subtle barrel curve
        recline_y = 0.18 + 0.14 * (v ** 1.35)
        r_swell = inner_r + 0.045 * math.sin(v * math.pi)
        # Wing sweep narrows slightly at top crown, wraps further forward (-Y) mid-height
        half_arc = math.radians(82 + 12 * math.sin(v * math.pi) - 6 * (v ** 2))
        row_in = []
        row_out = []
        for iu in range(segs_u + 1):
            u = iu / segs_u  # 0 = left wing, 1 = right wing
            t = u * 2.0 - 1.0  # -1..1
            ang = t * half_arc
            # Extra wing wrap forward near left/right sides
            wing_ext = (t ** 4) * 0.22 * (0.4 + 0.6 * math.sin(v * math.pi))
            # Rolled plush crown bulge at top edge
            crown_lift = 0.06 * math.cos(t * math.pi * 0.5) * (v ** 2)
            thick = base_thick + 0.03 * math.sin(v * math.pi)

            # Deeper tufted inner diamond pillow puffing
            tuft = 0.0
            if 0.18 < v < 0.86 and abs(t) < 0.72:
                tuft = 0.024 * abs(math.sin(t * math.pi * 3.0) * math.sin(v * math.pi * 4.0))

            x_in = math.sin(ang) * (r_swell - tuft)
            y_in = recline_y + math.cos(ang) * (r_swell - tuft) - wing_ext
            x_out = math.sin(ang) * (r_swell + thick)
            y_out = recline_y + math.cos(ang) * (r_swell + thick) - wing_ext * 0.75

            row_in.append(bm.verts.new((x_in, y_in, z + crown_lift)))
            row_out.append(bm.verts.new((x_out, y_out, z + crown_lift)))
        inner_verts.append(row_in)
        outer_verts.append(row_out)

    # Inner leather faces (facing toward -Y / center)
    for iv in range(segs_v):
        for iu in range(segs_u):
            f = bm.faces.new((
                inner_verts[iv][iu],
                inner_verts[iv][iu + 1],
                inner_verts[iv + 1][iu + 1],
                inner_verts[iv + 1][iu],
            ))
            f.material_index = 0

    # Outer carved walnut shell faces (facing outward)
    for iv in range(segs_v):
        for iu in range(segs_u):
            f = bm.faces.new((
                outer_verts[iv][iu + 1],
                outer_verts[iv][iu],
                outer_verts[iv + 1][iu],
                outer_verts[iv + 1][iu + 1],
            ))
            f.material_index = 1

    # Cap top edge, bottom edge, left wing edge, right wing edge (watertight!)
    for iu in range(segs_u):
        # Top cap
        f_top = bm.faces.new((
            inner_verts[segs_v][iu],
            inner_verts[segs_v][iu + 1],
            outer_verts[segs_v][iu + 1],
            outer_verts[segs_v][iu],
        ))
        f_top.material_index = 0
        # Bottom cap
        f_bot = bm.faces.new((
            outer_verts[0][iu],
            outer_verts[0][iu + 1],
            inner_verts[0][iu + 1],
            inner_verts[0][iu],
        ))
        f_bot.material_index = 1

    for iv in range(segs_v):
        # Left edge
        f_l = bm.faces.new((
            outer_verts[iv][0],
            inner_verts[iv][0],
            inner_verts[iv + 1][0],
            outer_verts[iv + 1][0],
        ))
        f_l.material_index = 0
        # Right edge
        f_r = bm.faces.new((
            inner_verts[iv][segs_u],
            outer_verts[iv][segs_u],
            outer_verts[iv + 1][segs_u],
            inner_verts[iv + 1][segs_u],
        ))
        f_r.material_index = 0

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.data.materials.append(outer_mat)

    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    set_smooth(obj)
    return obj


def create_rounded_box(name, size, loc, rot, mat, bevel_width=0.04, subsurf=1):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = bevel_width
    bev.segments = 3
    bev.limit_method = "NONE"
    if subsurf > 0:
        sub = obj.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = subsurf
        sub.render_levels = subsurf
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def build_chair():
    reset_scene()
    leather = make_material("Mat_ChairLeather", (0.105, 0.062, 0.048), roughness=0.62, coat=0.06)
    walnut = make_material("Mat_ChairWalnut", (0.16, 0.088, 0.045), roughness=0.36, coat=0.3)
    brass = make_material("Mat_ChairBrass", (0.78, 0.58, 0.28), roughness=0.24, metallic=0.9)
    dark = make_material("Mat_ChairDark", (0.04, 0.025, 0.02), roughness=0.85)

    # Solid curved wingback shell (inner leather + outer walnut)
    create_curved_shell("Chair_Shell", leather, walnut)

    # Plush top leather rolled bolster hugging the crown arc
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.52,
        minor_radius=0.058,
        major_segments=32,
        minor_segments=12,
        location=(0.0, 0.30, 0.89),
    )
    bolster = bpy.context.active_object
    bolster.name = "Chair_Bolster"
    # Trim front half of torus (keep back arc where y > 0.20)
    bm = bmesh.new()
    bm.from_mesh(bolster.data)
    del_verts = [v for v in bm.verts if v.co.y < -0.14]
    bmesh.ops.delete(bm, geom=del_verts, context="VERTS")
    bm.to_mesh(bolster.data)
    bm.free()
    sol = bolster.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.015
    bolster.data.materials.append(leather)
    set_smooth(bolster)

    # Plush seat base & apron
    create_rounded_box("Chair_Seat", (0.94, 0.86, 0.22), (0.0, 0.14, -0.12), (0, 0, 0), leather, 0.06, 1)
    create_rounded_box("Chair_Apron", (0.92, 0.82, 0.12), (0.0, 0.16, -0.26), (0, 0, 0), walnut, 0.02, 0)

    # Rolled armrests widened & slightly lowered for zero shoulder clipping & clean Self-View
    for side in (-1, 1):
        create_rounded_box(
            f"Chair_Arm_{'L' if side < 0 else 'R'}",
            (0.18, 0.62, 0.16),
            (side * 0.53, 0.16, 0.115),
            (0.06, 0.0, side * -0.06),
            leather,
            0.055,
            1,
        )
        create_rounded_box(
            f"Chair_ArmWood_{'L' if side < 0 else 'R'}",
            (0.13, 0.46, 0.045),
            (side * 0.53, 0.08, 0.188),
            (0.04, 0.0, side * -0.05),
            walnut,
            0.014,
            0,
        )

    # 4 turned walnut legs with brushed brass ferrules
    for sx, sy in ((-0.38, -0.18), (0.38, -0.18), (-0.36, 0.46), (0.36, 0.46)):
        bpy.ops.mesh.primitive_cone_add(
            vertices=16,
            radius1=0.026,
            radius2=0.044,
            depth=0.58,
            location=(sx, sy, -0.54),
        )
        leg = bpy.context.active_object
        leg.name = f"Chair_Leg_{sx:.1f}_{sy:.1f}"
        leg.data.materials.append(walnut)
        set_smooth(leg)

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=14,
            radius=0.028,
            depth=0.08,
            location=(sx, sy, -0.79),
        )
        ferrule = bpy.context.active_object
        ferrule.name = f"Chair_Ferrule_{sx:.1f}_{sy:.1f}"
        ferrule.data.materials.append(brass)
        set_smooth(ferrule)

    # Diamond button tufts nestled cleanly inside the backrest curve
    tuft_rows = [
        (0.18, (-0.42, -0.14, 0.14, 0.42)),
        (0.42, (-0.28, 0.0, 0.28)),
        (0.66, (-0.40, -0.13, 0.13, 0.40)),
    ]
    for ri, (z_val, angs) in enumerate(tuft_rows):
        v = (z_val + 0.18) / 1.06
        recline_y = 0.18 + 0.14 * (v ** 1.35)
        r_in = 0.44 + 0.045 * math.sin(v * math.pi)
        for ai, ang in enumerate(angs):
            x = math.sin(ang) * (r_in - 0.01)
            y = recline_y + math.cos(ang) * (r_in - 0.01)
            rot = (math.pi / 2, 0.0, -ang)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.024, depth=0.016, location=(x, y + 0.008, z_val), rotation=rot
            )
            dimple = bpy.context.active_object
            dimple.name = f"Chair_Dimple_{ri}_{ai}"
            dimple.data.materials.append(dark)
            bpy.ops.mesh.primitive_uv_sphere_add(
                segments=10, ring_count=6, radius=0.016, location=(x, y - 0.004, z_val)
            )
            btn = bpy.context.active_object
            btn.name = f"Chair_Stud_{ri}_{ai}"
            btn.scale = (1.0, 0.55, 1.0)
            btn.data.materials.append(brass)
            set_smooth(btn)

    # Bake grayscale button-tuft crevice AO onto leather wingback shell, seat, bolster & arms
    bpy.context.view_layer.update()
    for name in ("Chair_Shell", "Chair_Seat", "Chair_Bolster", "Chair_Arm_L", "Chair_Arm_R"):
        cobj = bpy.data.objects.get(name)
        if cobj is not None:
            bake_vertex_ao_and_paint(cobj, color_fn=None, ao_samples=12, ao_dist=0.32, ao_floor=0.46)

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[build_chair] exported {OUT_PATH} ({os.path.getsize(OUT_PATH)} bytes)")


if __name__ == "__main__":
    build_chair()
