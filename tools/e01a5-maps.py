"""Prepare the small, attributed subset of the PBR library used by the plaza."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import json

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
EXTERNAL = ROOT / "assets-blender/external"
OUT = EXTERNAL / "derived/e01a5"
OUT.mkdir(parents=True, exist_ok=True)
ASSETS = {a["id"]: a for a in json.loads((EXTERNAL/"manifest.json").read_text())["assets"]}
ROLES = ("Base Color", "Normal OpenGL", "Roughness", "Ambient Occlusion", "Metalness")
ARCHIVE_SUFFIX = ("_Color.jpg","_NormalGL.jpg","_Roughness.jpg","_AmbientOcclusion.jpg","_Metalness.jpg")

# Colour tints identify raw timber, ironwork and separate dyed market cloths.
# The repeat sizes use supplier dimensions, with the noted per-material adaptations.
SPECS = {
    "Caliza": ("rock_wall_04",2.27,768,(1.04,1.02,1.00)),
    "Basamento": ("rustic_stone_wall_02",1.82,512,(.99,.98,.95)),
    "Mortero": ("clay_plaster",1.38,512,(.83,.80,.77)),
    "Adobe": ("clay_block_wall",1.88,512,(1.04,1.02,.98)),
    "Revoco": ("Plaster007",1.46,768,(1.02,1.00,.92)),
    "Roble envejecido": ("medieval_wood",1.80,768,(.94,.89,.82)),
    "Teja": ("clay_roof_tiles_02",.52,512,(1.11,.94,.86)),
    "Lino": ("rough_linen",.70,256,(1.00,.94,.79)),
    "Lino granate": ("rough_linen",.70,256,(.90,.43,.33)),
    "Lino azafrán": ("rough_linen",.70,256,(1.05,.74,.36)),
    "Hierro": ("rusty_metal_04",.52,256,(.72,.69,.66)),
}


def maps(asset_id):
    item=ASSETS[asset_id]
    inbox=EXTERNAL/"inbox"
    if item["files"][0]["file"].endswith(".zip"):
        result={}
        with ZipFile(inbox/item["file"]) as z:
            for role,suffix in zip(ROLES,ARCHIVE_SUFFIX):
                file=next((x for x in z.namelist() if x.endswith(suffix)),None)
                if file:
                    with Image.open(BytesIO(z.read(file))) as image:
                        result[role]=image.copy()
        return result
    result={}
    for file in item["files"]:
        if file["role"] in ROLES:
            with Image.open(inbox/file["file"]) as image:
                result[file["role"]]=image.copy()
    return result


def pack(values,size):
    rough=values["Roughness"].convert("L").resize((size,size),Image.Resampling.LANCZOS)
    occ=values.get("Ambient Occlusion")
    metal=values.get("Metalness")
    return Image.merge("RGB",(
        occ.convert("L").resize((size,size),Image.Resampling.LANCZOS) if occ else Image.new("L",rough.size,255),
        rough,
        metal.convert("L").resize((size,size),Image.Resampling.LANCZOS) if metal else Image.new("L",rough.size,0),
    ))


def write_material(key, spec, index):
    id,repeat,size,factor=spec
    data=maps(id)
    stem=f"map-{index:02}"
    # A patch of a tile face is used on the already-modelled ceramic courses.
    if key=="Teja":
        data={role:image.crop((int(image.width*.14),int(image.height*.16),int(image.width*.53),int(image.height*.55)))
              for role,image in data.items()}
    albedo=data["Base Color"].convert("RGB").resize((size,size),Image.Resampling.LANCZOS)
    color=np.array(albedo,dtype=np.float32)*np.array(factor)
    Image.fromarray(np.uint8(np.clip(color,0,255))).save(OUT/f"{stem}-color.jpg",quality=90,subsampling=0)
    data["Normal OpenGL"].convert("RGB").resize((size,size),Image.Resampling.LANCZOS).save(OUT/f"{stem}-normal.jpg",quality=94,subsampling=0)
    pack(data,size).save(OUT/f"{stem}-arm.png",optimize=True)
    return {"asset":id,"repeatMetres":repeat,"stem":stem,"ao":"Ambient Occlusion" in data,
            "metalness":"Metalness" in data,"size":size}


def sample(image,x,y,repeat, angle=0):
    src=np.array(image.convert("RGB"),dtype=np.float32)
    co,si=np.cos(angle),np.sin(angle)
    u=(x*co-y*si)/repeat
    v=(x*si+y*co)/repeat
    iy=((1-v)%1*src.shape[0]).astype(int)
    ix=(u%1*src.shape[1]).astype(int)
    return src[iy,ix]


def ground():
    n=1024
    vy,vx=(np.indices((n,n))+.5)/n
    x,y=-21+20*vx,15-20*vy
    soil=maps("dry_ground_01")
    grit=maps("Ground037")
    paving=maps("cobblestone_floor_001")
    edge=np.clip(np.minimum.reduce([vx,vy,1-vx,1-vy])*14,0,1)
    alpha=edge*edge*(3-2*edge)
    # Continuous wear at the entrances and an irregular worn edge to the calzada.
    road=np.clip((1.69-abs(x+9.96-.49*np.sin(y*.72)))*1.8,0,1)
    road*=np.clip((y+3)*1.12,0,1)*np.clip((11.3-y)*1.0,0,1)
    f=np.clip(.26+.17*np.sin(.39*x+.44*y)+.12*np.cos(1.47*y-.21*x),.05,.56)
    aniso=.07*np.sin(x*.71+y*.91)
    for role,filename in [(ROLES[0],"suelo-color.png"),(ROLES[1],"suelo-normal.jpg"),(ROLES[2],"suelo-rough.png")]:
        a=sample(soil[role],x,y,3.55)
        b=sample(grit[role],x+.6,y-.7,3.24,.15)
        c=sample(paving[role],x-.55,y+.23,2.4,.16)
        mix=(a*(1-f[:,:,None])+b*f[:,:,None])*(1-road[:,:,None])+c*road[:,:,None]
        if role==ROLES[0]:
            mix*=1+aniso[:,:,None]
            mix=np.concatenate([mix,255*alpha[:,:,None]],axis=2)
        elif role==ROLES[1]:
            normals=mix/127.5-1
            mix=(normals/np.maximum(np.linalg.norm(normals,axis=2,keepdims=True),.001)+1)*127.5
        Image.fromarray(np.uint8(np.clip(mix,0,255))).save(OUT/filename,quality=94)


if __name__=="__main__":
    specs={key:write_material(key,spec,i) for i,(key,spec) in enumerate(SPECS.items())}
    (OUT/"materials.json").write_text(json.dumps(specs,ensure_ascii=False,indent=2)+"\n")
    ground()
    print("Mapas de la plaza:",len(specs),"materiales y un atlas de terreno")
