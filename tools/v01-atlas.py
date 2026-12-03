"""Render the measured mission paths from the route evidence."""
import json
from pathlib import Path

import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/evidence/V01'
measurement = json.loads((OUT / 'recorridos.json').read_text())
route = measurement['routeResults']
data = measurement['data']
colors = {'comuneros': '#852f4b', 'realistas': '#315a77'}
paper, land, ink, water = '#f2ecdc', '#e7dfc8', '#332c23', '#75989d'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'text.color': ink})
figure = plt.figure(figsize=(13, 9.5), facecolor=paper)
ax = figure.add_axes((.075, .11, .46, .74), facecolor=land)
ax.set(xlim=(0, 2000), ylim=(0, 3000), xlabel='Este · metros', ylabel='Norte · metros', aspect='equal')
ax.set_xticks(range(0, 2001, 250))
ax.set_yticks(range(0, 3001, 250))
ax.grid(color='#635640', alpha=.15)
for key, width in [('hornija', 3.8), ('molinos', 2.8)]:
    ax.plot(*zip(*data[key]), color=water, linewidth=width, zorder=2)
ax.scatter(*zip(*data['village']), marker='s', color='#927961', s=32, zorder=3)
ax.annotate('Acceso a Villalar', (855, 645), (650, 540), color=ink, arrowprops={'arrowstyle':'-', 'color':ink})
ax.annotate('Hornija', (310, 1270), (89, 1280), color='#365b60')
ax.annotate('Arroyo de los Molinos', (1510, 2085), (1380, 2190), color='#365b60')
ax.annotate('N', (1800, 2780), (1800, 2650), ha='center', arrowprops={'arrowstyle':'->', 'color':ink})

for team, color in colors.items():
    for index, leg in enumerate(route[team]['legs']):
        x,y = zip(*leg['path'])
        ax.plot(x,y,color=color,lw=2.3,linestyle=['-', '--', ':'][index],zorder=4)
        if index < 2:
            ax.scatter(x[0], y[0], s=30, color=color,zorder=5,marker='o' if index==0 else 'D')
        if index == 1:
            ax.scatter(x[-1], y[-1], s=38, color=color,marker='s',zorder=5)
ax.annotate('Carta común', (1150,1430), (1080,1325),color=ink)
ax.annotate('Puente del Fierro', data['bridge'], (780,1955), color=ink, arrowprops={'arrowstyle':'-', 'color':ink})
ax.annotate('Cierres A/B', data['exits']['A'], (760,2350), color=ink, arrowprops={'arrowstyle':'-', 'color':ink})
for point in data['exits'].values():
    ax.scatter(*point,marker='s',color='#926b33',s=24,zorder=7)

figure.text(.092,.935,'Villalar, 1521',fontsize=35,fontfamily='DejaVu Serif')
figure.text(.095,.884,'EL CORREO EXTRAVIADO  /  Plano métrico de misión',fontsize=12,color='#725b46')
right=.555
figure.text(right,.81,'Recorridos medidos',fontfamily='DejaVu Serif',fontsize=21)
figure.text(right,.773,'Movimiento de pie a 4,5 m/s con colisiones del servidor',fontsize=9)
figure.text(.775,.718,'Comuneros',weight='bold',color=colors['comuneros'])
figure.text(.891,.718,'Realistas',weight='bold',color=colors['realistas'])
def clock(seconds):
    rounded=round(seconds)
    return f'{rounded//60}:{rounded%60:02}'
for i,label in enumerate(['Salida → carta','Carta → entrega','Entrega → A','Tramo A → B']):
    y=.681-i*.047
    figure.text(right,y,label,fontsize=10)
    for team,x in [('comuneros',.775),('realistas',.891)]:
        leg=route[team]['legs'][i] if i<3 else route[team]['alternate']
        figure.text(x,y,f'{leg["distance"]:.0f} m · {clock(leg["seconds"])}',fontsize=10)
figure.text(right,.471,'Puente del Fierro',fontfamily='DejaVu Serif',fontsize=17)
figure.text(right,.437,'La ruta de ambos bandos converge a 150 m del puente.',fontsize=9)
figure.text(right,.410,'Cruce medido de 4,45 s por lado, con 0 s de espera.',fontsize=9)
figure.text(right,.383,'Paso único del arroyo dentro del corredor de misión.',fontsize=9)

inset=figure.add_axes((right,.185,.366,.136),facecolor=land)
inset.set(xlim=(1115,1231),ylim=(2226,2274), aspect='equal')
inset.set_xticks([]);inset.set_yticks([])
a,b=data['exits'].values()
inset.plot([a[0],b[0]],[a[1],b[1]],color='#926b33',lw=2)
inset.scatter([a[0],b[0]],[a[1],b[1]],marker='s',s=50,color='#926b33')
inset.text(a[0],2260,'A',ha='center',weight='bold')
inset.text(b[0],2260,'B',ha='center',weight='bold')
inset.text((a[0]+b[0])/2,2238,'45 m',ha='center',color='#544734')
figure.text(right,.334,'Sector final · misma orilla',fontfamily='DejaVu Serif',fontsize=16)
figure.text(right,.13,'Coordenadas locales del prototipo. Georreferenciación pendiente.',fontsize=8,color='#6e5c4d')
figure.savefig(OUT / 'plano-recorridos.png',dpi=150,facecolor=paper)
