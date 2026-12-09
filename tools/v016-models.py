"""Check the V01.6 export against the skeleton and clips deployed in V01.5.1."""
import hashlib
import json
import struct
import sys
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
V162 = '--v162' in sys.argv
REVISION = '--v161' in sys.argv or V162
OUT = ROOT / 'docs/evidence' / ('V01.6.2' if V162 else 'V01.6.1' if REVISION else 'V01.6')
REF = ('1763be602d929665ed29c2a2b5bf8e22411e20e7' if V162 else '490081e1be0bf866dfedac43f9621b6a30d72d4b' if REVISION
       else '6cb48a3b268b47871a264d4b23612133d8001048')

def model(blob):
    magic, version, length, chunk, tag = struct.unpack_from('<4sIII4s', blob)
    assert (magic, version, length, tag) == (b'glTF', 2, len(blob), b'JSON')
    return json.loads(blob[20:20+chunk])

def view_bytes(blob, doc, view_index):
    view = doc['bufferViews'][view_index]
    json_bytes = struct.unpack_from('<I',blob,12)[0]
    offset = 28+json_bytes+view.get('byteOffset',0)
    return blob[offset:offset+view['byteLength']]

def inverse_bind_bytes(blob, doc):
    skin, = doc['skins']
    accessor = doc['accessors'][skin['inverseBindMatrices']]
    assert accessor['componentType'] == 5126 and accessor['type'] == 'MAT4'
    offset = accessor.get('byteOffset',0)
    return view_bytes(blob,doc,accessor['bufferView'])[offset:offset+accessor['count']*64]

def image_hashes(blob):
    doc = model(blob)
    return sorted(hashlib.sha256(view_bytes(blob,doc,image['bufferView'])).hexdigest()
                  for image in doc['images'])

def clips(doc):
    return {a['name']:max(doc['accessors'][s['input']]['max'][0] for s in a['samplers'])
            for a in doc.get('animations', [])}

def joints(doc):
    skin, = doc['skins']
    names = {i: doc['nodes'][i]['name'] for i in skin['joints']}
    return {name: {k:n for k,n in doc['nodes'][i].items()
                   if k in ('translation','rotation','scale','matrix')} |
            {'children':sorted(names[c] for c in doc['nodes'][i].get('children',[]) if c in names)}
            for i,name in names.items()}

def inventory(blob):
    doc = model(blob)
    primitives = [p for mesh in doc['meshes'] for p in mesh['primitives']]
    return {'size':len(blob),'sha256':hashlib.sha256(blob).hexdigest(),
            'triangles':sum(doc['accessors'][p['indices']]['count']//3 for p in primitives),
            'materials':len(doc['materials']),'textures':len(doc['textures']),
            'primitives':len(primitives),'clips':clips(doc)}

results = {}
for team, stem in [('comuneros','d0909773d6b24b65'),('realistas','e5c9c98201f44eac')]:
    path = f'client/public/assets/villalar/{team}.glb'
    baseline = subprocess.check_output(['git','show',f'{REF}:{path}'],cwd=ROOT)
    source = (ROOT/f'assets-blender/characters/sources/V01.6/{stem}.glb').read_bytes()
    final = (ROOT/path).read_bytes()
    a,b = model(baseline),model(final)
    assert clips(a) == clips(b) and len(clips(b)) == 13
    if V162:
        run = next(item for item in b['animations'] if item['name'] == 'Run')
        curl = next(c for c in run['channels'] if c['target']['path'] == 'weights')
        sample = b['accessors'][run['samplers'][curl['sampler']]['output']]
        assert sample['type'] == 'SCALAR' and sample['componentType'] == 5126
        offset = sample.get('byteOffset', 0)
        data = view_bytes(final,b,sample['bufferView'])
        weights = struct.unpack_from(f"<{sample['count']}f",data,offset)
        assert .7 < max(weights) < 1, 'Run debe activar la flexión de dedos'
    assert joints(a) == joints(b)
    assert inverse_bind_bytes(baseline,a) == inverse_bind_bytes(final,b)
    assert len(b['images']) == 3 and image_hashes(source) == image_hashes(final)
    assert sum(name.startswith('Socket_') for name in joints(b)) == 4
    assert all('uri' not in image for image in b['images']+b['buffers'])
    audit = json.loads((OUT/f'{team}-deformacion.json').read_text())
    assert audit['bindFitResidualMetres'] < .00001
    assert len(audit['clips']) == 13
    if REVISION:
        for clip,lower,upper in [('Walk',55,95),('Run',75,115),('Prone_Crawl',35,75)]:
            observed = audit['motion'][clip]['kneeMaxDegrees']
            assert lower <= observed <= upper,(team,clip,observed)
        for leg in ('Left','Right'):
            for clip in ('Walk','Run'):
                action = next(item for item in b['animations'] if item['name'] == clip)
                shin = next(i for i,node in enumerate(b['nodes']) if node['name'] == 'Shin_'+leg)
                channel = next(c for c in action['channels']
                               if c['target'] == {'node':shin,'path':'rotation'})
                sampler = action['samplers'][channel['sampler']]
                assert b['accessors'][sampler['output']]['count'] >= 16

    assert min(c['groundMin'] for c in audit['clips'].values()) >= -.001
    results[team] = {'before':inventory(baseline),'source':inventory(source),'after':inventory(final),
                     'minGround':min(c['groundMin'] for c in audit['clips'].values()),
                     'originalImageSHA256':image_hashes(source), 'poseSamples':sum(c['samples'] for c in audit['clips'].values())}
(OUT/'contratos-modelos.json').write_text(json.dumps(results,indent=2)+'\n')
print('PASS: 13 clips, 4 sockets, jerarquía y transformaciones, GLB autocontenidos y enlace A.')
for team, result in results.items():
    print(team,result['after']['triangles'],result['minGround'])
