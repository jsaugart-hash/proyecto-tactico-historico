"""Combine screenshots at native resolution for comparison."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).resolve().parents[1] / 'docs/evidence/V01.6'
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',22)

def comparison(before, after, name, labels):
    a,b = (Image.open(out/path) for path in (before,after))
    assert a.size == b.size
    width,height = a.size
    canvas = Image.new('RGB',(width*2,height+40),'#222722')
    draw = ImageDraw.Draw(canvas)
    for x,image,label in ((0,a,labels[0]),(width,b,labels[1])):
        canvas.paste(image,(x,40))
        draw.text((x+15,7),label,font=font,fill='white')
    canvas.save(out/name,quality=95)

for team in ['comuneros','realistas']:
    comparison(f'{team}-fuente.png',f'{team}-enlace.png',f'{team}-comparativa-enlace.jpg',
               ('Tripo · fuente a 1,83 m','V01.6 · misma postura A'))
for name,before,after in [
    ('16m','character-16m','final-16m'),('opuesta','opuesto','opuesto'),
    ('12m','detalle-12m','detalle-12m'),('12m-opuesta','detalle-12m-opuesto','detalle-12m-opuesto'),
]:
    comparison(f'referencia/{before}.jpg',f'{after}.jpg',f'comparativa-{name}.jpg',
               ('V01.5.1 · 6cb48a3','V01.6 · modelos Tripo'))
