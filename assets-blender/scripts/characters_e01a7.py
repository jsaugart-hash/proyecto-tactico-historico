"""Model the E01A.7 cast on the original metric rig and export both actors."""

import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_diorama import ASSETS, ROOT, SOURCES, export_pbr
from geometry import MATERIALS, RNG, MeshBatch, collection, material
from surfaces import field, maps, packed

RAW = SOURCES / "characters" / "derived"
EVIDENCE = ROOT / "docs" / "evidence" / "E01A.7.1"
WOOL = "Paño índigo"
CAPE = "Lana del Viajero"
MANTLE = "Lana del mercader"
LINEN = "Lino crudo"
LEATHER = "Cuero de roble"
SOLE = "Cuero de suela"
SKIN = "Piel"
HAIR = "Pelo"
BRASS = "Latón"
PALETTE = {
    WOOL: ((.24, .35, .36), 4, .94, 0),
    CAPE: ((.211, .345, .369), 1, .95, 0),
    MANTLE: ((.253, .348, .350), 1, .92, 0),
    LINEN: ((.60, .51, .38), 8, .91, 0),
    LEATHER: ((.337, .223, .141), 4, .71, 0),
    SOLE: ((.125, .088, .063), 6, .84, 0),
    SKIN: ((.59, .394, .263), 7, .78, 0),
    HAIR: ((.148, .101, .074), 11, .88, 0),
    BRASS: ((.49, .35, .20), 8, .58, .50),
}


def dye_materials():
    """Pack dyewear, thread and edge stitching into the editable materials."""
    for index, (name, (color, scale, roughness, metallic)) in enumerate(PALETTE.items()):
        material(name, color, scale, roughness, metallic, .32)
        mat = MATERIALS[name][0]
        if name not in {WOOL, CAPE, MANTLE, LINEN, LEATHER, SOLE}:
            continue
        rng = np.random.default_rng(1180 + index)
        y, x = np.indices((256, 256)) / 256
        wear = field(x, y, 4, 6, rng)
        grain = field(x, y, 35, 44, rng)
        textile = name in {WOOL, CAPE, MANTLE, LINEN}
        if textile:
            grain += .33 * np.cos(x * 2 * math.pi * 64) * np.sin(y * 2 * math.pi * 48)
        thread = np.zeros_like(wear)
        if name in {CAPE, MANTLE}:
            mat.use_backface_culling = False
            line = np.exp(-((y - .963) / .012)**2)
            thread = line * (.21 + .79 * np.maximum(0, np.cos(x * 2 * math.pi * 29))**2)
        rgb = np.asarray(color) * (1 + (.14 * wear + .085 * grain + .26 * thread)[:, :, None])
        mat.node_tree.nodes["Base Color Texture"].image = packed(name + " · trama", rgb)
        maps(mat, .30 * grain + .45 * thread, np.clip(roughness + .04 * wear, .6, .98), 2.8)


class SkinPart:
    def __init__(self, name):
        self.batch = MeshBatch(name)
        self.weights = []
        self.uv = {}

    def add(self, operation, weights, *args, **kwargs):
        first = len(self.batch.vertices)
        operation(*args, **kwargs)
        self.weights.extend([weights] * (len(self.batch.vertices) - first))

    def loft(self, rings, key, weights, tint=.94):
        self.batch.loft(rings, key, tint)
        for ring, row in zip(rings, weights, strict=True):
            self.weights.extend([row] * len(ring))

    def fabric(self, rings, key, weights, wrapped):
        n = len(rings[0])
        stride = n if wrapped else n - 1
        faces = [(r*n + j, r*n + (j+1) % n, (r+1)*n + (j+1) % n, (r+1)*n + j)
                 for r in range(len(rings)-1) for j in range(stride)]
        offset = len(self.batch.faces)
        self.batch.shape([v for ring in rings for v in ring], faces, key, .96, True)
        for r in range(len(rings)-1):
            v0, v1 = r / (len(rings)-1), (r+1) / (len(rings)-1)
            for j in range(stride):
                u0, u1 = j / stride, (j+1) / stride
                self.uv[offset+r*stride+j] = ((u0,v0),(u1,v0),(u1,v1),(u0,v1))
        for ring, row in zip(rings, weights, strict=True):
            self.weights.extend([row] * len(ring))

    def form(self, center, radii, material_key, bone, segments=14, rows=7, tint=.94):
        self.add(self.batch.organic, {bone: 1}, center, radii, material_key, tint, segments, rows, .018)

    def box(self, center, size, material_key, bone, bevel=.01, angle=0, tint=.94):
        self.add(self.batch.box, {bone: 1}, center, size, material_key, bevel, angle, tint)

    def strap(self, a, b, width, bone, tint=.82):
        self.add(self.batch.beam, {bone: 1}, a, b, width, LEATHER, tint, 5)

    def build(self, target, rig):
        assert len(self.batch.vertices) == len(self.weights)
        obj = self.batch.build(target)
        obj.parent = rig
        for index, influences in enumerate(self.weights):
            for name, weight in influences.items():
                if weight > 0:
                    group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
                    group.add([index], weight, "REPLACE")
        for index, coordinates in self.uv.items():
            for li, uv in zip(obj.data.polygons[index].loop_indices, coordinates, strict=True):
                obj.data.uv_layers.active.data[li].uv = uv
        obj.modifiers.new("Indumentaria · rig común", "ARMATURE").object = rig
        return obj


def blend(a, b, factor):
    return {a: 1-factor, b: factor}


def shell(part, profile, key, weights, segments=24, folds=.04, tint=.94, open_ends=False):
    rings = []
    for row, (z, rx, ry) in enumerate(profile):
        rings.append([(rx * math.cos(angle) * (1 + folds*math.cos(7*angle + .29*row)),
                       ry * math.sin(angle) * (1 + folds*math.cos(7*angle + .29*row)),
                       z + folds*.10*math.cos(3*angle + .17*row))
                      for angle in (math.tau*j/segments for j in range(segments))])
    if open_ends:
        part.fabric(rings, key, weights, wrapped=True)
    else:
        part.loft(rings, key, weights, tint)


def tube(part, rings, key, bones, segments=12, tint=.94):
    # The profiles run from wrist/ankle toward the torso. Each ring
    # follows the local axis so the cuffs keep their round cross-section.
    points = [Vector(ring[0]) for ring in rings]
    geometry = []
    for i, (center, width, depth, _) in enumerate(rings):
        axis = (points[min(i+1, len(rings)-1)] - points[max(i-1, 0)]).normalized()
        normal = axis.cross(Vector((1, 0, 0))).normalized()
        tangent = normal.cross(axis).normalized()
        geometry.append([Vector(center) + width*math.cos(t)*tangent + depth*math.sin(t)*normal
                         for t in (math.tau*j/segments for j in range(segments))])
    part.loft(geometry, key, [blend(*bones, fraction) for *_, fraction in rings], tint)


def dress(merchant):
    part = SkinPart("Túnica y faja" if merchant else "Jubón y cinturón")
    if merchant:
        profile = [( .650,.399,.450),(.72,.359,.387),(.82,.285,.295),(.95,.205,.157),
                   (1.05,.205,.158),(1.15,.202,.156),(1.27,.231,.168),(1.39,.229,.147),
                   (1.45,.145,.116),(1.465,.087,.072)]
        hem = [(.647,.399,.450),(.674,.391,.442)]
    else:
        profile = [(.861,.181,.148),(.906,.184,.146),(.972,.175,.139),(1.06,.165,.129),
                   (1.15,.177,.142),(1.25,.187,.144),(1.34,.213,.143),(1.417,.207,.136),
                   (1.465,.115,.086)]
        hem = [(.85,.180,.147),(.87,.183,.148)]
    shell(part, profile, WOOL, [blend("Hips","Spine",min(1,max(0,(z-1.08)/.25))) for z,_,_ in profile],
          folds=.063 if merchant else .054, open_ends=merchant)
    shell(part, hem, LINEN, [{"Hips":1}]*2, tint=.73, open_ends=merchant)
    if merchant:
        # Let the flared hem follow each thigh during the longest running stride.
        for i, (x, _, z) in enumerate(part.batch.vertices):
            follow = min(.62, max(0, (.99-z)*2))
            if follow:
                left = min(1, max(0, .5-x/.24))
                part.weights[i] = {"Hips":1-follow, "Thigh_Left":follow*left,
                                   "Thigh_Right":follow*(1-left)}
    rx, ry = (.210,.164) if merchant else (.171,.135)
    shell(part, [(1.025,rx,ry),(1.075,rx*1.01,ry*1.02)], LEATHER, [{"Hips":1}]*2, folds=.015)
    part.box((.008, -ry-.006, 1.051), (.054,.020,.034), BRASS, "Hips", bevel=.004)
    part.box((.008, -ry-.017, 1.051), (.031,.006,.017), SOLE, "Hips", bevel=.002)
    return part


def shoulder_cloth(merchant):
    part = SkinPart("Manto de hombros" if merchant else "Capa corta asimétrica")
    if merchant:
        # A rounded shoulder mantle spans both arms and falls to a heavy back.
        profile = [(1.492,.088,.079),(1.475,.129,.100),(1.433,.198,.130),
                   (1.395,.315,.184),(1.370,.434,.224),(1.310,.482,.250)]
        rings = []
        for i, (z, rx, ry) in enumerate(profile):
            ring = []
            for j in range(30):
                angle = math.tau*j/30
                side = abs(math.cos(angle))
                lift = min(1, max(0, (i-1)/2))*.104*side**2
                drop = max(0, i-2)*.024*max(0, math.sin(angle))
                pleat = 1 + .022*math.cos(10*angle + .12*i)
                ring.append((rx*math.cos(angle)*pleat, .012+ry*math.sin(angle)*pleat, z+lift-drop))
            rings.append(ring)
        part.fabric(rings, MANTLE, [{"Spine":1}]*len(rings), wrapped=True)
    else:
        rings = []
        for t in (0, .22, .46, .66, .84, 1):
            ring = []
            for j in range(27):
                theta = .08 + 3.09*j/26
                back = max(0, math.sin(theta))
                left = .5 - .5*math.cos(theta)
                pleat = .018*t*math.sin(11*theta + .4*t)
                radius = .083+(.132+.042*back)*math.sin(t*math.pi*.59)
                sweep = t*t*left*back**.65
                x = -.012*t - .318*sweep + (radius+pleat)*math.cos(theta)
                y = .025 + (.075+.221*t+pleat)*math.sin(theta) + .081*t*(1-back) + .102*sweep
                z = 1.506 - t*(.029 + .259*back**2 + .198*left*back**1.8) + .18*sweep + .011*t*math.sin(7*theta)
                ring.append((x, y, z))
            rings.append(ring)
        part.fabric(rings, CAPE, [{"Spine":1}]*len(rings), wrapped=False)
    return part


def satchel():
    bag = SkinPart("Zurrón de cuero")
    shell_center = (-.111,-.248)
    rings = []
    for z, rx, ry in [(.988,.093,.052),(1.020,.124,.072),(1.129,.127,.073),(1.199,.091,.044)]:
        rings.append([(shell_center[0] + rx*math.cos(t), shell_center[1] + ry*math.sin(t), z)
                      for t in (math.tau*j/16 for j in range(16))])
    bag.loft(rings, LEATHER, [{"Hips":1}]*4)
    bag.box((-.119,-.308,1.146),(.225,.053,.085),LEATHER,"Hips",bevel=.020,angle=-.10,tint=.70)
    bag.box((-.151,-.335,1.112),(.034,.015,.077),SOLE,"Hips",bevel=.004,angle=-.10)
    bag.box((-.151,-.345,1.109),(.039,.013,.027),BRASS,"Hips",bevel=.004)
    strap = SkinPart("Correa cruzada")
    strap.strap((.139,-.04,1.444),(.127,-.127,1.355),.027,"Spine")
    strap.strap((.127,-.127,1.355),(.036,-.152,1.246),.027,"Spine")
    strap.strap((.037,-.152,1.246),(-.086,-.209,1.166),.027,"Hips")
    strap.strap((.139,-.04,1.444),(.13,.119,1.354),.027,"Spine")
    return bag, strap


def head(merchant):
    part = SkinPart("Rostro y cofia" if merchant else "Rostro y capillo")
    head_width = 1.06 if merchant else .96
    profile = [(1.475,.034,.044),(1.515,.063,.059),(1.558,.081,.075),(1.617,.089,.092),
               (1.660,.087,.088),(1.717,.081,.078),(1.775,.058,.057),(1.800,.018,.020)]
    shell(part, [(z,x*head_width,y) for z,x,y in profile], SKIN, [{"Head":1}]*len(profile), folds=.01)
    part.form((0,-.090,1.619),(.018,.021,.037),SKIN,"Head",11,6)
    part.form((0,-.105,1.585),(.022,.018,.017),SKIN,"Head",11,6)
    part.form((0,-.065,1.532),(.055,.027,.039 if merchant else .028),HAIR,"Head",13,6)
    for s in (-1,1):
        part.form((s*.083*head_width,.003,1.598),(.017,.021,.026),SKIN,"Head",10,5)
        part.form((s*.035,-.086,1.642),(.024,.009,.011),HAIR,"Head",9,4)
        part.form((s*.036,-.092,1.625),(.010,.004,.006),HAIR,"Head",8,5)
    if merchant:
        cap=[(1.688,.092,.088),(1.714,.101,.097),(1.751,.098,.091),
             (1.788,.076,.068),(1.82,.024,.027),(1.823,.007,.012)]
        shell(part,cap,LINEN,[{"Head":1}]*len(cap),folds=0,tint=.74)
    else:
        cap=[(1.682,.098,.089),(1.713,.103,.097),(1.760,.086,.090),
             (1.799,.066,.059),(1.823,.013,.020)]
        shell(part,cap,CAPE,[{"Head":1}]*len(cap),folds=0,tint=.84)
        shell(part,[(1.684,.099,.091),(1.697,.102,.094)], LEATHER,[{"Head":1}]*2, folds=.01,tint=.76)
    return part


def limbs(rig, merchant):
    arms = SkinPart("Mangas y manos")
    legs = SkinPart("Calzas y botas")
    for side, sign in (("Left",-1),("Right",1)):
        upper, fore, hand = [f"{name}_{side}" for name in ("UpperArm","Forearm","Hand")]
        thigh, shin, foot = [f"{name}_{side}" for name in ("Thigh","Shin","Foot")]
        shoulder, elbow, wrist, palm = [rig.data.bones[name].head_local for name in (upper,fore,hand,f"Socket_{side}Hand")]
        hip, knee, ankle = [rig.data.bones[name].head_local for name in (thigh,shin,foot)]
        upper_width = .105 if merchant else .090
        tube(arms, [(elbow.lerp(wrist,.87),.049,.049,1),
                    (elbow.lerp(wrist,.56),.061 if merchant else .050,.058,1),
                    (elbow,.075 if merchant else .062,.067,.5),
                    (shoulder.lerp(elbow,.51),upper_width*.96,.082, .08),
                    (shoulder,upper_width,.099 if merchant else .085,0),
                    (shoulder.lerp(elbow,-.16),.055,.061,0)], WOOL,(upper,fore),16)
        tube(arms, [(elbow.lerp(wrist,.96),.045,.046,1),(elbow.lerp(wrist,.78),.053,.052,1)],LINEN,(upper,fore),14,tint=.77)
        tube(arms, [(wrist.lerp(palm,.88),.027,.023,1),(wrist.lerp(palm,.59),.041,.025,1),
                    (wrist.lerp(palm,.31),.039,.028,1),(wrist,.031,.030,.53),
                    (elbow.lerp(wrist,.94),.034,.033,0)],SKIN,(fore,hand),12)
        arms.form(tuple(wrist.lerp(palm,.39)+Vector((-sign*.031,-.018,-.016))),(.017,.020,.027),
                  SKIN,hand,10,5)
        tube(legs, [(knee.lerp(ankle,.77),.047,.051,1),(knee.lerp(ankle,.34),.058,.061,1),
                    (knee,.068,.071,.54),(hip.lerp(knee,.61),.077,.074,.08),
                    (hip.lerp(knee,.12),.071,.068,0)],LINEN,(thigh,shin),14,tint=.74 if merchant else .83)
        tube(legs, [(ankle-Vector((0,0,.026)),.055,.055,.85),(ankle,.055,.058,.58),
                    (knee.lerp(ankle,.77),.052,.057,.12),(knee.lerp(ankle,.42),.064,.066,0)],
             LEATHER,(shin,foot),16)
        tube(legs, [(knee.lerp(ankle,.49),.066,.068,0),(knee.lerp(ankle,.37),.066,.068,0)],
             SOLE,(shin,foot),16,tint=.91)
        x=sign*.11
        legs.form((x,-.068,.073),(.066,.121,.059),LEATHER,foot,19,8)
        legs.form((x,-.076,.027),(.067,.124,.021),SOLE,foot,19,6)
        legs.box((x,-.064,.121),(.091,.046,.021),SOLE,foot,bevel=.008)
        legs.box((x-sign*.024,-.070,.135),(.019,.023,.013),BRASS,foot,bevel=.003)
    return arms, legs


def posed_overlap(rig, subjects, limbs_to_check):
    """Sample garment-to-limb intersections on the evaluated skinned meshes."""
    scene = bpy.context.scene
    depsgraph = bpy.context.evaluated_depsgraph_get()
    rows = []
    for name in ("Idle_Stand","Walk","Run"):
        action = bpy.data.actions[name]
        rig.animation_data.action = action
        start, end = action.frame_range
        for frame in np.linspace(start, end, 33):
            scene.frame_set(int(frame), subframe=frame-int(frame))
            tests = {}
            for cloth in subjects:
                bvh = BVHTree.FromObject(cloth, depsgraph)
                hem = cloth.name == "Túnica y faja"
                if hem:
                    mesh = cloth.evaluated_get(depsgraph).data
                    faces = [p.vertices[:] for p in cloth.data.polygons if p.center.z < .86]
                    bvh = BVHTree.FromPolygons([v.co for v in mesh.vertices], faces)
                for label, obj in limbs_to_check.items():
                    if hem and label != "piernas":
                        continue
                    pairs = bvh.overlap(BVHTree.FromObject(obj, depsgraph))
                    tests[f"{cloth.name} / {label}"] = len(pairs)
            rows.append({"clip":name,"frame":round(frame,3),"intersections":tests})
    rig.animation_data.action = None
    for pb in rig.pose.bones:
        pb.location = (0,0,0)
        pb.rotation_quaternion = (1,0,0,0)
    scene.frame_set(1)
    return rows


def rig_signature(rig):
    return [(bone.name, bone.parent.name if bone.parent else None, [tuple(row) for row in bone.matrix_local])
            for bone in rig.data.bones]


def build(merchant):
    filename = "mercader-e01a7" if merchant else "viajero-e01a7"
    bpy.ops.wm.open_mainfile(filepath=str(SOURCES / "characters" / "viajero.blend"))
    rig = bpy.data.objects["Rig_Viajero"]
    signature = rig_signature(rig)
    for child in list(rig.children):
        if child.type=="MESH":
            bpy.data.objects.remove(child, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    MATERIALS.clear()
    RNG.seed(1187)
    dye_materials()

    target = collection("Mercader · E01A.7" if merchant else "Viajero · E01A.7")
    arms, legs = limbs(rig,merchant)
    coat = shoulder_cloth(merchant)
    parts = [dress(merchant), head(merchant), arms, legs, coat]
    if not merchant:
        parts.extend(satchel())
    objs = {part.batch.name:part.build(target,rig) for part in parts}
    assert rig_signature(rig)==signature
    detachable = [objs[coat.batch.name]]
    if merchant:
        detachable.append(objs["Túnica y faja"])
    if not merchant:
        detachable.append(objs["Zurrón de cuero"])
    samples = posed_overlap(rig,detachable,{"brazos":objs[arms.batch.name],"piernas":objs[legs.batch.name]})
    print(filename, "deformation intersections", {key:max(row["intersections"][key] for row in samples)
                                                     for key in samples[0]["intersections"]}, flush=True)
    by_asset = EVIDENCE / ("deformacion-mercader.json" if merchant else "deformacion-viajero.json")
    by_asset.write_text(json.dumps(samples,ensure_ascii=False,indent=2)+"\n")

    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    for space in (space for screen in bpy.data.screens for area in screen.areas
                  for space in area.spaces if space.type == "VIEW_3D"):
        space.region_3d.view_distance = 3.2
        space.region_3d.view_location = (0,0,.94)
        space.region_3d.view_rotation = Vector((.9,-1.7,.85)).to_track_quat("Z","Y")
        space.shading.color_type = "MATERIAL"
        space.overlay.show_overlays = False
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCES / "characters" / (filename+".blend")), compress=True)

    # Export a single skinned body with material primitives. The .blend keeps
    # each garment individually editable, with the original skeleton and NLA.
    bpy.ops.object.select_all(action="DESELECT")
    meshes = list(objs.values())
    bpy.context.view_layer.objects.active = meshes[0]
    for obj in meshes:
        obj.select_set(True)
    bpy.ops.object.join()
    body = bpy.context.object
    body.name = "Mercader" if merchant else "Viajero"
    export_pbr(RAW / (filename+".glb"), [rig,body], True)


if __name__=="__main__":
    RAW.mkdir(exist_ok=True)
    EVIDENCE.mkdir(exist_ok=True)
    build(False)
    build(True)
