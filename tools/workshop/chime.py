"""End-of-line bell. Only the striker moves when a printed row ends."""

import bpy
from .form import bar, box, cyl, lathe_mesh, place_mesh, point, ring, screw, tube
from .finish import old, brass, shine, nickel, steel, ink, material


def bell():
    x, lip, z = 602, -165, 53
    cup = material("Spun bell / bronze", "886236", 0.90, 0.246, 0.92, 0.815)
    # Cup is hollow: the camera is just below the turned edge.
    outside = [
        (56, 0),
        (55.7, 5),
        (54, 8),
        (53, 15),
        (51, 21),
        (48, 27),
        (43, 33),
        (35, 40),
        (26, 45),
        (12, 48),
        (7, 48),
    ]
    inside = [(7, 44), (14, 44), (24, 41), (33, 36), (40, 31), (44, 25), (49, 15), (51, 7), (52, 0)]
    surface = lathe_mesh(
        "Rolled gong",
        [
            (outside, True),
            ([outside[-1], inside[0]], False),
            (inside, True),
            ([inside[-1], outside[0]], False),
        ],
        cup,
        88,
    )
    place_mesh("Last character", surface, (x, lip, z), "y")
    ring(x, lip - 1.6, z, 55.9, 1.7, shine, "y")
    ring(x, lip - 6.4, z, 54.7, 0.66, old, "y")
    cyl("Sound post", x, -173, z, 7, 100, steel, 1, "y")
    cyl("Crown washer", x, -216, z, 13, 5, old, 1.7, "y")
    cyl("Knob", x, -223, z, 8, 9, brass, 3, "y")
    cyl("Screw cap", x, -228, z, 5, 2, nickel, 0.7, "y", 6)
    cyl("Sound post foot", x, -153, z, 14, 14, steel, 1.2, "y")
    cyl("Felt", x, -162, z, 16, 7, ink, 2, "y")
    cyl("Riser", x, -142, z, 26, 9, old, 1.5, "y")
    box("Carriage bell bracket", x - 17, -137, 22, 160, 9, 102, old, 2.2, 4)
    box("Gong rail", x - 17, -141, 61, 154, 5, 16, brass, 1.6, 2)
    for sx in [x - 32, x + 31]:
        cyl("Post nut", sx, -146, z, 5, 7, nickel, 1, "y", 6)
    # The offset crank avoids the right edge of the paper roller.
    pivot = (536, -150, 77)
    box("Anchor", pivot[0], -150, 54, 22, 24, 49, steel, 2.4, 5)
    cyl("Pivot", *pivot, 12, 12, brass, 1)
    screw(pivot[0], pivot[1], 86, 5.7, nickel)
    old_parts = set(bpy.data.objects)
    tube([(536, -150, 84), (533, -165, 84), (523, -178, 80), (520, -190, 74)], 3.6, brass)
    bar((520, -190, 74), (528, -190, 65), 4, steel, 0.7)
    cyl("Striker", 528, -190, 65, 9, 16, old, 3, "x")
    for side in (-1, 1):
        cyl("Contact", 528 + side * 7.9, -190, 65, 7, 4, nickel, 1.4, "x")
    return point(*pivot), [
        (ob, ob.location.copy(), ob.rotation_euler.to_matrix())
        for ob in set(bpy.data.objects) - old_parts
    ]
