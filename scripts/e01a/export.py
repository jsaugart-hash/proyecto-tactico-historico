"""Build the Blender master and export reusable glTF 2.0 binary collections."""
import json
from pathlib import Path
import sys
import bpy

sys.path.insert(0,str(Path(__file__).resolve().parent))
from village import HOUSES, SPAWN, building, fortification, terrain, height
from details import furniture, foliage, placement
from mesh import Mesh, create_atlas
from character import traveller
from ground import create_ground, project_ground

out=Path(sys.argv[sys.argv.index("--")+1]).resolve()
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system="METRIC"
scene.unit_settings.scale_length=1
scene.render.fps=30
material=create_atlas()
categories=("arquitectura","aberturas","cubiertas","mobiliario","terreno","vegetacion","personaje","colision")
collections={}
for name in categories:
    collection=bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    collections[name]=collection

def put(mesh, name, category):
    return mesh.object(name,collections[category], None if category=="colision" else material)

terrain_batches, ground=terrain()
ground_material=create_ground()
for name,mesh in terrain_batches:
    obj=put(mesh,name,"terreno")
    if name.startswith("Suelo_"):
        obj.data.materials[0]=ground_material
        project_ground(obj)
put(ground,"Terreno_navegable","colision")
for seed,spec in enumerate(HOUSES,1):
    building_meshes=building(spec,seed)
    for category,mesh in zip(("arquitectura","cubiertas","aberturas","colision"),building_meshes):
        put(mesh,spec[0]+"_"+category,category)
walls,colliders=fortification()
for name,mesh in walls:
    put(mesh,name,"arquitectura")
for name,mesh in colliders:
    put(mesh,name,"colision")
for name,mesh in furniture():
    put(mesh,name,"mobiliario")
    if name.startswith(("Cerca_","Carro_", "Puesto_", "Pozo_")):
        x,y,z=zip(*mesh.vertices)
        proxy=Mesh()
        proxy.box((max(x)+min(x))/2,(max(y)+min(y))/2,min(z),max(x)-min(x),
                  max(y)-min(y),min(1.0,max(z)-min(z)),"stone")
        put(proxy,name,"colision")

plants = placement()
tree_collision = Mesh()
for kind,x,y,z,scale,turn in plants:
    if kind in ("Olivo","Cipres"):
        radius = (.25 if kind=="Olivo" else .13)*scale
        tree_collision.tube((x,y,z-.07),(x,y,z+1.6*scale),radius,radius*.72,"wood",sides=6)
put(tree_collision,"Troncos", "colision")

for name in ("Olivo","Cipres","Retama","Hierba","Roca"):
    for quality in ("cerca","lejos"):
        put(foliage(name,quality=="cerca"),name+"_"+quality,"vegetacion")
traveller(collections["personaje"],material)

def export(name, groups, animation=False):
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    for group in groups:
        for obj in collections[group].objects:
            obj.select_set(True)
            if animation and obj.type=="ARMATURE":
                for track in obj.animation_data.nla_tracks:
                    track.mute=False
    status=bpy.ops.export_scene.gltf(
        filepath=str(out/(name+".glb")),export_format="GLB",use_selection=True,
        export_yup=True,export_animations=animation,export_animation_mode="NLA_TRACKS",
        export_vertex_color="ACTIVE",
    )
    if "FINISHED" not in status:
        raise RuntimeError(f"Exportación fallida: {name}")

export("aldea",categories[:5])
for group in categories:
    export(group,[group],animation=group=="personaje")
    if group=="personaje":
        for obj in collections[group].objects:
            if obj.type=="ARMATURE":
                for track in obj.animation_data.nla_tracks:
                    track.mute=True

(out/"escena.json").write_text(json.dumps({
    "spawn":[SPAWN[0],height(*SPAWN),-SPAWN[1]],
    "plants":[[name,x,z,-y,scale,-turn] for name,x,y,z,scale,turn in plants],
    "visits":{
        "general":{"target":[0,0,0],"span":66,"azimuth":.63},
        "plaza":{"target":[7,1,-1],"span":17,"azimuth":.40},
        "fachada":{"target":[-16,1.60,2.1],"span":6,"azimuth":.43},
        "vegetacion":{"target":[-24,-.05,22],"span":12,"azimuth":-.51},
        "personaje":{"target":[SPAWN[0],height(*SPAWN)+1, -SPAWN[1]],"span":2.5,"azimuth":-.32}
    }
},ensure_ascii=False,separators=(",",":"))+"\n")

collections["vegetacion"].hide_render=True
collections["colision"].hide_render=True
collections["vegetacion"].hide_viewport=True
collections["colision"].hide_viewport=True
# Save the rig at the spawn marker in the master while retaining local origins in character.glb.
for obj in collections["personaje"].objects:
    if obj.type=="ARMATURE":
        obj.location = (*SPAWN,height(*SPAWN))
for name,x,y,z,scale,turn in plants:
    source=collections["vegetacion"].objects[name+"_cerca"]
    instance=bpy.data.objects.new(name, source.data)
    scene.collection.objects.link(instance)
    instance.location=(x,y,z)
    instance.scale=(scale,)*3
    instance.rotation_euler.z=turn
scene.world=bpy.data.worlds.new("Cielo mediterráneo")
scene.world.color=(.24,.24,.24)
sun=bpy.data.lights.new("Sol de la tarde","SUN")
sun.energy=2.2
sun.angle=.12
key=bpy.data.objects.new(sun.name,sun)
scene.collection.objects.link(key)
key.rotation_euler=(.53,-.42,-.45)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/"Barranco.blend"),compress=True)
