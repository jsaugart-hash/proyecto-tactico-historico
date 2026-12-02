import bpy
import numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine="CYCLES"
scene.cycles.device="CPU"
scene.cycles.samples=6
scene.world=bpy.data.worlds.new("Sky")
scene.world.use_nodes=True
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value=(.74,.84,.96,1)
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value=.55
bpy.ops.mesh.primitive_cube_add(size=.9,location=(.31,.15,.45))
bpy.ops.mesh.primitive_plane_add(size=3)
plane=bpy.context.object
mat=bpy.data.materials.new("Muestra")
mat.use_nodes=True
plane.data.materials.append(mat)
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=(.66,.56,.45,1)
tex=mat.node_tree.nodes.new("ShaderNodeTexImage")
mat.node_tree.nodes.active=tex
for name,opts in [("AO",{"type":"AO"}),("Indirecta",{"type":"DIFFUSE","pass_filter":{"INDIRECT"}})]:
    image=bpy.data.images.new(name,64,64,alpha=False,float_buffer=True)
    image.colorspace_settings.name="Non-Color"
    tex.image=image
    bpy.ops.object.bake(**opts)
    rgba=np.empty(64*64*4,np.float32)
    image.pixels.foreach_get(rgba)
    rgb=rgba.reshape(-1,4)[:,:3]
    assert float(rgb.max())>.02
    assert float(rgb.max())-float(rgb.min())>.01
    print(name, "min",float(rgb.min()),"max",float(rgb.max()),"media",float(rgb.mean()),flush=True)
