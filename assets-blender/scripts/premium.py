"""E01A.3 Plaza de los Oficios, a local layer over the saved E01A.2 enclosure."""
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0,str(SCRIPTS))
from geometry import MATERIALS, MeshBatch, RNG, collection, material
from architecture import barrel, basket, crate, market_stall, walls
from export_diorama import ASSETS, ROOT, export_pbr
from surfaces import field, maps, packed
from vegetation import scrub, tree
from workshops import archway, lintelled_window

X0, Y0, EXTENT = -21, -5, 20
STONE, WOOD, DARK = "Caliza", "Roble envejecido", "Mortero"
FOCUS = (-9.8, 3.35, 1.05)
YAW, PITCH, SPAN = .42, .73, 16


def palette():
    for name,color,scale,rough in [
        (STONE,(.57,.553,.483),1.2,.89), (WOOD,(.315,.237,.166),1.4,.84),
        (DARK,(.239,.221,.196),1.5,.96), ("Basamento",(.46,.456,.407),1.1,.89),
        ("Adobe",(.506,.376,.263),.90,.94), ("Revoco",(.695,.625,.495),1.2,.88),
        ("Teja",(.54,.285,.193),1.9,.85), ("Hierro",(.24,.25,.23),2,.59),
        ("Lino",(.68,.613,.451),1.4,.90), ("Lino granate",(.485,.205,.157),1.4,.93),
        ("Lino azafrán",(.661,.460,.211),1.4,.93), ("Mimbre",(.472,.329,.186),2,.93),
        ("Fruta",(.63,.452,.214),2,.82), ("Cerámica",(.46,.27,.15),1.6,.81),
        ("Olivo",(.365,.43,.305),1.1,.93), ("Encina",(.244,.314,.215),1.1,.94),
        ("Hierba seca",(.48,.431,.265),2,.94), ("Oficios suelo",(.42,.37,.28),0,.95),
    ]:
        material(name,color,scale,rough,.37 if name=="Hierro" else 0)


def ground(collection_):
    """Feathered inlay with an original painted atlas and separate contact AO."""
    mat=MATERIALS["Oficios suelo"][0]
    n=768
    v,u=(np.indices((n,n))+.5)/n
    x,y=X0+20*u,Y0+20*v
    rng=np.random.default_rng(1284)
    broad=field(u,v,10,9,rng)
    grain=field(u,v,72,76,rng)
    speck=field(u,v,145,141,rng)
    masks=np.exp(-((x+10.2+.65*np.sin(y*.41))/2.82)**2)
    masks=np.maximum(masks,np.exp(-((y-1.6+.40*np.sin(x*.50))/3.29)**2)*.79)
    wear=np.clip(masks+.22*broad+.11*grain,0,1)
    color=np.array([.323,.306,.246])+wear[:,:,None]*np.array([.214,.157,.102])
    color*=np.clip((1+.10*broad+.10*grain+.07*speck),.67,1.18)[:,:,None]
    contact=np.ones_like(x)
    for cx,cy,w,d,intensity in [
        (-17.5,.5,3.8,4.0,.38),(-14.1,12.6,4.95,4.2,.33),(-.5,14,5.9,3.86,.34),
        (-13.9,-1.7,.79,1.2,.31),(-5.4,3.1,1.71,.80,.24),(-4.4,6.6,1.36,.74,.23),
        (-13.3,5.2,.47,.63,.24),(-4.05,9,.64,.59,.22),(-17.7,5.1,.83,.94,.34),
    ]:
        dx=np.maximum(np.abs(x-cx)-w,0)
        dy=np.maximum(np.abs(y-cy)-d,0)
        contact=np.minimum(contact,1-intensity*np.exp(-(dx*dx+dy*dy)/.54))
    # The outer 1.5 m of the colour atlas blends into the old terrain.
    edge=np.clip(np.minimum.reduce([u,v,1-u,1-v])*14,0,1)
    opacity=edge*edge*(3-2*edge)
    color_image=bpy.data.images.new("Oficios · color y borde",n,n,alpha=True)
    pixels=np.empty((n,n,4),dtype=np.float32)
    pixels[:,:,:3]=color
    pixels[:,:,3]=opacity
    color_image.pixels.foreach_set(np.clip(pixels,0,1).ravel())
    color_image.pack()
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    texture=nodes["Base Color Texture"]
    texture.image=color_image
    links.new(texture.outputs["Alpha"],nodes["Principled BSDF"].inputs["Alpha"])
    mat.surface_render_method="DITHERED"
    maps(mat,.32*grain+.29*speck,np.clip(.91+.06*grain,.77,.99),3.1)
    group=bpy.data.node_groups.new("glTF Material Output","ShaderNodeTree")
    group.interface.new_socket(name="Occlusion",in_out="INPUT",socket_type="NodeSocketFloat")
    node=nodes.new("ShaderNodeGroup")
    node.node_tree=group
    ao=nodes.new("ShaderNodeTexImage")
    ao.image=packed("Oficios · contacto",np.repeat(contact[:,:,None],3,axis=2),True)
    links.new(ao.outputs["Color"],node.inputs["Occlusion"])
    batch=MeshBatch("Premium_Pavimento_sustrato")
    batch.shape([(X0,Y0,.012),(X0+20,Y0,.012),(X0+20,Y0+20,.012),(X0,Y0+20,.012)],[(0,1,2,3)],"Oficios suelo")
    obj=batch.build(collection_)
    uv=obj.data.uv_layers[0]
    for i,loop in enumerate(obj.data.loops):
        p=obj.data.vertices[loop.vertex_index].co
        uv.data[i].uv=((p.x-X0)/20,(p.y-Y0)/20)


def slab(batch,x,y,w,d,h,angle,mat,tint):
    n=6
    ring=[]
    for i in range(n):
        a=i*math.tau/n+angle+RNG.uniform(-.13,.14)
        ring.append((x+w*.5*math.cos(a)*RNG.uniform(.8,1.14),
                     y+d*.5*math.sin(a)*RNG.uniform(.78,1.13)))
    rings=[[(x+(xx-x)*s,y+(yy-y)*s,h+RNG.uniform(-.005,.006)) for xx,yy in ring]
           for h,s in [(.008,1), (h*.73,1), (h,.84)]]
    batch.loft(rings,mat,tint,False)


def paving(target):
    for k in range(4):
        b=MeshBatch(f"Premium_Calzada_{k}")
        for i in range(16):
            y=-3+(i+k*16)*.235
            x=-9.96+.49*math.sin(y*.72)
            for j in range(11):
                xp=x+(j-5)*.255 + (.115 if i%2 else 0) + RNG.uniform(-.035,.037)
                gap=.12+.20*(abs(j-5)/5)**2+.21*max(0,math.sin(y*.72+xp))
                if RNG.random()<gap:
                    continue
                slab(b,xp,y+RNG.uniform(-.038,.039),RNG.uniform(.24,.36),RNG.uniform(.26,.39),RNG.uniform(.024,.068),
                     RNG.uniform(-.33,.33),STONE if (j+i)%7 else "Basamento",RNG.uniform(.62,.95))
        for i in range(32):
            x=-17.1+RNG.random()*13.8
            y=-.9+k*2.7+RNG.uniform(-1.0,1.08)
            if RNG.random()>.33+.35*math.sin(.75*x+y)**2:
                continue
            slab(b,x,y,RNG.uniform(.12,.37),RNG.uniform(.11,.38),RNG.uniform(.014,.049),RNG.random()*math.tau,
                 "Basamento",RNG.uniform(.55,.93))
        b.build(target)


def dressed_reveal(batch,x,y,z,w,h,stone=STONE):
    batch.box((x,y+.035,z),(w,.14,h),DARK,.023,tint=.58)
    for sign in (-1,1):
        for i in range(4):
            batch.box((x+sign*(w/2+.102),y-.064,z+h*(i/4-.374)),(.23,.25,h/4-.013),stone,.023,
                      RNG.uniform(-.034,.035),RNG.uniform(.72,.94))
    batch.box((x,y-.128,z+h*.5+.066),(w+.48,.40,.19),stone,.036,tint=.84)
    batch.box((x,y-.184,z-h*.5),(w+.30,.46,.16),stone,.030,tint=.79)
    lintelled_window(batch,x,y-.044,z,w*.88,h*.84)


def eaves(batch,left,right,y,z,sep=.28):
    for i in range(round((right-left)/sep)):
        x=left+(i+.5)*sep
        z1=z+RNG.uniform(-.03,.024)
        batch.beam((x,y+.66,z1+.12),(x,y-.10,z1-.06),.128,WOOD,RNG.uniform(.62,.94),4,.109)
        pts=[]
        for off in (-.22,.13):
            for j in range(7):
                angle=math.pi*j/6
                pts.append((x+.15*math.cos(angle),y+off,z1+.055+.10*math.sin(angle)))
        batch.shape(pts,[(j+1,j,j+7,j+8) for j in range(6)],"Teja",RNG.uniform(.62,.99),True)


def forge(target):
    b=MeshBatch("Premium_Fragua")
    y=-3.84
    # Deep portal reveal above the existing fixed door. Two narrow barred windows.
    archway(b,-18.0,y-.09,.06,1.62,"Basamento")
    dressed_reveal(b,-15.27,y-.045,2.52,.60,.94)
    dressed_reveal(b,-19.67,y-.045,2.88,.61,.85)
    eaves(b,-20.77,-14.16,-3.96,4.17)
    for row in range(6):
        w=.62-row*.054
        for sign in (-1,1):
            b.box((-17.95+sign*(.86+w*.5),y-.081,.13+row*.216),(w,.27,.201),STONE,.024,
                  RNG.uniform(-.035,.03),RNG.uniform(.62,.91))
    b.build(target)


def council(target):
    b=MeshBatch("Premium_Concejo")
    y=8.05
    for i,x in enumerate((-17.35,-15.72,-14.10,-12.49,-10.85)):
        dressed_reveal(b,x,y-.065,4.77,.67,1.00,"Revoco")
        for dx in (-.41,.42):
            b.beam((x+dx,y-.134,4.08),(x+dx+.017,y-.12,5.98),.106,WOOD,.78,4)
        b.beam((x-.46,y-.12,4.20),(x+.47,y-.12,5.82),.137,WOOD,.70,4)
        b.box((x,y-.34,5.43),(1.00,.38,.115),WOOD,.015,tint=.76)
        for j in range(3):
            b.beam((x+(j-1)*.31,y-.16,5.50),(x+(j-1)*.31,y-.49,5.47),.076,WOOD,.77,4)
    eaves(b,-18.51,-9.54,8.05,6.39)
    # Aged lower wall kick and a small dressed arch around an existing door.
    archway(b,-13.30,y-.09,.012,1.58,"Basamento")
    for x in (-17.5,-11.05):
        for z in (.15,.45,.75,1.05):
            b.box((x,y+.035,z),(.64,.33,.287),STONE,.035,tint=RNG.uniform(.66,.93))
    b.build(target)


def granary(target):
    b=MeshBatch("Premium_Granero")
    y=9.95
    for x in (-5.35,-3.56,-1.73,.19):
        dressed_reveal(b,x,y-.039,4.0,.73,.60,"Basamento")
    eaves(b,-6.39,1.1,9.87,5.13)
    # Footings and shallow masonry sills sit at the existing loading porch.
    for x in (-4.60,-1.92,.82):
        b.box((x,9.10,.19),(.70,.73,.38),"Basamento",.06,tint=.81)
        b.box((x,9.10,.43),(.58,.65,.14),STONE,.031,tint=.91)
        b.beam((x,9.11,2.42),(x+.71,9.11,3.06),.17,WOOD,.82,4,.122)
    b.build(target)


def street_props(target):
    b=MeshBatch("Premium_Mercado")
    market_stall(b,-5.7,2.12,"Lino granate",3.29)
    market_stall(b,-4.28,6.76,"Lino azafrán",2.84)
    for x,y,z in [(-6.8,3.7,0),(-4.7,3.65,0),(-3.23,7.77,0),(-5.03,8.15,0),(-4.20,8.25,.25)]:
        basket(b,x,y,z,True,.87)
    for x,y in [(-6.83,8.77),(-5.55,9.1),(-4.74,9.04),(-3.85,8.85)]:
        b.organic((x+.32,y-.56,.17),(.28,.35,.21),"Lino",.79,11,7)
    for i in range(8):
        x=-5.7+(i-3.5)*.22
        b.box((x,3.6,.52),(.201,.63,.105),WOOD,.022,tint=.83)
    for x in (-6.43,-4.93):
        b.beam((x,3.65,0),(x,3.65,.52),.12,WOOD,.73,5)
    b.build(target)
    prefab=MeshBatch("Inst_Barril_00")
    barrel(prefab,0,0,0,.91)
    original=prefab.build(target)
    barrels=[(-6.83,8.77),(-5.55,9.1),(-4.74,9.04),(-3.85,8.85)]
    for i,(x,y) in enumerate(barrels):
        ob=original if i==0 else bpy.data.objects.new(f"Inst_Barril_{i:02}",original.data)
        if i:
            target.objects.link(ob)
        ob.location=(x,y,.018)
        ob.rotation_euler.z=i*.38
        factor=.88+i*.073
        ob.scale=(factor,)*3
    b=MeshBatch("Premium_Oficios")
    # Fuel stack, stone trough and a display of small pottery and textiles.
    for row in range(4):
        for j in range(5-row):
            x=-15.92+.19*j
            z=.10+row*.168
            b.beam((x,-4.72,z),(x+.13,-3.91,z+.015),RNG.uniform(.16,.211),WOOD,.75,7)
    for j in range(5):
        x=-14.71+j*.27
        b.box((x,-2.14,.33),(.27,.75,.66),STONE,.038,tint=.8)
    b.box((-14.16,-2.14,.68),(1.31,.80,.09),"Basamento",.035,tint=.83)
    b.box((-14.16,-2.14,.739),(1.09,.61,.047),DARK,.022,tint=.68)
    for i,(x,y) in enumerate([(-13.25,4.96),(-12.72,4.98),(-13.03,5.47),(-12.84,5.63)]):
        b.organic((x,y,.26),(.17,.17,.27),"Cerámica",.78+i*.06,15,9)
        b.beam((x,y,.42),(x,y,.54),.101,"Cerámica",.87,12,.139)
    crate(b,-13.43,5.91,size=.71)
    for i in range(6):
        b.box((-13.46+i*.098,5.89,.71+i*.017),(.33,.64,.055),
              ["Lino","Lino granate","Lino azafrán"][i%3],.019,math.sin(i)*.07,.75+i*.034)
    b.build(target)


def plants(target):
    for index,(x,y,size) in enumerate([(-11.45,-1.45,.78),(-2.50,5.25,.70)]):
        for low in (False,True):
            b=MeshBatch(f"{'FollajeLOD' if low else 'Follaje'}_Premium_{index}")
            state=RNG.getstate()
            tree(b,x,y,size,"Olivo",coarse=low)
            RNG.setstate(state)
            b.build(target)
    b=MeshBatch("Premium_Maleza")
    for x,y in [(-19.1,6.04),(-17.4,7.5),(-12.35,7.72),(-13.87,4.79),(-3.18,7.79),(-7.20,7.24),(-11.31,-.5),(-2.6,4.9)]:
        for i in range(4):
            scrub(b,x+RNG.uniform(-.35,.35),y+RNG.uniform(-.52,.56),RNG.uniform(.17,.39))
    b.build(target)


def collision(target):
    for i,(x,y,w,d,h) in enumerate([
        (-5.7,2.06,2.95,.85,.96),(-4.28,6.7,2.52,.82,.96),(-14.15,-2.14,1.35,.78,.74),
        (-13.16,5.26,1.17,1.02,.54),(-11.45,-1.45,.32,.32,1.8),(-2.50,5.25,.30,.30,1.7),
    ]):
        b=MeshBatch(f"Block_Premium_{i:02}")
        b.box((x,y,h/2),(w,d,h),DARK)
        obj=b.build(target)
        obj.data.materials.clear()
        for attr in list(obj.data.color_attributes):
            obj.data.color_attributes.remove(attr)


def configure_reference(scene):
    cam=scene.camera
    target=Vector(FOCUS)
    planar=105*math.cos(PITCH)
    cam.location=target+Vector((math.sin(YAW)*planar,-math.cos(YAW)*planar,105*math.sin(PITCH)))
    cam.rotation_euler=(target-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.data.ortho_scale=SPAN*1920/1080
    sun=bpy.data.objects["Sol de tarde"]
    sun.location=(-37,26,22)
    sun.rotation_euler=(-sun.location).to_track_quat("-Z","Y").to_euler()
    sun.data.energy=2.58
    sun.data.color=(1,.795,.577)
    scene.cycles.samples=48


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system="METRIC"
    bpy.context.scene.unit_settings.scale_length=1
    MATERIALS.clear()
    RNG.seed(1183)
    palette()
    target=collection("Plaza de los Oficios")
    ground(target)
    paving(target)
    forge(target)
    council(target)
    granary(target)
    street_props(target)
    plants(target)
    export_pbr(ASSETS/"oficios-visual.glb",list(target.objects))
    solid=collection("Colisión · Oficios")
    collision(solid)
    from geometry import export
    export(ASSETS/"oficios-colision.glb",list(solid.objects))
    solid.hide_render=True
    solid.hide_viewport=True
    for ob in target.objects:
        if ob.name.startswith("FollajeLOD_"):
            ob.hide_render=True
            ob.hide_viewport=True
    bpy.ops.wm.save_as_mainfile(compress=True,filepath=str(ROOT/"assets-blender/environments/plaza-oficios.blend"))
    if "--render-reference" not in sys.argv:
        return
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/"assets-blender/environments/recinto-1180.blend"))
    scene=bpy.context.scene
    with bpy.data.libraries.load(str(ROOT/"assets-blender/environments/plaza-oficios.blend")) as (src,dst):
        dst.collections=["Plaza de los Oficios"]
    scene.collection.children.link(dst.collections[0])
    configure_reference(scene)
    scene.render.filepath=str(ROOT/"docs/evidence/E01A.3/referencia-blender.png")
    bpy.ops.render.render(write_still=True)


if __name__=="__main__":
    main()
