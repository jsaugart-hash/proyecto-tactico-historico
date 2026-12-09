"""Fit the Tripo A pose to the existing Villalar bind pose without resampling UVs."""
import bpy
import json
import sys
from pathlib import Path
from mathutils import Matrix, Vector

root = Path(__file__).resolve().parents[2]
team = sys.argv[sys.argv.index('--') + 1]
v162 = '--v162' in sys.argv
revision = '--v161' in sys.argv or v162
evidence = 'V01.6.2' if v162 else 'V01.6.1' if revision else 'V01.6'
suffix = '-v0162' if v162 else '-v0161' if revision else '-v016'
sys.path.insert(0,str(Path(__file__).parent))
source_names = {'comuneros': 'd0909773d6b24b65', 'realistas': 'e5c9c98201f44eac'}
source = root / 'assets-blender/characters/sources/V01.6' / (source_names[team] + '.glb')
bpy.ops.wm.open_mainfile(filepath=str(root / 'assets-blender/characters' / (team + '-v0151.blend')))
rig = next(obj for obj in bpy.context.scene.objects if obj.type == 'ARMATURE')
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH':
        bpy.data.objects.remove(obj, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=str(source), import_pack_images=True)
mesh = next(obj for obj in bpy.context.selected_objects if obj.type == 'MESH')
mesh.name = 'Tripo_' + team
low = min(v.co.z for v in mesh.data.vertices)
high = max(v.co.z for v in mesh.data.vertices)
scale = 1.83 / (high - low)

def smooth(lo, hi, value):
    t = min(1.0, max(0.0, (value-lo)/(hi-lo)))
    return t*t*(3-2*t)

matrices = {}
hands = {}
for side, sign in [('Left', -1), ('Right', 1)]:
    # Landmarks measured on the orthographic source sheets in metres.
    shoulder = Vector((sign*.186, .006, 1.43))
    elbow = Vector((sign*.325, .002, 1.17))
    wrist = Vector((sign*.393, -.041, .978 if team == 'comuneros' else 1.012))
    fingertips = Vector((sign*.429, -.06, .793 if team == 'comuneros' else .818))
    hands[side] = (wrist,fingertips)
    for label, start, end in zip(['UpperArm', 'Forearm', 'Hand'],
                                 [shoulder, elbow, wrist], [elbow, wrist, fingertips]):
        name = label + '_' + side
        bone = rig.data.bones[name]
        direction = bone.tail_local-bone.head_local
        rotation = direction.rotation_difference(end-start).to_matrix().to_4x4()
        matrices[name] = Matrix.Translation(start) @ rotation @ Matrix.Translation(-bone.head_local)

groups = {bone.name:mesh.vertex_groups.new(name=bone.name)
          for bone in rig.data.bones if not bone.name.startswith('Socket')}
identity = Matrix.Identity(4)
maximum_error = 0.0
points = [Vector((v.co.x*scale,v.co.y*scale,(v.co.z-low)*scale)) for v in mesh.data.vertices]
if v162:
    from fierro_skin_v162 import classify,curled_point
    rigid,sleeves = classify(mesh.data,points)
curled = {}
for vertex in mesh.data.vertices:
    x,y,z = points[vertex.index]
    width = abs(x)
    side = 'Left' if x < 0 else 'Right'
    # Separate the flared sleeves from the trunk by a height-dependent seam.
    seam = .216 + .08 * smooth(1.18, 1.45, z) - .035 * smooth(.93, 1.24, z)
    arm = smooth(seam-.018, seam+.025, width) * (1-smooth(1.42, 1.54,z))
    arm *= smooth(.68,.75,z)
    # The bag sits in front of the hip, clear of the sleeve.
    if z < 1.12 and width < .264 and y < -.066:
        arm = 0
    if v162 and z < 1.20:
        # The sleeve and torso are topologically distinct below the armhole.
        # Keep the seam transition continuous at its upper boundary.
        arm = (1-smooth(1.13,1.20,z))*float(sleeves[vertex.index])+smooth(1.13,1.20,z)*arm
    if v162 and z >= 1.20:
        # Keep low cape folds attached to the chest rather than to the elbow.
        arm *= 1-.40*(1-smooth(.10,.19,abs(y)))
    neck = smooth(1.50, 1.59,z)
    torso = smooth(.97,1.14,z)
    legs = 1-smooth(.86,.99,z)
    knee = smooth(.455,.615,z) if revision else smooth(.47,.59,z)
    ankle = smooth(.10,.19,z)
    elbow = 1-smooth(1.105,1.235,z)
    wrist = 1-smooth(.936,1.013,z) if team == 'comuneros' else 1-smooth(.97,1.044,z)
    weights = {
        'Head': (1-arm)*neck,
        'Spine': (1-arm)*(1-neck)*(1-legs)*torso,
        'Hips': (1-arm)*(1-neck)*(1-legs)*(1-torso),
        'Thigh_'+side: (1-arm)*(1-neck)*legs*knee,
        'Shin_'+side: (1-arm)*(1-neck)*legs*(1-knee)*ankle,
        'Foot_'+side: (1-arm)*(1-neck)*legs*(1-knee)*(1-ankle),
        'UpperArm_'+side: arm*(1-wrist)*(1-elbow),
        'Forearm_'+side: arm*(1-wrist)*elbow,
        'Hand_'+side: arm*wrist,
    }
    if revision and not v162:
        # Keep the front/side leather bag on the pelvis, with a smooth boundary
        # on adjacent cloth. Taper hip-to-thigh transfer near the outer hem.
        bag_side = -1 if team == 'comuneros' else 1
        bag = (smooth(.105,.145,x*bag_side)*(1-smooth(.238,.287,width))
               * smooth(.811,.87,z)*(1-smooth(1.014,1.10,z))
               * (1-smooth(-.065,-.010,y)))
        for key in weights:
            weights[key] *= 1-bag
        weights['Hips'] += bag
    if v162 and rigid[vertex.index]:
        weights = {rigid[vertex.index]:1.0}
    weights = sorted(((w,name) for name,w in weights.items() if w > .0001), reverse=True)[:4]
    total = sum(w for w,_ in weights)
    blend = Matrix(((0,0,0,0),)*4)
    for weight,name in weights:
        weight /= total
        blend += matrices.get(name,identity)*weight
        groups[name].add([vertex.index],weight,'REPLACE')
    original = Vector((x,y,z))
    vertex.co = blend.inverted() @ original
    if v162 and sleeves[vertex.index] and z < 1.08 and any(name.startswith('Hand_') for _,name in weights):
        curled[vertex.index] = blend.inverted() @ curled_point(original,*hands[side])
    maximum_error = max(maximum_error,(blend @ vertex.co-original).length)

mesh.data.update()
if v162:
    mesh.shape_key_add(name='Basis')
    shape = mesh.shape_key_add(name='Dedos_Carrera')
    for index,position in curled.items():
        shape.data[index].co = position
    # Match the armature NLA track name so glTF merges the morph into Run.
    shape.value = 0
    run = next(t for t in rig.animation_data.nla_tracks if t.name=='Run').strips[0].action
    for frame in run.frame_range:
        shape.value = .78
        shape.keyframe_insert('value',frame=frame)
    shapes = mesh.data.shape_keys.animation_data
    action = shapes.action
    shapes.action = None
    track = shapes.nla_tracks.new()
    track.name = 'Run'
    track.strips.new('Run',round(run.frame_range[0]),action)
    track.mute = True
    shape.value = 0
mesh.parent = rig
modifier = mesh.modifiers.new('Villalar rig', 'ARMATURE')
modifier.object = rig

if '--compare' in sys.argv:
    # Render the original and the evaluated rig at the same A-pose landmarks.
    rig.animation_data_clear()
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for name,matrix in matrices.items():
        rig.pose.bones[name].matrix = matrix @ rig.data.bones[name].matrix_local
        bpy.context.view_layer.update()
    mesh.hide_render = True
    bpy.ops.import_scene.gltf(filepath=str(source), import_pack_images=True)
    original_mesh = next(obj for obj in bpy.context.selected_objects if obj.type == 'MESH')
    original_mesh.scale *= scale
    original_mesh.location.z = -low*scale
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.color_type = 'TEXTURE'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.show_shadows = False
    scene.render.resolution_x = 520
    scene.render.resolution_y = 760
    scene.render.resolution_percentage = 100
    bpy.ops.object.camera_add(location=(0,-6,.915))
    camera = bpy.context.object
    camera.rotation_euler = Vector((0,1,0)).to_track_quat('-Z','Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1.99
    scene.camera = camera
    for label in ('fuente','enlace'):
        mesh.hide_render = label == 'fuente'
        original_mesh.hide_render = label == 'enlace'
        scene.render.filepath = str(root/'docs/evidence'/evidence/f'{team}-{label}.png')
        bpy.ops.render.render(write_still=True)
    sys.exit(0)

animation = rig.animation_data
animation.use_nla = False
scene = bpy.context.scene
audit = {}
motion = None
if revision:
    sys.path.insert(0,str(Path(__file__).parent))
    from fierro_motion_v161 import bake
    motion = bake(rig,scene,matrices,v162=v162)
def minimum_at(frame):
    whole = int(frame)
    scene.frame_set(whole,subframe=frame-whole)
    evaluated = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return min((evaluated.matrix_world @ v.co).z for v in evaluated.data.vertices)

for track in animation.nla_tracks:
    action = track.strips[0].action
    animation.action = action
    start,end = map(round, action.frame_range)
    hip = rig.pose.bones['Hips']
    path = hip.path_from_id('location')
    original = []
    floor = {i:minimum_at(i/4) for i in range(start*4,end*4+1)}
    for frame in range(start,end+1):
        scene.frame_set(frame)
        parent_basis = hip.parent.matrix @ hip.parent.bone.matrix_local.inverted() @ hip.bone.matrix_local
        world_up = parent_basis.to_3x3().inverted() @ Vector((0,0,1))
        original.append((frame,hip.location.copy(),world_up))
    # Existing retimed clips can have fractional hip keys. Replace this channel
    # completely so those keys cannot override the clearance correction.
    for curve in list(action.fcurves):
        if curve.data_path == path:
            action.fcurves.remove(curve)
    corrections = []
    for frame,location,world_up in original:
        nearby = range(max(start*4,frame*4-4),min(end*4,frame*4+4)+1)
        rise = max(0,.005-min(floor[i] for i in nearby))
        hip.location = location + world_up*rise
        hip.keyframe_insert('location',frame=frame,group='Hips')
        corrections.append((frame,rise))
    for curve in action.fcurves:
        if curve.data_path == path:
            for key in curve.keyframe_points:
                key.interpolation = 'LINEAR'
    samples = [minimum_at(start+i/4) for i in range((end-start)*4+1)]
    audit[track.name] = {'samples':len(samples),'groundMin':min(samples),
                         'maxCorrection':max(rise for _,rise in corrections)}

animation.action = None
animation.use_nla = True
scene.frame_set(1)
bpy.ops.file.pack_all()
out = root / 'docs/evidence'/evidence
out.mkdir(parents=True,exist_ok=True)
(out / (team+'-deformacion.json')).write_text(json.dumps({
    'bindFitResidualMetres':maximum_error,'clips':audit,'motion':motion},indent=2)+'\n')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets-blender/characters'/(team+suffix+'.blend')),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'client/public/assets/villalar'/(team+'.glb')),
                          export_animation_mode='NLA_TRACKS')
