"""Bake the soil, paths and static contact shading into a georeferenced texture."""
import bpy
import numpy as np
from village import HOUSES, PATHS, WALLS


def smoothstep(start, end, value):
    t = np.clip((value-start)/(end-start), 0, 1)
    return t*t*(3-2*t)


def create_ground():
    resolution = 1536
    y, x = np.indices((resolution, resolution), dtype=np.float32)
    x = x*60/(resolution-1)-30
    y = y*60/(resolution-1)-30
    rng = np.random.default_rng(905)
    fine = rng.normal(0,.019,x.shape).astype(np.float32)
    coarse = (
        .040*np.sin(x*.65+y*.93+1.6*np.sin(x*.41-y*.24)) +
        .023*np.cos(x*2.7-y*1.52+1.2*np.sin(x*.79+y*.27)) +
        .016*np.cos(x*11.2+y*8.15+1.3*np.sin(y*2.86))
    )
    detail = fine + coarse
    gravel = (rng.random(x.shape) > .975) * .039
    path = np.full(x.shape,100,dtype=np.float32)
    for (a,b),(c,d) in PATHS:
        dx,dy=c-a,d-b
        t=np.clip(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy),0,1)
        path=np.minimum(path,np.hypot(x-a-dx*t,y-b-dy*t))
    path=np.minimum(path,np.hypot((x-.6)*.8,y-1.6)-3.5)
    path_alpha=1-smoothstep(1.13,2.1,path+.29*np.sin(x*2.11+y*.86)+.12*np.cos(x*5-y*4))
    vegetation=smoothstep(.04,.44,coarse*4.3+.21*np.sin(x*.22-y*.54)+.22)*(1-path_alpha)
    clay=np.asarray((.49,.394,.268),dtype=np.float32)
    dirt=np.asarray((.62,.529,.381),dtype=np.float32)
    grass=np.asarray((.34,.365,.221),dtype=np.float32)
    rgb=clay + path_alpha[...,None]*(dirt-clay) + vegetation[...,None]*(grass-clay)
    ao=np.zeros(x.shape,dtype=np.float32)
    for _,hx,hy,w,depth,*_ in HOUSES:
        dist=np.maximum(np.abs(x-hx)-w/2,np.abs(y-hy)-depth/2)
        ao=np.maximum(ao,1-smoothstep(0,1.25,dist))
    for (a,b),(c,d) in WALLS:
        dx,dy=c-a,d-b
        t=np.clip(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy),0,1)
        distance=np.hypot(x-a-dx*t,y-b-dy*t)
        ao=np.maximum(ao,.82*(1-smoothstep(.41,1.49,distance)))
    ao=np.maximum(ao,.72*(1-smoothstep(.91,1.58,np.hypot(x-1.6,y-2.1))))
    rgb=(rgb+(detail+gravel)[...,None])*(1-.28*ao[...,None])
    pixels=np.ones((resolution,resolution,4),dtype=np.float32)
    pixels[:,:,:3]=np.clip(rgb,0,1)
    image=bpy.data.images.new("Barranco | suelo precalculado",width=resolution,height=resolution,alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    material=bpy.data.materials.new("Barranco | suelo PBR")
    material.use_nodes=True
    shader=material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value=.97
    texture=material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image=image
    material.node_tree.links.new(texture.outputs["Color"],shader.inputs["Base Color"])
    return material


def project_ground(obj):
    uv = np.zeros((len(obj.data.loops),2),dtype=np.float32)
    for loop in obj.data.loops:
        x,y,_=obj.data.vertices[loop.vertex_index].co
        uv[loop.index]=((x+30)/60,(y+30)/60)
    obj.data.uv_layers["Atlas"].uv.foreach_set("vector",uv.ravel())
    obj.data.color_attributes.remove(obj.data.color_attributes["Patina"])
