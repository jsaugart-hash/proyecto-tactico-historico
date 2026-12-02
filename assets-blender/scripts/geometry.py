"""Small metric modelling toolkit for the E01A Blender sources."""
import math
import random

import bpy
import numpy as np
from mathutils import Vector

from surfaces import material_relief

RNG = random.Random(1180)
MATERIALS = {}


def material(name, colors, scale=1, roughness=.85, metal=0, grain=1):
    """Make a tileable original colour texture and a glTF-compatible PBR material."""
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*colors, 1)
    mat.use_nodes = True
    mat.use_backface_culling = not (name.startswith("Lino") or name in {"Hierba seca","Olivo","Encina"})
    nodes = mat.node_tree.nodes
    surface = nodes.get("Principled BSDF")
    surface.inputs["Roughness"].default_value = roughness
    surface.inputs["Metallic"].default_value = metal
    image = bpy.data.images.new(name + " · procedural", 256, 256)
    rng = np.random.default_rng(len(MATERIALS) + 1180)
    y, x = np.indices((256, 256))

    def tile_noise(width, height):
        grid = rng.uniform(-1, 1, (height, width))
        px, py = x * width / 256, y * height / 256
        ix, iy = px.astype(int), py.astype(int)
        fx, fy = px - ix, py - iy
        fx, fy = fx * fx * (3 - 2*fx), fy * fy * (3 - 2*fy)
        a = grid[iy, ix]*(1-fx) + grid[iy, (ix+1)%width]*fx
        b = grid[(iy+1)%height, ix]*(1-fx) + grid[(iy+1)%height, (ix+1)%width]*fx
        return a*(1-fy) + b*fy

    noise = (.076*tile_noise(5, 5) + .074*tile_noise(14, 14)
             + .07*tile_noise(43, 43) + .025*rng.normal(size=(256,256)))
    if "Roble" in name:
        noise += .13*tile_noise(8, 39) + .105*tile_noise(18, 83)
    if "Lino" in name or "Paño" in name or "Lana" in name:
        weave = np.cos(np.pi*x/2)*np.cos(np.pi*y/2)
        noise = noise*.65 + weave*.049
    if name in {"Caliza","Mortero","Tierra","Talud","Adobe"}:
        pores = rng.random((256,256))
        noise -= .11 * (pores < .08) + .08 * (pores < .025)
    pixels = np.ones((256, 256, 4), dtype=np.float32)
    pixels[:, :, :3] = np.clip(np.array(colors) * (1 + noise[:, :, None] * grain), 0, 1)
    material_relief(mat,name,pixels[:,:,:3],roughness,len(MATERIALS)+1612)
    image.colorspace_settings.name = 'sRGB'
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    tex = nodes.new("ShaderNodeTexImage")
    tex.name = "Base Color Texture"
    tex.image = image
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Tint"
    mix = nodes.new("ShaderNodeMixRGB")
    mix.name = "Tint Multiply"
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 1
    links = mat.node_tree.links
    links.new(tex.outputs["Color"], mix.inputs[1])
    links.new(color.outputs["Color"], mix.inputs[2])
    links.new(mix.outputs["Color"], surface.inputs["Base Color"])
    MATERIALS[name] = (mat, scale)
    return name


class MeshBatch:
    def __init__(self, name):
        self.name = name
        self.vertices = []
        self.faces = []
        self.slots = {}
        self.attributes = []

    def shape(self, vertices, faces, material_key, tint=1, smooth=False, corner_tints=None):
        start = len(self.vertices)
        self.vertices.extend(vertices)
        if isinstance(tint, (int, float)):
            tint = (tint, tint, tint)
        slot = self.slots.setdefault(material_key, len(self.slots))
        for face in faces:
            self.faces.append(tuple(i + start for i in face))
            colors = [(*corner_tints[i],1) for i in face] if corner_tints else [(*tint,1)] * len(face)
            self.attributes.append((slot, colors, smooth))

    def build(self, collection):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        for key in self.slots:
            mesh.materials.append(MATERIALS[key][0])
        scales = [MATERIALS[key][1] for key in self.slots]
        mesh.uv_layers.new(name="UVMap")
        mesh.color_attributes.new(name="Tint", type="FLOAT_COLOR", domain="CORNER")
        uv_values = np.empty((len(mesh.loops), 2), dtype=np.float32)
        tint_values = np.empty((len(mesh.loops), 4), dtype=np.float32)
        for polygon, (slot, colors, smooth) in zip(mesh.polygons, self.attributes):
            polygon.material_index = slot
            polygon.use_smooth = smooth
            normal = polygon.normal
            axis = max(range(3), key=lambda i: abs(normal[i]))
            scale = scales[slot]
            for li, color in zip(polygon.loop_indices, colors):
                p = self.vertices[mesh.loops[li].vertex_index]
                if axis == 2:
                    coords = (p[0], p[1])
                elif axis == 0:
                    coords = (p[1], p[2])
                else:
                    coords = (p[0], p[2])
                uv_values[li] = ((p[0]+30)/60,(p[1]+30)/60) if scale == 0 else (coords[0]*scale,coords[1]*scale)
                tint_values[li] = color
        mesh.uv_layers["UVMap"].uv.foreach_set("vector", uv_values.ravel())
        mesh.color_attributes["Tint"].data.foreach_set("color", np.clip(tint_values,0,1).ravel())
        obj = bpy.data.objects.new(self.name, mesh)
        collection.objects.link(obj)
        return obj

    def box(self, center, size, key, bevel=0, angle=0, tint=1, bevel_z=True):
        cx, cy, cz = center
        x, y, z = [v / 2 for v in size]
        if bevel:
            b = min(bevel, x * .49, y * .49, z * .49)
            perimeter = [(-x+b,-y),(x-b,-y),(x,-y+b),(x,y-b),
                         (x-b,y),(-x+b,y),(-x,y-b),(-x,-y+b)]
            levels = [(-z,.56),(-z+b,1),(z-b,1),(z,.56)] if bevel_z else [(-z,1),(z,1)]
        else:
            perimeter = [(-x,-y),(x,-y),(x,y),(-x,y)]
            levels = [(-z,1),(z,1)]
        vertices = []
        cos, sin = math.cos(angle), math.sin(angle)
        for h, weight in levels:
            for a, b in perimeter:
                a -= math.copysign(bevel * (1 - weight), a)
                b -= math.copysign(bevel * (1 - weight), b)
                vertices.append((cx + a*cos - b*sin, cy + a*sin + b*cos, cz+h))
        n = len(perimeter)
        faces = [tuple(reversed(range(n)))]
        for row in range(len(levels)-1):
            faces.extend((row*n+i,row*n+(i+1)%n,(row+1)*n+(i+1)%n,(row+1)*n+i) for i in range(n))
        faces.append(tuple((len(levels)-1)*n+i for i in range(n)))
        self.shape(vertices, faces, key, tint)

    def loft(self, rings, key, tint=1, smooth=True):
        n = len(rings[0])
        faces = [tuple(reversed(range(n)))]
        for row in range(len(rings)-1):
            faces.extend((row*n+i,row*n+(i+1)%n,(row+1)*n+(i+1)%n,(row+1)*n+i) for i in range(n))
        faces.append(tuple((len(rings)-1)*n+i for i in range(n)))
        self.shape([v for ring in rings for v in ring], faces, key, tint, smooth)

    def beam(self, a, b, width, key, tint=1, sides=6, end_width=None):
        a, b = Vector(a), Vector(b)
        along = (b-a).normalized()
        u = along.cross(Vector((0, 0, 1)))
        if u.length < .01:
            u = along.cross(Vector((0, 1, 0)))
        u.normalize()
        v = along.cross(u)
        self.loft([[
            tuple(p + (u * math.cos(j*math.tau/sides) + v * math.sin(j*math.tau/sides))*r)
            for j in range(sides)] for p, r in [(a, width/2), (b, (end_width or width)/2)]],
            key, tint, sides > 4)

    def organic(self, center, radii, key, tint=1, segments=11, rows=7, irregular=.12):
        rings = []
        for i in range(rows):
            phi = math.pi*(i/(rows-1)-.5)
            ring = []
            for j in range(segments):
                theta = math.tau*j/segments
                f = 1 + RNG.uniform(-irregular, irregular)
                ring.append((center[0]+radii[0]*max(.014,math.cos(phi))*math.cos(theta)*f,
                             center[1]+radii[1]*max(.014,math.cos(phi))*math.sin(theta)*f,
                             center[2]+radii[2]*math.sin(phi)*f))
            rings.append(ring)
        self.loft(rings, key, tint)


def collection(name):
    result = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(result)
    return result


def export(path, objects, animated=False):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True,
        export_yup=True, export_animations=animated, export_vertex_color="ACTIVE",
        export_animation_mode="NLA_TRACKS", export_draco_mesh_compression_enable=False,
    )
