"""Tailor the two faction outfits on the E02.1 rig in its rest coordinates."""
import bpy, math, numpy as np
from pathlib import Path
root=Path(__file__).resolve().parents[2]
chars=root/'assets-blender/characters'
source=root/'assets-blender/external/inbox/rough_linen/rough_linen_diff_1k.jpg'
for team, rgb in [('comuneros',(.55,.049,.10)),('realistas',(.19,.42,.57))]:
    bpy.ops.wm.open_mainfile(filepath=str(chars/'viajero-e021.blend'))
    bpy.context.preferences.filepaths.save_version=0
    rig=bpy.data.objects['Rig_Viajero']
    cape=bpy.data.objects['Capa corta asimétrica']
    if team=='comuneros':
        for vertex in cape.data.vertices:
            drop=min(1,max(0,(1.5-vertex.co.z)/.26))
            vertex.co.x-=.081*drop
            vertex.co.y+=.063*drop
    if team=='realistas':
        with bpy.data.libraries.load(str(chars/'mercader-e01a7.blend')) as (src,dst):
            dst.meshes=[next(n for n in src.meshes if n.startswith('Manto de hombros'))]
        cape.data=dst.meshes[0]
        cape.name='Esclavina del enlace'
    # Tailor the upper fold around the shoulder rather than scaling the rig.
    for vertex in cape.data.vertices:
        shoulder=max(0,1-abs(vertex.co.z-1.39)/.16)
        vertex.co.x*=1+(.12 if team=='realistas' else .075)*shoulder
        vertex.co.z+=.034*shoulder*min(1,abs(vertex.co.x)/.32)
        vertex.co.y+=.018*shoulder*math.sin(9*math.atan2(vertex.co.y,vertex.co.x))
    garment=cape.data.materials[0].copy()
    cape.data.materials.clear();cape.data.materials.append(garment)
    scan=bpy.data.images.load(str(source));scan.scale(512,512)
    pix=np.empty(512*512*4,dtype=np.float32);scan.pixels.foreach_get(pix);arr=pix.reshape((512,512,4))
    lum=arr[:,:,:3].mean(axis=2);tone=np.clip(lum/np.mean(lum),.5,1.8)
    arr[:,:,:3]=tone[:,:,None]*rgb
    # Narrow double woven border, placed at the edge of the garment UV.
    arr[3:7,:,:3]*=.55;arr[10:13,:,:3]*=1.36
    scan.pixels.foreach_set(pix);scan.update()
    scan.filepath_raw=str(root/'assets-blender/external/villalar'/('pano-'+team+'.png'))
    scan.file_format='PNG';scan.save();scan.pack()
    p=garment.node_tree.nodes.get('Principled BSDF')
    tex=garment.node_tree.nodes.new('ShaderNodeTexImage');tex.image=scan
    garment.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color'])
    garment.name='Paño de '+team
    # Soft bias-cut cap. Offset the crown and pinch one side of the brim.
    verts=[];faces=[]
    for j,(z,rx,ry,off) in enumerate([(1.742,.12,.125,0),(1.769,.149,.143,.009),(1.798,.179,.159,.024),(1.832,.159,.145,.031),(1.86,.074,.073,.042)]):
        for i in range(32):
            a=i*math.tau/32;r=1+.031*math.cos(9*a+j*.24)
            verts.append((off+rx*r*math.cos(a),ry*r*math.sin(a),z+.025*math.cos(a)))
            if j:
                k=32*j+i;n=32*j+(i+1)%32;faces.append((k-32,n-32,n,k))
    faces.append(tuple(range(128,160)))
    mesh=bpy.data.meshes.new('Bonete de paño');mesh.from_pydata(verts,[],faces)
    hat=bpy.data.objects.new('Bonete',mesh);bpy.context.collection.objects.link(hat)
    mesh.materials.append(bpy.data.materials['Cuero de roble' if team=='comuneros' else 'Paño índigo'])
    hat.parent=rig;g=hat.vertex_groups.new(name='Head');g.add(list(range(len(verts))),1,'REPLACE')
    mod=hat.modifiers.new('Cabeza','ARMATURE');mod.object=rig
    uv=mesh.uv_layers.new()
    for loop in mesh.loops:
        x,y,_=verts[loop.vertex_index];uv.data[loop.index].uv=(x*2+.5,y*2+.5)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(chars/(team+'-villalar.blend')),compress=True)
    bpy.ops.export_scene.gltf(filepath=str(root/'client/public/assets/villalar'/(team+'.glb')),export_animation_mode='NLA_TRACKS')
