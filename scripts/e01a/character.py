"""Rig, traveller costume and locomotion actions for the modular character."""
from math import pi, sin, tau
import bpy
from mesh import Mesh


def traveller(collection, material):
    armature = bpy.data.armatures.new("Humanoide universal")
    rig = bpy.data.objects.new("Viajero", armature)
    collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    skeleton = {
        "Root": ((0,0,0),(0,0,.20),None),
        "Hips": ((0,0,.91),(0,0,1.08),"Root"),
        "Spine": ((0,0,1.08),(0,0,1.27),"Hips"),
        "Chest": ((0,0,1.27),(0,0,1.50),"Spine"),
        "Neck": ((0,0,1.50),(0,0,1.60),"Chest"),
        "Head": ((0,0,1.60),(0,0,1.79),"Neck"),
        "Socket_Back": ((0,.16,1.37),(0,.22,1.37),"Chest"),
        "Socket_Head": ((0,0,1.79),(0,0,1.87),"Head"),
    }
    for side, sign in (("Left",1),("Right",-1)):
        skeleton.update({
            f"UpperArm_{side}": ((sign*.18,0,1.49),(sign*.255,0,1.22),"Chest"),
            f"Forearm_{side}": ((sign*.255,0,1.22),(sign*.285,-.028,.99),f"UpperArm_{side}"),
            f"Hand_{side}": ((sign*.285,-.028,.99),(sign*.285,-.042,.90),f"Forearm_{side}"),
            f"Thigh_{side}": ((sign*.105,0,.93),(sign*.104,-.010,.51),"Hips"),
            f"Shin_{side}": ((sign*.104,-.010,.51),(sign*.106,.018,.11),f"Thigh_{side}"),
            f"Foot_{side}": ((sign*.106,.018,.11),(sign*.106,-.13,.061),f"Shin_{side}"),
            f"Socket_{side}Hand": ((sign*.285,-.062,.952),(sign*.285,-.13,.952),f"Hand_{side}"),
        })
    for name,(head,tail,parent) in skeleton.items():
        bone=armature.edit_bones.new(name)
        bone.head=head; bone.tail=tail
    for name,(_,_,parent) in skeleton.items():
        if parent:
            armature.edit_bones[name].parent=armature.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    m=Mesh()
    m.profile(((0,0,.78,.197,.14),(0,0,.92,.187,.134),(0,0,1.09,.154,.116),
               (0,0,1.13,.15,.115)),"cloth",.9,12,"Hips")
    m.profile(((0,0,1.07,.154,.116),(0,.004,1.18,.167,.122),(0,.01,1.27,.184,.128)),
              "cloth",.92,12,"Spine")
    m.profile(((0,.01,1.27,.184,.128),(0,.012,1.40,.207,.142),(0,.009,1.51,.173,.108),
               (0,0,1.53,.087,.078)),"cloth",.97,12,"Chest")
    m.profile(((0,0,1.075,.163,.124),(0,0,1.12,.166,.126)),"leather",.66,12,"Hips")
    m.box(.015,-.128,1.075,.078,.028,.064,"iron",.87,cut=.012,group="Hips")
    m.profile(((.165,-.035,.89,.059,.046),(.165,-.033,.94,.068,.052),
               (.165,-.031,1.06,.067,.053)),"leather",.74,9,"Hips")
    # Shoulder mantle, collar and torso strap use separate detail meshes within the weighted body.
    m.profile(((0,.008,1.39,.221,.143),(0,.009,1.48,.21,.128),(0,0,1.54,.103,.086)),
              "wood",.82,13,"Chest")
    m.tube((0,0,1.49),(0,-.006,1.62),.057,.060,"skin",.89,10,"Neck")
    m.profile(((0,-.022,1.565,.045,.054),(0,-.014,1.61,.069,.069),(0,-.009,1.69,.081,.082),
               (0,.001,1.755,.077,.077),(0,.012,1.792,.049,.053)),"skin",.94,12,"Head")
    m.profile(((0,.018,1.705,.088,.084),(0,.014,1.753,.088,.087),(0,.007,1.798,.068,.073),
               (0,.008,1.82,.017,.024)),"lime",.69,12,"Head")
    m.profile(((0,.012,1.698,.088,.087),(0,.008,1.717,.091,.088)),"wood",.63,12,"Head")
    m.profile(((0,-.021,1.566,.046,.054),(0,-.024,1.585,.067,.061),
               (0,-.018,1.614,.069,.053)),"wood",.67,10,"Head")
    m.profile(((0,-.081,1.626,.019,.016),(0,-.089,1.640,.022,.023),
               (0,-.078,1.675,.012,.014)),"skin",.97,8,"Head")
    for x in (-.032,.032):
        m.box(x,-.081,1.667,.021,.009,.009,"wood",.53,group="Head")
    for side, sign in (("Left",1),("Right",-1)):
        m.tube((sign*.18,0,1.455),(sign*.255,0,1.22),.085,.057,"cloth",.93,9,f"UpperArm_{side}")
        m.tube((sign*.255,0,1.22),(sign*.285,-.028,.99),.058,.039,"lime",.80,9,f"Forearm_{side}")
        m.profile(((sign*.284,-.037,.900,.022,.027),(sign*.284,-.040,.94,.033,.031),
                   (sign*.285,-.028,.995,.031,.029)),"skin",.9,8,f"Hand_{side}")
        m.tube((sign*.105,0,.91),(sign*.104,-.010,.51),.084,.055,"wood",.76,9,f"Thigh_{side}")
        m.tube((sign*.104,-.010,.51),(sign*.106,.018,.108),.057,.040,"slate",.82,9,f"Shin_{side}")
        for z in (.19,.25,.31):
            m.profile(((sign*.106,.012,z,.053,.054),(sign*.106,.012,z+.018,.053,.054)),"leather",.69,8,f"Shin_{side}")
        m.profile(((sign*.106,-.045,.019,.063,.133),(sign*.106,-.050,.051,.068,.132),
                   (sign*.106,-.010,.115,.051,.076)),"leather",.58,10,f"Foot_{side}")
    mesh=m.object("Viajero | lino, lana y cuero",collection,material)
    mesh.parent=rig
    modifier=mesh.modifiers.new("Deformación universal","ARMATURE")
    modifier.object=rig
    animate(rig)
    rig.select_set(False)


def animate(rig):
    clips = (("Idle_Stand",64,0),("Walk",30,1),("Run",21,2),("Crouch_Idle",56,3),
             ("Crouch_Walk",37,4),("Prone_Idle",60,5),("Prone_Crawl",48,6))
    rig.animation_data_create()
    bones=rig.pose.bones
    animated=("Root","Hips","Spine","Chest","Head",*(f"{part}_{side}" for side in ("Left","Right")
                 for part in ("Thigh","Shin","Foot","UpperArm","Forearm")))
    for name, frames, mode in clips:
        action=bpy.data.actions.new(name)
        action.use_fake_user=True
        rig.animation_data.action=action
        for index in range(9):
            frame=1+frames*index/8
            wave=sin(index*tau/8)
            alternate=sin(index*tau/8+pi/2)
            move=mode in (1,2,4,6)
            crouch=mode in (3,4)
            prone=mode in (5,6)
            for bone in bones:
                bone.rotation_mode="XYZ"
                bone.rotation_euler=(0,0,0)
                bone.location=(0,0,0)
            bones["Root"].rotation_euler.x=-pi*.49 if prone else 0
            bones["Hips"].location.y= (-.70 if prone else -.38 if crouch else .013*wave)
            bones["Spine"].rotation_euler.x=.29 if crouch else .13 if mode==2 else .025*wave
            bones["Chest"].rotation_euler.y=wave*(.095 if move else .021)
            bones["Head"].rotation_euler.x=-.14 if crouch else -.21 if prone else .022*alternate
            amplitude=.70 if mode==2 else .43 if mode==1 else .27
            for side, phase in (("Left",1),("Right",-1)):
                step=wave*phase if move else 0
                thigh=.78 if crouch else -.12 if prone else 0
                knee=-1.38 if crouch else -.19 if prone else 0
                bones[f"Thigh_{side}"].rotation_euler.x=thigh+step*amplitude
                bones[f"Shin_{side}"].rotation_euler.x=knee-max(0,-step)*(.73 if mode==2 else .37)
                bones[f"Foot_{side}"].rotation_euler.x=-.28 if crouch else -.16*step
                bones[f"UpperArm_{side}"].rotation_euler.x=(-1.27 if prone else -.28 if crouch else 0)-step*amplitude*.72
                bones[f"Forearm_{side}"].rotation_euler.x=(-.68 if prone or mode==2 else -.15)-abs(step)*.16
            for bone_name in animated:
                bone=bones[bone_name]
                bone.keyframe_insert(data_path="location",frame=frame,group=bone_name)
                bone.keyframe_insert(data_path="rotation_euler",frame=frame,group=bone_name)
        rig.animation_data.action=None
        track=rig.animation_data.nla_tracks.new()
        track.name=name
        strip=track.strips.new(name,1,action)
        strip.name=name
        track.mute=True
    for bone in bones:
        bone.rotation_euler=(0,0,0)
        bone.location=(0,0,0)
