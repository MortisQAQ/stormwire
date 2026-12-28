"""Small props that break the console's symmetry. Sizes in plan millimetres."""

from math import pi, cos, sin, radians
import bpy
from mathutils import Vector
from .form import S, mesh, point
from .finish import material, rgb


def keepsake(photo):
    """Curl a print around the lip below the left patchbay, behind both cords."""
    mount = material("Deckled border", "e4cd9e", 0.02, 0.77, 0.44)
    print_mat = material("Selenium / baryta", "dabd88", 0.02, 0.61, 0.29)
    tree = print_mat.node_tree
    surface = tree.nodes.get("Principled BSDF")
    image = tree.nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(str(photo), check_existing=True)
    image.image.pack()
    image.image.filepath_raw = "//" + photo.name
    tint = tree.nodes.new("ShaderNodeMixRGB")
    tint.blend_type = "MULTIPLY"
    tint.inputs[0].default_value = 0.7
    tint.inputs[2].default_value = rgb("ffe5b1")
    tree.links.new(image.outputs["Color"], tint.inputs[1])
    for port in ["Base Color", "Emission Color"]:
        tree.links.new(tint.outputs["Color"], surface.inputs[port])
    surface.inputs["Emission Strength"].default_value = 0.105
    surface.inputs["Coat Weight"].default_value = 0.036
    surface.inputs["Coat Roughness"].default_value = 0.23

    # A single bent sheet with inset photo and a slightly wider foot.
    cols, rows = 32, 18
    tilt = radians(-10)
    edges = [-0.033] + [i / cols for i in range(cols + 1)] + [1.033]
    levels = [-0.05] + [i / rows for i in range(rows + 1)] + [1.087]
    verts, uvs, faces, is_photo = [], [], [], []
    stride = len(edges)
    for j, v in enumerate(levels):
        for i, u in enumerate(edges):
            a, b = (u - 0.5) * 164, (v - 0.5) * 110
            if j in (0, rows + 2):
                b += 0.48 * sin(i * 13.4)
            if i in (0, cols + 2):
                a += 0.39 * sin(j * 21.5)
            x = a * cos(tilt) - b * sin(tilt)
            y = a * sin(tilt) + b * cos(tilt)
            curl = 0.001 * a**2 + 6 * (1 - min(1, u + v)) ** 4
            verts.append(tuple(point(x, y * 0.79, y * 0.61 + curl)))
            uvs.append((u, 1 - v))
            if i and j:
                p = j * stride + i
                faces.append((p - 1, p, p - stride, p - stride - 1))
                is_photo.append(1 < i <= cols + 1 and 1 < j <= rows + 1)
    ob = mesh("The light at home", (-637, 317, 104), verts, faces, mount)
    ob.data.materials.append(print_mat)
    uv = ob.data.uv_layers.new(name="Print")
    for f, ink in zip(ob.data.polygons, is_photo):
        f.use_smooth = True
        f.material_index = int(ink)
        for k in f.loop_indices:
            uv.data[k].uv = uvs[ob.data.loops[k].vertex_index]
    solid = ob.modifiers.new("Card stock", "SOLIDIFY")
    solid.thickness = 0.49 * S
    solid.material_offset_rim = -1
    return ob


def braid(knots, red):
    """Opposite helical lays along a curved cord.

    Transport the local frame down the line so there is no twist discontinuity
    when the tangent passes through the vertical.
    """
    dyestuff = ("831e0c", "2a0c05") if red else ("29251f", "100f0f")
    canvas, shade = [material("Insulated braid", col, 0.19, 0.51, 0.96) for col in dyestuff]
    path = [point(*k) for k in knots]
    centers = []
    for i, p in enumerate(path[:-1]):
        q = path[i + 1]
        steps = max(24, round((q - p).length / (S * 1.1)))
        a = (q - path[max(i - 1, 0)]) * 0.5
        b = (path[min(i + 2, len(path) - 1)] - p) * 0.5
        for k in range(steps):
            t = k / steps
            centers.append(p.lerp(q, (3 - 2 * t) * t * t) + (a * (1 - t) - b * t) * t * (1 - t))
    centers.append(path[-1])
    sides, distance = 48, 0.0
    verts, faces, shadow = [], [], []
    u = Vector((0, 0, 1))
    for i, p in enumerate(centers):
        prev, nxt = centers[max(0, i - 1)], centers[min(len(centers) - 1, i + 1)]
        tangent = (nxt - prev).normalized()
        v = tangent.cross(u).normalized()
        u = v.cross(tangent)
        distance += (p - prev).length / S
        for j in range(sides):
            angle = j * 2 * pi / sides
            warp = sin(angle * 6 + distance * 0.61)
            weft = sin(angle * 6 - distance * 0.61)
            height = 10.3 + 0.44 * warp * weft
            verts.append(tuple(p + (u * cos(angle) + v * sin(angle)) * (height * S)))
            if i:
                n = i * sides + j
                m = i * sides + (j + 1) % sides
                faces.append((n - sides, m - sides, m, n))
                shadow.append(warp * weft < -0.12)
    cord = mesh("Send" if red else "Return", (0, 0, 0), verts, faces, canvas)
    cord.data.materials.append(shade)
    for face, muted in zip(cord.data.polygons, shadow):
        face.use_smooth = True
        face.material_index = int(muted)
