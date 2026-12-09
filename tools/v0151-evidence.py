"""Assemble unscaled side-by-side screenshots, retaining the actual game pixels."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
P=Path(__file__).resolve().parents[1]/'docs/evidence/V01.5.1'
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',22)
pairs=[('referencia/character-16m.jpg','final-16m.jpg','comparativa-16m.jpg'),('referencia/opuesto.jpg','opuesto.jpg','comparativa-opuesta.jpg'),('referencia/detalle-12m.jpg','detalle-12m.jpg','comparativa-12m.jpg'),('referencia/detalle-12m-opuesto.jpg','detalle-12m-opuesto.jpg','comparativa-12m-opuesta.jpg'),('antes-lamina-personajes.jpg','lamina-personajes.jpg','comparativa-lamina.jpg'),('antes-lamina-Prone_Crawl.jpg','lamina-Prone_Crawl.jpg','comparativa-reptado.jpg')]
for team in ['comuneros','realistas']:
 for detail in ['rostro','manos','caida-lateral']:
  pairs.append((f'antes-{team}-{detail}.jpg',f'{team}-{detail}.jpg',f'comparativa-{team}-{detail}.jpg'))
for before,after,name in pairs:
 if not (P/before).exists() or not (P/after).exists():continue
 a,b=Image.open(P/before),Image.open(P/after);assert a.size==b.size==(1280,800)
 canvas=Image.new('RGB',(2560,840),'#222722');canvas.paste(a,(0,40));canvas.paste(b,(1280,40));d=ImageDraw.Draw(canvas)
 d.text((20,7),'V01.5 · 641863f',font=font,fill='white');d.text((1300,7),'V01.5.1 · reconstrucción',font=font,fill='white');canvas.save(P/name,quality=95)
