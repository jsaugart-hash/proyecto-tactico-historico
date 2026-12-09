"""Original V01.5.1 anatomy and tailoring on the unchanged gameplay skeleton.
Usage: blender -b -t 2 -P ... -- comuneros|realistas
"""
import bpy, bmesh, math, sys, json
import numpy as np
from pathlib import Path
from mathutils import Vector, Matrix
sys.path.insert(0,str(Path(__file__).parent))
from characters_e01a7 import SkinPart, shell, tube, blend
from geometry import MATERIALS, material, collection, RNG
R=Path(__file__).resolve().parents[2]
team=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'comuneros'
bpy.ops.wm.open_mainfile(filepath=str(R/'assets-blender/characters'/(team+'-v015.blend')))
bpy.context.preferences.filepaths.save_version=0
rig=bpy.data.objects['Rig_Viajero']; signature=[(b.name,list(b.head_local),list(b.tail_local)) for b in rig.data.bones]
real=team=='realistas'; RNG.seed(152151)
MATERIALS.clear()
# Reuse the actual packed material resources, including local CC0 scans.
def bind(key,obj,slot=0,scale=4):
 m=bpy.data.objects[obj].data.materials[slot];MATERIALS[key]=(m,scale);return m
bind('Body','Jubón y cinturón');bind('Sleeve','Mangas y manos');bind('Cape','Esclavina del enlace' if real else 'Capa corta asimétrica',scale=1)
for key,name,scale in [('Linen','Lino crudo',6),('Leather','Cuero de roble',4),('Sole','Cuero de suela',4),('Brass','Latón',4)]:MATERIALS[key]=(bpy.data.materials[name],scale)
material('Skin',(.61,.405,.285),3,.58,0,.14)
material('Lips',(.40,.235,.18),3,.62,0,.10)
material('Hair',(.105,.068,.042),5,.86,0,.2)
material('Eye',(.55,.45,.35),2,.35,0,0)
material('Hat',(.20,.125,.075),5,.92,0,.25)
# Keep original equipment; all visible body and clothing surfaces are rebuilt.
for o in list(bpy.data.objects):
 if o.type=='MESH' and o.name not in ['Zurrón de cuero','Correa cruzada']:bpy.data.objects.remove(o,do_unlink=True)
target=collection('Villalar · anatomía y confección V01.5.1')
parts=[]
def form(p,center,radii,key,bone='Head',segments=20,rows=9):p.form(center,radii,key,bone,segments,rows)
def finish(p):
 o=p.build(target,rig);parts.append(o);return o
# Thorax: waist, pelvis, rib cage, deltoid and clavicular taper. No hidden human torso.
p=SkinPart('Jubón entallado y cinturón')
profile=[(.855,.184,.128),(.88,.193,.139),(.96,.185,.139),(1.04,.163,.126),(1.10,.165,.135),(1.18,.185,.158),(1.27,.205,.157),(1.35,.217,.143),(1.40,.207,.124),(1.44,.151,.093),(1.47,.068,.061)]
shell(p,profile,'Body',[blend('Hips','Spine',min(1,max(0,(z-1.04)/.28))) for z,_,_ in profile],segments=32,folds=.018)
shell(p,[(1.026,.174,.139),(1.068,.173,.140)],'Leather',[{'Hips':1}]*2,segments=32,folds=0)
p.box((.012,-.149,1.049),(.048,.014,.032),'Brass','Hips',bevel=.004)
p.box((.012,-.159,1.049),(.026,.007,.015),'Sole','Hips',bevel=.002)
# Paired front buttons and a restrained linen neckline.
for z in [1.12,1.19,1.26,1.33,1.39]:form(p,(.006,-(float(np.interp(z,[row[0] for row in profile],[row[2] for row in profile]))+.004),z),(.006,.004,.006),'Brass','Spine',10,5)
shell(p,[(1.447,.075,.066),(1.478,.062,.058)],'Linen',[{'Spine':1}]*2,segments=24,folds=0)
finish(p)
# The close-fitting shoulder yoke shares the torso surface, avoiding hidden
# shells and mismatched skinning. The lower free hem remains a separate drape.
body=parts[0];cape_index=len(body.data.materials);body.data.materials.append(MATERIALS['Cape'][0])
for face in body.data.polygons:
 c=face.center
 if body.data.materials[face.material_index]==MATERIALS['Body'][0] and ((c.y>0 and c.z>(1.14 if real else 1.05)) or (c.z>1.29 and (real or c.x<-.055))):face.material_index=cape_index
# Neck bridges head and spine (the old fully head-weighted neck detached when prone).
p=SkinPart('Cuello y rostro anatómico')
rings=[]
for z,rx,ry,cy in [(1.442,.052,.049,.004),(1.48,.049,.047,.003),(1.525,.046,.048,0),(1.56,.049,.052,-.001)]:
 rings.append([(rx*math.cos(a),cy+ry*math.sin(a),z) for a in [math.tau*i/24 for i in range(24)]])
p.loft(rings,'Skin',[blend('Spine','Head',t) for t in [0,.25,.75,1]])
# Adult jaw, cheekbones, temples and cranium; front is -Y.
profile=[(1.548,.028,.045,-.009),(1.566,.052,.058,-.004),(1.591,.063,.065,.001),(1.622,.073,.075,.006),(1.652,.077,.079,.009),(1.681,.074,.077,.010),(1.720,.073,.076,.010),(1.757,.062,.065,.011),(1.784,.035,.041,.012),(1.792,.003,.004,.012)]
rings=[]
import numpy as np
for z in np.linspace(profile[0][0],profile[-1][0],28):
 rx,ry,cy=[float(np.interp(z,[r[0] for r in profile],[r[k] for r in profile])) for k in [1,2,3]]
 ring=[]
 for i in range(48):
  a=math.tau*i/48;x=rx*math.cos(a);y=cy+ry*math.sin(a)
  # Flatten facial plane gently, retaining cheek and jaw silhouettes.
  if math.sin(a)<-.35:
   y=cy-ry*(.90+.10*abs(math.sin(a)))
   def bump(cx,cz,sx,sz):return math.exp(-((x-cx)/sx)**2-((z-cz)/sz)**2)
   front=max(0,(-math.sin(a)-.35)/.65)
   shape=-.008*bump(0,1.576,.032,.016)-.004*bump(0,1.61,.028,.018)
   shape-=.029*bump(0,1.642,.010,.023)+.013*bump(0,1.633,.019,.009)
   for sign in [-1,1]:
    shape-=.008*bump(sign*.046,1.638,.018,.018)+.005*bump(sign*.032,1.671,.022,.010)
    shape+=.004*bump(sign*.031,1.656,.015,.007)
   y+=shape*front
  ring.append((x,y,z))
 rings.append(ring)
p.loft(rings,'Skin',[{'Head':1}]*len(rings))
form(p,(0,-.078,1.609),(.023,.003,.003),'Lips',segments=20,rows=5)
for s in [-1,1]:
 form(p,(s*.075,.006,1.643),(.012,.018,.025),'Skin',segments=16,rows=8)
 form(p,(s*.083,-.005,1.643),(.004,.009,.014),'Lips',segments=12,rows=6)
 form(p,(s*.032,-.068,1.660),(.012,.003,.002),'Skin',segments=16,rows=5)
 form(p,(s*.032,-.069,1.655),(.010,.002,.003),'Eye',segments=16,rows=5)
 form(p,(s*.032,-.071,1.655),(.003,.001,.0028),'Hair',segments=12,rows=5)
 form(p,(s*.032,-.071,1.672),(.017,.002,.0017),'Hair',segments=16,rows=5)
 # Restrained cheek planes, sculpted into the silhouette.
 
finish(p)
# Sleeves taper at elbow/wrist; leg profiles describe thigh, kneecap, calf and ankle.
arms=SkinPart('Mangas articuladas y manos');legs=SkinPart('Calzas anatómicas y botas')
for side,sign in [('Left',-1),('Right',1)]:
 upper,fore,hand=[f'{n}_{side}' for n in ['UpperArm','Forearm','Hand']]
 thigh,shin,foot=[f'{n}_{side}' for n in ['Thigh','Shin','Foot']]
 shoulder,elbow,wrist,palm=[rig.data.bones[n].head_local.copy() for n in [upper,fore,hand,f'Socket_{side}Hand']]
 hip,knee,ankle=[rig.data.bones[n].head_local.copy() for n in [thigh,shin,foot]]
 tube(arms,[(wrist.lerp(elbow,.07),.035,.037,1),(wrist.lerp(elbow,.25),.044,.049,1),(wrist.lerp(elbow,.53),.056,.059,.97),(elbow,.052,.057,.5),(elbow.lerp(shoulder,.20),.065,.068,.1),(elbow.lerp(shoulder,.55),.087 if real else .080,.077,0),(shoulder,.098,.090,0),(shoulder.lerp(elbow,-.12),.048,.052,0)],'Sleeve',(upper,fore),20)
 tube(arms,[(wrist.lerp(elbow,.025),.036,.037,1),(wrist.lerp(elbow,.11),.038,.040,1)],'Linen',(upper,fore),20)
 # Palm and five separate digits, weighted to the existing hand (no new gameplay bones).
 direction=(palm-wrist).normalized();across=Vector((1,0,0));normal=direction.cross(across).normalized()
 def hp(t,x=0,y=0):return wrist+direction*t+across*x+normal*y
 tube(arms,[(hp(-.035),.028,.024,0),(hp(0),.027,.021,.3),(hp(.020),.033,.021,1),(hp(.057),.032,.019,1),(hp(.066),.025,.016,1)],'Skin',(fore,hand),16)
 for i,length in enumerate([.043,.051,.047,.036]):
  x=(i-1.5)*.016
  positions=[(hp(.054,x),.009,.009,1),(hp(.071,x,-.002),.0085,.0085,1),(hp(.054+length*.77,x,-.007),.007,.007,1),(hp(.054+length,x,-.012),.0035,.004,1)]
  tube(arms,positions,'Skin',(fore,hand),8)
 thumbside=-sign
 tube(arms,[(hp(.019,thumbside*.026),.012,.011,1),(hp(.039,thumbside*.042,-.005),.010,.010,1),(hp(.063,thumbside*.043,-.014),.006,.007,1)],'Skin',(fore,hand),10)
 # Upper leg broadens beneath the pelvis, knee narrows, calf carries its own mass.
 tube(legs,[(ankle,.036,.041,1),(ankle.lerp(knee,.22),.043,.048,1),(ankle.lerp(knee,.55)+Vector((0,.009,0)),.061,.068,1),(knee.lerp(ankle,.14),.050,.052,.85),(knee,.055,.061,.5),(knee.lerp(hip,.13),.062,.065,.12),(knee.lerp(hip,.45),.085,.087,0),(knee.lerp(hip,.82),.094,.093,0),(hip,.089,.092,0)],'Linen',(thigh,shin),20)
 tube(legs,[(ankle-Vector((0,0,.021)),.051,.055,.9),(ankle,.049,.052,.55),(ankle.lerp(knee,.16),.045,.049,.05),(ankle.lerp(knee,.35),.055,.061,0)],'Leather',(shin,foot),20)
 tube(legs,[(ankle.lerp(knee,.33),.057,.063,0),(ankle.lerp(knee,.38),.058,.064,0)],'Sole',(shin,foot),20)
 form(legs,(sign*.107,-.068,.068),(.059,.122,.052),'Leather',foot,24,10)
 form(legs,(sign*.107,-.071,.024),(.061,.125,.015),'Sole',foot,24,7)
 for z in [.17,.20,.23]:legs.box((sign*.107,-.050,z),(.040,.010,.008),'Sole',shin,bevel=.002)
sleeves=finish(arms);finish(legs)
# The shoulder yoke is sewn into the upper sleeve surface. Reuse that surface
# instead of overlapping two independently deforming shells at the joint.
cape_slot=len(sleeves.data.materials);sleeves.data.materials.append(MATERIALS['Cape'][0])
for face in sleeves.data.polygons:
 c=face.center
 if c.z>1.34 and (real or c.x<0):face.material_index=cape_slot
# Soft cloth cap: continuous, smoothed loft with a rolled edge and relaxed crown.
p=SkinPart('Bonete de paño blando')
rings=[]
for z,rx,ry,off in [(1.714,.078,.079,0),(1.728,.100,.092,.008),(1.749,.128,.108,.022),(1.775,.139,.111,.030),(1.805,.113,.095,.037),(1.825,.064,.057,.040),(1.831,.004,.004,.039)]:
 rings.append([(off+rx*math.cos(a)*(1+.018*math.cos(7*a)),.012+ry*math.sin(a),z+.009*math.cos(a)) for a in [math.tau*i/40 for i in range(40)]])
p.loft(rings,'Hat',[{'Head':1}]*len(rings));cap=finish(p)
sub=cap.modifiers.new('Pliegue suave del bonete','SUBSURF');sub.levels=1;bpy.context.view_layer.objects.active=cap;bpy.ops.object.modifier_apply(modifier=sub.name)
# New tailored yoke and short drape. Match actual torso section and blend lower hem to pelvis.
p=SkinPart('Esclavina continua' if real else 'Paño granate sujeto')
rings=[];weights=[]
for row,t in enumerate([0,.12,.27,.43,.60,.78,1]):
 ring=[]
 for j in range(41):
  a=(math.tau*j/40) if real else (-.18+(math.pi+.36)*j/40)
  back=max(0,math.sin(a));side=abs(math.cos(a));left=(1-math.cos(a))/2
  z=1.475-t*((.10+.10*abs(math.sin(a))+.10*back) if real else (.10+.35*back+.09*left*back))
  rx=.064+min(1,t/.40)*(.196 if real else .166)
  # Garment follows rib cage rather than the old radial wing.
  ry=.063+min(1,t/.44)*.105
  x=rx*math.cos(a);y=.008+ry*math.sin(a)
  if not real:x-=.035*t*left
  fold=.003*t*math.sin(9*a+.6*t);y+=fold
  torso=[(.855,.184,.128),(.96,.185,.139),(1.04,.163,.126),(1.18,.185,.158),(1.27,.205,.157),(1.35,.217,.143),(1.40,.207,.124),(1.44,.151,.093),(1.47,.068,.061)]
  if .855<z<1.47:
   tx=float(np.interp(z,[r[0] for r in torso],[r[1] for r in torso]));ty=float(np.interp(z,[r[0] for r in torso],[r[2] for r in torso]))
   if abs(x)<tx:
    surface=ty*math.sqrt(max(0,1-(x/tx)**2))+.014
    y=max(y,surface) if y>0 else min(y,-surface)
  ring.append((x,y,z))
 rings.append(ring);weights.append({'Spine':1})
p.fabric(rings,'Cape',weights,wrapped=False)
if not real:
 # The left shoulder wraps forward into a small asymmetric fastening panel.
 patch=[]
 for t in [0,.25,.5,.75,1]:
  row=[]
  for j in range(13):
   u=j/12;x=-.055-u*(.155-.045*t);z=1.46-.18*t-.026*u
   y=-.045-(.119+.012*math.sin(math.pi*u))*math.sin(t*math.pi/2)
   row.append((x,y,z))
  patch.append(row)
 p.fabric(patch,'Cape',[{'Spine':1}]*len(patch),wrapped=False)
o=finish(p)
bm=bmesh.new();bm.from_mesh(o.data)
shoulder_overlap=[f for f in bm.faces if f.calc_center_median().z>1.30]
bmesh.ops.delete(bm,geom=shoulder_overlap,context='FACES');bm.to_mesh(o.data);bm.free()
# Skin each vertex by matching the torso's longitudinal weighting. Side panel follows upper arm slightly.
for v in o.data.vertices:
 x,y,z=v.co;hipfollow=min(.40,max(0,(1.20-z)/.20))
 w={'Spine':1-hipfollow,'Hips':hipfollow}
 armfollow=min(.65,max(0,(abs(x)-.17)/.12))*(1 if real else .75)
 if armfollow:
  w={k:value*(1-armfollow) for k,value in w.items()};w['UpperArm_Left' if x<0 else 'UpperArm_Right']=armfollow
 for g in o.vertex_groups:g.remove([v.index])
 for name,value in w.items():
  if value>0:(o.vertex_groups.get(name) or o.vertex_groups.new(name=name)).add([v.index],value,'REPLACE')
solid=o.modifiers.new('Borde cosido · 3 mm','SOLIDIFY');solid.thickness=.003;solid.offset=0
bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=solid.name)
# A clasp pins the asymmetrical garment rather than leaving a floating sheet.
p=SkinPart('Broche y sujeción');form(p,(-.072,-.018,1.457),(.014,.009,.012),'Brass','Spine',16,7);finish(p)
# Smooth the retained equipment without increasing whole-body tessellation.
for name in ['Zurrón de cuero','Correa cruzada']:
 o=bpy.data.objects.get(name)
 if o:
  for face in o.data.polygons:face.use_smooth=True
  if name=='Zurrón de cuero':
   bevel=o.modifiers.new('Costura y cantos de cuero','BEVEL');bevel.width=.004;bevel.segments=2;bevel.limit_method='ANGLE';bevel.angle_limit=.6
   bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=bevel.name)
# Sample all animation frames and half-frames, then correct only ground penetration at integer keys.
an=rig.animation_data;an.use_nla=False;meshes=[o for o in bpy.data.objects if o.type=='MESH'];audit=[]
# Match average planted-limb stroke to authoritative travel speed. Two alternating
# contacts per cycle: cycle distance = twice the fore/aft excursion of one limb.
# This is cadence calibration, not runtime foot IK on arbitrary terrain.
cadence=[]
for clip,speed,limb in [('Walk',1.4,'Foot'),('Run',4.5,'Foot'),('Crouch_Walk',2.9,'Foot'),('Prone_Crawl',1.6,'Hand')]:
 action=bpy.data.actions[clip];an.action=action;start,end=map(float,action.frame_range);samples=[[],[]]
 for frame in np.linspace(start,end,121):
  bpy.context.scene.frame_set(int(frame),subframe=frame-int(frame));bpy.context.view_layer.update()
  for i,side in enumerate(['Left','Right']):samples[i].append(rig.pose.bones[limb+'_'+side].head.y)
 stroke=sum(max(values)-min(values) for values in samples)/2
 old_seconds=(end-start)/bpy.context.scene.render.fps;requested=2*stroke/speed;seconds=round(requested*bpy.context.scene.render.fps)/bpy.context.scene.render.fps;factor=seconds/old_seconds
 assert .15<seconds<2
 for curve in action.fcurves:
  for key in curve.keyframe_points:
   for point in [key.co,key.handle_left,key.handle_right]:point.x=start+(point.x-start)*factor
 for track in an.nla_tracks:
  if track.name==clip:
   for strip in track.strips:
    strip.action_frame_end=start+(end-start)*factor
    strip.frame_end=strip.frame_start+(end-start)*factor
 cadence.append({'clip':clip,'speedMetresPerSecond':speed,'sampledStrokeMetres':stroke,'oldSeconds':old_seconds,'requestedSeconds':requested,'seconds':seconds,'method':'two alternating contacts, in-place limb excursion; no terrain IK'})

for action in bpy.data.actions:
 if action.name not in [t.name for t in an.nla_tracks]:continue
 an.action=action;corrections=[]
 for frame in range(int(action.frame_range[0]),int(action.frame_range[1])+1):
  bpy.context.scene.frame_set(frame);bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
  low=min((o.matrix_world@v.co).z for o in meshes for v in o.evaluated_get(dg).data.vertices)
  corrections.append((frame,max(0,.006-low)))
 for frame,rise in corrections:
  if rise:
   bpy.context.scene.frame_set(frame);hip=rig.pose.bones['Hips'];hip.matrix=Matrix.Translation(Vector((0,0,rise)))@hip.matrix;hip.keyframe_insert('location',frame=frame,group='Hips')
 for frame in range(int(action.frame_range[0]),int(action.frame_range[1])):
  for sub in [0,.25,.5,.75]:
   bpy.context.scene.frame_set(frame,subframe=sub);bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
   low=min((o.matrix_world@v.co).z for o in meshes for v in o.evaluated_get(dg).data.vertices)
   audit.append({'clip':action.name,'frame':frame+sub,'minimum':low})
an.action=None;an.use_nla=True;bpy.context.scene.frame_set(1)
assert signature==[(b.name,list(b.head_local),list(b.tail_local)) for b in rig.data.bones]
for mat,scale in MATERIALS.values():
 if mat.use_nodes:
  bs=mat.node_tree.nodes.get('Principled BSDF')
  if bs and 'Brass' in mat.name:bs.inputs['Metallic'].default_value=.65
bpy.ops.file.pack_all();out=R/'docs/evidence/V01.5.1';out.mkdir(exist_ok=True)
(out/(team+'-deformacion.json')).write_text(json.dumps(audit))
(out/(team+'-cadencia.json')).write_text(json.dumps(cadence,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(R/'assets-blender/characters'/(team+'-v0151.blend')),compress=True)
# Keep editable garments separate in Blender, merge matching material slots for runtime.
bpy.ops.object.select_all(action='DESELECT')
for obj in meshes:obj.select_set(True)
bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join();bpy.context.object.name='Personaje_'+team+'_V0151'
bpy.ops.export_scene.gltf(filepath=str(R/'client/public/assets/villalar'/(team+'.glb')),export_animation_mode='NLA_TRACKS')
print('V0151 COMPLETE',team,len(audit),min(x['minimum'] for x in audit))
