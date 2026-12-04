"""Villalar, metric local origin at the centre of the crossing; +Y north."""
import bpy, bmesh, math, random, os
from pathlib import Path
from mathutils import Vector
from math import sin, cos, pi, sqrt
from collections import defaultdict

root=Path(__file__).resolve().parents[2]
sources=root/'assets-blender/external'
local=sources/'villalar'
target=root/'client/public/assets/villalar'
bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(1521)
bpy.context.preferences.filepaths.save_version=0
def mat(name,color,rough=.84,scan=None,normal=None):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough
    def tex(path):
        image=bpy.data.images.load(str(path),check_existing=True)
        node=m.node_tree.nodes.new('ShaderNodeTexImage');node.image=image
        return node
    if scan: m.node_tree.links.new(tex(scan).outputs[0],p.inputs['Base Color'])
    if normal:
        n=tex(normal);n.image.colorspace_settings.name='Non-Color'
        b=m.node_tree.nodes.new('ShaderNodeNormalMap');b.inputs['Strength'].default_value=.65
        m.node_tree.links.new(n.outputs[0],b.inputs['Color']);m.node_tree.links.new(b.outputs[0],p.inputs['Normal'])
    return m
def scan(name,asset,rough=.82):
    folder=sources/'inbox'/asset
    return mat(name,(.3,.3,.3),rough,next(folder.glob('*diff*')),next(folder.glob('*nor_gl*')))
ground=mat('Pradera, camino y grava',(.4,.36,.25),.88,local/'orillas.jpg')
wetness=ground.node_tree.nodes.new('ShaderNodeTexImage')
wetness.image=bpy.data.images.load(str(local/'orillas-rugosidad.png'))
wetness.image.colorspace_settings.name='Non-Color'
ground.node_tree.links.new(wetness.outputs['Color'],ground.node_tree.nodes.get('Principled BSDF').inputs['Roughness'])
stone=scan('Caliza de mampostería','rustic_stone_wall_02')
wood=scan('Roble de carretería','medieval_wood')
linen=mat('Lienzo crudo de carga',(.25,.18,.12),.96,local/'talega.jpg')
caps=scan('Piedra de albardilla','rock_wall_04')
iron=mat('Herraje pavonado',(.068,.056,.043),.43)
reed=mat('Carrizo ocre',(.31,.22,.077))
leaf=[mat('Hojas %d'%i,c) for i,c in enumerate([(.095,.12,.044),(.19,.21,.066),(.32,.33,.13),(.23,.18,.06)])]
silt=mat('Agua de remanso',(.105,.156,.143),.24,local/'agua.jpg',local/'ondas.png')
flow=mat('Molinos · corriente y orilla',(.1,.14,.12),.3,local/'remanso.jpg',local/'remanso-normal.png')
rough=flow.node_tree.nodes.new('ShaderNodeTexImage')
rough.image=bpy.data.images.load(str(local/'remanso-rugosidad.png'));rough.image.colorspace_settings.name='Non-Color'
flow.node_tree.links.new(rough.outputs['Color'],flow.node_tree.nodes.get('Principled BSDF').inputs['Roughness'])
paving=mat('Empedrado con rodadas',(.3,.27,.25),.8,local/'tablero.jpg')
dark=mat('Limo de rodada',(.135,.115,.079),.30)
data=defaultdict(lambda:[[],[],[]])
def face(name,m,points,uv=None,scale=1.6):
    if name in {'Juncales','Guijarros','Espigas','Espadañas','Sargas','Ramas','Follaje','Orillas','Molinos'}:
        name += ' %d %d' % (math.floor(points[0][0]/18),math.floor(points[0][1]/18))
    vs,fs,us=data[(name,m)]
    fs.append(tuple(range(len(vs),len(vs)+len(points))));vs.extend(points)
    if uv is None:
        a,b,c=map(Vector,points[:3]);n=(b-a).cross(c-a)
        axes=((1,2),(0,2),(0,1))[max(range(3),key=lambda j:abs(n[j]))]
        uv=[(p[axes[0]]/scale,p[axes[1]]/scale) for p in points]
    us.extend(uv)
def block(name,m,x,y,z,w,d,h,angle=0,chip=.04):
    c=min(w*.2,d*.2,chip)
    base=[(-w/2+c,-d/2),(w/2-c,-d/2),(w/2,-d/2+c),(w/2,d/2-c),(w/2-c,d/2),(-w/2+c,d/2),(-w/2,d/2-c),(-w/2,-d/2+c)]
    rings=[[(x+(a*cos(angle)-b*sin(angle))*s,y+(a*sin(angle)+b*cos(angle))*s,e) for a,b in base] for s,e in [(1,z),(1,z+h-c*.43),(.97,z+h)]]
    for lo,hi in zip(rings,rings[1:]):
        for i in range(8):j=(i+1)%8;face(name,m,[lo[i],lo[j],hi[j],hi[i]])
    face(name,m,rings[-1])
def pole(name,m,a,b,r,r2=None,k=7):
    a,b=Vector(a),Vector(b);v=(b-a).normalized();u=v.orthogonal().normalized();w=v.cross(u)
    rings=[[tuple(p+rad*(cos(i*2*pi/k)*u+sin(i*2*pi/k)*w)) for i in range(k)] for p,rad in [(a,r),(b,r if r2 is None else r2)]]
    for i in range(k):
        j=(i+1)%k;face(name,m,[rings[0][i],rings[0][j],rings[1][j],rings[1][i]])
    face(name,m,rings[1])
def bank(x):return abs(x)/7+.42*sin(x*.47)
def levee(x,y):
    # Eroded toe at the edge of the impassable stream, tapering to the path.
    edge=abs(y-bank(x))
    return max(0,1-abs(edge-6.1)/2.0)*min(1,max(0,(22-abs(x))/6))*(.36+.16*sin(.77*x)+.12*cos(1.34*x+.4*y))
def height(x,y):
    dist=abs(y-bank(x))
    return levee(x,y)-.018-max(0,min(1,(8.4-dist)/3.2))*2.3
def terrain():
    for x in range(-75,75,2):
        for y in range(-75,75,2):
            pts=[(a,b,height(a,b)) for a,b in [(x,y),(min(x+2,75),y),(min(x+2,75),min(y+2,75)),(x,min(y+2,75))]]
            face('Orillas',ground,pts,[((a+75)/150,(b+75)/150) for a,b,z in pts])
    # Small irregular facets reflect different portions of the overcast sky.
    for x in range(-75,75):
        for j in range(-5,5):
            def water(i,k):return (i,bank(i)+k*1.52,-1.49+.003*sin(i*.49+k*.8))
            corners=[(x,j),(x+1,j),(x+1,j+1),(x,j+1)]
            detailed=-24<=x<24
            uv=[((i+24)/48,(k+5)/10) for i,k in corners] if detailed else None
            face('Molinos',flow if detailed else silt,[water(i,k) for i,k in corners],uv)
def bridge():
    block('Tablero',stone,0,0,-.34,12,20,.338,chip=.05)
    face('Calzada',paving,[(-6,-10,.004),(6,-10,.004),(6,10,.004),(-6,10,.004)],[(0,0),(1,0),(1,1),(0,1)])
    for side in [-1,1]:
        x=6.17*side
        for row in range(3):
            y=-10
            while y<9.99:
                length=min(rng.uniform(.65,1.35),10-y)
                block('Pretiles',stone,x+rng.uniform(-.02,.02),y+length/2,row*.255-.02,.53,length-.009,.27+rng.uniform(0,.022))
                y+=length
        for j in range(21):
            block('Albardillas',caps,x,-10+(j+.5)*20/21,.754,.67,.943,rng.uniform(.137,.172),rng.uniform(-.009,.009))
        for end in [-1,1]:
            block('Guardarruedas',caps,x,end*10.15,-.09,.81,.82,1.18,chip=.12)
        # Extrados, soffit and voussoirs follow the same elliptical curves.
    for cy in [-6.6,0,6.6]:
        for i in range(19):
            a=pi*i/19;b=pi*(i+1)/19
            def arc(t,r):return (cy+r*cos(t),-2.41+(r/3.05)*1.99*sin(t))
            A,B=arc(a,3.05),arc(b,3.05)
            face('Intradós',stone,[(-6.19,*A),(-6.19,*B),(6.19,*B),(6.19,*A)])
            for side in [-1,1]:
                x=side*6.2
                P,Q=arc(a,3.50),arc(b,3.50)
                face('Tímpanos',stone,[(x,*P),(x,*Q),(x,Q[0],-.04),(x,P[0],-.04)])
                face('Dovelas',caps,[(x+side*.05,*A),(x+side*.05,*B),(x+side*.05,*Q),(x+side*.05,*P)])
    for cy in [-3.3,3.3]:
        for side in [-1,1]:
            block('Tajamares',stone,side*6,cy,-2.4,1.85,1.16,1.67,angle=.41,chip=.33)
def cart():
    X,Y=-4.3,-8.5
    def p(x,y,z):return (X+x,Y+y,z)
    for i in range(6):block('Carro · caja',wood,X+(i-2.5)*.24,Y,.76,.232,2.38,.115)
    for side in [-1,1]:
        for j in range(3):
            block('Carro · costados',wood,X+side*.73,Y,.91+j*.175,.095,2.46,.142)
        for y in [-1.03,0,1.03]:
            pole('Carro · estacas',wood,p(side*.74,y,.71),p(side*.80,y,1.55),.046)
        pole('Carro · varas',wood,p(side*.58,.9,.81),p(side*.81,3.54,.18),.072,.048)
        def wheel(t):return p(side*.91,.06+.69*cos(t),.714+.69*sin(t))
        for i in range(36):
            a=wheel(i*2*pi/36);b=wheel((i+1)*2*pi/36)
            pole('Carro · llanta',wood,a,b,.065,k=6)
            aa=list(a);bb=list(b);aa[0]+=side*.039;bb[0]+=side*.039
            pole('Carro · cerco',iron,aa,bb,.032,k=5)
            if i%3==0:pole('Carro · radios',wood,p(side*.91,.06,.714),a,.033,.026)
        pole('Carro · cubo',wood,p(side*.75,.06,.714),p(side*1.05,.06,.714),.12,.084)
    for j in range(4):
        cx=X+(.29 if j%2 else -.29);cy=Y+(j//2-.5)*.95
        layers=[]
        for z,radius in [(0,.69),(.11,1),(.34,1.02),(.48,.73),(.54,.19),(.59,.22)]:
            layers.append([(cx+.34*radius*cos(i*pi/8),cy+.48*radius*sin(i*pi/8),.86+z+.019*sin(i*3+j)) for i in range(16)])
        for lo,hi in zip(layers,layers[1:]):
            for i in range(16):
                k=(i+1)%16;face('Carro · talegas',linen,[lo[i],lo[k],hi[k],hi[i]])
        face('Carro · talegas',linen,layers[-1])
def vegetation(extent):
    for _ in range(extent*9):
        x=rng.uniform(-extent,extent);y=bank(x)+rng.choice([-1,1])*rng.uniform(6.6,14)
        if abs(x)<6.9:continue
        if -22<x<22 and y<bank(x):
            x=.68*x+.32*round(x/4)*4
            y=.72*y+.28*(bank(x)-8.8)
        z=height(x,y);tall=rng.uniform(.45,1.25)
        for i in range(14):
            a=rng.random()*2*pi;r=rng.random()*.54;xx=x+r*cos(a);yy=y+r*sin(a)
            z=height(xx,yy)
            h=tall*rng.uniform(.45,1.0);s=rng.uniform(.022,.048)
            face('Juncales',leaf[i%4],[(xx-s,yy,z),(xx+s,yy,z),(xx+.16*cos(a)+s*.45,yy+.16*sin(a),z+h*.72),(xx+.28*cos(a),yy+.28*sin(a),z+h)])
            if i%6==0:
                pole('Espadañas',reed,(xx,yy,z),(xx+.08,yy,z+h),.009,.006,4)
                pole('Espigas',wood,(xx+.07,yy,z+h*.82),(xx+.08,yy,z+h),.021,.015,5)
    for _ in range(extent*4):
        x=rng.uniform(-extent,extent);y=bank(x)+rng.choice([-1,1])*rng.uniform(5.5,10)
        if abs(x)<6.7:continue
        for i in range(3):
            xx=x+rng.random();yy=y+rng.random();w=rng.uniform(.15,.83)
            block('Guijarros',caps,xx,yy,height(xx,yy)-.09,w,w*rng.uniform(.6,1.15),w*.42+.09,rng.random()*pi,chip=w*.38)
def puddles():
    for _ in range(125):
        y=rng.uniform(-73,73)
        if abs(y)<10.3:continue
        x=rng.choice([-1,1])*(.81+rng.uniform(-.15,.2))+.4*sin(y*.08)
        w=rng.uniform(.08,.27);l=rng.uniform(.26,1.7)
        if -33<y<-10 or 10<y<30:continue
        face('Rodadas inundadas',dark,[(x+w*cos(i*pi/7)*(1+.12*sin(3*i)),y+l*sin(i*pi/7),-.006) for i in range(14)])
def willow(x,y,h):
    z=height(x,y)
    base=Vector((x,y,z));crown=base+Vector((.25,-.13,h*.47))
    pole('Sargas',wood,base,crown,h*.087,h*.067,9)
    for branch in range(9):
        a=branch*2.4+rng.random()*.4
        knuckle=crown+Vector((cos(a)*h*.19,sin(a)*h*.19,h*rng.uniform(.09,.17)))
        pole('Ramas',wood,crown,knuckle,h*.062,h*.033)
        for twig in range(3):
            ang=a+rng.uniform(-.6,.6)
            tip=knuckle+Vector((cos(ang)*h*.24,sin(ang)*h*.24,h*rng.uniform(.21,.41)))
            pole('Ramas',wood,knuckle,tip,h*.027,.012)
            for sprig in range(6):
                off=Vector((rng.uniform(-.48,.48),rng.uniform(-.48,.48),rng.uniform(-.24,.24)))
                end=tip+off-Vector((0,0,h*rng.uniform(.09,.29)))
                pole('Ramas',reed,tip,end,.009,.003,4)
                for k in range(7):
                    c=tip.lerp(end,k/7)+off*.25
                    u=Vector((cos(ang+k),sin(ang+k),-.55))*rng.uniform(.09,.16)
                    w=Vector((-sin(ang+k),cos(ang+k),.08))*.044
                    face('Follaje',leaf[(k+twig)%3],[tuple(c),tuple(c+u+w),tuple(c+u*2),tuple(c+u-w)])
def trees():
    for x,d,h in [(-21,9,5.4),(27,-10,5.1),(-48,-9,4.5),(60,10,5.4),(42,11,3.8),(-62,9,5.6)]:
        willow(x,bank(x)+d,h)
def field_walls():
    # Clearance stone from the two field boundaries. Stay inside V01 cover footprints.
    wall_rng=random.Random(2032)
    for x,y in [(-12,-18),(12,18)]:
        for row in range(3):
            along=-5
            while along<4.99:
                length=min(5-along,wall_rng.uniform(.64,1.24))
                for side in (-1,1):
                    width=wall_rng.uniform(1.09,1.25)-row*.075
                    block('Lindero de piedra seca',caps,x+side*width*.50,y+along+length*.50,row*.29-.04,width,length-.013,.35+wall_rng.uniform(-.035,.035),wall_rng.uniform(-.045,.045),.17)
                along+=length
        along=-5
        while along<4.99:
            length=min(5-along,wall_rng.uniform(.38,.96))
            block('Coronación del lindero',caps,x+wall_rng.uniform(-.29,.29),y+along+length*.5,.82,wall_rng.uniform(1.02,1.65),length-.018,wall_rng.uniform(.17,.24),wall_rng.uniform(-.16,.16),.15)
            along+=length
        for j in range(55):
            side=wall_rng.choice([-1,1])
            xx=x+side*wall_rng.uniform(.9,1.28);yy=y+wall_rng.uniform(-4.9,4.9)
            h=wall_rng.uniform(.11,.34)
            face('Juncales',leaf[j%4],[(xx-.04,yy,0),(xx+.04,yy,0),(xx+.09*side,yy+.03,h)])
def verge_clusters():
    patches=random.Random(152104)
    for cx,cy,radius in [(-8,-10,2.1),(-9.8,-15,1.5),(-13.7,-20,1.7),
                         (-10.2,-23.7,1.4),(8.2,-8,1.6),(10.1,-13,1.8),
                         (8.5,12,2.1),(14,18,1.8)]:
        for tuft in range(45):
            angle=patches.random()*2*pi;r=radius*sqrt(patches.random())
            xx=cx+r*cos(angle);yy=cy+r*sin(angle);z=height(xx,yy)
            if abs(xx)<6.8 or z<-.6:continue
            for blade in range(6):
                a=patches.random()*2*pi;h=patches.uniform(.13,.43);w=.027
                dx=.09*cos(a);dy=.09*sin(a)
                face('Juncales',leaf[tuft%3],[(xx-w,yy,z),(xx+w,yy,z),
                     (xx+dx+w*.3,yy+dy,z+h*.66),(xx+dx*2,yy+dy*2,z+h)])

verge_clusters()
field_walls()
terrain();bridge();cart();trees();vegetation(18 if os.getenv('FIERRO_FIRST') else 73);puddles()
for (name,m),(vs,fs,us) in data.items():
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],fs);mesh.materials.append(m)
    if name.startswith('Carro · talegas'):
        for poly in mesh.polygons:poly.use_smooth=True
    uv=mesh.uv_layers.new();uv.data.foreach_set('uv',[c for pt in us for c in pt])
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
# Catalog undergrowth is decimated once and shared by each patch.
bpy.ops.import_scene.gltf(filepath=str(local/'shrub_01/shrub_01.gltf'))
shrub=next(o for o in bpy.context.selected_objects if o.type=='MESH')
bpy.context.view_layer.objects.active=shrub
# The catalogue contains five specimens laid out in a row. Isolate one plant.
bm=bmesh.new();bm.from_mesh(shrub.data)
bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.x<-.30],context='VERTS')
bm.to_mesh(shrub.data);bm.free()
mod=shrub.modifiers.new('LOD táctico','DECIMATE');mod.ratio=.065
bpy.ops.object.modifier_apply(modifier=mod.name)
for i,(x,y,scale) in enumerate([(-7.6,-8.5,2.4),(-8.2,-9.6,3.8),(8.2,9.9,3.6),(10,9.7,2.7),(-22,12,4.2),(24,-6,3.8),(-34,13,3.5),(52,19,3.4),(-58,21,3.1),(8,-12,1.9)]):
    bush=shrub if i==0 else shrub.copy()
    if i:bpy.context.collection.objects.link(bush)
    bush.name='Matorral de ribera %02d'%i
    bush.location=(x,y,height(x,y)+.015);bush.scale=(scale,scale,scale)
    bush.rotation_mode='XYZ';bush.rotation_euler.z=i*1.72
# The two foreground trees share a catalogue-derived tactical mesh.
bpy.ops.import_scene.gltf(filepath=str(local/'sauce-ribera.glb'))
tree_parts=[o for o in bpy.context.selected_objects if o.type=='MESH']
# Source coordinates are kept; scaling/rotation is applied as one group.
low=min((o.matrix_world@Vector(c)).z for o in tree_parts for c in o.bound_box)
high=max((o.matrix_world@Vector(c)).z for o in tree_parts for c in o.bound_box)
for i,(tx,offset,h,angle) in enumerate([(-11.8,-13.7-bank(-11.8),5.6,.48),(11.8,13.7-bank(11.8),5.1,2.3)]):
    parent=bpy.data.objects.new('Árbol de ribera %d'%i,None);bpy.context.collection.objects.link(parent)
    scale=h/(high-low)
    ty=bank(tx)+offset
    parent.location=(tx,ty,height(tx,ty)-low*scale)
    parent.scale=(scale,scale,scale);parent.rotation_euler.z=angle
    for original in tree_parts:
        part=original if i==0 else original.copy()
        if i:bpy.context.collection.objects.link(part)
        part.parent=parent
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets-blender/environments/puente-del-fierro.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(target/'puente.glb'),export_format='GLB',export_image_format='JPEG',export_jpeg_quality=88)
