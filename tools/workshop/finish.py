"""Cycles finishes for saltwater-worn metal, glass and Bakelite."""

import bpy


def rgb(hexcode):
    s = hexcode.lstrip("#")
    return tuple(((int(s[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)) + (1,)


def scale_color(c, factor):
    return tuple(v * factor for v in c[:3]) + (1,)


def material(name, tint, metal, rough, grain=0, wear=0, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    new = tree.nodes.new
    wire = tree.links.new
    bs = tree.nodes.get("Principled BSDF")
    color = rgb(tint)
    bs.inputs["Base Color"].default_value = color
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Roughness"].default_value = rough
    if glow:
        bs.inputs["Emission Color"].default_value = color
        bs.inputs["Emission Strength"].default_value = glow
    if grain:
        pos = new("ShaderNodeNewGeometry").outputs["Position"]

        def noise(scale, detail):
            n = new("ShaderNodeTexNoise")
            n.inputs["Scale"].default_value = scale
            n.inputs["Detail"].default_value = detail
            n.inputs["Roughness"].default_value = 0.69
            wire(pos, n.inputs["Vector"])
            return n.outputs["Fac"]

        def gradient(value, a, ca, b, cb):
            node = new("ShaderNodeValToRGB")
            first, last = node.color_ramp.elements
            first.position, first.color = a, ca
            last.position, last.color = b, cb
            wire(value, node.inputs[0])
            return node.outputs["Color"]

        stain = noise(14, 5)
        fleck = noise(280, 3)
        surface = gradient(
            stain,
            0.27,
            scale_color(color, 1 - grain * 0.74),
            0.72,
            scale_color(color, 1 + grain * 0.85),
        )
        scratches = gradient(fleck, 0.3, (rough * 0.63,) * 3 + (1,), 0.75, (rough * 1.32,) * 3 + (1,))
        wire(scratches, bs.inputs["Roughness"])
        micro = new("ShaderNodeBump")
        micro.inputs["Distance"].default_value = 0.00037
        micro.inputs["Strength"].default_value = grain * 0.5
        wire(fleck, micro.inputs["Height"])
        wire(micro.outputs["Normal"], bs.inputs["Normal"])
        if wear:
            geo = new("ShaderNodeNewGeometry")
            # Convex edges of the casting lose paint first. Break wear up with oxide pits.
            edge = new("ShaderNodeMath")
            edge.operation = "MULTIPLY_ADD"
            wire(geo.outputs["Pointiness"], edge.inputs[0])
            edge.inputs[1].default_value = 4.95
            edge.inputs[2].default_value = -2.475
            mix = new("ShaderNodeMath")
            mix.operation = "ADD"
            wire(edge.outputs[0], mix.inputs[0])
            wire(noise(168, 3), mix.inputs[1])
            mask = gradient(mix.outputs[0], wear - 0.025, (0, 0, 0, 1), wear + 0.019, (1, 1, 1, 1))
            worn = new("ShaderNodeMixRGB")
            wire(mask, worn.inputs[0])
            wire(surface, worn.inputs[1])
            wire(gradient(stain, 0.42, rgb("4f2a19"), 0.59, rgb("94805b")), worn.inputs[2])
            surface = worn.outputs[0]
        wire(surface, bs.inputs["Base Color"])
    return mat


iron = material("Hot rolled plate", "293034", 0.8, 0.48, 0.9, 0.84)
back = material("Paint in the shadows", "13242a", 0.38, 0.53, 0.85, 0.856)
steel = material("Gunmetal / oiled steel", "454746", 0.87, 0.32, 0.8)
nickel = material("Brushed nickel", "afb6ab", 0.9, 0.26, 0.45)
black = material("Blackened iron", "181917", 0.58, 0.39, 0.4)
enamel = material("Chipped petrol enamel", "213e42", 0.57, 0.31, 0.96, 0.767)
jade = material("Lamp reflected in old enamel", "374b48", 0.57, 0.35, 0.99, 0.785)
brass = material("Satin brass", "c28741", 0.84, 0.33, 0.7)
shine = material("Polished edges", "f4ce89", 0.91, 0.23, 0.42)
old = material("Bronze / oxidised", "644225", 0.78, 0.42, 0.96, 0.845)
copper = material("Heat darkened copper", "9c4f29", 0.82, 0.35, 0.8, 0.89)
red = material("Vermilion paint", "9e2011", 0.44, 0.27, 0.89, 0.812)
wire_red = material("Rubber / red oxide", "772815", 0.07, 0.44, 0.62)
rubber = material("Vulcanised seals", "151916", 0.08, 0.56, 0.67)
vinyl = material("Bakelite", "211d19", 0.34, 0.25, 0.55)
cream = material("Ivory", "eed5a0", 0.08, 0.37, 0.43)
type_white = material("Letter inlays", "ffe6ab", 0.06, 0.37, 0.34, glow=0.28)
ink = material("Etching", "27211b", 0.22, 0.58)
gold = material("Gold leaf", "e7bd79", 0.53, 0.34, 0.36, glow=0.16)
dial = material("Backlit dial", "ce9a53", 0.03, 0.64, 0.91, glow=0.32)
ebony = material("Lamp glass at rest", "331710", 0.42, 0.19, 0.26)
bulb = material("Incandescent lamp", "ff9740", 0.12, 0.19, glow=8.5)
dark = material("Void", "070909", 0, 0.77)
bed_steel = material("Keybed steel", "232021", 0.79, 0.5, 0.7)


def glass_material(name):
    # Single-shell Fresnel crystal dome: bypasses shadow/backface rays for clean low-sample legibility.
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    nodes = tree.nodes
    wire = tree.links.new
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    lp = nodes.new("ShaderNodeLightPath")
    geo = nodes.new("ShaderNodeNewGeometry")
    bypass = nodes.new("ShaderNodeMath")
    bypass.operation = "MAXIMUM"
    wire(lp.outputs["Is Shadow Ray"], bypass.inputs[0])
    wire(geo.outputs["Backfacing"], bypass.inputs[1])
    trans = nodes.new("ShaderNodeBsdfTransparent")
    trans.inputs["Color"].default_value = (0.955, 0.97, 0.96, 1.0)
    shadow_trans = nodes.new("ShaderNodeBsdfTransparent")
    shadow_trans.inputs["Color"].default_value = (0.95, 0.958, 0.952, 1.0)
    gloss = nodes.new("ShaderNodeBsdfGlossy")
    gloss.inputs["Color"].default_value = (0.98, 0.99, 1.0, 1.0)
    scuff = nodes.new("ShaderNodeTexNoise")
    scuff.inputs["Scale"].default_value = 95.0
    scuff.inputs["Detail"].default_value = 4.0
    scuff.inputs["Roughness"].default_value = 0.58
    wire(geo.outputs["Position"], scuff.inputs["Vector"])
    rough = nodes.new("ShaderNodeValToRGB")
    first, last = rough.color_ramp.elements
    first.position, first.color = 0.28, (0.032, 0.032, 0.032, 1.0)
    last.position, last.color = 0.78, (0.1, 0.1, 0.1, 1.0)
    wire(scuff.outputs["Fac"], rough.inputs[0])
    wire(rough.outputs["Color"], gloss.inputs["Roughness"])
    fres = nodes.new("ShaderNodeFresnel")
    fres.inputs["IOR"].default_value = 1.435
    mix_surf = nodes.new("ShaderNodeMixShader")
    wire(fres.outputs["Fac"], mix_surf.inputs[0])
    wire(trans.outputs["BSDF"], mix_surf.inputs[1])
    wire(gloss.outputs["BSDF"], mix_surf.inputs[2])
    mix_bypass = nodes.new("ShaderNodeMixShader")
    wire(bypass.outputs[0], mix_bypass.inputs[0])
    wire(mix_surf.outputs["Shader"], mix_bypass.inputs[1])
    wire(shadow_trans.outputs["BSDF"], mix_bypass.inputs[2])
    wire(mix_bypass.outputs["Shader"], out.inputs["Surface"])
    return mat


def key_rim_material():
    # Rolled brass flange: finger-brightened convex lip and aged bronze crimp seam.
    mat = bpy.data.materials.new("Key rolled bezel")
    mat.use_nodes = True
    tree = mat.node_tree
    new = tree.nodes.new
    wire = tree.links.new
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Metallic"].default_value = 0.89
    geo = new("ShaderNodeNewGeometry")
    tint = new("ShaderNodeValToRGB")
    tint.color_ramp.elements[0].position, tint.color_ramp.elements[0].color = 0.45, rgb("835d33")
    tint.color_ramp.elements[1].position, tint.color_ramp.elements[1].color = 0.55, rgb("e8c788")
    mid = tint.color_ramp.elements.new(0.5)
    mid.color = rgb("c59d63")
    wire(geo.outputs["Pointiness"], tint.inputs[0])
    wire(tint.outputs["Color"], bs.inputs["Base Color"])
    rough = new("ShaderNodeValToRGB")
    rough.color_ramp.elements[0].position, rough.color_ramp.elements[0].color = 0.45, (0.34,) * 3 + (1,)
    rough.color_ramp.elements[1].position, rough.color_ramp.elements[1].color = 0.55, (0.16,) * 3 + (1,)
    wire(geo.outputs["Pointiness"], rough.inputs[0])
    wire(rough.outputs["Color"], bs.inputs["Roughness"])
    grain = new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = 460.0
    grain.inputs["Detail"].default_value = 3.0
    grain.inputs["Roughness"].default_value = 0.62
    wire(geo.outputs["Position"], grain.inputs["Vector"])
    bump = new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.00008
    bump.inputs["Strength"].default_value = 0.15
    wire(grain.outputs["Fac"], bump.inputs["Height"])
    wire(bump.outputs["Normal"], bs.inputs["Normal"])
    return mat


def key_dish_material(name, tint, metal, rough, coat=0.32):
    # Protected enamel/ivory inset under glass with soft recessed perimeter vignette.
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    new = tree.nodes.new
    wire = tree.links.new
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Coat Weight"].default_value = coat
    bs.inputs["Coat Roughness"].default_value = 0.14
    color = rgb(tint)
    tc = new("ShaderNodeTexCoord")
    sep = new("ShaderNodeSeparateXYZ")
    wire(tc.outputs["Object"], sep.inputs["Vector"])
    x2 = new("ShaderNodeMath")
    x2.operation = "MULTIPLY"
    wire(sep.outputs["X"], x2.inputs[0])
    wire(sep.outputs["X"], x2.inputs[1])
    y2 = new("ShaderNodeMath")
    y2.operation = "MULTIPLY"
    wire(sep.outputs["Y"], y2.inputs[0])
    wire(sep.outputs["Y"], y2.inputs[1])
    r2 = new("ShaderNodeMath")
    r2.operation = "ADD"
    wire(x2.outputs[0], r2.inputs[0])
    wire(y2.outputs[0], r2.inputs[1])
    r_norm = new("ShaderNodeMath")
    r_norm.operation = "MULTIPLY"
    r_norm.use_clamp = True
    wire(r2.outputs[0], r_norm.inputs[0])
    r_norm.inputs[1].default_value = 2250.0
    vig = new("ShaderNodeValToRGB")
    vig.color_ramp.elements[0].position, vig.color_ramp.elements[0].color = 0.48, color
    vig.color_ramp.elements[1].position, vig.color_ramp.elements[1].color = 0.98, scale_color(
        color, 0.66
    )
    wire(r_norm.outputs[0], vig.inputs[0])
    pos = new("ShaderNodeNewGeometry").outputs["Position"]
    mottle = new("ShaderNodeTexNoise")
    mottle.inputs["Scale"].default_value = 26.0
    mottle.inputs["Detail"].default_value = 4.0
    mottle.inputs["Roughness"].default_value = 0.6
    wire(pos, mottle.inputs["Vector"])
    tone = new("ShaderNodeValToRGB")
    tone.color_ramp.elements[0].position, tone.color_ramp.elements[0].color = 0.25, scale_color(
        color, 0.88
    )
    tone.color_ramp.elements[1].position, tone.color_ramp.elements[1].color = 0.75, scale_color(
        color, 1.09
    )
    wire(mottle.outputs["Fac"], tone.inputs[0])
    mix_col = new("ShaderNodeMixRGB")
    mix_col.inputs[0].default_value = 0.2
    wire(vig.outputs["Color"], mix_col.inputs[1])
    wire(tone.outputs["Color"], mix_col.inputs[2])
    wire(mix_col.outputs[0], bs.inputs["Base Color"])
    fine = new("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value = 380.0
    fine.inputs["Detail"].default_value = 3.0
    fine.inputs["Roughness"].default_value = 0.65
    wire(pos, fine.inputs["Vector"])
    r_ramp = new("ShaderNodeValToRGB")
    r_ramp.color_ramp.elements[0].position, r_ramp.color_ramp.elements[0].color = 0.3, (
        rough * 0.86,
    ) * 3 + (1,)
    r_ramp.color_ramp.elements[1].position, r_ramp.color_ramp.elements[1].color = 0.75, (
        rough * 1.16,
    ) * 3 + (1,)
    wire(fine.outputs["Fac"], r_ramp.inputs[0])
    wire(r_ramp.outputs["Color"], bs.inputs["Roughness"])
    bump = new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.00006
    bump.inputs["Strength"].default_value = 0.14
    wire(fine.outputs["Fac"], bump.inputs["Height"])
    wire(bump.outputs["Normal"], bs.inputs["Normal"])
    return mat


def space_bakelite_material():
    # Asymmetric object-space thumb polish locked to the moving spacebar.
    mat = bpy.data.materials.new("Worn spacebar bakelite")
    mat.use_nodes = True
    tree = mat.node_tree
    new = tree.nodes.new
    wire = tree.links.new
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Metallic"].default_value = 0.14
    bs.inputs["Coat Roughness"].default_value = 0.085
    tc = new("ShaderNodeTexCoord")
    sep = new("ShaderNodeSeparateXYZ")
    wire(tc.outputs["Object"], sep.inputs["Vector"])

    def lobe(cx, cz, rx, rz, weight):
        dx = new("ShaderNodeMath")
        dx.operation = "SUBTRACT"
        wire(sep.outputs["X"], dx.inputs[0])
        dx.inputs[1].default_value = cx
        nx = new("ShaderNodeMath")
        nx.operation = "DIVIDE"
        wire(dx.outputs[0], nx.inputs[0])
        nx.inputs[1].default_value = rx
        sx = new("ShaderNodeMath")
        sx.operation = "MULTIPLY"
        wire(nx.outputs[0], sx.inputs[0])
        wire(nx.outputs[0], sx.inputs[1])
        dz = new("ShaderNodeMath")
        dz.operation = "SUBTRACT"
        wire(sep.outputs["Z"], dz.inputs[0])
        dz.inputs[1].default_value = cz
        nz = new("ShaderNodeMath")
        nz.operation = "DIVIDE"
        wire(dz.outputs[0], nz.inputs[0])
        nz.inputs[1].default_value = rz
        sz = new("ShaderNodeMath")
        sz.operation = "MULTIPLY"
        wire(nz.outputs[0], sz.inputs[0])
        wire(nz.outputs[0], sz.inputs[1])
        dist = new("ShaderNodeMath")
        dist.operation = "ADD"
        wire(sx.outputs[0], dist.inputs[0])
        wire(sz.outputs[0], dist.inputs[1])
        inv = new("ShaderNodeMath")
        inv.operation = "SUBTRACT"
        inv.use_clamp = True
        inv.inputs[0].default_value = 1.0
        wire(dist.outputs[0], inv.inputs[1])
        soft = new("ShaderNodeMath")
        soft.operation = "POWER"
        wire(inv.outputs[0], soft.inputs[0])
        soft.inputs[1].default_value = 1.65
        scaled = new("ShaderNodeMath")
        scaled.operation = "MULTIPLY"
        wire(soft.outputs[0], scaled.inputs[0])
        scaled.inputs[1].default_value = weight
        return scaled.outputs[0]

    right_thumb = lobe(0.056, -0.008, 0.062, 0.015, 1.0)
    left_thumb = lobe(-0.054, -0.007, 0.048, 0.014, 0.56)
    wear = new("ShaderNodeMath")
    wear.operation = "MAXIMUM"
    wire(right_thumb, wear.inputs[0])
    wire(left_thumb, wear.inputs[1])
    mottle = new("ShaderNodeTexNoise")
    mottle.inputs["Scale"].default_value = 22.0
    mottle.inputs["Detail"].default_value = 4.0
    mottle.inputs["Roughness"].default_value = 0.6
    wire(tc.outputs["Object"], mottle.inputs["Vector"])
    mod_f = new("ShaderNodeMath")
    mod_f.operation = "MULTIPLY_ADD"
    wire(mottle.outputs["Fac"], mod_f.inputs[0])
    mod_f.inputs[1].default_value = 0.45
    mod_f.inputs[2].default_value = 0.78
    wear_mask = new("ShaderNodeMath")
    wear_mask.operation = "MULTIPLY"
    wear_mask.use_clamp = True
    wire(wear.outputs[0], wear_mask.inputs[0])
    wire(mod_f.outputs[0], wear_mask.inputs[1])
    fine = new("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value = 420.0
    fine.inputs["Detail"].default_value = 3.0
    fine.inputs["Roughness"].default_value = 0.65
    wire(tc.outputs["Object"], fine.inputs["Vector"])
    col = new("ShaderNodeMixRGB")
    wire(wear_mask.outputs[0], col.inputs[0])
    col.inputs[1].default_value = rgb("1d1915")
    col.inputs[2].default_value = rgb("39291c")
    wire(col.outputs[0], bs.inputs["Base Color"])
    r_base = new("ShaderNodeMath")
    r_base.operation = "MULTIPLY_ADD"
    wire(wear_mask.outputs[0], r_base.inputs[0])
    r_base.inputs[1].default_value = -0.26
    r_base.inputs[2].default_value = 0.37
    r_var = new("ShaderNodeMath")
    r_var.operation = "MULTIPLY_ADD"
    wire(fine.outputs["Fac"], r_var.inputs[0])
    r_var.inputs[1].default_value = 0.05
    r_var.inputs[2].default_value = -0.025
    r_out = new("ShaderNodeMath")
    r_out.operation = "ADD"
    r_out.use_clamp = True
    wire(r_base.outputs[0], r_out.inputs[0])
    wire(r_var.outputs[0], r_out.inputs[1])
    wire(r_out.outputs[0], bs.inputs["Roughness"])
    coat = new("ShaderNodeMath")
    coat.operation = "MULTIPLY_ADD"
    wire(wear_mask.outputs[0], coat.inputs[0])
    coat.inputs[1].default_value = 0.48
    coat.inputs[2].default_value = 0.12
    wire(coat.outputs[0], bs.inputs["Coat Weight"])
    b_str = new("ShaderNodeMath")
    b_str.operation = "MULTIPLY_ADD"
    wire(wear_mask.outputs[0], b_str.inputs[0])
    b_str.inputs[1].default_value = -0.14
    b_str.inputs[2].default_value = 0.18
    bump = new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.0001
    wire(b_str.outputs[0], bump.inputs["Strength"])
    wire(fine.outputs["Fac"], bump.inputs["Height"])
    wire(bump.outputs["Normal"], bs.inputs["Normal"])
    return mat


def wrist_brass_material():
    # Local Z runs along the X-turned wrist rail; dual palm-rest zones polish brighter.
    mat = bpy.data.materials.new("Palm-worn wrist brass")
    mat.use_nodes = True
    tree = mat.node_tree
    new = tree.nodes.new
    wire = tree.links.new
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Metallic"].default_value = 0.88
    tc = new("ShaderNodeTexCoord")
    sep = new("ShaderNodeSeparateXYZ")
    wire(tc.outputs["Object"], sep.inputs["Vector"])
    az = new("ShaderNodeMath")
    az.operation = "ABSOLUTE"
    wire(sep.outputs["Z"], az.inputs[0])
    dz = new("ShaderNodeMath")
    dz.operation = "SUBTRACT"
    wire(az.outputs[0], dz.inputs[0])
    dz.inputs[1].default_value = 0.165
    nz = new("ShaderNodeMath")
    nz.operation = "DIVIDE"
    wire(dz.outputs[0], nz.inputs[0])
    nz.inputs[1].default_value = 0.095
    nz2 = new("ShaderNodeMath")
    nz2.operation = "MULTIPLY"
    wire(nz.outputs[0], nz2.inputs[0])
    wire(nz.outputs[0], nz2.inputs[1])
    inv = new("ShaderNodeMath")
    inv.operation = "SUBTRACT"
    inv.use_clamp = True
    inv.inputs[0].default_value = 1.0
    wire(nz2.outputs[0], inv.inputs[1])
    palm = new("ShaderNodeMath")
    palm.operation = "POWER"
    wire(inv.outputs[0], palm.inputs[0])
    palm.inputs[1].default_value = 1.4
    col = new("ShaderNodeMixRGB")
    wire(palm.outputs[0], col.inputs[0])
    col.inputs[1].default_value = rgb("a67336")
    col.inputs[2].default_value = rgb("e8c378")
    wire(col.outputs[0], bs.inputs["Base Color"])
    rough = new("ShaderNodeMath")
    rough.operation = "MULTIPLY_ADD"
    wire(palm.outputs[0], rough.inputs[0])
    rough.inputs[1].default_value = -0.21
    rough.inputs[2].default_value = 0.36
    wire(rough.outputs[0], bs.inputs["Roughness"])
    fine = new("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value = 340.0
    fine.inputs["Detail"].default_value = 3.0
    fine.inputs["Roughness"].default_value = 0.65
    wire(tc.outputs["Object"], fine.inputs["Vector"])
    b_str = new("ShaderNodeMath")
    b_str.operation = "MULTIPLY_ADD"
    wire(palm.outputs[0], b_str.inputs[0])
    b_str.inputs[1].default_value = -0.12
    b_str.inputs[2].default_value = 0.2
    bump = new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.0001
    wire(b_str.outputs[0], bump.inputs["Strength"])
    wire(fine.outputs["Fac"], bump.inputs["Height"])
    wire(bump.outputs["Normal"], bs.inputs["Normal"])
    return mat


key_glass = glass_material("Key crystal glass")
key_rim = key_rim_material()
key_dark = key_dish_material("Key enamel dark", "1d1915", 0.14, 0.28, 0.32)
key_ivory = key_dish_material("Key enamel ivory", "ecd39e", 0.05, 0.33, 0.28)
key_red = key_dish_material("Key enamel red", "a62919", 0.16, 0.27, 0.36)
space_bakelite = space_bakelite_material()
wrist_brass = wrist_brass_material()
