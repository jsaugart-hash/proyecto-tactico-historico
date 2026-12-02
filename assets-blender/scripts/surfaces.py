"""Original, packed colour, roughness and normal maps for the settlement."""
import math

import bpy
import numpy as np


def field(x, y, columns, rows, rng):
    grid = rng.uniform(-1, 1, (rows, columns))
    u, v = x * columns, y * rows
    ix, iy = u.astype(int) % columns, v.astype(int) % rows
    a, b = u % 1, v % 1
    a, b = a*a*(3-2*a), b*b*(3-2*b)
    return ((1-a)*grid[iy,ix] + a*grid[iy,(ix+1)%columns])*(1-b) + (
        (1-a)*grid[(iy+1)%rows,ix] + a*grid[(iy+1)%rows,(ix+1)%columns])*b


def packed(name, rgb, noncolor=False):
    height,width=rgb.shape[:2]
    image=bpy.data.images.new(name,width,height,alpha=False)
    image.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
    pixels=np.ones((height,width,4),dtype=np.float32)
    pixels[:,:,:3]=np.clip(rgb,0,1)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def maps(mat, relief, roughness, strength):
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    surface=nodes.get("Principled BSDF")
    dy=(np.roll(relief,-1,axis=0)-np.roll(relief,1,axis=0))*.5
    dx=(np.roll(relief,-1,axis=1)-np.roll(relief,1,axis=1))*.5
    normal=np.stack([-dx*strength,-dy*strength,np.ones_like(relief)],axis=2)
    normal=normal/np.linalg.norm(normal,axis=2,keepdims=True)*.5+.5
    texture=nodes.new("ShaderNodeTexImage")
    texture.image=packed(mat.name+" · relief",normal,True)
    normal_map=nodes.new("ShaderNodeNormalMap")
    normal_map.inputs["Strength"].default_value=.55
    links.new(texture.outputs["Color"],normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"],surface.inputs["Normal"])
    rough=nodes.new("ShaderNodeTexImage")
    rough.image=packed(mat.name+" · rugosidad",np.stack([np.ones_like(roughness),roughness,np.zeros_like(roughness)],axis=2),True)
    separate=nodes.new("ShaderNodeSeparateColor")
    links.new(rough.outputs["Color"],separate.inputs["Color"])
    links.new(separate.outputs["Green"],surface.inputs["Roughness"])


def material_relief(mat, key, rgb, roughness, seed):
    n=256
    y,x=np.indices((n,n))/n
    rng=np.random.default_rng(seed)
    grains=field(x,y,52,52,rng)
    pore=(rng.random((n,n))>.95)*rng.random((n,n))
    if key.startswith("Roble"):
        vessels=field(x,y,12,105,rng)
        growth=field(x,y,4,43,rng)
        relief=.55*growth+.32*vessels+.10*grains
        rgb[:]=rgb*(1+(.09*growth+.10*vessels)[:,:,None])
    elif key=="Teja":
        wheel=field(x,y,13,66,rng)
        sand=field(x,y,55,47,rng)
        relief=.35*wheel+.25*sand-.45*pore
        rgb[:]=rgb*(1+(.09*wheel-.10*pore)[:,:,None])
    elif key in ("Caliza","Mortero","Adobe","Revoco","Basamento"):
        shale=field(x,y,17,37,rng)
        relief=.43*shale+.30*grains-.38*pore
        rgb[:]=rgb*(1+(.07*shale+.045*grains-.13*pore)[:,:,None])
    elif key in ("Paño índigo","Lana granate","Cuero","Lino sin teñir"):
        weave=np.cos(2*np.pi*64*x)*np.sin(2*np.pi*64*y)
        relief=.23*weave+.35*grains
        rgb[:]=rgb*(1+(.035*weave+.055*grains)[:,:,None])
    else:
        return
    maps(mat,relief,np.clip(roughness+relief*.095,.47,.99),3.7)


def terrain_atlas(mat, buildings):
    """Bake settlement-scale paths, vegetation and approximate contact occlusion."""
    n=1024
    vy,vx=(np.indices((n,n))+.5)/n
    x,y=vx*60-30,vy*60-30
    rng=np.random.default_rng(1168)
    broad=field(vx,vy,13,12,rng)
    patches=field(vx,vy,41,43,rng)
    grain=field(vx,vy,141,137,rng)
    dust=rng.normal(0,.055,(n,n))
    # Compact earth follows the gate, market square and two branching lanes.
    central=np.exp(-((x+.10*(y+6)+1.4*np.sin(y*.19))/3.35)**2)
    across=np.exp(-((y+5.9+.08*x+1.4*np.cos(x*.17))/3.4)**2)*np.exp(-(x/19)**4)
    rear=np.exp(-((y-5.8-.9*np.sin(x*.17))/2.45)**2)*np.exp(-(x/16)**4)
    district=np.exp(-((x/10.5)**4+((y+6)/12.6)**4))
    walk=np.clip(np.maximum.reduce([central,across,rear,district]) + .13*broad + .12*patches,0,1)
    green=np.clip((1-walk)*(.58+.42*broad+.19*patches) + np.clip((np.maximum(abs(x),abs(y))-21)/14,0,.7),0,.87)
    yellow=np.clip(green*(.92+.40*patches),0,1)
    clay=np.array([.395,.306,.223])
    packed_path=np.array([.531,.444,.324])
    dry_grass=np.array([.432,.421,.271])
    dark_grass=np.array([.287,.332,.195])
    base=clay+(packed_path-clay)*walk[:,:,None]
    grass=dry_grass+(dark_grass-dry_grass)*np.clip(.28+.40*broad,0,1)[:,:,None]
    rgb=base*(1-yellow[:,:,None])+grass*yellow[:,:,None]
    contact=np.zeros_like(x)
    def occlude(cx,cy,hx,hy,weight=.27,spread=.61):
        dx=np.maximum(np.abs(x-cx)-hx,0)
        dy=np.maximum(np.abs(y-cy)-hy,0)
        np.maximum(contact,weight*np.exp(-(dx*dx+dy*dy)/spread),out=contact)
    for _,cx,cy,w,d,*_ in buildings:
        occlude(cx,cy,w/2+.24,d/2+.24)
    for args in [(0,19,23.5,.67),(-23.5,.5,.69,18.5),(23.5,12,.69,7),
                 (-13,-22,9,.69),(6,-22,4,.69),(-1,-4,1.1,1.1),(-9.3,-1.3,1.15,1.2),
                 (8.9,6.8,1.15,1.2),(-6.3,-4.7,1.8,.46),(6.6,-7.3,1.8,.46)]:
        occlude(*args)
    relief=.31*patches+.41*grain+1.6*dust
    rgb*=np.clip((1+.07*broad+.075*patches+.09*grain+dust)*(1-contact),0,1.16)[:,:,None]
    mat.node_tree.nodes.get("Base Color Texture").image=packed("Suelo · mezcla y AO",rgb)
    maps(mat,relief,np.clip(.91+.03*green+.06*grain,.76,.99),4.0)


def terrain_height(x,y):
    # Microrelief next to the outer edge, away from building entrances and stair runs.
    edge=max(abs(x),abs(y))
    outside=min(1,max(0,(edge-25)/3))
    return outside*(.085*math.sin(1.63*x+.56*y)+.055*math.cos(.71*y-.88*x))
