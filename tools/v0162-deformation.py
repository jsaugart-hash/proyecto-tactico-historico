"""Measure support drift and the diagnosed waist stretch on the Blender rig."""
import bpy
import json
import numpy as np
from pathlib import Path
from mathutils import Vector

rig = next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
body = next(o for o in bpy.context.scene.objects if o.type=='MESH')
team = 'comuneros' if 'comuneros' in bpy.data.filepath else 'realistas'
before = 'v0161' in bpy.data.filepath
rig.animation_data.use_nla = False
ids = {'comuneros':[8305,8310],'realistas':[9889,9890,9893]}[team]
tri = np.array([body.data.polygons[i].vertices[:] for i in ids])
indices = sorted(set(tri.ravel()))
rest = np.array([v.co[:] for v in body.data.vertices])[tri]
reference_edges = np.linalg.norm(rest-rest[:,[1,2,0]],axis=2)
palm_vertices = {}
for side in ('Left','Right'):
    bone = rig.data.bones[f'Hand_{side}']
    axis = (bone.tail_local-bone.head_local).normalized()
    group = body.vertex_groups[bone.name].index
    palm_vertices[side] = [v.index for v in body.data.vertices
                           if .025 < (v.co-bone.head_local).dot(axis) < .11
                           and any(g.group==group and g.weight>.95 for g in v.groups)]
scene = bpy.context.scene
fps = scene.render.fps
result = {'faces':ids,'vertices':{},'clips':{},'supports':{}}
for index in indices:
    result['vertices'][int(index)] = {body.vertex_groups[g.group].name:g.weight
                                      for g in body.data.vertices[index].groups}
for track in rig.animation_data.nla_tracks:
    name = track.name
    action = track.strips[0].action
    rig.animation_data.action = action
    start,end = action.frame_range
    period = (end-start)/fps
    sample_count = 129
    timing = {'Walk':(1.4,.57),'Run':(4.5,.32),'Prone_Crawl':(1.6,.48)}
    contact = {'Left':[], 'Right':[]}
    maximum = {'addedEdgeMetres':0.,'seconds':0.,'face':None}
    for i,frame in enumerate(np.linspace(start,end,sample_count)):
        scene.frame_set(int(frame),subframe=frame-int(frame))
        posed = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        points = np.array([[posed.data.vertices[index].co[:] for index in row] for row in tri])
        delta = np.linalg.norm(points-points[:,[1,2,0]],axis=2)-reference_edges
        row,col=np.unravel_index(delta.argmax(),delta.shape)
        seconds=(frame-start)/fps
        if delta[row,col] > maximum['addedEdgeMetres']:
            maximum = {'addedEdgeMetres':float(delta[row,col]),'seconds':seconds,'face':ids[row]}
        if name in timing:
            speed,duty=timing[name]
            phase=i/(sample_count-1)
            for side,start_phase in [('Left',0.),('Right',.5)]:
                local_phase=(phase-start_phase)%1
                if i < sample_count-1 and .015 <= local_phase <= duty-.015:
                    part='Hand' if name=='Prone_Crawl' else 'Foot'
                    bone=rig.pose.bones[f'{part}_{side}']
                    # Kinematic proxy: mid-palm or sole under ball of foot.
                    point=bone.matrix@Vector((0,.069,0)) if part=='Hand' else bone.head+Vector((0,-.076,-.12))
                    elapsed=seconds+(period if phase<start_phase else 0)
                    surface=min((posed.data.vertices[index].co.z for index in palm_vertices[side]),
                                default=point.z) if part=='Hand' else point.z
                    contact[side].append((point.x,point.y-speed*elapsed,point.z,surface))
    result['clips'][name]=maximum
    if name in timing:
        result['supports'][name]={side:{
            'planarDriftMetres':float(np.linalg.norm(np.ptp(np.array(rows)[:,:2],axis=0))),
            'verticalRangeMetres':[min(p[2] for p in rows),max(p[2] for p in rows)],
            'lowerSurfaceRangeMetres':[min(p[3] for p in rows),max(p[3] for p in rows)],
        } for side,rows in contact.items()}
directory=Path(__file__).resolve().parents[1]/'docs/evidence/V01.6.2'
(directory/f'{team}-{"antes" if before else "despues"}-apoyos.json').write_text(json.dumps(result,indent=2)+'\n')
if not before:
    for clip,values in result['clips'].items():
        assert values['addedEdgeMetres']<.010,(clip,values)
    for vertex,weights in result['vertices'].items():
        assert not any(name.startswith(('Forearm','UpperArm','Hand')) for name in weights),(vertex,weights)
print('Auditoría de estiramiento y apoyos',team,before,result['clips']['Run'],result['clips']['Prone_Crawl'])
