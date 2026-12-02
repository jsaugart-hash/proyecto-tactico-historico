"""Original skinned traveller with geometric garment contours and cyclic poses."""
import math

import bpy
from mathutils import Quaternion, Vector

from geometry import MeshBatch, collection, material


def build_character():
    target = collection("Viajero · malla y rig")
    for args in [
        ("Paño índigo",(.255,.39,.42),8,.94,0,1.3),
        ("Lana granate",(.55,.285,.199),8,.93,0,1.4),
        ("Lino sin teñir",(.73,.625,.44),12,.94,0,1.16),
        ("Cuero",(.32,.204,.123),8,.68,0,1.15),
        ("Piel",(.66,.457,.328),6,.77,0,.50),
        ("Pelo",(.245,.148,.096),15,.93,0,.61),
        ("Marfil",(.77,.70,.58),7,.77,0,.39),
        ("Pupila",(.112,.090,.072),6,.72,0,.46),
        ("Latón",(.61,.43,.207),14,.51,.55,.88),
    ]:
        material(*args)

    data = bpy.data.armatures.new("Esqueleto_humano")
    rig = bpy.data.objects.new("Rig_Viajero",data)
    target.objects.link(rig)
    rig.show_in_front = True
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    def bone(name, a, b, parent=None, deform=True):
        result = data.edit_bones.new(name)
        result.head, result.tail = a,b
        result.use_deform = deform
        if parent:
            result.parent = data.edit_bones[parent]
        return result

    bone("Root",(0,0,0),(0,0,.16),deform=False)
    bone("Hips",(0,0,.93),(0,0,1.10),"Root")
    bone("Spine",(0,0,1.10),(0,.012,1.42),"Hips")
    bone("Head",(0,.004,1.46),(0,.008,1.83),"Spine")
    bone("Socket_Back",(0,.14,1.30),(0,.22,1.30),"Spine",False)
    bone("Socket_Head",(0,0,1.82),(0,0,1.91),"Head",False)

    sides = [("Left",-1),("Right",1)]
    points = {}
    for side, s in sides:
        shoulder=(s*.181,.009,1.395)
        elbow=(s*.267,.008,1.151)
        wrist=(s*.309,-.047,.907)
        hand=(s*.312,-.060,.805)
        hip=(s*.092,.011,.938)
        knee=(s*.101,-.024,.519)
        ankle=(s*.107,.009,.120)
        toes=(s*.110,-.156,.057)
        points[side]=(shoulder,elbow,wrist,hand,hip,knee,ankle,toes)
        bone(f"UpperArm_{side}",shoulder,elbow,"Spine")
        bone(f"Forearm_{side}",elbow,wrist,f"UpperArm_{side}")
        bone(f"Hand_{side}",wrist,hand,f"Forearm_{side}")
        bone(f"Socket_{side}Hand",hand,(hand[0],hand[1],hand[2]-.07),f"Hand_{side}",False)
        bone(f"Thigh_{side}",hip,knee,"Hips")
        bone(f"Shin_{side}",knee,ankle,f"Thigh_{side}")
        bone(f"Foot_{side}",ankle,toes,f"Shin_{side}")
    bpy.ops.object.mode_set(mode="OBJECT")

    batch=MeshBatch("Viajero_indumentaria_y_rostro")
    weights=[]
    def record(start, weight):
        weights.extend([weight] * (len(batch.vertices)-start))
    def form(center, radii, key, tag, segments=17, rows=10, tint=.94):
        start=len(batch.vertices)
        batch.organic(center,radii,key,tint,segments,rows,.024)
        record(start,{tag:1})
    def garment(profile, key, tag, segments=28, tint=.93):
        rings=[]
        for i,(z,x,y,rx,ry) in enumerate(profile):
            ring=[]
            for j in range(segments):
                theta=math.tau*j/segments
                drape=.032 if key in ("Paño índigo","Lana granate","Lino sin teñir") else .008
                fold=1+drape*math.cos(6*theta+.25*i)+drape*.51*math.sin(11*theta+.43*i)
                ring.append((x+rx*math.cos(theta)*fold,y+ry*math.sin(theta)*fold,z+drape*.25*math.cos(3*theta+.15*i)))
            rings.append(ring)
        start=len(batch.vertices)
        batch.loft(rings,key,tint)
        if isinstance(tag,str):
            record(start,{tag:1})
        else:
            for z,*_ in profile:
                alpha=max(0,min(1,(z-1.03)/.22))
                weights.extend([{tag[0]:1-alpha,tag[1]:alpha}]*segments)
    def patch(center,size,key,tag,angle=0,tint=.90):
        start=len(batch.vertices)
        batch.box(center,size,key,.008,angle,tint)
        record(start,{tag:1})
    def line(a,b,width,key,tag,tint=.84):
        start=len(batch.vertices)
        batch.beam(a,b,width,key,tint,6)
        record(start,{tag:1})
    def limb(points, key, primary, secondary, segments=16):
        # Each ring is orthogonal to the limb and has its own skin weights.
        rings=[]
        direction=(Vector(points[0][0])-Vector(points[-1][0])).normalized()
        u=Vector((1,0,0))
        v=direction.cross(u).normalized()
        u=v.cross(direction).normalized()
        for p,rx,ry,_ in reversed(points):
            center=Vector(p)
            rings.append([tuple(center+u*(rx*math.cos(j*math.tau/segments))
                                       +v*(ry*math.sin(j*math.tau/segments)))
                          for j in range(segments)])
        batch.loft(rings,key,.92)
        for *_,alpha in reversed(points):
            weights.extend([{primary:1-alpha,secondary:alpha}]*segments)
    def along(a,b,t):
        return tuple(Vector(a).lerp(Vector(b),t))

    garment([(.852,0,.014,.201,.137),(.886,0,.015,.195,.134),(.937,0,.008,.176,.118),(.988,0,.009,.155,.106),
             (1.023,0,.007,.157,.109),(1.078,0,.006,.136,.096),(1.173,0,.012,.150,.109),(1.25,0,.011,.172,.119),(1.329,0,.009,.183,.118),
             (1.407,0,.012,.199,.110),(1.455,0,.008,.123,.082),(1.466,0,.005,.083,.061)],
            "Paño índigo",("Hips","Spine"))
    garment([(.847,0,.015,.203,.141),(.872,0,.015,.202,.140)],"Lino sin teñir","Hips",24,.79)
    garment([(1.045,0,.005,.142,.110),(1.09,0,.005,.144,.111)],"Cuero","Hips",26)
    patch((.012,-.11,1.067),(.072,.037,.058),"Latón","Hips")
    patch((.010,-.132,1.069),(.039,.010,.030),"Cuero","Hips")
    # Shoulder mantle shaped in a shallow asymmetrical drape, laid over the coat.
    garment([(1.342,0,.008,.215,.133),(1.371,0,.011,.222,.134),
             (1.428,0,.009,.180,.115),(1.484,0,.008,.094,.084)],"Lana granate","Spine",28,.93)
    line((.131,-.065,1.356),(-.097,-.139,1.099),.036,"Cuero","Spine")
    form((.181,.044,1.016),(.088,.064,.110),"Cuero","Hips",17,8,.95)
    patch((.159,-.008,1.035),(.068,.022,.053),"Latón","Hips",.22,.84)
    patch((.003,-.090,1.410),(.051,.024,.052),"Latón","Spine",.1,.84)
    for i in range(5):
        xp=.15-i*.064
        line((xp,-.137,1.312-i*.037),(xp-.03,-.141,1.292-i*.037),.005,"Cuero","Spine",.86)
    for i in range(8):
        theta=math.tau*i/8
        xp=.149*math.cos(theta)
        yp=.113*math.sin(theta)+.005
        form((xp,yp,1.067),(.012,.009,.011),"Latón","Hips",7,5,.76)
    garment([(1.408,0,.003,.068,.063),(1.515,0,.007,.063,.056)],"Piel","Head",18)
    # Head loft follows chin, cheek, temples, forehead and crown.
    garment([(1.485,0,-.013,.041,.046),(1.515,0,-.017,.069,.061),
             (1.566,0,-.013,.087,.080),(1.626,0,-.005,.091,.087),
             (1.695,0,.002,.091,.084),(1.753,0,.008,.079,.075),
             (1.789,0,.010,.054,.054),(1.807,0,.012,.016,.018)],"Piel","Head",30,.89)
    garment([(1.683,0,.002,.095,.094),(1.722,0,.004,.098,.094),
             (1.774,0,.008,.082,.080),(1.804,0,.011,.052,.059),(1.823,0,.010,.007,.012)],
            "Lana granate","Head",30,.82)
    garment([(1.680,0,.002,.096,.096),(1.700,0,.002,.099,.097)],
            "Lino sin teñir","Head",30,.84)
    form((0,-.091,1.614),(.017,.029,.045),"Piel","Head",19,11,.93)
    form((0,-.113,1.590),(.023,.016,.018),"Piel","Head",17,9,.92)
    form((0,-.071,1.534),(.057,.025,.040),"Pelo","Head",19,8,.78)
    form((0,-.092,1.565),(.041,.011,.009),"Pelo","Head",14,5,.65)
    for s in (-1,1):
        form((s*.083,.003,1.601),(.018,.026,.029),"Piel","Head",15,9,.91)
        form((s*.041,-.077,1.601),(.039,.015,.021),"Piel","Head",15,8,.95)
        form((s*.015,-.115,1.585),(.006,.004,.004),"Pelo","Head",8,5,.58)
        form((s*.038,-.086,1.637),(.016,.006,.005),"Marfil","Head",13,5,.72)
        form((s*.038,-.091,1.637),(.006,.003,.005),"Pupila","Head",10,5,.72)
        line((s*.018,-.089,1.653),(s*.058,-.079,1.648),.010,"Pelo","Head")
    for side,s in sides:
        shoulder,elbow,wrist,hand,hip,knee,ankle,toes=points[side]
        ua,fa,ha=f"UpperArm_{side}",f"Forearm_{side}",f"Hand_{side}"
        th,sh,fo=f"Thigh_{side}",f"Shin_{side}",f"Foot_{side}"
        limb([(along(shoulder,elbow,-.16),.060,.064,0),(shoulder,.079,.084,0),(along(shoulder,elbow,.32),.071,.079,0),
              (along(shoulder,elbow,.79),.061,.064,.16),(elbow,.060,.060,.55),
              (along(elbow,wrist,.32),.057,.059,1),(along(elbow,wrist,.85),.045,.047,1)],
             "Paño índigo",ua,fa)
        limb([(along(elbow,wrist,.77),.047,.047,1),(along(elbow,wrist,.94),.045,.047,1)],
             "Lino sin teñir",ua,fa)
        limb([(along(elbow,wrist,.91),.034,.036,.05),(wrist,.034,.037,.49),
              (along(wrist,hand,.39),.040,.033,1),(along(wrist,hand,.78),.039,.028,1),
              (hand,.023,.022,1)],"Piel",fa,ha)
        form((s*.284,-.085,.866),(.017,.020,.032),"Piel",ha,10,7)
        limb([(hip,.071,.074,0),(along(hip,knee,.35),.078,.081,0),
              (along(hip,knee,.77),.072,.075,.09),(knee,.066,.071,.53),
              (along(knee,ankle,.32),.062,.062,1),(along(knee,ankle,.77),.046,.050,1)],
             "Lino sin teñir",th,sh)
        limb([(along(knee,ankle,.3),.066,.070,0),(along(knee,ankle,.48),.063,.065,0),
              (along(knee,ankle,.81),.052,.057,.16),(ankle,.054,.058,.64)],"Cuero",sh,fo)
        form((s*.110,-.054,.078),(.062,.113,.057),"Cuero",fo,17,9,.94)
        form((s*.110,-.071,.029),(.066,.118,.023),"Cuero",fo,17,6,.47)
        patch((s*.110,-.049,.135),(.101,.055,.041),"Cuero",fo,tint=.72)
        form((s*.110,-.080,.144),(.022,.012,.018),"Latón",fo,9,6,.83)
        for offset in range(4):
            y=-.074-offset*.018
            line((s*.110-.028,y,.126),(s*.110+.028,y-.012,.126),.008,"Lino sin teñir",fo)

    obj=batch.build(target)
    obj.parent=rig
    for b in data.bones:
        obj.vertex_groups.new(name=b.name)
    for index,influences in enumerate(weights):
        for name,weight in influences.items():
            if weight>0:
                obj.vertex_groups[name].add([index],weight,"REPLACE")
    assert len(weights)==len(obj.data.vertices)
    mod=obj.modifiers.new("Deformación de indumentaria","ARMATURE")
    mod.object=rig
    animate(rig)
    return list(target.objects)


def animate(rig):
    scene=bpy.context.scene
    scene.render.fps=30
    scene.frame_start=1
    scene.frame_end=61
    rig.animation_data_create()
    actions=[]
    for name,length,leg,arm,bounce in [
        ("Idle_Stand",60, .017,.026,.013),
        ("Walk",33,.35,.245,.031),
        ("Run",23,.73,.60,.067),
    ]:
        action=bpy.data.actions.new(name)
        rig.animation_data.action=action
        for index in range(9):
            frame=1+index*length/8
            theta=math.tau*index/8
            pose=math.sin(theta)
            moving=length<60
            def turn(bone_name, world_axis, angle):
                pb=rig.pose.bones[bone_name]
                pb.rotation_mode='QUATERNION'
                local=pb.bone.matrix_local.to_quaternion().inverted() @ Vector(world_axis)
                pb.rotation_quaternion=Quaternion(local,angle)
                pb.keyframe_insert(data_path="rotation_quaternion",frame=frame,group=bone_name)
            hips=rig.pose.bones["Hips"]
            hips.location=(0,(abs(pose) if moving else .5+.5*pose)*bounce,0)
            hips.keyframe_insert(data_path="location",frame=frame,group="Hips")
            turn("Hips",(0,0,1),-.053*pose if moving else -.013*pose)
            turn("Spine",(0,0,1),pose*(.103 if moving else .028))
            turn("Head",(0,0,1),-.052*pose)
            for tag,sign in [("Left",-1),("Right",1)]:
                swing=pose*sign
                bend=max(0,-math.sin(theta+.26)*sign) if moving else 0
                turn(f"Thigh_{tag}",(1,0,0),leg*swing)
                turn(f"Shin_{tag}",(1,0,0),-.035-(.84 if name=="Run" else .48)*bend if moving else -.018)
                turn(f"Foot_{tag}",(1,0,0),.09*swing if moving else 0)
                turn(f"UpperArm_{tag}",(1,0,0),-arm*swing)
                turn(f"Forearm_{tag}",(1,0,0),(.66 if name=="Run" else .15)+arm*.28*bend)
        actions.append((name,action))
    rig.animation_data.action=None
    for name,action in actions:
        track=rig.animation_data.nla_tracks.new()
        track.name=name
        track.strips.new(name,1,action)
        track.mute=True
    for pb in rig.pose.bones:
        pb.location=(0,0,0)
        pb.rotation_quaternion=(1,0,0,0)
    scene.frame_set(1)
