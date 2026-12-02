"""Offline inspection export for a locally supplied, licensed model."""
import hashlib
import json
from pathlib import Path
import sys
import bpy

root = Path(__file__).resolve().parents[1] / "external"
name, destination = sys.argv[sys.argv.index("--") + 1:]
inbox = (root / "inbox").resolve()
path = (inbox / name).resolve()
if not path.is_relative_to(inbox):
    raise ValueError("El recurso debe estar dentro de external/inbox")
entry = next((e for e in json.loads((root / "manifest.json").read_text())["assets"] if e["file"] == name), None)
if not entry or not all(entry.get(k) for k in ("author", "license", "source")):
    raise ValueError("Falta la revisión de licencia en manifest.json")
if entry.get("commercialUse") is not True or entry.get("redistribution") is not True:
    raise ValueError("La licencia debe permitir uso comercial y redistribución")
with path.open("rb") as original:
    if hashlib.file_digest(original,"sha256").hexdigest() != entry["sha256"]:
        raise ValueError("La huella del archivo no coincide")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = "METRIC"
bpy.context.scene.unit_settings.scale_length = 1.0
if path.suffix.lower() in (".glb", ".gltf"):
    bpy.ops.import_scene.gltf(filepath=str(path))
elif path.suffix.lower() == ".fbx":
    bpy.ops.import_scene.fbx(filepath=str(path))
elif path.suffix.lower() == ".obj":
    bpy.ops.wm.obj_import(filepath=str(path))
else:
    raise ValueError(f"Formato incompatible: {path.suffix}")
if not any(o.type == "MESH" for o in bpy.context.scene.objects):
    raise ValueError("La importación no produjo geometría")
bpy.ops.file.pack_all()
bpy.ops.export_scene.gltf(filepath=str(Path(destination).resolve()),export_format="GLB",export_yup=True)
