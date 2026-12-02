"""Generate an original, textured diorama using Blender in background mode."""
import math
from pathlib import Path
import sys

import bpy

output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = 0.88
    return result


sand = material("Terreno", (0.50, 0.32, 0.16))
stone = material("Piedra caliza", (0.68, 0.54, 0.36))
dark = material("Estratos", (0.23, 0.14, 0.09))
roof = material("Terracota", (0.49, 0.12, 0.066))
wood = material("Madera", (0.22, 0.10, 0.044))
leaf = material("Olivo", (0.21, 0.31, 0.13))
pale = material("Hojas claras", (0.32, 0.43, 0.17))
water = material("Agua", (0.07, 0.46, 0.42))

size = 64
image = bpy.data.images.new("Grano de arena", width=size, height=size)
pixels = []
for y in range(size):
    for x in range(size):
        value = 0.66 + ((13 * x + 17 * y + x * y) % 29) / 400
        pixels.extend((value, value * 0.79, value * 0.58, 1))
image.pixels.foreach_set(pixels)
image.pack()
texture = sand.node_tree.nodes.new("ShaderNodeTexImage")
texture.image = image
sand.node_tree.links.new(texture.outputs["Color"], sand.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])


def finish(name, surface):
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(surface)
    return obj


def box(name, location, dimensions, surface, bevel=0.07):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = finish(name, surface)
    obj.scale = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        modifier = obj.modifiers.new("Cantos", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        obj.modifiers.new("Normales", "WEIGHTED_NORMAL")
    return obj


box("Estrato inferior", (0, 0, -0.55), (11, 8, 0.7), dark, 0.24)
box("Terreno", (0, 0, -0.17), (10.9, 7.9, 0.4), sand, 0.21)
box("Casa", (-1.6, 0.7, 0.85), (3.15, 2.45, 1.7), stone)
for side in (-1, 1):
    eave = box("Faldón", (-1.6, 0.7 + side * 0.69, 2.02), (3.45, 1.57, 0.15), roof)
    eave.rotation_euler.x = -side * math.radians(26)
    for index in range(13):
        rib = box("Teja", (-3.15 + index * 0.26, 0.7 + side * 0.69, 2.12), (0.12, 1.58, 0.12), roof, 0.04)
        rib.rotation_euler.x = eave.rotation_euler.x
box("Puerta", (-1.72, -0.54, 0.54), (0.67, 0.12, 1.08), wood)
box("Dintel", (-1.72, -0.63, 1.13), (0.92, 0.25, 0.18), stone)
box("Ventana", (-0.63, -0.55, 0.98), (0.35, 0.11, 0.42), wood)
box("Ventana lateral", (0.0, 0.9, 1.04), (0.12, 0.44, 0.44), wood)
for row in range(2):
    for column in range(7):
        box("Murete", (-4.2 + column * 0.63 + row * 0.17, 2.95, 0.2 + row * 0.28),
            (0.61, 0.49, 0.29), stone, 0.045)
for index in range(6):
    slab = box("Losa", (-1.7 + index * 0.19, -0.98 - index * 0.43, 0.04),
               (0.66, 0.34, 0.11), stone, 0.09)
    slab.rotation_euler.z = index * 0.13

for x, y, height in ((2.65, 1.35, 1.25), (3.85, 2.35, 1.0), (-4.15, -1.75, 0.93)):
    bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=0.18, radius2=0.10, depth=height,
                                    location=(x, y, height * 0.5))
    finish("Tronco", wood)
    for dx, dy, dz, scale, surface in ((0, 0, 0.28, 0.68, leaf), (0.39, 0.11, 0.23, 0.53, pale),
                                       (-0.27, 0.29, 0.14, 0.52, leaf), (-0.17, -0.30, 0.09, 0.5, pale)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=scale,
                                              location=(x + dx, y + dy, height + dz))
        finish("Copa", surface).scale.z = 0.75
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.66, depth=0.48, location=(2.65, -1.4, 0.25))
finish("Brocal", stone)
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.49, depth=0.03, location=(2.65, -1.4, 0.495))
finish("Agua", water)
for x, y in ((-3.1, -2.8), (3.8, -2.6), (0.6, 2.5), (-4.4, 1.1)):
    for i in range(3):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.22 - i * 0.028,
                                              location=(x + i * 0.29, y + 0.1 * (i % 2), 0.12))
        finish("Matorral", leaf if i % 2 == 0 else pale).scale.z = 0.72

result = bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB",
                                   export_apply=True, export_yup=True)
assert "FINISHED" in result and output.read_bytes()[:4] == b"glTF"
print(f"GLB generado: {output} ({output.stat().st_size} bytes)")
