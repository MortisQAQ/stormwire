"""Model and light the fixed 3D set. Run under Blender, never at browser startup.

Coordinates in the plans are millimetres, X to the right, Y down, Z to camera.
At Z=0 one mm projects to one design pixel. Positive depth gives perspective.
The operator’s keepsake uses assets/keepsake.png. The other materials are procedural.
"""

import argparse
import json
from math import cos, sin, pi, radians as rad
from pathlib import Path
import sys
import bpy
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[1]
plan = json.loads((ROOT / "src/art/plan.json").read_text(encoding="utf-8"))
parser = argparse.ArgumentParser()
parser.add_argument("--out", type=Path, required=True)
parser.add_argument("--samples", type=int, default=26)
parser.add_argument("--scale", type=float, default=1.5)
parser.add_argument("--device", choices=["CPU", "CUDA", "OPTIX", "HIP", "METAL"], default="CPU")
parser.add_argument(
    "--shot", choices=["whole", "keys", "air", "chime", "guide", "all"], default="whole"
)
parser.add_argument("--save", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
args.out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
if args.device != "CPU":
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = args.device
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = dev.type == args.device
    if not any(dev.use for dev in prefs.devices):
        raise RuntimeError("Requested Cycles render device not found")
    scene.cycles.device = "GPU"
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
if args.device == "OPTIX":
    scene.cycles.denoiser = "OPTIX"
scene.cycles.max_bounces = 5
scene.cycles.glossy_bounces = 3
scene.cycles.diffuse_bounces = 2
scene.cycles.sample_clamp_indirect = 4
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.world = bpy.data.worlds.new("Light returned from the steel hull")
scene.world.color = (0.095, 0.115, 0.125)
D = plan["lens"]

# Blender rebuilds its main database at factory startup. Import the materials
# only after the new scene exists. No pip packages or add-ons are required.
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / "tools"))
from workshop.form import (
    S,
    point,
    make,
    prism,
    box,
    cyl,
    place_mesh,
    lathe_mesh,
    bar,
    tube,
    ring,
    text,
    screw,
    corners,
)
from workshop.finish import (
    rgb,
    material,
    iron,
    back,
    steel,
    nickel,
    black,
    enamel,
    jade,
    brass,
    shine,
    old,
    copper,
    red,
    wire_red,
    rubber,
    vinyl,
    cream,
    ink,
    gold,
    dial,
    ebony,
    bulb,
    dark,
)
from workshop.keyboard import keyboard
from workshop.effects import braid, keepsake
from workshop.chime import bell


def light(name, pos, target, energy, color, width, length):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "RECTANGLE"
    data.size = width * S
    data.size_y = length * S
    data.energy = energy
    data.color = rgb(color)[:3]
    ob = make(name, data, pos)
    ob.rotation_euler = (point(*target) - ob.location).to_track_quat("-Z", "Y").to_euler()


def setup():
    cam = bpy.data.cameras.new("Locked at operator eye level")
    ob = make("Telegraph desk", cam, (0, 0, D))
    ob.rotation_euler.x = pi / 2
    scene.camera = ob
    cam.sensor_fit = "HORIZONTAL"
    cam.sensor_width = 36
    cam.lens = D * 36 / plan["width"]
    cam.clip_start = 0.05
    cam.clip_end = 15
    scene.render.resolution_x = round(plan["width"] * args.scale)
    scene.render.resolution_y = round(plan["height"] * args.scale)
    # The cold opening, two tungsten practicals and broad reflected work light.
    light("From above the shaft", (-235, -505, -350), (30, 128, -30), 46, "91deff", 1110, 126)
    light("Cold rim", (664, -452, 116), (-350, 51, 78), 9.4, "92e8ff", 545, 64)
    light("Green bounce", (-820, -48, 360), (75, 55, 140), 3.5, "8fdaff", 170, 470)
    light("Oil paint highlight", (-290, -395, 540), (0, 224, 70), 7.1, "ffdda3", 730, 115)
    light("Key strip", (32, 155, 539), (0, 320, 240), 1.81, "ffdb9a", 590, 42)
    light("Reading lamp", (562, -348, 258), (335, 140, 44), 6.5, "ff9d48", 160, 98)
    light("Tube light", (-662, -252, 24), (-645, -50, -10), 1.75, "ff9940", 140, 68)
    light("Over the valve", (749, -215, 25), (642, 84, -56), 1.3, "ff862f", 90, 80)
    light("Low fill", (-60, 344, 1000), (0, 40, 120), 3.55, "b4c6cf", 712, 280)
    light("Photo bounce", (-734, 126, 480), (-632, 327, 105), 0.64, "ffcf85", 174, 82)
    light("Bell specular", (395, -425, 425), (617, -158, 28), 1.35, "b7e4ff", 150, 50)


def hull():
    box("Unlit bottom of hull", 0, 392, -580, 3900, 1060, 162, back, 22)
    box("Bench", 0, 455, 0, 3500, 146, 1170, iron, 13)
    for x in range(-1050, 1051, 68):
        box("Ribs of the cast bench", x, 386, 0, 56, 15, 1160, back, 4)
    for side in (-1, 1):
        for i in range(3):
            box("Sidewall", side * 1390, 15, -465 + i * 42, 852, 1640, 92, back if i < 2 else iron, 20)
        for i in range(8):
            box("Reinforcing ribs", side * (1035 + i * 70), 0, -346, 33, 1350, 92, back, 8)
        # Inner and outer seals of the panoramic pressure window.
        for r, z, mat in [
            (82, -451, iron),
            (57, -406, black),
            (42, -389, old),
            (33, -379, back),
            (24, -353, rubber),
            (13, -336, steel),
            (6, -330, nickel),
        ]:
            tube(
                [
                    (side * 463, -877, z),
                    (side * 861, -518, z),
                    (side * 946, -266, z),
                    (side * 942, -42, z),
                    (side * 853, 131, z),
                    (side * 601, 204, z),
                ],
                r,
                mat,
                "Viewport clamp",
            )
        for x, y in ((900, -502), (941, -411), (978, -314), (991, -214), (995, -112), (975, -12)):
            screw(x * side, y, -342, 15, steel, old, False)
        # Pipes from the pressure plant behind the equipment.
        for j, (x, r, mt) in enumerate(((1058, 25, copper), (1120, 20, steel), (1171, 12, old))):
            bx = side * x
            tube(
                [
                    (bx, -668, -245),
                    (bx, -238, -245),
                    (bx, -104, -245),
                    (bx - side * 36, -45, -237),
                    (bx - side * 167, -36, -225),
                    (bx - side * 231, -9, -143),
                    (bx - side * 260, 146, -83),
                ],
                r,
                mt,
            )
            for y in (-396, -219, -134):
                cyl("Union", bx, y, -245, r * 1.37, 25, old, 3, "y", 8)
                for a in (-1, 1):
                    cyl("Sleeve", bx, y + a * 14, -245, r * 1.18, 5, brass, 1, "y")
        tube(
            [
                (side * 992, -615, -231),
                (side * 955, -276, -243),
                (side * 986, -167, -220),
                (side * 938, 58, -163),
                (side * 853, 166, -97),
            ],
            9,
            rubber,
            "Air line",
        )
        tube(
            [
                (side * 1000, -445, -252),
                (side * 965, -250, -234),
                (side * 980, -97, -208),
                (side * 914, 14, -166),
                (side * 871, 44, -141),
            ],
            5,
            wire_red,
            "Low voltage loom",
        )
        box("Return", side * 969, 237, -85, 338, 401, 202, iron, 25, 35)
        box("Electrical box door", side * 963, 182, 19, 300, 248, 17, back, 7, 12)
        for i in range(9):
            box("Louvre", side * 967, 106 + i * 16, 30, 207, 11, 18, black, 4, 4)
        for j in range(3):
            tube(
                [
                    (side * (728 + 31 * j), -35, -316),
                    (side * (722 + 25 * j), -150 - j * 20, -210),
                    (side * 595, -173 - 18 * j, -145),
                    (side * 422, -158 - 19 * j, -134),
                    (side * 353, -26, -140),
                ],
                9 if j == 1 else 13,
                [steel, copper, old][j],
            )
        # Power loom follows a non-planar loop over the bench.
        for j in range(4):
            tube(
                [
                    (side * (818 + j * 15), 149, -96),
                    (side * (822 - j * 7), 246, 105),
                    (side * (849 + 12 * j), 338, 232),
                    (side * (764 - 25 * j), 366, 378),
                    (side * (664 - 26 * j), 333, 316),
                    (side * (699 - 10 * j), 412, 155),
                ],
                9 - j,
                [rubber, wire_red, copper, black][j],
                "Bench loom",
            )
    for side in (-1, 1):
        x = 806 * side
        a = -284 if side == -1 else -253
        tube(
            [
                (x + side * 112, a - 138, -245),
                (x + side * 23, a - 113, -197),
                (x, a - 78, -196),
                (x, a - 45, -196),
            ],
            14,
            old,
        )
        cyl("Clamp", x, a - 51, -195, 31, 26, iron, 5, "y")
        cyl("Cap", x, a - 32, -195, 49, 25, old, 8, "y")
        cyl("Polished rim", x, a - 22, -195, 53, 8, brass, 2, "y")
        cyl("Amber glass", x, a + 11, -195, 30, 64, bulb, 14, "y")
        for q in range(9):
            ang = q * pi * 2 / 9
            tube(
                [
                    (x + 43 * cos(ang), a - 22, -195 + 43 * sin(ang)),
                    (x + 33 * cos(ang), a + 39, -195 + 33 * sin(ang)),
                    (x, a + 58, -195),
                ],
                2.7,
                black,
            )
        for y in (-12, 8, 28, 45):
            ring(x, a + y, -195, 42 - (y + 6) * 0.19, 2.7, steel, "y")
        cyl("Guard cap", x, a + 52, -195, 23, 12, black, 4, "y")
        for y in (-467, -349, -231):
            screw(side * 989, y, -283, 15, steel, brass, False)
    box("Frame above hatch", 0, -812, -412, 3250, 243, 120, back, 28)
    for i in range(3):
        cyl("Through conduit", 0, -695 + i * 22, -357, 12, 2460, [iron, old, steel][i], 2, "x")


def printer():
    # Casting, removable back plate and the paper cradle.
    box("Pressure case", 0, 44, -141, 1078, 565, 228, back, 24, 73)
    box("Rolled seam", 0, 41, -66, 1051, 539, 86, old, 16, 57)
    box("Gasket", 0, 38, -47, 1038, 524, 53, rubber, 9, 42)
    box("Enamel casting", 0, 39, -40, 1024, 505, 83, enamel, 18, 37)
    box("Nickel trim", 0, 24, -8, 965, 403, 23, brass, 5, 23)
    box("Platen", 0, 22, -5, 956, 395, 21, black, 7, 20)
    box("Rear of platen", 0, 22, 5, 922, 376, 4, vinyl, 1, 8)
    paper = material("Linen fibre paper", "d0b786", 0.025, 0.79, 0.16, glow=0.235)
    box("Dispatch slip", 0, 22, 8, 907, 370, 1.1, paper, 0.35, 4)
    for side in (-1, 1):
        for i in range(20):
            cyl("Paper feed holes", 449 * side, -149 + 18 * i, 8.63, 3, 0.12, ink, 0, n=16)
        for y in (-171, -135, 181, 216):
            screw(side * 488, y, 5, 7, brass, black)
        box("Hinge", side * 486, 26, 3, 23, 274, 15, steel, 5, 9)
        for j in range(3):
            cyl(
                "Hinge barrel", side * 484, -67 + j * 94, 18, 10, 75, brass if j == 1 else steel, 2, "y"
            )
            cyl("Hinge knuckle", side * 484, -24 + j * 94, 18, 11, 8, nickel, 1, "y")
        for y in (-117, 165):
            cyl("Strap pin", side * 458, y, 16, 8, 14, nickel, 1.5)
            box("Guide finger", side * 458, y + 12, 24, 7, 36, 4, brass, 1.4, 3)
        for yy in (206, 223):
            for i in range(5):
                box("Case slots", side * (241 + i * 17), yy, 3, 9, 13, 4, black, 1, 4, roll=20 * side)
        for i in range(9):
            box("Ribs", side * 509, -100 + i * 31, -55, 28, 16, 83, jade, 5)
        screw(side * 425, -188, 2, 5)
        screw(side * 165, -188, 2, 5)
    # A visible shaft and pressure rollers over the printout.
    cyl("Platen shaft", 0, -180, 11, 9, 963, steel, 1, "x")
    for side in (-1, 1):
        for j in range(2):
            x = side * (286 + 101 * j)
            cyl("Paper roller", x, -180, 13, 13.5, 86, rubber, 3, "x")
            for dx in (-44, 44):
                cyl("Roller ferrule", x + dx, -180, 13, 13, 5, brass, 1, "x")
        for j in range(6):
            cyl(
                "Return handle ridge",
                side * (522 + j * 4),
                -133,
                -43,
                36 - (j == 5) * 2,
                3.5,
                vinyl if j != 4 else brass,
                1,
                "x",
                48,
            )
        box("Roller mount", side * 453, -180, 20, 28, 36, 16, old, 3, 7)
        screw(side * 453, -180, 29, 6)
    box("SW-08 plate", 0, -184, 16, 372, 37, 8, old, 2, 6)
    box("Punched border", 0, -184, 21, 361, 30, 3, shine, 1, 5)
    box("Black enamel infill", 0, -184, 23, 355, 26, 2, black, 0.5, 4)
    text("S T O R M W I R E    /    T E L E X      08", 0, -184, 24.5, 17, gold, 301)
    for side in (-1, 1):
        screw(side * 164, -184, 24, 4, brass, old)
    # Ink ribbon and two winding reels.
    box("Return carriage", 0, 247, 24, 1013, 71, 79, enamel, 12, 27)
    cyl("Bright rail", 0, 212, 72, 6, 923, nickel, 0.6, "x")
    box("Carbon ribbon", 0, 220, 90, 853, 12, 3, vinyl, 0.5)
    box("Vermilion ribbon", 0, 224, 91, 853, 5, 2, wire_red, 0.5)
    for side in (-1, 1):
        x = 443 * side
        for radius, z, depth, mat in (
            (49, 65, 38, black),
            (46, 87, 6, old),
            (39, 94, 11, rubber),
            (44, 101, 5, steel),
            (15, 109, 12, brass),
            (7, 117, 5, black),
        ):
            cyl("Ribbon spool", x, 233, z, radius, depth, mat, 1.4)
        for i in range(6):
            a = i * pi / 3
            cyl("Reel aperture", x + 28 * cos(a), 233 + 28 * sin(a), 104, 7, 1, dark, 0.15, n=18)
        ring(x, 233, 104, 41, 1, brass)
        screw(x, 233, 120, 4, brass)
    cyl("Steel guide rail", 0, 218, 100, 2.1, 809, nickel, 0.35, "x")
    for i in range(-1, 2):
        x = 264 + 26.5 * i
        cyl("Fuse ring", x, 236, 68, 11, 16, brass, 2)
        cyl("Fuse glass", x, 236, 78, 7, 7, ebony, 2)
    text("POWER    /    24 V", -257, 237, 64, 11, gold, 95)


def gauge():
    x = plan["gauge"]["x"]
    y = plan["gauge"]["y"]
    for r, z, d, mat in (
        (141, -78, 103, black),
        (137, -38, 31, steel),
        (126, -19, 15, old),
        (115, -8, 22, brass),
        (103, -5, 10, black),
        (98, 2, 3, dial),
    ):
        cyl("Pressure gauge", x, y, z, r, d, mat, min(5, d * 0.27))
    ring(x, y, 6, 109, 2.1, shine)
    ring(x, y, 5, 94, 1.6, old)
    ring(x, y, 5, 68, 0.65, ink, "z", 96, 252, 144)
    ring(x, y, 5, 88, 2.5, red, "z", 26, 51, -15)
    for i in range(37):
        a = -126 + 7 * i
        u, v = sin(rad(a)), -cos(rad(a))
        col = ink if i < 29 else red
        box(
            "Index",
            x + 78 * u,
            y + 78 * v,
            4.1,
            2.4 if i % 6 == 0 else 1.1,
            16 if i % 6 == 0 else 7,
            0.6,
            col,
            roll=a,
        )
        if i % 6 == 0:
            text(str(i * 5), x + 54 * u, y + 54 * v, 4.9, 15, col)
    text("WPM", x, y + 39, 5, 16, ink, 37)
    text("S W - 0 8", x, y + 60, 5, 9, ink)
    for i in range(10):
        a = i * pi / 5
        screw(x + 123 * cos(a), y + 123 * sin(a), -10, 5, nickel, black)
    for side in (-1, 1):
        screw(x + 31 * side, y + 16, 4.5, 3, old, ink)
    cyl("Pivot", x, y, 6, 8, 5, old, 1)
    # Operator's contact switch and its porcelain dial.
    box("Double throw switch", x, 207, -23, 187, 109, 31, old, 6, 12)
    box("Switch body", x, 207, -4, 179, 102, 15, enamel, 5, 10)
    corners(x, 207, 4, 154, 79, 4)
    text("L I N E", x, 177, 4, 14, cream)
    for i in (-1, 1):
        sx = x + 42 * i
        cyl("Collar", sx, 216, 6, 27, 13, brass, 2, n=8)
        cyl("Insulation", sx, 216, 15, 22, 15, vinyl, 3)
        cyl("Coil", sx, 216, 27, 12, 16, steel, 1)
        for j in range(9):
            cyl("Jack", sx, 216, 36 + j * 5, 16 - abs(j - 4), 3.6, black if j % 2 else rubber, 1)
        braid(
            [
                (sx, 216, 77),
                (sx + i * 11, 226, 126),
                (sx + i * 51, 317, 177),
                (sx + i * 23, 366, 283),
                (sx - 19 * i, 341, 473),
                (sx - 130 * i, 397, 669),
            ],
            i > 0,
        )


wheel = []


def counter():
    x = plan["tubes"]["x"]
    y = plan["tubes"]["y"]
    box("Counter rim", x, y, -34, 205, 171, 64, old, 14, 26)
    box("Gasket", x, y, -14, 187, 153, 39, black, 8, 22)
    box("Mask", x, y, 2, 179, 144, 14, brass, 5, 21)
    box("Glass", x, y, 7, 169, 134, 11, black, 4, 18)
    for side in (-1, 1):
        tx = x + 34 * side
        cyl("Tube base", tx, y + 49, 11, 26, 19, old, 3, "y")
        for j in range(5):
            cyl("Contact", tx - 16 + j * 8, y + 36, 16, 2.5, 11, nickel, 0.5, "y")
        box("Smoke glass", tx, y - 3, 14, 57, 99, 11, ebony, 4, 23)
        for i in range(6):
            box("Screen wires", tx - 19 + i * 7.6, y - 5, 20, 1, 76, 0.5, old, 0.17)
        tube(
            [(tx - 20, y + 25, 20), (tx - 20, y - 22, 20), (tx - 18, y - 36, 20), (tx - 9, y - 43, 20)],
            1.4,
            brass,
        )
        for s in (-1, 1):
            screw(x + side * 77, y + 58 * s, 12, 4.5, brass)
    box("Brass plate", x, y - 108, -22, 193, 38, 27, brass, 4, 6)
    box("Lettering ground", x, y - 108, -6, 172, 29, 6, black, 2, 3)
    text("B E L L S   /   O N   L I N E", x, y - 108, -1, 13, gold, 142)
    for side in (-1, 1):
        screw(x + side * 90, y - 108, -7, 3, steel)
    # Compact emergency vent wheel in front of a scale.
    y = 178
    cyl("Escutcheon", x, y, -31, 97, 47, steel, 7)
    cyl("Dial plate", x, y, -10, 88, 21, old, 3)
    ring(x, y, 1, 85, 1.6, brass)
    for i in range(28):
        a = i * 10 - 135
        box(
            "Valve mark",
            x + 74 * sin(rad(a)),
            y - 74 * cos(rad(a)),
            1,
            1.9,
            13 if i % 3 == 0 else 6,
            1,
            cream,
            0.3,
            roll=a,
        )
    cyl("Wheel spindle", x, y, 17, 22, 49, nickel, 2)
    fixed = set(bpy.data.objects)
    for i in range(5):
        a = (i + 0.4) * 2 * pi / 5
        bar((x, y, 19), (x + 54 * cos(a), y + 54 * sin(a), 62), 8, red, 2)
        cyl("Grip", x + 58 * cos(a), y + 58 * sin(a), 62, 13, 25, red, 7)
    ring(x, y, 63, 58, 11, red)
    cyl("Washer", x, y, 40, 25, 15, red, 3)
    cyl("Nut", x, y, 53, 15, 15, nickel, 2, n=6)
    cyl("Shaft", x, y, 61, 9, 3, steel, 1)
    for el in set(bpy.data.objects) - fixed:
        wheel.append((el, el.location.copy(), el.rotation_euler.to_matrix()))
    text("A I R", x, y + 67, 2, 16, gold)
    for j in range(2):
        sx = x + 142 + j * 26
        tube(
            [
                (sx, -117, -100),
                (sx, 5, -71),
                (sx + 6, 109, -48),
                (sx - 33, 223, -23),
                (sx - 65, 263, 17),
                (sx - 63, 292, 57),
            ],
            9,
            copper if j == 0 else steel,
        )


def instruments():
    for i in (-1, 1):
        x = i * 682
        box("Instrument rack", x, 122, -225, 330, 527, 216, iron, 33, 51)
        box("Flanged seam", x, 104, -138, 318, 497, 100, brass, 12, 38)
        box("Enamel housing", x, 106, -121, 310, 490, 114, enamel, 22, 37)
        box("Access lid", x, 90, -71, 286, 457, 21, jade, 8, 34)
        box("Lower rail", x, 300, -29, 315, 37, 131, back, 9, 17)
        for j in range(4):
            box("Case vents", i * 791, 71 + j * 32, -54, 44, 16, 8, dark, 3, 7)
            box("Fin", i * 790, 64 + j * 32, -45, 46, 9, 18, iron, 2.5, 4)
        for y in (-114, 275):
            screw(i * 797, y, -59, 8, nickel, old)
        for j in range(6):
            cyl("Sockets", i * (548 + 30 * j), 307, 30, 8, 16, steel, 2)
    gauge()
    counter()


keys = plan["keys"]


def render_keys():
    # Four sampled positions along the real plunger axis. Only the active
    # key's cell is composited in the browser. Render the keyboard crop only.
    size_x, size_y = scene.render.resolution_x, scene.render.resolution_y
    x = (plan["width"] - keys["width"]) / 2
    y = plan["height"] / 2 + keys["top"]
    scene.render.use_border = True
    scene.render.use_crop_to_border = True
    scene.render.border_min_x = x / plan["width"]
    scene.render.border_max_x = (x + keys["width"]) / plan["width"]
    scene.render.border_min_y = 1 - (y + keys["height"]) / plan["height"]
    scene.render.border_max_y = 1 - y / plan["height"]
    for f in range(1, keys["levels"] + 1):
        for ob, at, up in moving:
            ob.location = at - up * (0.0095 * f / keys["levels"])
        render("plunger-" + str(f))


def fittings():
    for side in (-1, 1):
        # Live/release drivers on either side of the print carriage.
        sx = side * 122
        box("Carriage rack", sx, 239, 70, 146, 17, 19, black, 2, 6)
        for i in range(23):
            box("Rack tooth", sx - 65 + i * 6, 238, 80, 2.6, 9, 4, brass, 0.75, roll=8 * side)
        box("Rack end", sx - 76, 239, 74, 14, 19, 21, old, 3, 4)
        box("Rack end", sx + 76, 239, 74, 14, 19, 21, old, 3, 4)
        for x in (281, 322):
            screw(x * side, 205, 20, 4, brass, steel)
        for j in (0, 1):
            box("Bracket", side * 515, 37 + 104 * j, 6, 30, 69, 21, old, 6, 12)
            for dy in (-20, 20):
                screw(side * 515, 37 + 104 * j + dy, 18, 7, steel, brass, False)
        box("Deck cleat", side * 829, 215, 19, 68, 93, 110, black, 8, 13)
        screw(side * 833, 225, 75, 11, steel, brass, False)
        # Riveted top flange.
        for x, y in ((847, -481), (903, -382), (925, -286), (927, -183)):
            screw(side * x, y, -337, 13, steel, old, False)
    # Return crank and protective gooseneck over the left shoulder.
    cyl("Right crank", 491, -135, 51, 16, 97, steel, 4, "z")
    cyl("Right crank handle", 491, -135, 107, 21, 17, vinyl, 5)
    screw(491, -135, 116, 7, brass)
    # A flat return lever bent from a strip, ending in a burnt Bakelite grip.
    shoulder = [
        (-103, 46),
        (-62, 46),
        (-36, 42),
        (-21, 38),
        (-8, 32),
        (9, 20),
        (27, -5),
        (38, -10),
        (41, -1),
        (25, 19),
        (9, 34),
        (-15, 48),
        (-43, 56),
        (-72, 60),
        (-103, 61),
    ]
    prism("Return tang", (-520, -133, 67), shoulder, 11, old, 2.0)
    tube([(-483, -130, 74), (-510, -161, 74), (-551, -180, 74), (-623, -186, 74)], 1.4, shine)
    cyl("Carrier joint", -486, -135, 37, 16, 65, old, 2)
    screw(-486, -135, 74, 8, brass)
    grip = lathe_mesh(
        "Celluloid grip",
        [([(0, -45), (17, -45), (23, -41), (24, -35), (20, -14), (17, 17), (16, 43), (0, 43)], True)],
        vinyl,
        52,
    )
    place_mesh("Return handle", grip, (-666, -186, 66), "x")
    for x, r in ((-708, 23), (-700, 22), (-630, 16), (-624, 18), (-619, 19)):
        cyl("Lever binding", x, -186, 66, r, 4 if x in (-708, -619) else 2, brass, 0.85, "x")
    for x in range(-693, -641, 4):
        ring(x, -186, 66, 21.5 - (x + 693) * 0.09, 0.83, black, "x", 40)
    for i in (-1, 1):
        # Reserve line under the casting, secured with several turned unions.
        x = 626 * i
        tube(
            [
                (x, 240, -76),
                (x, 301, -36),
                (x, 331, 25),
                (x - 49 * i, 357, 81),
                (x - 102 * i, 336, 189),
                (x - 157 * i, 331, 366),
                (x - 183 * i, 314, 405),
                (x - 251 * i, 304, 407),
            ],
            13,
            copper,
        )
        for j in range(6):
            cyl(
                "Coupling", x - i * 88, 347, 118 + j * 9, 22 - j, 7, old if j % 2 else brass, 1, "z", 12
            )
    # Lubrication panel.
    x = -763
    box("Service badge", x, 152, -37, 84, 107, 18, old, 4, 6)
    box("Sign", x, 156, -26, 76, 99, 6, black, 2, 4)
    text("SW", x, 118, -20, 22, cream)
    text("08", x, 150, -20, 54, cream)
    text("SERIES", x, 177, -20, 12, gold)
    corners(x, 152, -21, 63, 86, 2.6)
    for i in range(5):
        box("Slots", 784, 33 + i * 19, -28, 41, 12, 7, black, 2, 3)
        box("Lips", 784, 32 + i * 19, -24, 41, 4, 8, steel, 1.5)


def crop(rect):
    w, h = plan["width"], plan["height"]
    mid_x, mid_y = 0.5 + rect["x"] / w, 0.5 - rect["y"] / h
    scene.render.use_border = True
    scene.render.use_crop_to_border = True
    scene.render.border_min_x = mid_x - rect["w"] * 0.5 / w
    scene.render.border_max_x = mid_x + rect["w"] * 0.5 / w
    scene.render.border_min_y = mid_y - rect["h"] * 0.5 / h
    scene.render.border_max_y = mid_y + rect["h"] * 0.5 / h


def safety_valve():
    ref = plan["air"]
    crop(ref)
    pivot = point(plan["tubes"]["x"], 178, 62)
    for i in range(1, ref["frames"]):
        delta = Matrix.Rotation(2 * pi * i / (ref["frames"] * 5), 3, "Y")
        for obj, loc, rot in wheel:
            obj.location = pivot + delta @ (loc - pivot)
            obj.rotation_euler = (delta @ rot).to_euler()
        render("valve-" + str(i))


def chime():
    rect = plan["chime"]
    crop(rect)
    center, parts = hammer
    for i in range(1, rect["frames"]):
        angle = rad(23 * i / (rect["frames"] - 1))
        rotation = Matrix.Rotation(angle, 3, "Y")
        for obj, loc, matrix in parts:
            obj.location = center + rotation @ (loc - center)
            obj.rotation_euler = (rotation @ matrix).to_euler()
        render("chime-" + str(i))


def moving_guide():
    # Render only the slider. Keep off-camera surroundings in its reflections.
    for ob in list(scene.objects):
        if ob.type not in ["LIGHT", "CAMERA"]:
            ob.visible_camera = False
    crop(plan["guide"])
    box("Carriage shoe", 0, 216, 104, 52, 21, 18, old, 3, 7)
    box("Scale", 0, 217, 115, 46, 13, 8, steel, 2, 5)
    for i in (-1, 1):
        box("Ribbon guard", i * 19, 208, 114, 9, 27, 9, brass, 2, 4, roll=18 * i)
        screw(i * 18, 213, 121, 3.5, nickel)
        box("Foot", i * 24, 222, 114, 10, 5, 11, nickel, 1.8, 2)
    box("Red index", 0, 206, 122, 5, 23, 4, red, 1)
    box("Pointer tip", 0, 195, 122, 6, 6, 4, red, 0.5, 0.5, roll=45)
    render("guide")


def render(name):
    scene.render.filepath = str(args.out / (name + ".png"))
    print("Rendering", len(scene.objects), "objects to", scene.render.filepath)
    bpy.ops.render.render(write_still=True)


setup()
hull()
printer()
instruments()
moving = keyboard(keys)
fittings()
keepsake(ROOT / "assets/keepsake.png")
hammer = bell()
if args.save:
    bpy.ops.wm.save_as_mainfile(filepath=str(args.out / "station.blend"))
if args.shot in ("whole", "all"):
    render("station")
if args.shot in ("keys", "all"):
    render_keys()
if args.shot in ("air", "all"):
    safety_valve()
if args.shot in ("chime", "all"):
    chime()
if args.shot in ("guide", "all"):
    moving_guide()
