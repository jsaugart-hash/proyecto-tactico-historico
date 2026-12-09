"""Build game comparisons and timestamped contact sheets from the manual viewer."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

v162 = '--v162' in sys.argv
version = 'V01.6.2' if v162 else 'V01.6.1'
out = Path(__file__).resolve().parents[1] / 'docs/evidence' / version
baseline = 'V01.6.1 · 1763be6' if v162 else 'V01.6 · 490081e'
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',20)

def pair(a,b,destination,detail=""):
    left,right = [Image.open(path) for path in (a,b)]
    assert left.size == right.size
    w,h=left.size
    canvas=Image.new('RGB',(2*w,h+34),'#222722')
    draw=ImageDraw.Draw(canvas)
    for index,(image,label) in enumerate(((left,baseline+detail),(right,version+detail))):
        x=index*w
        canvas.paste(image,(x,34))
        draw.text((x+12,5),label,font=font,fill='white')
    canvas.save(destination,quality=94)

if v162:
    pair(out/'poses/antes-triangulo.jpg',out/'poses/despues-triangulo.jpg',
         out/'comparativa-triangulo.jpg',' · Run · 0.129167 s')

if '--solo-visor' not in sys.argv:
    for label,a,b in [
        ('16m','character-16m','final-16m'),('16m-opuesta','opuesto','opuesto'),
        ('12m','detalle-12m','detalle-12m'),('12m-opuesta','detalle-12m-opuesto','detalle-12m-opuesto'),
    ]:
        pair(out/f'referencia/{a}.jpg',out/f'partida/{b}.jpg',out/f'comparativa-{label}.jpg')

timing=json.loads((out/'poses/tiempos.json').read_text())
for clip,seconds in timing.items():
    columns=4 if len(seconds)>4 else 3
    rows=(len(seconds)+columns-1)//columns
    w,h=360,254
    strip=Image.new('RGB',(w*columns,h*rows*2),'#222722')
    draw=ImageDraw.Draw(strip)
    for band,label in enumerate(('antes','despues')):
        for index,t in enumerate(seconds):
            file=out/f'poses/{label}-{clip}-{index}.jpg'
            image=Image.open(file).crop((0,98,720,366)).resize((w,h-31),Image.Resampling.LANCZOS)
            x=index%columns*w
            y=(band*rows+index//columns)*h
            strip.paste(image,(x,y+31))
            draw.text((x+8,y+5),f'{label} · {clip} · {t:.3f} s',font=font,fill='white')
    strip.save(out/f'ciclo-{clip}.jpg',quality=94)
