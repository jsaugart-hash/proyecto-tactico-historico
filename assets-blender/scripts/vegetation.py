"""Branched Mediterranean trees and polygonal individual leaf clusters."""
import math

from mathutils import Vector

from geometry import RNG


def spray(batch, center, radii, material, count, leaf, shade):
    points=[]
    faces=[]
    colors=[]
    for _ in range(count):
        r=RNG.random()**.59
        az=RNG.uniform(0,math.tau)
        c=RNG.uniform(-1,1)
        s=math.sqrt(1-c*c)
        p=Vector((center[0]+radii[0]*r*s*math.cos(az),
                  center[1]+radii[1]*r*s*math.sin(az),
                  center[2]+radii[2]*r*c))
        angle=RNG.uniform(0,math.tau)
        length=leaf*RNG.uniform(.65,1.42)
        direction=Vector((math.cos(angle),math.sin(angle),RNG.uniform(-.57,.48))).normalized()
        across=Vector((-direction.y,direction.x,.31*RNG.random())).normalized()
        taper=.27 if material=="Olivo" else .42
        verts=[p-direction*length/2,p+across*taper*length,p+direction*length/2,
               p-across*taper*length,p+Vector((0,0,length*.12))]
        start=len(points)
        points.extend(tuple(v) for v in verts)
        faces.extend((start+i,start+(i+1)%4,start+4) for i in range(4))
        tone=min(1,shade*RNG.uniform(.65,1.16))
        colors.extend([(tone,min(1,tone*1.03),tone*.93)]*5)
    batch.shape(points,faces,material,corner_tints=colors)


def tree(batch, x, y, size, material, coarse=False):
    reps=7 if material=="Olivo" else 9
    trunk=[Vector((x,y,-.02)),Vector((x+.10*size,y-.12*size,.68*size)),
           Vector((x+.27*size,y-.18*size,1.44*size)),Vector((x+.08*size,y-.09*size,2.14*size))]
    cap=[.49,.47,.35,.19] if material=="Olivo" else [.49,.40,.31,.16]
    for i,(a,b) in enumerate(zip(trunk,trunk[1:])):
        batch.beam(a,b,cap[i]*size,"Roble envejecido",.73+i*.065,8,cap[i+1]*size)
    for i in range(5):
        a=i*math.tau/5
        foot=(x+math.cos(a)*size*.6,y+math.sin(a)*size*.55,.014)
        batch.beam(foot,trunk[0]+Vector((0,0,.37)),.091*size,"Roble envejecido",.74,5,.22*size)
    for i in range(reps):
        angle=i*2.399+RNG.uniform(-.19,.24)
        spread=RNG.uniform(.85,1.72)*size
        p=trunk[2]+Vector((math.cos(angle)*spread*.56,math.sin(angle)*spread*.56,.53*size))
        q=trunk[2]+Vector((math.cos(angle)*spread,math.sin(angle)*spread,RNG.uniform(1.05,1.75)*size))
        origin=trunk[1 if i%4==0 else 2]
        batch.beam(origin,p,.195*size,"Roble envejecido",.70,6,.12*size)
        batch.beam(p,q,.12*size,"Roble envejecido",.80,6,.047*size)
        for j in range(3):
            bend=angle+(j-1)*.52
            tip=q+Vector((math.cos(bend)*size*.44,math.sin(bend)*size*.44,j*.18*size))
            batch.beam(p.lerp(q,.69),tip,.048*size,"Roble envejecido",.92,4,.013*size)
            spray(batch,tip,(.62*size,.49*size,.43*size),material,18 if coarse else 43,
                  (.33 if coarse else .22)*size,RNG.uniform(.66,.98))
    spray(batch,trunk[-1]+Vector((0,0,1.08*size)),(.94*size,.81*size,.75*size),
          material,54 if coarse else 105,(.32 if coarse else .24)*size,.94)


def scrub(batch,x,y,radius,material="Olivo"):
    for j in range(3):
        theta=RNG.random()*math.tau
        tip=(x+math.cos(theta)*radius*.56,y+math.sin(theta)*radius*.56,radius*RNG.uniform(.46,.93))
        batch.beam((x,y,.015),tip,radius*.037,"Roble envejecido",.71,4,radius*.018)
        spray(batch,tip,(.62*radius,.52*radius,.47*radius),material,10,.39*radius,.77)
