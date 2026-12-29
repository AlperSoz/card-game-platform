"""Generate a real 3D Art-Deco Speakeasy Lounge room (lounge-room.glb).

Replaces the blurry flat .webp dome with genuine architectural depth & parallax:
- Mahogany wainscoted perimeter walls + mouldings
- 3D brushed-brass Art-Deco geometric chevron/sunburst wall screens
- 4 glowing frosted-glass fluted wall sconces
- Full 3D back bar & backlit liquor gallery with amber/emerald/ruby/crystal bottles & glasses
- Coffered dark-wood ceiling beams

Blender axes: Z-up, -Y forward (maps to Three.js Y-up, +Z forward on glTF export).
So back bar sits at Blender +Y (= Three.js -Z behind the table!).
"""
import math
import os
import bpy

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "apps", "web", "public", "models", "lounge")
)
os.makedirs(OUT_DIR, exist_ok=True)
OUT_PATH = os.path.join(OUT_DIR, "lounge-room.glb")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, roughness=0.55, metallic=0.0, coat=0.0, emission=None, emission_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_str
    return mat


def set_smooth(obj):
    if obj.type == "MESH" and obj.data:
        for p in obj.data.polygons:
            p.use_smooth = True


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        b = obj.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = 2
    obj.data.materials.append(mat)
    if bevel > 0:
        set_smooth(obj)
    return obj


def build_sconce(name, loc, rot_z, mat_brass, mat_glow):
    root = bpy.data.objects.new(name, None)
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    bpy.context.collection.objects.link(root)

    plate = add_box(f"{name}_Plate", (0.24, 0.05, 0.56), (0, 0, 0), mat_brass, bevel=0.01)
    plate.parent = root

    for i, xoff in enumerate((-0.06, 0.0, 0.06)):
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=10,
            radius=0.026,
            depth=0.42 if i == 1 else 0.32,
            location=(xoff, -0.055, 0.0),
        )
        tube = bpy.context.active_object
        tube.name = f"{name}_Tube_{i}"
        tube.data.materials.append(mat_glow)
        tube.parent = root
        set_smooth(tube)

    for zoff in (-0.23, 0.23):
        cap = add_box(f"{name}_Cap_{zoff:.2f}", (0.26, 0.09, 0.045), (0, -0.04, zoff), mat_brass, bevel=0.006)
        cap.parent = root


def build_deco_screen(name, loc, rot_z, mat_brass):
    """3D brushed-brass geometric Art-Deco screen panel."""
    root = bpy.data.objects.new(name, None)
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    bpy.context.collection.objects.link(root)

    # Outer frame
    for xoff in (-0.68, 0.68):
        b = add_box(f"{name}_Post_{xoff:.2f}", (0.045, 0.04, 2.2), (xoff, 0, 0), mat_brass)
        b.parent = root
    for zoff in (-1.08, 1.08):
        b = add_box(f"{name}_Rail_{zoff:.2f}", (1.4, 0.04, 0.045), (0, 0, zoff), mat_brass)
        b.parent = root

    # Vertical pinstripes
    for xoff in (-0.34, 0.0, 0.34):
        b = add_box(f"{name}_Vert_{xoff:.2f}", (0.025, 0.03, 2.12), (xoff, 0, 0), mat_brass)
        b.parent = root

    # Art-Deco diagonal chevrons
    for zoff in (-0.42, 0.24, 0.72):
        for side in (-1, 1):
            b = add_box(
                f"{name}_Chev_{zoff:.2f}_{side}",
                (0.76, 0.032, 0.028),
                (side * 0.32, -0.005, zoff),
                mat_brass,
                rot=(0.0, side * 0.42, 0.0),
            )
            b.parent = root


def build_bottle(name, loc, radius, height, mat_body, mat_cap, mat_label):
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=radius, depth=height * 0.64, location=(loc[0], loc[1], loc[2] + height * 0.32))
    body = bpy.context.active_object
    body.name = f"{name}_Body"
    body.data.materials.append(mat_body)
    set_smooth(body)

    # Dark vintage parchment label band around bottle center
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=radius * 1.03, depth=height * 0.24, location=(loc[0], loc[1], loc[2] + height * 0.30))
    label = bpy.context.active_object
    label.name = f"{name}_Label"
    label.data.materials.append(mat_label)
    set_smooth(label)

    bpy.ops.mesh.primitive_cone_add(
        vertices=14,
        radius1=radius,
        radius2=radius * 0.34,
        depth=height * 0.18,
        location=(loc[0], loc[1], loc[2] + height * 0.73),
    )
    sh = bpy.context.active_object
    sh.name = f"{name}_Shoulder"
    sh.data.materials.append(mat_body)
    set_smooth(sh)

    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius * 0.34, depth=height * 0.16, location=(loc[0], loc[1], loc[2] + height * 0.90))
    nk = bpy.context.active_object
    nk.name = f"{name}_Neck"
    nk.data.materials.append(mat_cap)
    set_smooth(nk)

    # Foil rim collar
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius * 0.39, depth=height * 0.045, location=(loc[0], loc[1], loc[2] + height * 0.96))
    cap = bpy.context.active_object
    cap.name = f"{name}_Cap"
    cap.data.materials.append(mat_cap)
    set_smooth(cap)


def build_room():
    reset_scene()
    mat_wood = make_material("Mat_RoomWood", (0.095, 0.056, 0.036), roughness=0.58, coat=0.14)
    mat_wood_dark = make_material("Mat_RoomWoodDark", (0.05, 0.032, 0.022), roughness=0.66)
    mat_brass = make_material("Mat_RoomBrass", (0.80, 0.60, 0.29), roughness=0.26, metallic=0.88)
    mat_marble = make_material("Mat_RoomMarble", (0.06, 0.055, 0.058), roughness=0.22, coat=0.55)
    mat_smoked_mirror = make_material("Mat_SmokedMirror", (0.035, 0.032, 0.038), roughness=0.14, coat=0.85)
    mat_sconce = make_material(
        "Mat_SconceGlow",
        (1.0, 0.88, 0.62),
        roughness=0.2,
        emission=(1.0, 0.76, 0.36),
        emission_str=3.2,
    )
    mat_bar_glow = make_material(
        "Mat_BarBacklight",
        (0.86, 0.54, 0.20),
        roughness=0.40,
        emission=(0.90, 0.56, 0.20),
        emission_str=1.0,
    )
    # Deep smoky speakeasy glass bottles (no neon-pastel candyland look!)
    mat_amber = make_material("Mat_BottleAmber", (0.32, 0.12, 0.025), roughness=0.09, coat=0.94, emission=(0.30, 0.11, 0.02), emission_str=0.14)
    mat_emerald = make_material("Mat_BottleEmerald", (0.035, 0.16, 0.08), roughness=0.09, coat=0.94, emission=(0.03, 0.13, 0.06), emission_str=0.10)
    mat_ruby = make_material("Mat_BottleRuby", (0.24, 0.035, 0.05), roughness=0.09, coat=0.94, emission=(0.22, 0.03, 0.045), emission_str=0.12)
    mat_glass = make_material("Mat_BottleGlass", (0.22, 0.22, 0.25), roughness=0.08, coat=0.95, emission=(0.18, 0.15, 0.11), emission_str=0.08)
    mat_label = make_material("Mat_BottleLabel", (0.48, 0.40, 0.28), roughness=0.78)

    # Back wall (Blender +Y = Three.js -Z directly behind table & dealers)
    add_box("Wall_Back", (13.6, 0.28, 4.6), (0, 5.8, 1.38), mat_wood_dark)
    # Wainscoting lower dado rail & molding across back wall
    add_box("Dado_Back", (13.2, 0.36, 0.12), (0, 5.66, 0.22), mat_wood, bevel=0.015)
    add_box("Baseboard_Back", (13.2, 0.38, 0.24), (0, 5.66, -0.80), mat_wood, bevel=0.01)

    # Side angled Art-Deco walls framing the table
    for side in (-1, 1):
        wx = side * 6.05
        add_box(f"Wall_Side_{side}", (0.28, 10.6, 4.6), (wx, 1.2, 1.38), mat_wood_dark, rot=(0, 0, side * 0.22))
        add_box(f"Dado_Side_{side}", (0.36, 10.4, 0.12), (side * 5.9, 1.2, 0.22), mat_wood, rot=(0, 0, side * 0.22), bevel=0.015)
        # Fluted mahogany pilasters
        for py in (1.2, 3.6, 5.5):
            add_box(f"Pilaster_{side}_{py:.1f}", (0.28, 0.28, 4.4), (side * 5.6, py, 1.38), mat_wood, bevel=0.018)

    # Coffered mahogany ceiling & cross-beams
    add_box("Ceiling_Slab", (14.2, 12.0, 0.22), (0, 1.0, 3.68), mat_wood_dark)
    for by in (-0.8, 1.4, 3.6, 5.4):
        add_box(f"Ceiling_BeamY_{by:.1f}", (13.4, 0.28, 0.24), (0, by, 3.48), mat_wood, bevel=0.015)
    for bx in (-3.6, 0.0, 3.6):
        add_box(f"Ceiling_BeamX_{bx:.1f}", (0.28, 11.4, 0.24), (bx, 1.0, 3.48), mat_wood, bevel=0.015)

    # 3D Geometric Brushed-Brass Art-Deco Wall Screens flanking the back bar
    build_deco_screen("DecoScreen_L", (-3.5, 5.58, 1.45), 0.0, mat_brass)
    build_deco_screen("DecoScreen_R", (3.5, 5.58, 1.45), 0.0, mat_brass)
    build_deco_screen("DecoScreen_SideL", (-5.58, 2.4, 1.45), math.radians(-78), mat_brass)
    build_deco_screen("DecoScreen_SideR", (5.58, 2.4, 1.45), math.radians(78), mat_brass)

    # 4 glowing Art-Deco frosted-glass wall sconces
    build_sconce("Sconce_BackL", (-2.15, 5.56, 1.85), 0.0, mat_brass, mat_sconce)
    build_sconce("Sconce_BackR", (2.15, 5.56, 1.85), 0.0, mat_brass, mat_sconce)
    build_sconce("Sconce_SideL", (-5.28, 3.5, 1.85), math.radians(-78), mat_brass, mat_sconce)
    build_sconce("Sconce_SideR", (5.28, 3.5, 1.85), math.radians(78), mat_brass, mat_sconce)

    # Closed rear wall behind the viewer seat (Blender -Y = Three.js +Z) so Self-View never sees a void!
    add_box("Wall_Front", (13.6, 0.28, 4.6), (0, -4.8, 1.38), mat_wood_dark)
    add_box("Dado_Front", (13.2, 0.36, 0.12), (0, -4.66, 0.22), mat_wood, bevel=0.015)
    add_box("Baseboard_Front", (13.2, 0.38, 0.24), (0, -4.66, -0.80), mat_wood, bevel=0.01)
    # Art-Deco vertical mahogany wainscoting pilasters & recessed panel molding for Self-View richness
    for fx in (-3.9, -1.3, 1.3, 3.9):
        add_box(f"FrontPilaster_{fx:.1f}", (0.22, 0.14, 4.3), (fx, -4.64, 1.38), mat_wood, bevel=0.012)
    for px in (-2.6, 0.0, 2.6):
        add_box(f"FrontPanelTop_{px:.1f}", (2.18, 0.06, 0.055), (px, -4.65, 0.08), mat_wood)
        add_box(f"FrontPanelBot_{px:.1f}", (2.18, 0.06, 0.055), (px, -4.65, -0.58), mat_wood)
        add_box(f"FrontPanelL_{px:.1f}", (0.055, 0.06, 0.66), (px - 1.06, -4.65, -0.25), mat_wood)
        add_box(f"FrontPanelR_{px:.1f}", (0.055, 0.06, 0.66), (px + 1.06, -4.65, -0.25), mat_wood)
        add_box(f"FrontTrimGold_{px:.1f}", (2.06, 0.025, 0.018), (px, -4.62, 0.32), mat_brass)
    build_deco_screen("DecoScreen_FrontL", (-2.6, -4.58, 1.45), math.pi, mat_brass)
    build_deco_screen("DecoScreen_FrontR", (2.6, -4.58, 1.45), math.pi, mat_brass)
    # Recessed dark smoked-mirror backing behind brass screens (feathered glass sheen applied via Three.js texture)
    add_box("FrontMirror_L", (1.46, 0.03, 1.90), (-2.6, -4.62, 1.45), mat_smoked_mirror)
    add_box("FrontMirror_R", (1.46, 0.03, 1.90), (2.6, -4.62, 1.45), mat_smoked_mirror)
    build_sconce("Sconce_FrontL", (-1.45, -4.56, 1.48), math.pi, mat_brass, mat_sconce)
    build_sconce("Sconce_FrontR", (1.45, -4.56, 1.48), math.pi, mat_brass, mat_sconce)

    # Back Bar Counter & Backlit Liquor Display Gallery (centered behind the table)
    add_box("Bar_Counter", (4.0, 0.72, 1.08), (0, 4.95, -0.38), mat_wood, bevel=0.02)
    add_box("Bar_Top", (4.16, 0.84, 0.08), (0, 4.95, 0.18), mat_marble, bevel=0.018)
    add_box("Bar_BackPanel", (3.85, 0.06, 2.2), (0, 5.56, 1.35), mat_bar_glow)
    add_box("Bar_ArchTop", (4.1, 0.34, 0.16), (0, 5.45, 2.48), mat_wood, bevel=0.02)

    # Subtle vertical brushed-brass mullion dividers framing the smoked mirror back bar
    for mx in (-0.98, 0.98):
        add_box(f"Bar_Mullion_{mx:.2f}", (0.032, 0.05, 2.18), (mx, 5.52, 1.35), mat_brass)

    # Brass decorative divider arches on back bar
    for bx in (-1.96, 1.96):
        add_box(f"Bar_Pillar_{bx:.2f}", (0.22, 0.32, 2.55), (bx, 5.42, 1.28), mat_wood, bevel=0.018)
        add_box(f"Bar_PillarBrass_{bx:.2f}", (0.04, 0.34, 2.4), (bx * 0.96, 5.4, 1.28), mat_brass)

    # 3 Illuminated Back Bar Shelves stocked with colorful liquor bottles
    bottle_mats = (mat_amber, mat_emerald, mat_ruby, mat_glass)
    shelf_zs = (0.72, 1.32, 1.90)
    for si, sz in enumerate(shelf_zs):
        add_box(f"Bar_Shelf_{si}", (3.76, 0.32, 0.05), (0, 5.42, sz), mat_wood, bevel=0.008)
        add_box(f"Bar_ShelfTrim_{si}", (3.76, 0.03, 0.025), (0, 5.26, sz), mat_brass)
        count = 11 - si
        for bi in range(count):
            t = bi / max(1, count - 1)
            bx = -1.56 + t * 3.12
            bm = bottle_mats[(bi + si * 2) % len(bottle_mats)]
            rad = 0.048 + ((bi * 7 + si) % 3) * 0.01
            h = 0.34 + ((bi * 5 + si * 3) % 4) * 0.04
            build_bottle(f"Bottle_{si}_{bi}", (bx, 5.42, sz + 0.025), rad, h, bm, mat_brass, mat_label)

    # Pair of low warm brass bar lamps on the back counter edges
    for side in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.06, depth=0.3, location=(side * 1.65, 4.92, 0.37))
        lp = bpy.context.active_object
        lp.name = f"BarLamp_Stem_{side}"
        lp.data.materials.append(mat_brass)
        bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=0.14, radius2=0.08, depth=0.14, location=(side * 1.65, 4.92, 0.56))
        ls = bpy.context.active_object
        ls.name = f"BarLamp_Shade_{side}"
        ls.data.materials.append(mat_sconce)
        set_smooth(ls)

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[build_lounge_room] exported {OUT_PATH} ({os.path.getsize(OUT_PATH)} bytes)")


if __name__ == "__main__":
    build_room()
