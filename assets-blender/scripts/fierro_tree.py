"""Prepare the CC0 catalogue source in FIERRO_TREE_SOURCE for tactical distance.
Run in Blender after downloading the files listed in villalar/tree-source.json.
"""
import bpy, os
from pathlib import Path
root=Path(__file__).resolve().parents[2]
source=Path(os.environ.get('FIERRO_TREE_SOURCE','/tmp/v14-tree'))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source/'tree_small_02.gltf'))
obj=next(o for o in bpy.context.selected_objects if o.type=='MESH')
bpy.context.view_layer.objects.active=obj
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
def leaf_lod(ob):
    # Collapse each disconnected leaf to its outline, never collapse the whole canopy.
    # A global area-based decimator preferentially deletes the small outer leaves.
    import numpy as np
    import math, random
    mesh=ob.data
    vertices=np.empty(len(mesh.vertices)*3);mesh.vertices.foreach_get('co',vertices)
    vertices=vertices.reshape(-1,3)
    edges=np.empty(len(mesh.edges)*2,dtype=np.int32);mesh.edges.foreach_get('vertices',edges)
    parent=list(range(len(vertices)))
    def root(i):
        while parent[i]!=i:
            parent[i]=parent[parent[i]];i=parent[i]
        return i
    for a,b in edges.reshape(-1,2):
        ra,rb=root(a),root(b)
        if ra!=rb:parent[rb]=ra
    labels=np.array([root(i) for i in range(len(vertices))])
    order=labels.argsort();groups=np.split(order,np.flatnonzero(np.diff(labels[order]))+1)
    vertex_uv=np.zeros((len(vertices),2))
    loop_ids=np.empty(len(mesh.loops),dtype=np.int32);mesh.loops.foreach_get('vertex_index',loop_ids)
    loop_uv=np.empty(len(mesh.loops)*2);mesh.uv_layers.active.data.foreach_get('uv',loop_uv)
    vertex_uv[loop_ids]=loop_uv.reshape(-1,2)
    points=[];polygons=[];uvs=[];randomizer=random.Random(152104)
    for group in groups:
        if len(group)<4 or randomizer.random()>.72:continue
        xyz=vertices[group];center=xyz.mean(0)
        _,axes=np.linalg.eigh((xyz-center).T@(xyz-center))
        flat=(xyz-center)@axes[:,-2:]
        picks=[]
        for angle in np.linspace(0,2*math.pi,8,endpoint=False):
            idx=int(np.argmax(flat@np.array([math.cos(angle),math.sin(angle)])))
            if idx not in picks:picks.append(idx)
        if len(picks)<3:continue
        picks.sort(key=lambda i:math.atan2(flat[i,1],flat[i,0]))
        polygons.append(tuple(range(len(points),len(points)+len(picks))))
        points.extend(xyz[picks]);uvs.extend(vertex_uv[group[picks]])
    replacement=bpy.data.meshes.new('Hojas con contorno conservado')
    replacement.from_pydata(points,[],polygons);replacement.materials.append(mesh.materials[0])
    layer=replacement.uv_layers.new();layer.data.foreach_set('uv',[c for uv in uvs for c in uv])
    ob.data=replacement
    print('Hojas LOD:',len(points),'vertices,',len(polygons),'hojas')

for ob in list(bpy.context.selected_objects):
 if ob.type!='MESH': continue
 name=ob.data.materials[0].name
 print(name,len(ob.data.polygons),tuple(ob.dimensions))
 bpy.context.view_layer.objects.active=ob
 if 'leaves' in name:
  leaf_lod(ob)
 else:
  dec=ob.modifiers.new('Silueta táctica 16 m','DECIMATE');dec.ratio=.08
  bpy.ops.object.modifier_apply(modifier=dec.name)
 for p in ob.data.polygons:p.use_smooth='leaves' not in name
 ob.name='Copa natural' if 'leaves' in name else 'Corteza natural'
# Retain geometry leaves, no alpha cards. Neutral broadleaf reconstruction, scaled at placement.
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets-blender/environments/arbol-ribera.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'assets-blender/external/villalar/arbol-ribera.glb'),export_format='GLB',export_image_format='JPEG',export_jpeg_quality=90)
