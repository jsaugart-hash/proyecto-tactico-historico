"""V01.5 tailoring: preserve bone assignments, sockets and all existing clips."""
import bpy,bmesh,math,numpy as np
from mathutils import Matrix,Vector
from pathlib import Path
r=Path(__file__).resolve().parents[2]
for team in ['comuneros','realistas']:
 bpy.ops.wm.open_mainfile(filepath=str(r/'assets-blender/characters'/(team+'-villalar.blend')))
 bpy.context.preferences.filepaths.save_version=0
 for o in bpy.data.objects:
  if o.type!='MESH':continue
  if o.name=='Rostro y capillo':
   bm=bmesh.new();bm.from_mesh(o.data)
   cloth={i for i,m in enumerate(o.data.materials) if 'Paño' in m.name or 'Lana' in m.name}
   bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in cloth],context='FACES')
   bm.to_mesh(o.data);bm.free()
  if o.name=='Bonete':
   for v in o.data.vertices:
    crown=max(0,min(1,(v.co.z-1.742)/.118));v.co.z+=-.082+.105*crown
  if o.name in ['Jubón y cinturón','Mangas y manos']:
   for i,old in enumerate(list(o.data.materials)):
    if 'Paño' not in old.name:continue
    material=old.copy();o.data.materials[i]=material
    image=bpy.data.images.load(str(r/'assets-blender/external/inbox/rough_linen/rough_linen_diff_1k.jpg'),check_existing=False);image.scale(512,512)
    pixels=np.empty(512*512*4,dtype=np.float32);image.pixels.foreach_get(pixels);arr=pixels.reshape(-1,4)
    grain=arr[:,:3].mean(1);grain=np.clip(grain/max(.01,grain.mean()),.65,1.35)
    color=((.60,.49,.32) if o.name=='Mangas y manos' else (.44,.29,.135)) if team=='comuneros' else (.21,.17,.13)
    arr[:,:3]=grain[:,None]*color;image.pixels.foreach_set(pixels);image.update()
    image.filepath_raw=str(r/'assets-blender/external/villalar'/('jubon-v15-'+team+('-mangas' if o.name=='Mangas y manos' else '')+'.png'));image.file_format='PNG';image.save();image.pack()
    shader=material.node_tree.nodes.get('Principled BSDF');tex=material.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image
    material.node_tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])

  # Subdivision adds garment curvature without changing the existing rig.
  if o.name in ['Jubón y cinturón','Mangas y manos','Calzas y botas']:
   for v in o.data.vertices:
    x,y,z=v.co
    if o.name=='Jubón y cinturón':
     chest=max(0,1-abs(z-1.22)/.23);v.co.y*=1+.17*chest
     v.co.x*=1+(.12 if team=='realistas' else .04)*chest
     v.co.y+=.009*math.sin(32*x)*chest
    elif o.name=='Mangas y manos' and z>1.05:
     v.co.y*=1.22 if team=='realistas' else 1.12
    elif o.name=='Calzas y botas' and z<.28:
     v.co.y*=1.10
   sub=o.modifiers.new('Volumen de confección','SUBSURF');sub.levels=1
   bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=sub.name)
  if 'Capa corta' in o.name or 'Esclavina' in o.name:
   for v in o.data.vertices:
    x,y,z=v.co;shoulder=max(0,1-abs(z-1.40)/.20)
    v.co.x*=.70 if team=='realistas' else .85
    # Bring the cloth around the arms rather than out as a horizontal wing.
    v.co.z-=max(0,abs(v.co.x)-.24)*.95
    if y>0:
     v.co.y=max(.23*math.sqrt(max(.01,1-(v.co.x/.33)**2))+.025,.45*y+.035)
     v.co.z-=max(0,y-.08)*.65
    if team=='comuneros' and x<0:v.co.z-=.035*max(0,(1.48-z)/.4)
   sub=o.modifiers.new('Pliegues de paño','SUBSURF');sub.levels=1
   bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=sub.name)
  for mat in o.data.materials:
   if not mat or not mat.use_nodes:continue
   p=mat.node_tree.nodes.get('Principled BSDF')
   if p:p.inputs['Roughness'].default_value=.88 if any(t in mat.name for t in ['Paño','Lino']) else .62 if 'Cuero' in mat.name else .7
 rig=bpy.data.objects['Rig_Viajero'];animation=rig.animation_data;animation.use_nla=False
 meshes=[o for o in bpy.data.objects if o.type=='MESH']
 for action in bpy.data.actions:
  if '_To_' not in action.name:continue
  animation.action=action
  corrections=[]
  for frame in range(int(action.frame_range[0]),int(action.frame_range[1])+1):
   bpy.context.scene.frame_set(frame);bpy.context.view_layer.update()
   graph=bpy.context.evaluated_depsgraph_get()
   low=min((o.matrix_world@v.co).z for o in meshes for v in o.evaluated_get(graph).data.vertices)
   corrections.append((frame,max(0,.012-low)))
  for frame,rise in corrections:
   bpy.context.scene.frame_set(frame)
   if rise:
    hip=rig.pose.bones['Hips'];hip.matrix=Matrix.Translation(Vector((0,0,rise)))@hip.matrix
    hip.keyframe_insert('location',frame=frame,group='Hips')
 animation.action=None;animation.use_nla=True
 bpy.context.scene.frame_set(1)
 bpy.ops.file.pack_all()
 bpy.ops.wm.save_as_mainfile(filepath=str(r/'assets-blender/characters'/(team+'-v015.blend')),compress=True)
 bpy.ops.export_scene.gltf(filepath=str(r/'client/public/assets/villalar'/(team+'.glb')),export_animation_mode='NLA_TRACKS')
