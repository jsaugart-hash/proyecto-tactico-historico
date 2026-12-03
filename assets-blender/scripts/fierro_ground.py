"""Bake the 150 m landscape colour and wetness from metre-scaled CC0 scans."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'assets-blender/external/villalar'
INBOX = ROOT / 'assets-blender/external/inbox'
size = 4096
images = {}
for key, path in {'meadow': SRC/'withered_grass.jpg', 'mud': SRC/'muddy_tracks.jpg',
                  'gravel': SRC/'dry_river_pebbles.jpg', 'earth': next((INBOX/'dry_ground_01').glob('*diff*'))}.items():
    images[key] = np.asarray(Image.open(path).convert('RGB')).astype('float32')

def tile(key, scale, x, y):
    im = images[key]
    return im[(y*im.shape[0]/scale).astype(int)%im.shape[0], (x*im.shape[1]/scale).astype(int)%im.shape[1]]
def noise(x,y):
    return (.43*np.sin(.43*x+.27*y+np.sin(.71*y))+.28*np.sin(.35*y-.56*x)+.16*np.sin(1.7*x-.76*y)+.13*np.cos(2.1*y+2.6*x))
def mix(a,b,t):
    t = np.clip(t,0,1)[...,None]
    return a*(1-t)+b*t
pixels = np.empty((size,size,3),np.uint8)
for row in range(0,size,32):
    x,y = np.meshgrid(np.linspace(-75,75,size),75-np.arange(row,row+32)*150/(size-1))
    v=noise(x,y)
    road=x-.4*np.sin(y*.08)
    bank=np.abs(y-np.abs(x)/7-.42*np.sin(.47*x))
    meadow=tile('meadow',4.6,x,y)*[.85,.89,.73]
    mud=tile('mud',4,x,y)*[.88,.8,.69]
    earth=tile('earth',3.3,x,y)*[.77,.76,.62]
    gravel=tile('gravel',2.4,x,y)*[.76,.75,.66]
    color=mix(meadow,earth,.2+v*.45)
    color=mix(color,mud,(3.4-np.abs(road)+v*.85)*.85)
    ruts=np.exp(-((abs(road)-.81-.05*np.sin(.9*y))/.16)**2)
    color*= (1-.32*ruts)[...,None]
    color=mix(color,gravel,(8.4-bank+v*.85)*.67)
    color*= (1+.075*v)[...,None]
    pixels[row:row+32]=color.clip(0,255)
Image.fromarray(pixels).save(SRC/'orillas.jpg',quality=92)
# One continuous deck image. Rut spacing matches the road at each abutment.
N=1600
x,y=np.meshgrid(np.linspace(-6,6,N),np.linspace(10,-10,N))
stone=np.asarray(Image.open(next((INBOX/'cobblestone_floor_001').glob('*diff*'))).convert('RGB')).astype('float32')
images['paving']=stone
v=noise(x,y)
path=tile('paving',3.3,x+.062*np.sin(y*.97),y)
path=mix(path,tile('earth',3.5,x,y),.16+v*.24+.42*np.exp(-((abs(x)-.85)/.55)**2))
path=mix(path,tile('meadow',3.5,x,y),np.clip((abs(x)-4.5)*.8+v*.4,0,.7))
path*= (.88+.10*v-.19*np.exp(-((abs(x)-.85)/.23)**2))[...,None]
Image.fromarray(path.clip(0,255).astype('uint8')).save(SRC/'tablero.jpg',quality=92)
# Tileable ripples and reflected light, elongated along the current.
N=512
u,v=np.meshgrid(np.arange(N)*2*np.pi/N,np.arange(N)*2*np.pi/N)
wave=.42*np.sin(10*v+2*u+1.6*np.sin(2*u))+ .29*np.sin(19*v-3*u+1.7*np.sin(u+v))+.19*np.sin(31*v+u+4*np.sin(2*u))+.10*np.sin(55*v-4*u)
dx=(np.roll(wave,-1,1)-np.roll(wave,1,1))*.9
dy=(np.roll(wave,-1,0)-np.roll(wave,1,0))*.9
normal=np.stack((-dx,dy,np.ones_like(u)),axis=-1);normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
Image.fromarray(((normal*.5+.5)*255).astype('uint8')).save(SRC/'ondas.png')
color=np.array([50,72,65])+((wave*7+np.maximum(0,wave-.57)*34)[:,:,None])*np.array([.78,1,1.1])
Image.fromarray(color.astype('uint8')).save(SRC/'agua.jpg',quality=92)

linen = Image.open(next((INBOX/"rough_linen").glob("*diff*"))).convert("L")
ImageOps.colorize(ImageOps.autocontrast(linen, cutoff=1), "#453321", "#aa916a").save(SRC/"talega.jpg", quality=90)
