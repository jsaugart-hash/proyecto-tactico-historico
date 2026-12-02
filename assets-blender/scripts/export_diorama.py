"""Generate Blender sources, three runtime GLB files and an optional reference PNG."""
import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0,str(SCRIPTS))
from geometry import MATERIALS, RNG, export  # noqa: E402
from settlement import create_settlement  # noqa: E402
from character import build_character  # noqa: E402

ROOT = SCRIPTS.parents[1]
ASSETS = ROOT / "client/public/assets/e01a"
SOURCES = ROOT / "assets-blender"


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIALS.clear()
    RNG.seed(1180)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    return scene


def export_pbr(path, objects, animated=False):
    # glTF stores texture and vertex colour separately and multiplies them at runtime.
    # The Blender reference shader does the equivalent with an explicit multiply node.
    for mat, _ in MATERIALS.values():
        nodes=mat.node_tree.nodes
        mat.node_tree.links.new(nodes.get("Base Color Texture").outputs["Color"],
                                nodes.get("Principled BSDF").inputs["Base Color"])
    try:
        export(path,objects,animated)
    finally:
        for mat, _ in MATERIALS.values():
            nodes=mat.node_tree.nodes
            mat.node_tree.links.new(nodes.get("Tint Multiply").outputs["Color"],
                                    nodes.get("Principled BSDF").inputs["Base Color"])


def point(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()


def presentation(scene):
    scene.world=bpy.data.worlds.new("Cielo · luz de cielo")
    scene.world.use_nodes=True
    background=scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value=(.24,.35,.47,1)
    background.inputs["Strength"].default_value=.51

    camera=bpy.data.objects.new("Referencia general",bpy.data.cameras.new("Ortográfica"))
    scene.collection.objects.link(camera)
    camera.location=(51,-72,65)
    point(camera,(0,0,1.2))
    camera.data.type="ORTHO"
    camera.data.ortho_scale=102
    scene.camera=camera

    sun=bpy.data.objects.new("Sol de tarde",bpy.data.lights.new("Sol de tarde","SUN"))
    scene.collection.objects.link(sun)
    sun.location=(-36,-20,31)
    point(sun,(0,0,0))
    sun.data.energy=2.43
    sun.data.color=(1,.91,.77)
    sun.data.angle=.11

    fill=bpy.data.objects.new("Rebote del cielo",bpy.data.lights.new("Rebote del cielo","AREA"))
    scene.collection.objects.link(fill)
    fill.location=(13,16,19)
    point(fill,(0,0,0))
    fill.data.energy=1700
    fill.data.shape="DISK"
    fill.data.size=23
    fill.data.color=(.72,.84,1)

    scene.view_settings.view_transform="AgX"
    scene.view_settings.exposure=.29
    scene.render.engine="CYCLES"
    scene.cycles.device="CPU"
    scene.cycles.samples=48
    scene.cycles.use_denoising=False
    scene.render.resolution_x=1920
    scene.render.resolution_y=1080
    scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    scene.render.image_settings.file_format="PNG"
    scene.render.image_settings.color_mode="RGBA"
    # Matte background is applied in the compositor for a close comparison with the web scene.
    scene.use_nodes=True
    tree=scene.node_tree
    over=tree.nodes.new("CompositorNodeAlphaOver")
    over.inputs[1].default_value=(.027,.035,.044,1)
    tree.links.new(tree.nodes.get("Render Layers").outputs["Image"],over.inputs[2])
    tree.links.new(over.outputs[0],tree.nodes.get("Composite").inputs["Image"])
    scene.render.image_settings.color_mode="RGB"


def main(args):
    ASSETS.mkdir(parents=True,exist_ok=True)
    scene=reset()
    stage=create_settlement()
    print("E01A visual objects",len(stage.visual.all_objects),"colliders",len(stage.collision.objects),flush=True)
    export_pbr(ASSETS/"recinto-visual.glb",list(stage.visual.all_objects))
    for obj in stage.collision.objects:
        obj.data.materials.clear()
        for attr in list(obj.data.color_attributes):
            obj.data.color_attributes.remove(attr)
        obj.display_type="WIRE"
        obj.hide_render=True
    export(ASSETS/"recinto-colision.glb",list(stage.collision.objects))
    stage.collision.hide_viewport=True
    for obj in stage.visual.all_objects:
        if obj.name.startswith("FollajeLOD_"):
            obj.hide_render=True
            obj.hide_viewport=True
    presentation(scene)
    bpy.ops.wm.save_as_mainfile(compress=True,filepath=str(SOURCES/"environments/recinto-1180.blend"))
    reset()
    actors=build_character()
    export_pbr(ASSETS/"viajero.glb",actors,True)
    bpy.ops.wm.save_as_mainfile(compress=True,filepath=str(SOURCES/"characters/viajero.blend"))
    if args.render_reference:
        bpy.ops.wm.open_mainfile(filepath=str(SOURCES/"environments/recinto-1180.blend"))
        reference=ROOT/"docs/evidence/E01A.2/referencia-blender.png"
        reference.parent.mkdir(parents=True,exist_ok=True)
        bpy.context.scene.render.filepath=str(reference)
        bpy.ops.render.render(write_still=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--render-reference",action="store_true")
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    main(args)
