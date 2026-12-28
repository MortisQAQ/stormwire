"""Turned, bent and machined parts shared by the Blender set."""

import random
from math import sin, cos, pi, radians as rad
import bpy
from mathutils import Vector, Matrix
from .finish import material, steel, nickel, black, ink, gold

rng = random.Random(809)

S = 0.001


def point(x, y, z):
    return Vector((x * S, -z * S, -y * S))


def make(name, data, place, material=None):
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = point(*place)
    if material is not None:
        ob.data.materials.append(material)
    return ob


def mesh(name, loc, verts, faces, mat, bevel=0, segments=3):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = make(name, data, loc, mat)
    if bevel:
        mod = obj.modifiers.new("Machined bevel", "BEVEL")
        mod.width = bevel * S
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = 0.44
        mod.harden_normals = True
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def prism(name, loc, outline, depth, mat, bevel=0, segments=3):
    n = len(outline)
    verts = [(x * S, y * S, z * S) for y in (-depth * 0.5, depth * 0.5) for x, z in outline]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, n + i, n + j, j))
    return mesh(name, loc, verts, faces, mat, bevel, segments)


def box(name, x, y, z, w, h, d, mat, bevel=0, radius=0, roll=0):
    if not radius:
        outline = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    else:
        r = min(radius, w * 0.499, h * 0.499)
        outline = []
        for i, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for j in range(11):
                u = (i + j / 10) * pi / 2
                outline.append((a * (w / 2 - r) + r * cos(u), b * (h / 2 - r) + r * sin(u)))
    ob = prism(name, (x, y, z), outline, d, mat, bevel, 4 if bevel > 3 else 2)
    if roll:
        ob.rotation_euler.y = rad(roll)
    return ob


def turn(obj, axis):
    obj.rotation_euler = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_euler()
    return obj


AXES = {"x": Vector((1, 0, 0)), "y": Vector((0, 0, 1)), "z": Vector((0, -1, 0))}


def cyl(name, x, y, z, r, depth, mat, bevel=0, axis="z", n=36):
    if n == 36 and r > 65:
        n = 96
    verts = [
        (r * S * cos(i * 2 * pi / n), r * S * sin(i * 2 * pi / n), h * S)
        for h in (-depth * 0.5, depth * 0.5)
        for i in range(n)
    ]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces.extend((i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n))
    ob = mesh(name, (x, y, z), verts, faces, mat, bevel)
    if n > 9:
        for face in list(ob.data.polygons)[2:]:
            face.use_smooth = True
    return turn(ob, AXES[axis] if isinstance(axis, str) else axis)


def place_mesh(name, data, loc, axis=None):
    ob = make(name, data, loc)
    if axis is not None:
        turn(ob, AXES[axis] if isinstance(axis, str) else axis)
    return ob


def lathe_mesh(name, strips, mat, n=40):
    # Revolved profile datablock around local +Z. CCW (r, h) strips yield outward normals.
    verts = []
    faces = []
    smooth_flags = []
    cs = [cos(i * 2 * pi / n) for i in range(n)]
    sn = [sin(i * 2 * pi / n) for i in range(n)]
    for pts, smooth in strips:
        rings = []
        for r, h in pts:
            if r <= 1e-6:
                idx = len(verts)
                verts.append((0.0, 0.0, h * S))
                rings.append((idx,))
            else:
                base = len(verts)
                for i in range(n):
                    verts.append((r * S * cs[i], r * S * sn[i], h * S))
                rings.append(tuple(range(base, base + n)))
        for a, b in zip(rings, rings[1:]):
            if len(a) == n and len(b) == n:
                for i in range(n):
                    j = (i + 1) % n
                    faces.append((a[i], a[j], b[j], b[i]))
                    smooth_flags.append(smooth)
            elif len(a) == n and len(b) == 1:
                apex = b[0]
                for i in range(n):
                    j = (i + 1) % n
                    faces.append((a[i], a[j], apex))
                    smooth_flags.append(smooth)
            elif len(a) == 1 and len(b) == n:
                apex = a[0]
                for i in range(n):
                    j = (i + 1) % n
                    faces.append((apex, b[j], b[i]))
                    smooth_flags.append(smooth)
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    for poly, sm in zip(data.polygons, smooth_flags):
        poly.use_smooth = sm
    data.materials.append(mat)
    return data


def knurled_drum_mesh(name, r, depth, mat, flutes=24, tooth=0.55, bevel=1.0):
    # Single faceted fluted cylinder datablock for machined thumbwheels and end caps.
    n = flutes * 2
    verts = []
    faces = []
    h0, h1 = -depth * 0.5, depth * 0.5
    b = min(bevel, depth * 0.35, r * 0.3)
    rb = max(0.5, r - max(b, tooth + 0.3))
    radii = [r if i % 2 == 0 else max(0.5, r - tooth) for i in range(n)]
    cs = [cos(i * 2 * pi / n) for i in range(n)]
    sn = [sin(i * 2 * pi / n) for i in range(n)]
    c_bot = len(verts)
    verts.append((0.0, 0.0, h0 * S))
    rings = []
    for rs, h in (([rb] * n, h0), (radii, h0 + b), (radii, h1 - b), ([rb] * n, h1)):
        base = len(verts)
        for i in range(n):
            verts.append((rs[i] * S * cs[i], rs[i] * S * sn[i], h * S))
        rings.append(tuple(range(base, base + n)))
    c_top = len(verts)
    verts.append((0.0, 0.0, h1 * S))
    for i in range(n):
        j = (i + 1) % n
        faces.append((c_bot, rings[0][j], rings[0][i]))
        for a, b_ring in zip(rings, rings[1:]):
            faces.append((a[i], a[j], b_ring[j], b_ring[i]))
        faces.append((rings[-1][i], rings[-1][j], c_top))
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    data.materials.append(mat)
    return data


def lever_fork_mesh(name, mat):
    # Stamped U-shaped steel clevis linking rear rocker shaft (0,+10,-34) to guide bushing.
    verts = []
    faces = []

    def add_beam(a, b, width, height):
        p0, p1 = point(*a), point(*b)
        d = p1 - p0
        length = d.length
        dv = d.normalized()
        rv = Vector((1.0, 0.0, 0.0))
        nv = rv.cross(dv).normalized()
        hw, hh = width * S * 0.5, height * S * 0.5
        base = len(verts)
        for sz in (-hh, hh):
            for u, v in ((-hw, 0.0), (hw, 0.0), (hw, length), (-hw, length)):
                verts.append(tuple(p0 + rv * u + dv * v + nv * sz))
        faces.extend(
            [
                (base + 0, base + 3, base + 2, base + 1),
                (base + 4, base + 5, base + 6, base + 7),
                (base + 0, base + 1, base + 5, base + 4),
                (base + 3, base + 7, base + 6, base + 2),
                (base + 0, base + 4, base + 7, base + 3),
                (base + 1, base + 2, base + 6, base + 5),
            ]
        )

    for dx in (-7.0, 7.0):
        add_beam((dx, 10.0, -34.0), (dx, 22.0, -13.0), 2.5, 6.8)
    add_beam((0.0, 13.0, -28.7), (0.0, 16.6, -22.4), 11.6, 3.2)
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    data.materials.append(mat)
    return data


def bar(a, b, r, mat, bevel=0, n=20):
    axis = point(*b) - point(*a)
    return cyl(
        "Turned stock", *((i + j) * 0.5 for i, j in zip(a, b)), r, axis.length / S, mat, bevel, axis, n
    )


def tube(points, r, mat, name="Pipe", smooth=True):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = r * S
    curve.bevel_resolution = 3 if r > 3 else 1
    curve.resolution_u = 8
    spline = curve.splines.new("BEZIER" if smooth else "POLY")
    if smooth:
        spline.bezier_points.add(len(points) - 1)
        for bp, p in zip(spline.bezier_points, points):
            bp.co = point(*p)
            bp.handle_left_type = bp.handle_right_type = "AUTO"
    else:
        spline.points.add(len(points) - 1)
        for bp, p in zip(spline.points, points):
            bp.co = (*point(*p), 1)
    curve.use_fill_caps = True
    return make(name, curve, (0, 0, 0), mat)


def ring(x, y, z, r, thick, mat, axis="z", n=80, sweep=360, start=0):
    points = []
    for i in range(n + 1):
        a = rad(start + sweep * i / n)
        u, v = r * cos(a), r * sin(a)
        points.append({"z": (x + u, y + v, z), "y": (x + u, y, z + v), "x": (x, y + u, z + v)}[axis])
    return tube(points, thick, mat, "Ring", False)


def text(label, x, y, z, size, mat=gold, width=None, roll=0, tilt=90, height=0.18):
    cu = bpy.data.curves.new(label, "FONT")
    cu.body = label
    cu.size = size * S
    cu.extrude = height * S
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.space_character = 1.12
    cu.resolution_u = 4
    ob = make(label, cu, (x, y, z), mat)
    ob.rotation_euler = (
        Matrix.Rotation(rad(roll), 3, "Y") @ Matrix.Rotation(rad(tilt), 3, "X")
    ).to_euler()
    if width:
        # Bfont is bundled with Blender.
        ob.scale.x = width / (size * sum(0.32 if i in " .1/I" else 0.72 for i in label))
    return ob


def screw(x, y, z, r=6, face=nickel, washer=black, slot=True):
    cyl("Lock washer", x, y, z, r * 1.25, 2, washer, 0.65, n=20)
    cyl("Bolt head", x, y, z + 1.9, r, 3.6, face, 1, n=24 if slot else 6)
    if slot:
        box("Driver slot", x, y, z + 3.76, r * 1.55, 1.4, 0.36, ink, 0.08, roll=rng.randrange(180))


def corners(x, y, z, w, h, r=4, face=nickel):
    for i in (-1, 1):
        for j in (-1, 1):
            screw(x + w * i / 2, y + h * j / 2, z, r, face)
