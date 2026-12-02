"""Small mesh builders shared by the authored Blender collections."""
from math import cos, sin, tau
import bpy
import numpy as np

SURFACES = ("soil", "limestone", "slate", "adobe", "wood", "tile", "lime", "iron",
            "olive", "leaf", "cypress", "cloth", "skin", "leather", "sand", "water")
PALETTE = (
    (0.50, .40, .28), (.58, .54, .45), (.41, .40, .36), (.64, .48, .34),
    (.37, .27, .18), (.59, .31, .22), (.73, .67, .54), (.30, .32, .31),
    (.30, .34, .20), (.42, .44, .25), (.23, .29, .20), (.31, .37, .37),
    (.65, .43, .32), (.37, .24, .18), (.60, .51, .37), (.28, .36, .34),
)


def create_atlas():
    """Deterministic weathered albedo atlas with a mip-safe margin on each swatch."""
    size = 256
    rng = np.random.default_rng(349)
    pixels = np.ones((size * 4, size * 4, 4), dtype=np.float32)
    y, x = np.indices((size, size))
    for index, base in enumerate(PALETTE):
        noise = rng.normal(0, .027, (size, size))
        noise += .028 * np.sin(.09 * x + np.sin(.032 * y) * 2)
        noise += .037 * np.sin(.043 * (x + y) + 2 * np.cos(.026 * x - .012 * y))
        noise += .017 * np.sin(.51 * y + .33 * x)
        if SURFACES[index] in ("wood", "leather"):
            noise += .037 * np.sin(.16 * x + .24 * np.cos(.082 * y) + .05 * y)
            noise += .021 * np.cos(.57 * x + .05 * y)
        if SURFACES[index] in ("limestone", "slate", "adobe", "lime"):
            noise -= (rng.random((size, size)) > .968) * .075
        if SURFACES[index] == "cloth":
            noise += .012 * (np.cos(x * 1.48) + np.cos(y * 1.23))
        row, col = divmod(index, 4)
        pixels[row*size:(row+1)*size, col*size:(col+1)*size, :3] = np.clip(
            np.asarray(base) + noise[..., None], 0, 1)
    image = bpy.data.images.new("Atlas Barranco · albedo", width=size*4, height=size*4, alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    material = bpy.data.materials.new("Barranco | atlas PBR")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .88
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Patina"
    multiply = nodes.new("ShaderNodeMixRGB")
    multiply.blend_type = "MULTIPLY"
    multiply.inputs[0].default_value = 1
    links = material.node_tree.links
    links.new(texture.outputs["Color"], multiply.inputs[1])
    links.new(color.outputs["Color"], multiply.inputs[2])
    links.new(multiply.outputs[0], shader.inputs["Base Color"])
    return material


class Mesh:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.styles = []

    def face(self, points, surface, shade=1, group=None):
        start = len(self.vertices)
        self.vertices.extend(points)
        self.faces.append(tuple(range(start, len(self.vertices))))
        self.styles.append((surface, min(1, max(.13, shade)), group))

    def prism(self, lower, upper, surface, shade=1, group=None, caps=True):
        count = len(lower)
        for i in range(count):
            j = (i + 1) % count
            self.face((lower[i], lower[j], upper[j], upper[i]), surface, shade, group)
        if caps:
            self.face(tuple(reversed(lower)), surface, shade*.83, group)
            self.face(upper, surface, shade, group)

    def box(self, x, y, z, width, depth, height, surface, shade=1, angle=0, cut=0, group=None):
        a, b = width/2, depth/2
        if cut:
            cut = min(cut, a*.8, b*.8)
            corners = [(-a+cut,-b), (a-cut,-b), (a,-b+cut), (a,b-cut),
                       (a-cut,b), (-a+cut,b), (-a,b-cut), (-a,-b+cut)]
        else:
            corners = [(-a,-b), (a,-b), (a,b), (-a,b)]
        lower = [(x+u*cos(angle)-v*sin(angle), y+u*sin(angle)+v*cos(angle), z) for u, v in corners]
        self.prism(lower, [(u,v,z+height) for u,v,_ in lower], surface, shade, group)

    def tube(self, start, end, radius, tip, surface, shade=1, sides=7, group=None):
        from mathutils import Vector
        axis = (Vector(end) - Vector(start)).normalized()
        u = axis.cross(Vector((0, 1, 0) if abs(axis.y)<.9 else (1, 0, 0))).normalized()
        v = axis.cross(u)
        ring = [(cos(i*tau/sides)*u + sin(i*tau/sides)*v) for i in range(sides)]
        self.prism([tuple(Vector(start)+radius*r) for r in ring],
                   [tuple(Vector(end)+tip*r) for r in ring], surface, shade, group)

    def profile(self, rings, surface, shade=1, sides=10, group=None):
        outlines = [[(x+rx*cos(i*tau/sides), y+ry*sin(i*tau/sides), z)
                     for i in range(sides)] for x,y,z,rx,ry in rings]
        for index, (lower, upper) in enumerate(zip(outlines, outlines[1:])):
            self.prism(lower, upper, surface, shade*(.94+.06*(index%2)), group, caps=False)
        self.face(tuple(reversed(outlines[0])), surface, shade, group)
        self.face(outlines[-1], surface, shade, group)

    def object(self, name, collection, material=None):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        data.update()
        obj = bpy.data.objects.new(name, data)
        collection.objects.link(obj)
        if material is None:
            return obj
        data.materials.append(material)
        data.uv_layers.new(name="Atlas")
        data.color_attributes.new(name="Patina", type="FLOAT_COLOR", domain="CORNER")
        uvs = np.zeros((len(data.loops), 2), dtype=np.float32)
        colors = np.ones((len(data.loops), 4), dtype=np.float32)
        weights = {}
        for polygon, (surface, shade, group) in zip(data.polygons, self.styles):
            tile = SURFACES.index(surface)
            row, col = divmod(tile, 4)
            axis = max(range(3), key=lambda index: abs(polygon.normal[index]))
            axes = [i for i in range(3) if i != axis]
            coords = [self.vertices[i] for i in polygon.vertices]
            starts = [min(v[i] for v in coords) for i in axes]
            spans = [max(.05, max(v[i] for v in coords)-start) for i,start in zip(axes,starts)]
            for loop, co in zip(polygon.loop_indices, coords):
                offset = [.055 + .89 * (co[a]-b)/c for a,b,c in zip(axes,starts,spans)]
                uvs[loop] = ((col+offset[0])/4, (row+offset[1])/4)
                colors[loop, :3] = (shade, shade*.985, shade*.96)
            if group:
                weights.setdefault(group, set()).update(polygon.vertices)
        data.uv_layers["Atlas"].uv.foreach_set("vector", uvs.ravel())
        data.color_attributes["Patina"].data.foreach_set("color", colors.ravel())
        for name, ids in weights.items():
            obj.vertex_groups.new(name=name).add(sorted(ids), 1, "REPLACE")
        return obj
