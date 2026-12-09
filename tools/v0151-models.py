"""Validate the character export contracts and report comparable budgets."""
import json,struct,hashlib,subprocess
from pathlib import Path
R=Path(__file__).resolve().parents[1]
REFERENCE='641863fac1099ed2ac5e163a50eee67b7fe660c4'
def decode(data):
 assert data[:4]==b'glTF';length=struct.unpack_from('<I',data,12)[0]
 return json.loads(data[20:20+length])
def inventory(data):
 j=decode(data)
 return dict(bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),triangles=sum(j['accessors'][p['indices']]['count']//3 for m in j['meshes'] for p in m['primitives']),materials=len(j['materials']),textures=len(j.get('textures',[])),primitives=sum(len(m['primitives']) for m in j['meshes']),clips=[a['name'] for a in j['animations']],durations={a['name']:max(j['accessors'][s['input']]['max'][0] for s in a['samplers']) for a in j['animations']},sockets=[n['name'] for n in j['nodes'] if n.get('name','').startswith('Socket_')],embedded=all('uri' not in x for x in j.get('images',[])+j['buffers']))
result=[]
for team in ['comuneros','realistas']:
 path='client/public/assets/villalar/'+team+'.glb'
 before=inventory(subprocess.check_output(['git','show',REFERENCE+':'+path],cwd=R));after=inventory((R/path).read_bytes())
 assert set(before['clips'])==set(after['clips']) and set(before['sockets'])==set(after['sockets']) and after['embedded']
 poses=json.loads((R/'docs/evidence/V01.5.1'/(team+'-deformacion.json')).read_text())
 assert len(poses)>1000 and min(p['minimum'] for p in poses)>=-.001
 cadence=json.loads((R/'docs/evidence/V01.5.1'/(team+'-cadencia.json')).read_text())
 for row in cadence:assert abs(after['durations'][row['clip']]-row['seconds'])<.05,(team,row,after['durations'])
 result.append(dict(team=team,before=before,after=after,poseSamples=len(poses),minimumGroundClearance=min(p['minimum'] for p in poses)))
(R/'docs/evidence/V01.5.1/contratos-modelos.json').write_text(json.dumps(result,indent=2))
print('PASS: clips, sockets, embedded resources and dense ground-clearance samples.');print([(r['team'],r['after']['triangles']) for r in result])
