"""Shared Blender 5.3 sculpting, voxel-remesh, organic noise & raycast-AO helpers.

Generates seamless organic character silhouettes (zero ball-joint seams) with
baked vertex Ambient Occlusion + feathered fur/skin markings written into glTF `COLOR_0`
(`BYTE_COLOR` on `CORNER` domain, converted sRGB -> linear for accurate Three.js shading).
"""
import math
import bpy
import bmesh
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree


def clamp01(x: float) -> float:
    if x < 0.0:
        return 0.0
    if x > 1.0:
        return 1.0
    return x


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 == edge0:
        return 0.0
    t = clamp01((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def mix3(a, b, t: float):
    tt = clamp01(t)
    return (
        a[0] + (b[0] - a[0]) * tt,
        a[1] + (b[1] - a[1]) * tt,
        a[2] + (b[2] - a[2]) * tt,
    )


def srgb_to_linear(c: float) -> float:
    c = clamp01(c)
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def fbm(vec: Vector, octaves: int = 3) -> float:
    total = 0.0
    amp = 0.55
    freq = 1.0
    norm = 0.0
    for _ in range(octaves):
        total += noise.noise(vec * freq) * amp
        norm += amp
        freq *= 2.07
        amp *= 0.48
    return total / norm if norm > 0.0 else 0.0


def _fibonacci_hemisphere(samples: int):
    dirs = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(samples):
        # Cosine-weighted upper hemisphere in local space (Z-up)
        z = (i + 0.5) / samples
        r = math.sqrt(max(0.0, 1.0 - z * z))
        theta = golden * i
        dirs.append(Vector((math.cos(theta) * r, math.sin(theta) * r, z)))
    return dirs


_HEMI_CACHE = {}


def _get_basis(n: Vector):
    up = Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    tx = up.cross(n).normalized()
    ty = n.cross(tx).normalized()
    return tx, ty, n


def voxel_fuse_and_decimate(
    objects,
    name: str,
    mat,
    voxel_size: float = 0.008,
    smooth_iters: int = 4,
    target_faces: int = 5000,
    noise_amp: float = 0.0,
    noise_scale: float = 24.0,
    noise_mask_fn=None,
    post_decimate_smooth_iters: int = 0,
):
    """Join part meshes, voxel-remesh seamlessly, smooth, add organic micro-relief & decimate."""
    bpy.ops.object.select_all(action="DESELECT")
    valid = [o for o in objects if o is not None and o.type == "MESH"]
    for o in valid:
        o.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    if len(valid) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Clear extra material slots so unified mesh uses one primary slot
    obj.data.materials.clear()
    if mat is not None:
        obj.data.materials.append(mat)

    remesh = obj.modifiers.new("VoxelRemesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = voxel_size
    remesh.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=remesh.name)

    if smooth_iters > 0:
        sm = obj.modifiers.new("Smooth", "SMOOTH")
        sm.factor = 0.55
        sm.iterations = smooth_iters
        bpy.ops.object.modifier_apply(modifier=sm.name)

    if target_faces > 0 and len(obj.data.polygons) > target_faces:
        dec = obj.modifiers.new("Decimate", "DECIMATE")
        dec.ratio = max(0.05, min(1.0, target_faces / len(obj.data.polygons)))
        bpy.ops.object.modifier_apply(modifier=dec.name)

    if post_decimate_smooth_iters > 0:
        sm2 = obj.modifiers.new("PostSmooth", "SMOOTH")
        sm2.factor = 0.45
        sm2.iterations = post_decimate_smooth_iters
        bpy.ops.object.modifier_apply(modifier=sm2.name)

    # Apply subtle organic fur/hair/cloth displacement after decimation so triangles catch light
    if noise_amp > 0.0:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.normal_update()
        for v in bm.verts:
            mask = noise_mask_fn(v.co, v.normal) if noise_mask_fn else 1.0
            if mask > 0.001:
                disp = fbm(v.co * noise_scale, octaves=2) * noise_amp * mask
                v.co += v.normal * disp
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()

    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def bake_vertex_ao_and_paint(
    obj,
    color_fn=None,
    ao_samples: int = 16,
    ao_dist: float = 0.34,
    ao_floor: float = 0.46,
    attr_name: str = "Color",
    extra_occluders=None,
):
    """Raycast crevice AO via BVHTree + evaluate sRGB color_fn into glTF `COLOR_0`.

    Blender `BYTE_COLOR` on `CORNER` domain stores linear RGB values; `srgb_to_linear()`
    converts sRGB tuples cleanly so Three.js `vertexColors: true` matches exact palettes.
    """
    if obj is None or obj.type != "MESH" or not obj.data.polygons:
        return

    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bm.normal_update()

    # Optional extra occluder meshes transformed into obj's local space (e.g., shirt behind lapels)
    if extra_occluders:
        inv_m = obj.matrix_world.inverted()
        for occ in extra_occluders:
            if occ is None or occ.type != "MESH":
                continue
            bm_occ = bmesh.new()
            bm_occ.from_mesh(occ.data)
            bm_occ.transform(inv_m @ occ.matrix_world)
            temp_mesh = bpy.data.meshes.new("_tmp_occ")
            bm_occ.to_mesh(temp_mesh)
            bm_occ.free()
            bm.from_mesh(temp_mesh)
            bpy.data.meshes.remove(temp_mesh)

    bvh = BVHTree.FromBMesh(bm)
    bm.free()

    hemi = _HEMI_CACHE.get(ao_samples)
    if hemi is None:
        hemi = _fibonacci_hemisphere(ao_samples)
        _HEMI_CACHE[ao_samples] = hemi

    n_verts = len(mesh.vertices)
    vert_colors = [None] * n_verts

    for vi, v in enumerate(mesh.vertices):
        n = v.normal
        if n.length < 1e-6:
            n = Vector((0.0, 0.0, 1.0))
        else:
            n = n.normalized()
        tx, ty, tz = _get_basis(n)
        origin = v.co + n * 0.0035
        occluded = 0.0
        for d in hemi:
            ray = tx * d.x + ty * d.y + tz * d.z
            hit_loc, _, _, dist = bvh.ray_cast(origin, ray, ao_dist)
            if hit_loc is not None and dist is not None:
                occluded += 1.0 - (dist / ao_dist)
        ao = clamp01(1.0 - (occluded / ao_samples) * 1.45)
        ao = ao_floor + (1.0 - ao_floor) * ao

        if color_fn is not None:
            r, g, b = color_fn(v.co, n, ao)
        else:
            r, g, b = (ao, ao, ao)

        vert_colors[vi] = (
            srgb_to_linear(r),
            srgb_to_linear(g),
            srgb_to_linear(b),
            1.0,
        )

    # Remove stale color attributes so glTF always exports COLOR_0 cleanly
    while len(mesh.color_attributes) > 0:
        mesh.color_attributes.remove(mesh.color_attributes[0])

    col_attr = mesh.color_attributes.new(
        name=attr_name,
        type="BYTE_COLOR",
        domain="CORNER",
    )
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            col_attr.data[li].color = vert_colors[vi]

    mesh.color_attributes.active_color_index = 0
    mesh.color_attributes.render_color_index = 0

    # Connect Vertex Color attribute into every material's Principled BSDF Base Color
    # so Blender 5.3 glTF exporter always writes `COLOR_0`!
    for mat in mesh.materials:
        if mat is None or not mat.use_nodes or mat.node_tree is None:
            continue
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        if bsdf is None:
            continue
        vc_node = None
        for nd in nt.nodes:
            if nd.type == "VERTEX_COLOR" and nd.layer_name == attr_name:
                vc_node = nd
                break
        if vc_node is None:
            vc_node = nt.nodes.new("ShaderNodeVertexColor")
            vc_node.layer_name = attr_name
        nt.links.new(vc_node.outputs["Color"], bsdf.inputs["Base Color"])


def add_curved_whiskers(parent, prefix: str, side: int, base_loc, spread_z, length: float, tilt_y: float, mat, count: int = 4):
    """Create sleek curved cat/fox whiskers tapered to fine tips."""
    for i in range(count):
        t = (i / max(1, count - 1)) - 0.5
        curve = bpy.data.curves.new(f"{prefix}_{side}_{i}_C", type="CURVE")
        curve.dimensions = "3D"
        curve.resolution_u = 5
        curve.bevel_depth = 0.0018
        curve.bevel_resolution = 1
        curve.use_fill_caps = True
        sp = curve.splines.new("POLY")
        sp.points.add(3)
        x0, y0, z0 = base_loc
        sx = float(side)
        pts = [
            (sx * x0, y0, z0 + t * spread_z, 1.0),
            (sx * (x0 + length * 0.36), y0 + tilt_y * 0.25, z0 + t * (spread_z * 1.35) + 0.002, 0.72),
            (sx * (x0 + length * 0.74), y0 + tilt_y * 0.70, z0 + t * (spread_z * 1.85) - 0.008, 0.44),
            (sx * (x0 + length), y0 + tilt_y, z0 + t * (spread_z * 2.25) - 0.022, 0.14),
        ]
        for pi, (px, py, pz, pr) in enumerate(pts):
            sp.points[pi].co = (px, py, pz, 1.0)
            sp.points[pi].radius = pr
        obj = bpy.data.objects.new(f"{prefix}_{side}_{i}", curve)
        bpy.context.collection.objects.link(obj)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.convert(target="MESH")
        mobj = bpy.context.active_object
        mobj.data.materials.append(mat)
        mobj.parent = parent
        for p in mobj.data.polygons:
            p.use_smooth = True
