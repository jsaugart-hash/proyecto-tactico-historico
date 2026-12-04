"""Bake the 150 m landscape colour and wetness from metre-scaled CC0 scans."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'assets-blender/external/villalar'
INBOX = ROOT / 'assets-blender/external/inbox'
size = 4096
images = {}
for key, path in {'meadow': SRC/'withered_grass.jpg', 'mud': SRC/'muddy_tracks.jpg',
                  'gravel': SRC/'dry_river_pebbles.jpg', 'earth': next((INBOX/'dry_ground_01').glob('*diff*'))}.items():
    images[key] = np.asarray(Image.open(path).convert('RGB')).astype('float32')

# Preserve scan detail without the uniform dark grain dominating a 16 m view.
for key in images:
    original=images[key]
    soft=gaussian_filter(original,(3.2,3.2,0),mode='wrap')
    images[key]=soft*.72+original*.28

def tile(key, scale, x, y):
    im = images[key]
    return im[(y*im.shape[0]/scale).astype(int)%im.shape[0], (x*im.shape[1]/scale).astype(int)%im.shape[1]]
def noise(x,y):
    return (.43*np.sin(.43*x+.27*y+np.sin(.71*y))+.28*np.sin(.35*y-.56*x)+.16*np.sin(1.7*x-.76*y)+.13*np.cos(2.1*y+2.6*x))
def mix(a,b,t):
    t = np.clip(t,0,1)[...,None]
    return a*(1-t)+b*t
def approach(x,y):
    # The ruts drain sideways as the track approaches the saturated riverbank.
    v=noise(x,y)
    grain=tile('earth',3.3,x,y)
    micro=(grain.mean(-1)-95)/110
    lane=x-.35*np.sin(.18*y)-.18*np.sin(.49*y)
    edge=abs(lane)+1.15*v+.55*micro
    verge=np.clip((5.1-edge)/3.2,0,1)
    clay=tile('mud',4.4,x+.19*np.sin(y*.4),y)
    soil=mix(grain*[.83,.81,.72],clay*[.67,.66,.6],.38+.25*v)
    broad=noise(x*.19,y*.19)
    pasture=tile('meadow',5.8,x,y)*[.62,.76,.49]
    pasture*= (1+.20*broad)[...,None]
    pasture=mix(pasture,grain*[.87,.82,.67],np.clip(.24+broad*.72,0,.68))
    color=mix(pasture,soil,verge)
    rut=np.exp(-((abs(lane)-.84-v*.14)/(.19+.05*np.cos(.7*y)))**2)
    drain=np.exp(-((y+13+.46*x+.43*np.sin(1.7*x))/.38)**2)
    wet=np.clip((rut*(.55+.48*noise(x,y*1.9)+.22*np.sin(y*3.1+x)) + drain*.45+v*.18+.22*micro-.13)*verge,0,1)
    color=mix(color,soil*.68,wet)
    color=mix(color,np.array([89,91,79]),np.clip((wet-.42)*2,0,.7))
    shore=abs(y-abs(x)/7-.42*np.sin(.47*x))
    return mix(color,tile('gravel',2.4,x,y)*[.62,.65,.58],np.clip((9.6-shore+v*.9)/3,0,1))
pixels = np.empty((size,size,3),np.uint8)
roughness = np.empty((size,size),np.uint8)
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
    local=np.clip((26-abs(x))/6,0,1)*np.clip((y+36)/6,0,1)*np.clip((-y-3)/4,0,1)
    north=np.clip((18-abs(x))/5,0,1)*np.clip((31-y)/5,0,1)*np.clip((y-3)/4,0,1)
    color=mix(color,approach(x,y),np.maximum(local,north))
    # Occlusion and disturbed soil along both dry-stone field boundaries.
    for wx,wy in [(-12,-18),(12,18)]:
        dist=np.hypot(np.maximum(abs(x-wx)-1.12,0),np.maximum(abs(y-wy)-4.96,0))
        color=mix(color,gravel*.70,np.exp(-(dist/(.72+.24*v))**2)*.75)
        color*=(1-.39*np.exp(-(dist/.43)**2))[...,None]
    # Broad root/contact zones join visible geometry without creating new obstacles.
    for tx,ty in [(-8,abs(-8)/7+.42*np.sin(-8*.47)-9.6),(9.5,9.5/7+.42*np.sin(9.5*.47)+9.3)]:
        d=np.hypot(x-tx,y-ty)
        color=mix(color,earth*.70,np.exp(-(d/(1.4+.3*v))**2)*.75)
    roughness[row:row+32]=np.clip(225-48*np.exp(-(road/2.5)**2)-28*np.exp(-((bank-7)/1.8)**2)+12*noise(x*.22,y*.22),100,240)
    pixels[row:row+32]=color.clip(0,255)
Image.fromarray(pixels).save(SRC/'orillas.jpg',quality=94)
Image.fromarray(roughness).save(SRC/'orillas-rugosidad.png')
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
transition=np.clip((abs(y)-5.8+.65*v)/3.5,0,1)
path=mix(path,approach(x,y),transition)
contact=np.exp(-((x+4.3)/.93)**2-((y+8.45)/1.34)**2)
for wheel in (-5.21,-3.39):
    contact+=.92*np.exp(-((x-wheel)/.23)**2-((y+8.44)/.41)**2)
path*=(1-.37*np.clip(contact,0,1.8))[...,None]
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

# Local water atlas, addressed in metres across the current and across the bed.
x,t=np.meshgrid(np.linspace(-24,24,1536),np.linspace(1,-1,512))
bank=np.abs(t)
eddy=np.exp(-((np.abs(x)-6.3)/2.8)**2-((np.abs(t)-.44)/.24)**2)
current=(1-bank**2)
# Smooth random fields in metres. Advected fine detail breaks up around piers.
from scipy.ndimage import map_coordinates, gaussian_filter
rng=np.random.default_rng(152103)
def turbulence(scale,elongation,warp=0):
    field=gaussian_filter(rng.normal(size=(192,256)),.7,mode='wrap')
    coords=np.array([t*7.6/scale+48+warp,x/(scale*elongation)+96+.41*np.sin(t*5+x*.43)])
    return map_coordinates(field,coords,order=3,mode='wrap')/field.std()
broad=turbulence(1.4,1.5)
ripple=turbulence(.24,2.1,broad*.42)
wake=eddy*turbulence(.14,1.1,ripple*.28)
wave=.25*broad+.29*ripple*(.25+.75*current)+.25*wake
shallows=np.clip((bank-.44+.047*broad)*1.6,0,.8)
color=mix(np.broadcast_to([47,64,62],(*x.shape,3)),tile('gravel',2.4,x,t*7.6)*[.71,.69,.53],shallows)
color+=((wave*7+2.6*broad-13*np.exp(-(x/5.8)**6))[...,None])
Image.fromarray(color.clip(0,255).astype('uint8')).save(SRC/'remanso.jpg',quality=92)
dy,dx=np.gradient(wave);n=np.stack((-.34*dx,.34*dy,np.ones_like(x)),axis=-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
Image.fromarray(((n*.5+.5)*255).astype('uint8')).save(SRC/'remanso-normal.png')
Image.fromarray(((.32+.20*bank+.12*eddy)*255).astype('uint8')).save(SRC/'remanso-rugosidad.png')
