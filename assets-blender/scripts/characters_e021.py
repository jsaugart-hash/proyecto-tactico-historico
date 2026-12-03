"""Bake in-place stealth loops on the E01A.7.1 traveller rig in Blender."""

import json
from math import cos, radians, sin, sqrt, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
CHARACTERS = ROOT / 'assets-blender/characters'
EVIDENCE = ROOT / 'docs/evidence/E02.1'
bpy.ops.wm.open_mainfile(filepath=str(CHARACTERS / 'viajero-e01a7.blend'))
scene = bpy.context.scene
rig = bpy.data.objects['Rig_Viajero']
meshes = [obj for obj in rig.children if obj.type == 'MESH']
bones = rig.pose.bones
X = Vector((1, 0, 0))
UP = Vector((0, 0, 1))
FPS = scene.render.fps
animation = rig.animation_data
animation.use_nla = False


def update():
    bpy.context.view_layer.update()


def direct(name, direction, base=Quaternion()):
    bone = bones[name]
    rest = base @ bone.bone.matrix_local.to_quaternion()
    rotation = (rest @ Vector((0, 1, 0))).rotation_difference(direction.normalized()) @ rest
    bone.matrix = Matrix.Translation(bone.head) @ rotation.to_matrix().to_4x4()
    update()


def hips(z, pitch, twist=0):
    bone = bones['Hips']
    location = bone.bone.head_local.copy()
    location.z = z
    orientation = Quaternion(X, radians(pitch)) @ Quaternion(UP, radians(twist)) @ bone.bone.matrix_local.to_quaternion()
    bone.matrix = Matrix.Translation(location) @ orientation.to_matrix().to_4x4()
    update()


def leg(side, target):
    thigh, shin, foot = (f'{name}_{side}' for name in ('Thigh', 'Shin', 'Foot'))
    origin = bones[thigh].head.copy()
    base = target - origin
    direction = base.normalized()
    upper, lower = bones[thigh].length, bones[shin].length
    distance = min(base.length, upper + lower - .001)
    along = (upper * upper + distance * distance - lower * lower) / (2 * distance)
    bend = Vector((0, -1, 0))
    bend = (bend - direction * direction.dot(bend)).normalized()
    knee = origin + along * direction + sqrt(max(0, upper * upper - along * along)) * bend
    direct(thigh, knee - origin)
    direct(shin, target - bones[shin].head)
    direct(foot, Vector((0, -.165, -.063)))


def crouch(phase, moving):
    hips(.466 + .017 * cos(2 * phase), 19)
    direct('Spine', Vector((0, -.69, .72)))
    direct('Head', Vector((0, -.25, .97)))
    for index, (side, sign) in enumerate((('Left', -1), ('Right', 1))):
        swing = phase + index * tau / 2
        stride = .235 * cos(swing) if moving else .047 * sign
        lift = .092 * max(0, sin(swing)) if moving else 0
        leg(side, Vector((sign * .13, stride, .12 + lift)))
        reach = .26 * cos(swing) if moving else .03 * sign
        direct(f'UpperArm_{side}', Vector((sign * .23, reach - .22, -.88)))
        direct(f'Forearm_{side}', Vector((sign * .08, -.89, -.34)))
        direct(f'Hand_{side}', Vector((0, -.81, -.3)))


def prone(phase, moving):
    roll = sin(phase) if moving else 0
    hips(.232 + .012 * cos(2 * phase), 91, -55)
    flatter = Quaternion(X, radians(91))
    direct('Spine', Vector((.035 * roll, -1, .035)), flatter)
    direct('Head', Vector((.022 * roll, -.95, .18)), flatter)
    for index, (side, sign) in enumerate((('Left', -1), ('Right', 1))):
        swing = phase + index * tau / 2
        reach = cos(swing) if moving else sign * .12
        pull = max(0, sin(swing)) if moving else 0
        direct(f'UpperArm_{side}', Vector((sign * (.55 + .22 * reach), -.59 + .68 * reach, -.52)), flatter)
        direct(f'Forearm_{side}', Vector((-sign * (.30 + .18 * reach), -.80 - .20 * reach, -.19 + .18 * pull)), flatter)
        direct(f'Hand_{side}', Vector((0, -.99, -.065)), flatter)
        direct(f'Thigh_{side}', Vector((sign * (.12 + .15 * pull), .99, -.07 - .16 * pull)), flatter)
        direct(f'Shin_{side}', Vector((-sign * .055, .99, -.05 + .22 * pull)), flatter)
        direct(f'Foot_{side}', Vector((sign * .06, .55, -.34 + .12 * pull)), flatter)


def surface_limits():
    graph = bpy.context.evaluated_depsgraph_get()
    heights = [(obj.matrix_world @ vertex.co).z
               for obj in meshes for vertex in obj.evaluated_get(graph).data.vertices]
    return min(heights), max(heights)


results = {}
for name, pose, seconds, moving in (
    ('Crouch_Idle', crouch, 2, False), ('Crouch_Walk', crouch, .72, True),
    ('Prone_Idle', prone, 2, False), ('Prone_Crawl', prone, .60, True),
):
    action = bpy.data.actions.new(name)
    animation.action = action
    end = round(seconds * FPS) + 1
    previous = {}
    for frame in range(1, end + 1):
        scene.frame_set(frame)
        for bone in bones:
            bone.matrix_basis = Matrix.Identity(4)
            bone.rotation_mode = 'QUATERNION'
        update()
        pose(tau * (frame - 1) / (end - 1), moving)
        low, _ = surface_limits()
        hips_bone = bones['Hips']
        limit = .012 if name.startswith('Prone') else .005
        if name.startswith('Prone') or low < limit:
            hips_bone.matrix = Matrix.Translation(UP * (limit - low)) @ hips_bone.matrix
            update()
        hips_bone.keyframe_insert('location', frame=frame, group='Hips')
        for bone in bones:
            if not bone.name.startswith('Socket'):
                rotation = bone.rotation_quaternion.copy()
                if bone.name in previous and previous[bone.name].dot(rotation) < 0:
                    rotation.negate()
                    bone.rotation_quaternion = rotation
                previous[bone.name] = rotation
                bone.keyframe_insert('rotation_quaternion', frame=frame, group=bone.name)
    for curve in action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation = 'LINEAR'
    bounds = []
    for frame in range(1, end):
        for fraction in (0, .5):
            scene.frame_set(frame, subframe=fraction)
            bounds.append(surface_limits())
    results[name] = dict(seconds=(end - 1) / FPS, samples=len(bounds),
                         minimum=min(pair[0] for pair in bounds), maximum=max(pair[1] for pair in bounds))
    animation.action = None
    track = animation.nla_tracks.new()
    track.name = name
    track.strips.new(name, 1, action)

def sample_pose(name):
    action = bpy.data.actions[name]
    animation.action = action
    scene.frame_set(round(action.frame_range[0]))
    return bones['Hips'].location.copy(), {b.name: b.rotation_quaternion.copy() for b in bones}


def key_pose(from_pose, to_pose, alpha, frame):
    start, start_rotations = from_pose
    end, end_rotations = to_pose
    for bone in bones:
        bone.matrix_basis = Matrix.Identity(4)
        bone.rotation_quaternion = start_rotations[bone.name].slerp(end_rotations[bone.name], alpha)
    bones['Hips'].location = start.lerp(end, alpha)
    update()
    clearance, _ = surface_limits()
    if clearance < .008:
        hip = bones['Hips']
        hip.matrix = Matrix.Translation(UP * (.008 - clearance)) @ hip.matrix
        update()
    bones['Hips'].keyframe_insert('location', frame=frame, group='Hips')
    for bone in bones:
        if not bone.name.startswith('Socket'):
            bone.keyframe_insert('rotation_quaternion', frame=frame, group=bone.name)


states = {name: sample_pose(action) for name, action in (
    ('Stand', 'Idle_Stand'), ('Crouch', 'Crouch_Idle'), ('Prone', 'Prone_Idle'),
)}
transitions = {}
for path, seconds in (
    (('Stand', 'Crouch'), .38), (('Crouch', 'Prone'), .60), (('Stand', 'Crouch', 'Prone'), .85),
):
    for sequence in (path, tuple(reversed(path))):
        name = f'{sequence[0]}_To_{sequence[-1]}'
        action = bpy.data.actions.new(name)
        animation.action = action
        end = round(seconds * FPS) + 1
        for frame in range(1, end + 1):
            scene.frame_set(frame)
            progress = (frame - 1) / (end - 1) * (len(sequence) - 1)
            segment = min(int(progress), len(sequence) - 2)
            blend = progress - segment
            eased = blend * blend * (3 - 2 * blend)
            key_pose(states[sequence[segment]], states[sequence[segment + 1]], eased, frame)
        for curve in action.fcurves:
            for point in curve.keyframe_points:
                point.interpolation = 'LINEAR'
        clearance, previous, rise, chest = 1, None, 0, -1
        spine = bones['Spine']
        rest_front = spine.bone.matrix_local.to_quaternion().inverted() @ Vector((0, -1, 0))
        for subframe in range((end - 1) * 2 + 1):
            scene.frame_set(1 + subframe // 2, subframe=.5 * (subframe % 2))
            low, _ = surface_limits()
            clearance = min(clearance, low)
            root_height = bones['Hips'].head.z
            if previous is not None:
                rise = max(rise, abs(root_height - previous))
            previous = root_height
            chest = max(chest, (spine.matrix.to_quaternion() @ rest_front).z)
        transitions[name] = dict(seconds=(end - 1) / FPS, minimum=clearance,
                                 maxHipDeltaPerHalfFrame=rise, maxChestUpComponent=chest)
        animation.action = None
        track = animation.nla_tracks.new()
        track.name = name
        track.strips.new(name, 1, action)


animation.use_nla = True
for bone in bones:
    bone.matrix_basis = Matrix.Identity(4)
scene.frame_set(1)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(CHARACTERS / 'viajero-e021.blend'), compress=True)
bpy.ops.object.select_all(action='DESELECT')
for obj in [rig, *meshes]:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(CHARACTERS / 'derived/viajero-e021.glb'),
                          use_selection=True, export_animations=True, export_animation_mode='NLA_TRACKS')
(EVIDENCE / 'animaciones.json').write_text(json.dumps({'loops': results, 'transitions': transitions}, indent=2) + '\n')
print(results)
