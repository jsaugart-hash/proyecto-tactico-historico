"""E01A.5 PBR replacements, local models and baked floor for Plaza de los Oficios."""
import json
import math
from pathlib import Path
import re
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
import premium as layout
from architecture import market_stall
from geometry import MATERIALS, MeshBatch, RNG, collection
from surfaces import packed

ROOT=layout.ROOT
EXTERNAL=ROOT/"assets-blender/external"
DERIVED=EXTERNAL/"derived/e01a5"
HDRI={
    "morning":"qwantani_morning_puresky",
    "evening":"qwantani_sunset_puresky",
    "soft":"kloofendal_overcast_puresky",
}
WORLD_PROFILES={
    "morning":("Oficios · Mañana",.55),
    "evening":("Oficios · Tarde",.55),
    "soft":("Oficios · Luz difusa",.55),
}
REPLACEMENTS=re.compile(r"^(Edificio_0[234]_|Cubierta_0[234]$|Porche_0[24]$)")


def image_file(path,linear=False):
    image=bpy.data.images.load(str(path),check_existing=True)
    image.colorspace_settings.name="Non-Color" if linear else "sRGB"
    image.pack()
    return image


def texture(mat,name,image):
    node=mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.name=name
    node.label=name
    node.image=image
    return node


def occlusion(mat,source):
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    group=bpy.data.node_groups.get("glTF Material Output")
    if group is None:
        group=bpy.data.node_groups.new("glTF Material Output","ShaderNodeTree")
        group.interface.new_socket(name="Occlusion",in_out="INPUT",socket_type="NodeSocketFloat")
    output=next((n for n in nodes if n.type=="GROUP" and n.node_tree==group),None)
    if output is None:
        output=nodes.new("ShaderNodeGroup")
        output.node_tree=group
    links.new(source,output.inputs["Occlusion"])


def normal(mat,image,amount):
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    image_node=texture(mat,"Normal tangente profesional",image)
    normal_node=nodes.new("ShaderNodeNormalMap")
    normal_node.inputs["Strength"].default_value=amount
    links.new(image_node.outputs["Color"],normal_node.inputs["Color"])
    links.new(normal_node.outputs["Normal"],nodes["Principled BSDF"].inputs["Normal"])


def material_overrides():
    layout.palette()
    specs=json.loads((DERIVED/"materials.json").read_text())
    for name,spec in specs.items():
        mat,_=MATERIALS[name]
        nodes,links=mat.node_tree.nodes,mat.node_tree.links
        pbr=nodes["Principled BSDF"]
        stem=spec["stem"]
        nodes["Base Color Texture"].image=image_file(DERIVED/f"{stem}-color.jpg")
        normal(mat,image_file(DERIVED/f"{stem}-normal.jpg",True),.50 if name=="Teja" else .62)
        arm=texture(mat,"ARM profesional",image_file(DERIVED/f"{stem}-arm.png",True))
        split=nodes.new("ShaderNodeSeparateColor")
        links.new(arm.outputs["Color"],split.inputs["Color"])
        links.new(split.outputs["Green"],pbr.inputs["Roughness"])
        if spec["metalness"]:
            links.new(split.outputs["Blue"],pbr.inputs["Metallic"])
        if spec["ao"]:
            occlusion(mat,split.outputs["Red"])
        MATERIALS[name]=(mat,1/spec["repeatMetres"])
    return specs


def replace_existing(target,specs):
    for ob in list(bpy.context.scene.objects):
        if ob.type!="MESH" or not REPLACEMENTS.match(ob.name):
            continue
        target.objects.link(ob)
        old_names=[m.name.removeprefix("Base · ") for m in ob.data.materials]
        changes={}
        for i,key in enumerate(old_names):
            if key in specs:
                new,scale=MATERIALS[key]
                ob.data.materials[i]=new
                changes[i]=scale
        uv=ob.data.uv_layers.active
        for face in ob.data.polygons:
            if face.material_index not in changes:
                continue
            normal_axis=max(range(3),key=lambda d:abs(face.normal[d]))
            axes=[k for k in range(3) if k!=normal_axis]
            scale=changes[face.material_index]
            for li in face.loop_indices:
                p=ob.matrix_world @ ob.data.vertices[ob.data.loops[li].vertex_index].co
                uv.data[li].uv=(p[axes[0]]*scale,p[axes[1]]*scale)
        # Some old small marks share an accent material. Keep the corresponding
        # material in the exported object without remapping its UVs.
        for i,key in enumerate(old_names):
            if key not in changes and key in MATERIALS:
                ob.data.materials[i]=MATERIALS[key][0]


def surface(target):
    mat=MATERIALS["Oficios suelo"][0]
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    pbr=nodes["Principled BSDF"]
    base=nodes["Base Color Texture"]
    base.image=image_file(DERIVED/"suelo-color.png")
    links.new(base.outputs["Alpha"],pbr.inputs["Alpha"])
    mat.surface_render_method="DITHERED"
    normal(mat,image_file(DERIVED/"suelo-normal.jpg",True),.58)
    rough=texture(mat,"Rugosidad de tierra y adoquín",image_file(DERIVED/"suelo-rough.png",True))
    split=nodes.new("ShaderNodeSeparateColor")
    links.new(rough.outputs["Color"],split.inputs["Color"])
    links.new(split.outputs["Green"],pbr.inputs["Roughness"])
    obj=MeshBatch("Premium_Pavimento_sustrato")
    x,y=layout.X0,layout.Y0
    obj.shape([(x,y,.013),(x+20,y,.013),(x+20,y+20,.013),(x,y+20,.013)],[(0,1,2,3)],"Oficios suelo")
    ground=obj.build(target)
    uv=ground.data.uv_layers.active
    for i,loop in enumerate(ground.data.loops):
        p=ground.data.vertices[loop.vertex_index].co
        uv.data[i].uv=((p.x-x)/20,(p.y-y)/20)
    return ground


def deserialize_model(asset):
    path=EXTERNAL/"inbox"/asset["file"]
    old=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    objects=set(bpy.data.objects)-old
    bpy.context.view_layer.update()
    meshes=[]
    for obj in sorted(objects,key=lambda ob:ob.name):
        if obj.type!="MESH":
            continue
        mesh=obj.data.copy()
        mesh.transform(obj.matrix_world)
        meshes.append((obj.name,mesh))
    for obj in objects:
        bpy.data.objects.remove(obj,do_unlink=True)
    return meshes


# Re-use the original footprints in the plaza. Small items rest on existing
# counters or sit next to existing obstacle boxes at the edge of a path.
PLACEMENTS={
    "wine_barrel_01": (.28, [(-6.83,8.77,0,.76,.14),(-5.55,9.1,0,.71,2.4),
                             (-4.74,9.04,0,.69,-.85),(-3.85,8.85,0,.67,.91)]),
    "wicker_basket_01": (.24,[(-6.36,2.12,1.0,.48,.12),(-5.55,2.12,1.0,.43,-.11),
                              (-4.32,6.76,1.0,.54,.42),(-5.02,8.15,0,.50,1.20)]),
    "ceramic_pot": (.49,[(-13.19,5.08,0,.37,.45),(-12.72,5.10,0,.30,-.24),
                         (-13.18,5.55,0,.29,-.62),(-4.90,6.77,1.0,.34,.12)]),
    "wooden_stool_01": (.34,[(-6.63,3.54,0,.39,.45),(-4.48,7.63,0,.40,-.40)]),
    "wooden_bowl_02": (.39,[(-4.95,2.11,1.0,.40,-.28),(-3.71,6.79,1.0,.34,.31)]),
    "dry_branches_medium_01": (.32,[(-15.53,-4.40,0,1.26,.28)]),
}


def resize_props(materials):
    images=set()
    for mat in materials:
        if mat and mat.use_nodes:
            images.update(n.image for n in mat.node_tree.nodes if n.type=="TEX_IMAGE" and n.image)
    for image in images:
        w,h=image.size
        if max(w,h)>512:
            ratio=512/max(w,h)
            image.scale(int(w*ratio),int(h*ratio))
        image.pack()


def props(target,catalog):
    b=MeshBatch("Premium_Mercado")
    market_stall(b,-5.7,2.12,"Lino granate",3.29,contents=False)
    market_stall(b,-4.28,6.76,"Lino azafrán",2.84,contents=False)
    b.build(target)
    for id,(ratio,placements) in PLACEMENTS.items():
        meshes=deserialize_model(catalog[id])
        if id=="dry_branches_medium_01":
            meshes=[max(meshes,key=lambda item:len(item[1].polygons))]
        assert meshes,id
        bounds=[(min(v.co[k] for _,m in meshes for v in m.vertices),
                 max(v.co[k] for _,m in meshes for v in m.vertices)) for k in range(3)]
        extents=[b-a for a,b in bounds]
        anchor=Vector(((sum(bounds[0])*.5),(sum(bounds[1])*.5),bounds[2][0]))
        width=max(extents[:2])
        for i,(_,mesh) in enumerate(meshes):
            mesh.transform(Matrix.Translation(-anchor))
            mesh.transform(Matrix.Scale(1/width,4))
            ob=bpy.data.objects.new(f"Prop_{id}_00_{i:02}",mesh)
            target.objects.link(ob)
            bpy.context.view_layer.objects.active=ob
            mod=ob.modifiers.new("LOD media","DECIMATE")
            mod.ratio=ratio
            bpy.ops.object.modifier_apply(modifier=mod.name)
            resize_props(ob.data.materials)
            for j,(x,y,z,size,yaw) in enumerate(placements):
                item=ob if j==0 else bpy.data.objects.new(f"Prop_{id}_{j+1:02}_{i:02}",ob.data)
                if j:
                    target.objects.link(item)
                item.location=(x,y,z+.006)
                item.rotation_euler.z=yaw
                item.scale=(size,)*3


def set_hdri(world,image,strength):
    world.use_nodes=True
    nodes=world.node_tree.nodes
    env=next((n for n in nodes if n.type=="TEX_ENVIRONMENT"),None) or nodes.new("ShaderNodeTexEnvironment")
    env.image=image
    background=nodes.get("Background")
    world.node_tree.links.new(env.outputs["Color"],background.inputs["Color"])
    background.inputs["Strength"].default_value=strength


def install_sky_profiles(scene,skies):
    for profile,(name,strength) in WORLD_PROFILES.items():
        world=bpy.data.worlds.get(name) or bpy.data.worlds.new(name)
        world.use_fake_user=True
        set_hdri(world,skies[profile],strength)
    scene.world=bpy.data.worlds[WORLD_PROFILES["evening"][0]]


def prepare_sky(catalog):
    textures={}
    for profile,id in HDRI.items():
        original=image_file(EXTERNAL/"inbox"/catalog[id]["file"],True)
        derivative=original.copy()
        derivative.scale(512,256)
        derivative.file_format="HDR"
        derivative.filepath_raw=str(layout.ASSETS/f"oficios-{profile}.hdr")
        derivative.save()
        # The compositor, Cycles and the browser use the same reduced radiance map.
        textures[profile]=image_file(layout.ASSETS/f"oficios-{profile}.hdr",True)
    return textures


def bake_floor(scene,ground,sky):
    neutral=bpy.data.materials.new("Receptor de luz difusa")
    neutral.use_nodes=True
    nodes=neutral.node_tree.nodes
    receiver=nodes["Principled BSDF"]
    receiver.inputs["Base Color"].default_value=(.82,.82,.82,1)
    receiver.inputs["Roughness"].default_value=1
    temp=nodes.new("ShaderNodeTexImage")
    nodes.active=temp
    old=ground.data.materials[0]
    ground.data.materials[0]=neutral
    scene.render.engine="CYCLES"
    scene.cycles.device="CPU"
    scene.cycles.samples=10
    scene.world=scene.world or bpy.data.worlds.new("Cielo de horneado")
    set_hdri(scene.world,sky,.55)
    bpy.ops.object.select_all(action="DESELECT")
    ground.select_set(True)
    bpy.context.view_layer.objects.active=ground
    size=512
    textures={}
    for key,params in [("AO",{"type":"AO"}),("Indirecta",{"type":"DIFFUSE","pass_filter":{"INDIRECT"}})]:
        image=bpy.data.images.new("Horneado · "+key,size,size,alpha=False,float_buffer=True)
        image.colorspace_settings.name="Non-Color"
        temp.image=image
        bpy.ops.object.bake(**params)
        px=np.empty(size*size*4,np.float32)
        image.pixels.foreach_get(px)
        rgb=px.reshape(size,size,4)[:,:,:3]
        assert float(np.max(rgb))>.005,(key,float(np.max(rgb)))
        print("HORNEADO",key,float(np.min(rgb)),float(np.max(rgb)),float(np.mean(rgb)),flush=True)
        textures[key]=rgb.copy()
    ground.data.materials[0]=old
    # AO is exported as its own linear texture. Indirect lighting is delivered
    # in glTF's emissive channel so it survives standard loaders and renderers.
    ao_img=packed("Oficios · AO Cycles",textures["AO"],True)
    occlusion(old,texture(old,"AO Cycles",ao_img).outputs["Color"])
    rgb=np.clip(textures["Indirecta"]*np.array([.56,.46,.34])*.32,0,1)
    srgb=np.where(rgb<=.0031308,12.92*rgb,1.055*np.power(rgb,1/2.4)-.055)
    light=packed("Oficios · luz indirecta horneada",srgb)
    pbr=old.node_tree.nodes["Principled BSDF"]
    pbr.inputs["Emission Strength"].default_value=1
    old.node_tree.links.new(texture(old,"Luz indirecta horneada",light).outputs["Color"],pbr.inputs["Emission Color"])


def configure_reference(scene):
    layout.configure_reference(scene)
    sun=bpy.data.objects["Sol de tarde"]
    # Three.js [x,y,z] corresponds to Blender [x,-z,y].
    sun.location=(-37,-18,22)
    sun.rotation_euler=(-sun.location).to_track_quat("-Z","Y").to_euler()
    sun.data.energy=3.05
    sun.data.color=(1,.665,.397)
    scene.view_settings.exposure=.22
    scene.cycles.samples=32
    scene.render.filepath="//../../docs/evidence/E01A.5/referencia-blender.png"


def save_and_render(scene,skies,blend):
    install_sky_profiles(scene,skies)
    configure_reference(scene)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(compress=True,filepath=str(blend))
    if "--render-reference" in sys.argv or "--reference-only" in sys.argv:
        bpy.ops.render.render(write_still=True)


def main():
    blend=ROOT/"assets-blender/environments/plaza-oficios-profesional.blend"
    if "--reference-only" in sys.argv:
        bpy.ops.wm.open_mainfile(filepath=str(blend))
        skies={profile:image_file(layout.ASSETS/f"oficios-{profile}.hdr",True) for profile in HDRI}
        save_and_render(bpy.context.scene,skies,blend)
        return
    catalog={a["id"]:a for a in json.loads((EXTERNAL/"manifest.json").read_text())["assets"]}
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/"assets-blender/environments/recinto-1180.blend"))
    scene=bpy.context.scene
    # Reserve the original material names so the new assignments address every
    # matching face in the original three buildings deterministically.
    existing={m.name:m for m in bpy.data.materials}
    for name,mat in existing.items():
        mat.name="Base · "+name
    MATERIALS.clear()
    RNG.seed(1183)
    specs=material_overrides()
    target=collection("E01A.5 · Plaza profesional")
    replace_existing(target,specs)
    ground=surface(target)
    layout.forge(target)
    layout.council(target)
    layout.granary(target)
    layout.plants(target)
    props(target,catalog)
    sky=prepare_sky(catalog)
    for ob in target.objects:
        if ob.name.startswith("FollajeLOD_"):
            ob.hide_render=True
    bake_floor(scene,ground,sky["soft"])
    layout.export_pbr(layout.ASSETS/"oficios-e01a5.glb",list(target.objects))
    for ob in target.objects:
        if ob.name.startswith("FollajeLOD_"):
            ob.hide_viewport=True
    save_and_render(scene,sky,blend)


if __name__=="__main__":
    main()
