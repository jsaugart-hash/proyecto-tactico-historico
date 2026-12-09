"""Bake foot trajectories and joint orientations on the existing Villalar rig."""
from math import cos, degrees, pi, sin, sqrt
from mathutils import Matrix, Quaternion, Vector
import bpy

FORWARD = Vector((0, -1, 0))
UP = Vector((0, 0, 1))
X = Vector((1, 0, 0))
SIDES = (('Left', -1), ('Right', 1))

def aim(bone, direction, reference):
    correction = (reference @ Vector((0, 1, 0))).rotation_difference(direction.normalized())
    bone.matrix = Matrix.Translation(bone.head) @ (correction @ reference).to_matrix().to_4x4()
    bpy.context.view_layer.update()

def solve_leg(bones, side, target, toe_pitch):
    thigh, shin, foot = (bones[f'{part}_{side}'] for part in ('Thigh','Shin','Foot'))
    origin = thigh.head.copy()
    offset = target - origin
    direction = offset.normalized()
    a, b = thigh.bone.length, shin.bone.length
    distance = min(a+b-.003, offset.length)
    along = (a*a+distance*distance-b*b)/(2*distance)
    pole = (FORWARD-direction*FORWARD.dot(direction)).normalized()
    knee = origin+direction*along+pole*sqrt(max(0,a*a-along*along))
    aim(thigh,knee-origin,thigh.bone.matrix_local.to_quaternion())
    aim(shin,origin+direction*distance-shin.head,shin.bone.matrix_local.to_quaternion())
    pitch = Quaternion(X,toe_pitch)
    foot.matrix = Matrix.Translation(foot.head) @ (pitch @ foot.bone.matrix_local.to_quaternion()).to_matrix().to_4x4()
    bpy.context.view_layer.update()

def gait(phase, period, speed, duty, lift):
    # During support the local foot moves backward by exactly travel speed.
    half = period*speed*duty/2
    if phase <= duty:
        return -half+period*speed*phase, 0, 0
    swing = (phase-duty)/(1-duty)
    eased = swing*swing*(3-2*swing)
    elevation = sin(pi*swing)**2
    return half*(1-2*eased), lift*elevation, .27*sin(2*pi*swing)*sin(pi*swing)

def align_palm(bones, side, local_normal, desired):
    hand, forearm = (bones[f'{part}_{side}'] for part in ('Hand','Forearm'))
    orientation = hand.matrix.to_quaternion()
    axis = (hand.tail-hand.head).normalized()
    normal = orientation @ local_normal
    actual = (normal-axis*normal.dot(axis)).normalized()
    target = (desired-axis*desired.dot(axis)).normalized()
    if not target.length:
        return
    turn = actual.rotation_difference(target)
    # Share the twist with the sleeve, while preserving the wrist trajectory.
    elbow_axis = (forearm.tail-forearm.head).normalized()
    twist = Quaternion(elbow_axis,turn.angle*.32*(1 if turn.axis.dot(axis)>0 else -1))
    forearm.matrix = Matrix.Translation(forearm.head) @ (twist @ forearm.matrix.to_quaternion()).to_matrix().to_4x4()
    bpy.context.view_layer.update()
    hand.matrix = Matrix.Translation(hand.head) @ (turn @ orientation).to_matrix().to_4x4()
    bpy.context.view_layer.update()

def plant_hand(bones, side, sign, phase, seconds):
    upper, fore, hand = (bones[f'{part}_{side}'] for part in ('UpperArm','Forearm','Hand'))
    y,lift,_ = gait(phase,seconds,1.6,.48,.082)
    target = Vector((sign*.245,-.57+y,.039+lift))
    origin = upper.head.copy()
    delta = target-origin
    axis = delta.normalized()
    a,b = upper.bone.length,fore.bone.length
    span = min(delta.length,a+b-.004)
    along = (span*span+a*a-b*b)/(2*span)
    outward = Vector((sign,0,-.20))
    pole = (outward-axis*outward.dot(axis)).normalized()
    elbow = origin+axis*along+pole*sqrt(max(0,a*a-along*along))
    flat = Quaternion(X,pi/2)
    aim(upper,elbow-origin,flat @ upper.bone.matrix_local.to_quaternion())
    aim(fore,origin+axis*span-fore.head,flat @ fore.bone.matrix_local.to_quaternion())
    aim(hand,Vector((0,-1,-.04)),flat @ hand.bone.matrix_local.to_quaternion())

def bake(rig, scene, bind_matrices, v162=False):
    bones = rig.pose.bones
    result = {}
    local_normals = {side:(bind_matrices[f'Hand_{side}'] @
                           bones[f'Hand_{side}'].bone.matrix_local).to_quaternion().inverted() @ FORWARD
                     for side,_ in SIDES}
    def palm_target(posture,sign):
        return {'Prone':Vector((0,0,-1)), 'Crouch':Vector((-sign*.32,0,-1)),
                'Stand':Vector((-sign,0,-.20))}[posture]
    parameters = {
        'Walk': (1.4,.57,.125,.810,.016),
        'Run': (4.5,.32,.239,.803,.055),
        'Crouch_Walk': (2.9,.45,.10,.548,.012),
    }
    if v162:
        parameters.update({'Walk':(1.4,.57,.086,.820,.014),'Run':(4.5,.32,.172,.812,.047)})
    for track in rig.animation_data.nla_tracks:
        name = track.name
        action = track.strips[0].action
        rig.animation_data.action = action
        start,end = map(round,action.frame_range)
        frames = range(start,end+1)
        knee_samples = []
        data = []
        for frame in frames:
            scene.frame_set(frame)
            phase = (frame-start)/(end-start)
            hip = bones['Hips']
            if name in parameters:
                speed,duty,lift,height,bounce = parameters[name]
                center = hip.head.copy()
                center.z = height + bounce*sin(2*pi*phase)**2
                matrix = hip.matrix.copy()
                matrix.translation = center
                hip.matrix = matrix
                bpy.context.view_layer.update()
                for side,sign in SIDES:
                    p = (phase+(0 if sign < 0 else .5)) % 1
                    y,z,pitch = gait(p,(end-start)/scene.render.fps,speed,duty,lift)
                    solve_leg(bones,side,Vector((sign*.115,y,.120+z)),pitch)
            for side,sign in SIDES:
                if name == 'Prone_Crawl':
                    p = 2*pi*phase+(0 if sign < 0 else pi)
                    pull = max(0,sin(p))**2
                    reach = cos(p)
                    flat = Quaternion(X,pi/2)
                    for part,direction in (
                        ('Thigh',(sign*(.09+.31*pull),1,-.10-.22*pull)),
                        ('Shin',(-sign*(.04+.14*pull),1,.10+.68*pull)),
                        ('UpperArm',(sign*(.42+.14*reach),-.73+.50*reach,-.44)),
                        ('Forearm',(-sign*.20,-.77,.06+.21*pull)),
                        ('Hand',(0,-1,-.04-.10*pull)),
                    ):
                        bone = bones[f'{part}_{side}']
                        aim(bone,Vector(direction),flat @ bone.bone.matrix_local.to_quaternion())
                    if v162:
                        plant_hand(bones,side,sign,(phase+(0 if sign < 0 else .5)) % 1,
                                   (end-start)/scene.render.fps)
                if v162 and name == 'Run':
                    p = (phase+(0 if sign < 0 else .5)) % 1
                    # Opposite leg forward during the forward arm swing.
                    swing = cos(2*pi*(p-.16))
                    for part,direction in (
                        ('UpperArm',(sign*.15,.54*swing,-.86)),
                        ('Forearm',(sign*.055,-.76,-.38+.28*swing)),
                    ):
                        bone = bones[f'{part}_{side}']
                        aim(bone,Vector(direction),bone.bone.matrix_local.to_quaternion())
                if '_To_' in name:
                    source,target = name.split('_To_')
                    eased = phase*phase*(3-2*phase)
                    desired = palm_target(source,sign).lerp(palm_target(target,sign),eased)
                else:
                    posture = name.split('_')[0] if name.startswith(('Crouch','Prone')) else 'Stand'
                    desired = palm_target(posture,sign)
                align_palm(bones,side,local_normals[side],desired)
            bpy.context.view_layer.update()
            rotations = {}
            for side,_ in SIDES:
                parts = ['Hand','Forearm']
                if name in parameters:
                    parts += ['Thigh','Shin','Foot']
                    if v162 and name == 'Run':
                        parts.append('UpperArm')
                elif name == 'Prone_Crawl':
                    parts = ['Thigh','Shin','UpperArm','Forearm','Hand']
                for part in parts:
                    bone = bones[f'{part}_{side}']
                    rotations[bone.name] = bone.rotation_quaternion.copy()
            thigh,shin,foot = (bones[f'{part}_Left'] for part in ('Thigh','Shin','Foot'))
            knee_samples.append(degrees((shin.head-thigh.head).angle(foot.head-shin.head)))
            data.append((frame,rotations,hip.location.copy()))
        paths = {bones[key].path_from_id('rotation_quaternion') for key in data[0][1]}
        if name in parameters:
            paths.add(bones['Hips'].path_from_id('location'))
        for curve in list(action.fcurves):
            if curve.data_path in paths:
                action.fcurves.remove(curve)
        previous = {}
        for frame,rotations,location in data:
            for key,rotation in rotations.items():
                if key in previous:
                    rotation.make_compatible(previous[key])
                previous[key]=rotation
                bone=bones[key]
                bone.rotation_quaternion=rotation
                bone.keyframe_insert('rotation_quaternion',frame=frame,group=key)
            if name in parameters:
                bones['Hips'].location=location
                bones['Hips'].keyframe_insert('location',frame=frame,group='Hips')
        for curve in action.fcurves:
            if curve.data_path in paths:
                for key in curve.keyframe_points:
                    key.interpolation='LINEAR'
        result[name]={'kneeMinDegrees':min(knee_samples),'kneeMaxDegrees':max(knee_samples)}
    return result
