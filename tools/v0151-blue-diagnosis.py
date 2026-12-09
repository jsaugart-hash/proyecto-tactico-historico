import bpy,bmesh,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-blender/characters/realistas-v015.blend'))
o=bpy.data.objects['Esclavina del enlace'];r=bpy.data.objects['Rig_Viajero'];bm=bmesh.new();bm.from_mesh(o.data)
bound=[e for e in bm.edges if e.is_boundary];upper=[e for e in bound if all(v.co.z>1.45 for v in e.verts)]
res={'mesh':o.name,'vertices':len(o.data.vertices),'openBoundaryEdges':len(bound),'upperNeckBoundaryEdges':len(upper),'garmentGroups':[g.name for g in o.vertex_groups],'neckGroups':[g.name for g in bpy.data.objects['Rostro y capillo'].vertex_groups]}
r.animation_data.use_nla=False;r.animation_data.action=bpy.data.actions['Prone_Crawl'];bpy.context.scene.frame_set(9);bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
res['sampleFrame']=9;res['intersectingTrianglePairs']={n:len(BVHTree.FromObject(o,dg).overlap(BVHTree.FromObject(bpy.data.objects[n],dg))) for n in ['Jubón y cinturón','Rostro y capillo','Mangas y manos']}
open(str(ROOT/'docs/evidence/V01.5.1/diagnostico-pano-azul.json'),'w').write(json.dumps(res,indent=2));print(res)
