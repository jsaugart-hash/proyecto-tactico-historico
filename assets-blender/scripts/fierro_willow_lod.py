"""Adapt the packed CC0 branch skeleton to a white-willow study, with opaque LOD leaves."""
import bpy,random,math
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root/'assets-blender/environments/arbol-ribera.blend'))
bpy.context.preferences.filepaths.save_version=0
leaf=next(o for o in bpy.data.objects if o.type=='MESH' and 'Copa' in o.name)
original=leaf.data
for level,keep in [(0,.38),(1,.19)]:
 rng=random.Random(141);vs=[];faces=[]
 for poly in original.polygons:
  if rng.random()>keep:continue
  pts=[original.vertices[i].co for i in poly.vertices];c=sum(pts,Vector())/len(pts)
  axis=max((p-c for p in pts),key=lambda p:p.length).normalized()
  normal=poly.normal.normalized();width=normal.cross(axis).normalized()
  # Lanceolate, silver-green leaves: one folded diamond, no alpha overdraw.
  length=.095 if level==0 else .13
  w=length*.22
  indices=[]
  for p in [c-axis*length,c+width*w,c+axis*length,c-width*w]:indices.append(len(vs));vs.append(tuple(p))
  faces.append(indices)
 mesh=bpy.data.meshes.new('Sauce hojas LOD%d'%level);mesh.from_pydata(vs,[],faces)
 mat=bpy.data.materials.new('Sauce plateado LOD%d'%level);mat.diffuse_color=(.22,.29,.16,1);mat.use_nodes=True
 shader=mat.node_tree.nodes.get('Principled BSDF');shader.inputs['Base Color'].default_value=(.22,.29,.16,1);shader.inputs['Roughness'].default_value=.88
 mesh.materials.append(mat)
 obj=bpy.data.objects.new('Sauce_LOD%d'%level,mesh);bpy.context.collection.objects.link(obj)
bpy.data.objects.remove(leaf,do_unlink=True)
for o in bpy.data.objects:
 if o.type=='MESH' and not o.name.startswith('Sauce'):
  bpy.context.view_layer.objects.active=o
  m=o.modifiers.new('Ramas tácticas','DECIMATE');m.ratio=.55;bpy.ops.object.modifier_apply(modifier=m.name)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets-blender/environments/sauce-ribera.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'assets-blender/external/villalar/sauce-ribera.glb'),export_format='GLB')
