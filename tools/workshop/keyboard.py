"""Moving keycaps and fixed linkages generated from the game layout."""

import math
from math import sin, cos, radians as rad
import bpy
from mathutils import Vector
from .form import (
    S,
    point,
    mesh,
    box,
    cyl,
    place_mesh,
    lathe_mesh,
    knurled_drum_mesh,
    lever_fork_mesh,
    bar,
    tube,
    text,
)
from .finish import (
    iron,
    back,
    steel,
    nickel,
    black,
    enamel,
    brass,
    old,
    red,
    type_white,
    ink,
    gold,
    dark,
    bed_steel,
    key_glass,
    key_rim,
    key_dark,
    key_ivory,
    key_red,
    space_bakelite,
    wrist_brass,
)

KEY_TILT = 33
KEY_UP = Vector((0, -sin(rad(KEY_TILT)), cos(rad(KEY_TILT))))
KEY_DOWN_FACE = Vector((0, -cos(rad(KEY_TILT)), -sin(rad(KEY_TILT))))


def keyboard_parts():
    # Shared mesh datablocks keep object/modifier count low while profiling thin rolled bezels.
    bezel = lathe_mesh(
        "Key bezel",
        [
            ([(4.6, -9.2), (6.6, -9.2)], False),
            ([(6.6, -9.2), (7.2, -8.7), (7.2, -6.2)], True),
            ([(7.2, -6.2), (10.6, -5.6), (17.5, -4.3), (21.5, -3.5), (22.75, -2.75)], True),
            (
                [
                    (22.75, -2.75),
                    (23.2, -2.0),
                    (23.32, -1.0),
                    (22.92, -0.32),
                    (23.35, 0.28),
                    (23.38, 0.98),
                    (23.12, 1.5),
                    (22.62, 1.76),
                    (22.0, 1.78),
                    (21.42, 1.56),
                    (21.08, 1.18),
                ],
                True,
            ),
            ([(21.08, 1.18), (21.02, 0.18)], False),
        ],
        key_rim,
        44,
    )
    dish_strips = [
        ([(21.04, 0.36), (20.42, 0.62)], False),
        ([(20.42, 0.62), (19.65, 0.66), (18.5, 0.54), (17.1, 0.44), (12.5, 0.42), (0.0, 0.42)], True),
    ]
    dishes = {
        "dark": lathe_mesh("Key dish dark", dish_strips, key_dark, 44),
        "ivory": lathe_mesh("Key dish ivory", dish_strips, key_ivory, 44),
        "red": lathe_mesh("Key dish red", dish_strips, key_red, 44),
    }
    r_glass = 21.25
    glass_pts = [(r_glass, 1.18)]
    for u in (0.985, 0.94, 0.86, 0.72, 0.52, 0.3, 0.12):
        glass_pts.append((r_glass * u, 1.08 + 1.14 * math.sqrt(max(0.0, 1.0 - 0.88 * u * u))))
    glass_pts.append((0.0, 2.22))
    glass = lathe_mesh("Key glass", [(glass_pts, True)], key_glass, 44)
    stem = lathe_mesh(
        "Key stem",
        [
            ([(0.0, -50.0), (4.2, -50.0)], False),
            ([(4.2, -50.0), (4.6, -49.5), (4.6, -11.3)], True),
            ([(4.6, -11.3), (5.45, -11.1), (5.45, -9.6), (4.6, -9.4)], False),
            ([(4.6, -9.4), (4.6, -8.4)], True),
            ([(4.6, -8.4), (0.0, -8.4)], False),
        ],
        nickel,
        24,
    )
    bushing = lathe_mesh(
        "Guide bushing",
        [
            ([(5.0, -33.0), (9.2, -33.0)], False),
            ([(9.2, -33.0), (9.2, -28.0)], True),
            ([(9.2, -28.0), (10.6, -28.0)], False),
            ([(10.6, -28.0), (10.6, -24.8), (9.6, -24.4)], True),
            ([(9.6, -24.4), (9.2, -24.2), (9.2, -21.2), (8.4, -20.6)], True),
            ([(8.4, -20.6), (5.5, -20.6), (5.0, -21.1)], False),
            ([(5.0, -21.1), (5.0, -33.0)], True),
        ],
        brass,
        24,
    )
    spring_strips = []
    for k in range(3):
        hc = -16.4 - k * 1.75
        spring_strips.append(
            (
                [
                    (7.6, hc - 0.65),
                    (8.35, hc - 0.72),
                    (8.95, hc - 0.42),
                    (9.12, hc),
                    (8.95, hc + 0.42),
                    (8.35, hc + 0.72),
                    (7.6, hc + 0.65),
                    (7.6, hc - 0.65),
                ],
                True,
            )
        )
    spring = lathe_mesh("Return spring", spring_strips, steel, 24)
    collar = lathe_mesh(
        "Rocker collar",
        [
            ([(4.0, -5.5), (5.6, -5.5)], False),
            ([(5.6, -5.5), (6.3, -4.8), (6.3, 4.8), (5.6, 5.5)], True),
            ([(5.6, 5.5), (4.0, 5.5)], False),
        ],
        brass,
        20,
    )
    return {
        "bezel": bezel,
        "dishes": dishes,
        "glass": glass,
        "stem": stem,
        "bushing": bushing,
        "spring": spring,
        "collar": collar,
        "lever": lever_fork_mesh("Key lever", steel),
        "wrist_cap": knurled_drum_mesh("Wrist end cap", 9.8, 9.5, brass, 24, 0.45, 1.0),
        "cheek_wheel": knurled_drum_mesh("Cheek thumbwheel", 14.5, 10.5, brass, 28, 0.6, 1.1),
        "clamp_knob": knurled_drum_mesh("Clamp knob", 12.2, 10.5, brass, 24, 0.55, 1.0),
    }


def keycap(x, y, z, label, parts, moving):
    # Thin rolled bezels, crystal domes and recessed inlays stay strictly inside drawImage clip cells.
    tilt = KEY_TILT
    up = KEY_UP
    at = point(x, y, z)
    body = bpy.data.objects.new("Key " + label, None)
    bpy.context.scene.collection.objects.link(body)
    body.location = at
    moving.append((body, at, up))
    children = []
    if label == " ":
        for i in (-1, 1):
            collet = cyl("Space collet", 0, 0, 0, 7.2, 5.8, old, 0.85, up, 24)
            collet.location = Vector((i * 130 * S, 0, 0)) - 6.3 * S * up
            children.append(collet)
            plunger = place_mesh("Space plunger", parts["stem"], (0, 0, 0), up)
            plunger.location = Vector((i * 130 * S, 0, 0))
            children.append(plunger)
        tray = box("Space tray", 0, 0, 0, 356, 45, 3.6, key_rim, 1.1, 18)
        tray.rotation_euler.x = rad(tilt - 90)
        tray.location = -1.8 * S * up
        children.append(tray)
        bar_top = box("Space bar", 0, 0, 0, 346, 41.5, 3.2, space_bakelite, 1.0, 16.5)
        bar_top.rotation_euler.x = rad(tilt - 90)
        bar_top.location = 0.5 * S * up
        children.append(bar_top)
        for i in (-1, 1):
            strap = box("Space clamp", 0, 0, 0, 9.5, 43.2, 5.2, brass, 0.85, 2.5)
            strap.rotation_euler.x = rad(tilt - 90)
            strap.location = Vector((i * 150 * S, 0, 0)) - 0.35 * S * up
            children.append(strap)
            pin = cyl("Space pin", 0, 0, 0, 2.3, 1.4, nickel, 0.3, up, 18)
            pin.location = Vector((i * 150 * S, 0, 0)) + 1.9 * S * up
            children.append(pin)
        mark = text("S  P  A  C  E", 0, 0, 0, 11.5, gold, 82, 0, tilt, 0.12)
        mark.location = 2.16 * S * up
        children.append(mark)
    else:
        function = label in ("DEL", "RET", "FIG", "LTR")
        colored = len(label) == 1 and label.isalpha()
        dish_key = "red" if label in ("RET", "DEL") else ("dark" if colored else "ivory")
        material_type = type_white if colored or label in ("RET", "DEL") else ink
        children.append(place_mesh("Key stem", parts["stem"], (0, 0, 0), up))
        children.append(place_mesh("Key bezel", parts["bezel"], (0, 0, 0), up))
        children.append(place_mesh("Key dish", parts["dishes"][dish_key], (0, 0, 0), up))
        a = text(label, 0, 0, 0, 14 if function else 25, material_type, None, 0, tilt, 0.13)
        a.data.offset = 0.0003
        a.location = 0.48 * S * up
        children.append(a)
        children.append(place_mesh("Key glass", parts["glass"], (0, 0, 0), up))
        if label in ("F", "J"):
            a = cyl("Index finger guide", 0, 0, 0, 0.85, 10.5, brass, 0.3, "x", 20)
            a.location = up * 2.15 * S + KEY_DOWN_FACE * 15.5 * S
            children.append(a)
    for ob in children:
        ob.parent = body


def keyboard(keys):
    moving = []
    parts = keyboard_parts()
    box("Keyboard plinth", 0, 405, 178, 815, 84, 562, black, 24, 42)
    # Sloped gunmetal sub-deck replaces black voids so light glances off under-key mechanics.
    box("Keybed baffle", 0, 324, 214, 742, 10, 306, bed_steel, 2, 4).rotation_euler.x = rad(16)
    for side in (-1, 1):
        x = side * 397
        box("Cast cheek", x, 341, 194, 58, 155, 507, back, 19, 26).rotation_euler.x = rad(14)
        box("Polished edge", x, 330, 215, 47, 137, 495, enamel, 15, 20).rotation_euler.x = rad(14)
        box("Gold pinstripe", side * 389, 261, 213, 4, 6, 465, brass, 1).rotation_euler.x = rad(14)
        for i in range(2):
            cyl("Bolt", x, 236 + i * 71, 101 + i * 262, 8, 11, brass, 2, "y")
        rail_pts = [
            (side * 398, 236, 47),
            (side * 438, 247, 182),
            (side * 432, 277, 311),
            (side * 414, 333, 443),
        ]
        tube(rail_pts, 8, steel)
        # Coaxial rail sockets and side-cheek knurled tilt-lock thumbwheel.
        cyl(
            "Rail socket rear",
            *rail_pts[0],
            11.5,
            15,
            old,
            1.8,
            point(*rail_pts[1]) - point(*rail_pts[0]),
            20,
        )
        cyl(
            "Rail clamp mid",
            *rail_pts[2],
            11.0,
            13,
            old,
            1.6,
            point(*rail_pts[3]) - point(*rail_pts[1]),
            20,
        )
        box("Rail bridge mid", side * 418, 284, 311, 26, 12, 12, steel, 1.8, 3)
        cyl(
            "Rail socket front",
            *rail_pts[3],
            11.5,
            15,
            old,
            1.8,
            point(*rail_pts[3]) - point(*rail_pts[2]),
            20,
        )
        box("Rail lug front", side * 405, 344, 440, 22, 16, 18, steel, 2.2, 4)
        cyl("Tension boss", side * 424, 308, 258, 15.5, 12, steel, 2, "x", 24)
        place_mesh("Cheek thumbwheel", parts["cheek_wheel"], (side * 435, 308, 258), "x")
        cyl("Tension nut", side * 442, 308, 258, 6, 5.5, nickel, 0.9, "x", 6)
        # Foreground bench hold-down clamp with hinged jaw and knurled locking knob.
        box("Bench clamp base", side * 448, 378, 434, 66, 12, 54, iron, 2.2, 5)
        box("Bench clamp jaw", side * 430, 366, 434, 54, 9, 28, steel, 1.8, 3.5)
        cyl("Clamp hinge barrel", side * 462, 370, 434, 6.8, 32, old, 1.2, "z", 20)
        cyl("Clamp hinge pin", side * 462, 370, 434, 4.2, 40, nickel, 0.8, "z", 16)
        cyl("Clamp stud", side * 442, 364, 434, 4.2, 22, steel, 0.6, "y", 16)
        cyl("Clamp washer", side * 442, 359, 434, 9.2, 3.2, old, 0.6, "y", 20)
        place_mesh("Clamp knob", parts["clamp_knob"], (side * 442, 351, 434), "y")
        cyl("Clamp knob cap", side * 442, 345.5, 434, 5, 2.2, nickel, 0.5, "y", 18)
        for z_b in (415, 453):
            cyl("Bench bolt washer", side * 470, 371.5, z_b, 6.2, 2.2, old, 0.5, "y", 16)
            cyl("Bench hex bolt", side * 470, 368.8, z_b, 4.8, 4.2, nickel, 0.8, "y", 6)
    for i, row in enumerate(keys["rows"]):
        y, z = row["y"], row["z"]
        box("Comb rail", 0, y + 25, z - 16, 742, 7, 22, black, 1.2, 2).rotation_euler.x = rad(16)
        cyl("Rocker bar", 0, y + 10, z - 34, 3.2, 744, bed_steel, 0.7, "x", 20)
        cyl("Linkage pivot", 0, y + 22, z - 17, 2.6, 744, old, 0.6, "x", 18)
        for side in (-1, 1):
            cyl("Row bearing", side * 368, y + 10, z - 34, 7.5, 10, old, 1.2, "x", 18)
        for j, label in enumerate(row["labels"]):
            x = (j - (len(row["labels"]) - 1) * 0.5) * keys["pitch"]
            if i == 3:
                x = (-300, -235, 0, 235, 300)[j]
            stems = (-130, 130) if label == " " else (x,)
            for sx in stems:
                place_mesh("Guide bushing", parts["bushing"], (sx, y, z), KEY_UP)
                place_mesh("Return spring", parts["spring"], (sx, y, z), KEY_UP)
                place_mesh("Key lever", parts["lever"], (sx, y, z))
                place_mesh("Rocker collar", parts["collar"], (sx, y + 10, z - 34), "x")
            if label == " ":
                box("Stabilizer mount", 0, y + 16, z - 34, 22, 14, 16, old, 1.8, 3)
                place_mesh("Stabilizer collar", parts["collar"], (0, y + 10, z - 34), "x")
            keycap(x, y, z, label, parts, moving)
    box("Front stop", 0, 401, 434, 785, 66, 64, enamel, 11, 22)
    box("Front deck trim", 0, 369, 405, 738, 4.5, 9, brass, 0.9, 1.5)
    cyl("Wrist rail", 0, 375, 435, 8, 715, wrist_brass, 2, "x")
    for side in (-1, 1):
        cyl("Wrist collar", side * 345, 375, 435, 10.6, 14, old, 1.5, "x", 24)
        box("Wrist stanchion", side * 345, 381, 435, 14, 16, 22, old, 2.2, 3.5)
        cyl("Stanchion bolt", side * 345, 367.5, 449, 4.2, 4, brass, 0.7, "y", 16)
        place_mesh("Wrist end cap", parts["wrist_cap"], (side * 359, 375, 435), "x")
        cyl("Wrist saddle", side * 188, 375, 435, 9.8, 10, old, 1.2, "x", 24)
        box("Saddle foot", side * 188, 381, 435, 11, 14, 16, old, 1.8, 2.5)
    return moving
