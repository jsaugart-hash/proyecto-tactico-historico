"""Plan and assemble the 60-metric-metre medieval settlement."""
import math

import bpy

from architecture import (ADOBE, EARTH, IRON, MORTAR, STONE, TILE, WOOD, barrel,
                          basket, crate, facade, market_stall, roof, walls)
from geometry import MATERIALS, MeshBatch, RNG, collection, material
from surfaces import terrain_atlas, terrain_height
from vegetation import tree as branched_tree, scrub
from workshops import detail_facade, workshop_props


BUILDINGS = [
    # name, x, y, width, depth, eave, rise, roof style, wall finish, tone
    ("Curtiduría", -15.5, -12, 8.6, 6.7, 3.7, 1.35, "lean", ADOBE, .76),
    ("Fragua", -17.5, .5, 7.2, 8.0, 4.25, 1.92, "gable", STONE, .78),
    ("Casa del concejo", -14.1, 12.6, 9.5, 8.2, 6.45, 2.45, "hip", ADOBE, .93),
    ("Granero porticado", -.5, 14.0, 11.6, 7.4, 5.2, 1.7, "gable", STONE, .98),
    ("Vivienda de adobe", 12.9, 12.2, 7.5, 8.2, 5.0, 2.1, "gable", ADOBE, .75),
    ("Posada", 16.3, .0, 8.3, 8.8, 4.8, 1.82, "hip", ADOBE, .94),
    ("Establo", 16.5, -12.9, 8.7, 6.4, 3.65, 1.67, "gable", STONE, .69),
]


def init_materials():
    for name,args in {
        "Caliza": ((.57,.51,.42),.72,.89,0,1.5),
        "Mortero": ((.39,.33,.26),.8,.99,0,1.7),
        "Adobe": ((.65,.46,.30),.46,.92,0,1.6),
        "Roble envejecido": ((.37,.235,.141),1.0,.83,0,1.9),
        "Teja": ((.62,.31,.207),1.6,.81,0,1.3),
        "Hierro": ((.23,.25,.23),2,.57,.53,1.15),
        "Lino": ((.73,.65,.49),1.0,.91,0,.7),
        "Lino granate": ((.51,.22,.165),1.0,.94,0,.9),
        "Lino índigo": ((.27,.39,.45),1.0,.94,0,.9),
        "Lino azafrán": ((.73,.49,.204),1.0,.94,0,.9),
        "Mimbre": ((.45,.31,.16),2,.91,0,1.5),
        "Fruta": ((.64,.40,.124),2,.77,0,.9),
        "Tierra": ((.47,.38,.275),.29,.99,0,1.85),
        "Talud": ((.298,.251,.170),.38,.99,0,1.15),
        "Mapa del terreno": ((.48,.41,.30),0,.92,0,1),
        "Revoco": ((.67,.579,.442),1.2,.89,0,1.05),
        "Basamento": ((.46,.458,.391),.91,.92,0,1),
        "Polvo": ((.56,.459,.339),.52,.98,0,1.4),
        "Olivo": ((.32,.37,.229),.9,.94,0,1),
        "Encina": ((.242,.32,.201),.85,.94,0,1.2),
        "Hierba seca": ((.49,.46,.27),2,.98,0,.7),
        "Cerámica": ((.59,.316,.194),1.4,.79,0,1.2),
    }.items():
        material(name,*args)
    terrain_atlas(MATERIALS["Mapa del terreno"][0],BUILDINGS)


class Stage:
    def __init__(self):
        self.visual = collection("Visual · recinto")
        self.collision = collection("Colisión · escala 1:1")
        self.id = 0

    def collider(self, kind, center, size):
        self.id += 1
        batch = MeshBatch(f"{kind}_{self.id:03}")
        batch.box(center,size,MORTAR)
        return batch.build(self.collision)

    def wall_collider(self, x, y, w, d, z, h):
        return self.collider("Block", (x,y,z+h/2), (w,d,h))


def terrain(stage):
    batch = MeshBatch("Terreno_de_60_m")
    # The diorama retains its datum and metric boundary. Its substrate is shallow
    # and broken up at the edges, with relief restricted to peripheral decoration.
    n=50
    support = MeshBatch("TerrainSurface_001")
    for i in range(n):
        x0=-30+i*60/n
        ifinal=x0+60/n
        for j in range(n):
            y0=-30+j*60/n
            yh=y0+60/n
            corners=[(x0,y0),(ifinal,y0),(ifinal,yh),(x0,yh)]
            points=[(x,y,.003+terrain_height(x,y)) for x,y in corners]
            batch.shape(points,[(0,1,2,3)],"Mapa del terreno",.98,True)
            if max(abs(x0),abs(ifinal),abs(y0),abs(yh))>25:
                support.shape(points,[(0,1,2,3)],MORTAR)
    perimeter=[(-30+i*60/n,-30) for i in range(n)]
    perimeter.extend((30,-30+i*60/n) for i in range(n))
    perimeter.extend((30-i*60/n,30) for i in range(n))
    perimeter.extend((-30,30-i*60/n) for i in range(n))
    rim=[[(x*(1 if layer else .997),y*(1 if layer else .997),
           (-.82+.07*math.sin(i*1.47)) if layer==0 else terrain_height(x,y))
          for i,(x,y) in enumerate(perimeter)] for layer in (0,1)]
    count=len(perimeter)
    batch.shape(rim[0]+rim[1],[(i,(i+1)%count,(i+1)%count+count,i+count) for i in range(count)],"Talud",.87)
    batch.build(stage.visual)
    stage.collider("Floor",(0,0,-.25),(60,60,.5))
    support.build(stage.collision)
    # Laid stone courses survive as patches along the main road, with quiet
    # negative space between them and isolated debris along the walls.
    regions={}
    for j in range(475):
        y=RNG.uniform(-19.1,14.8)
        x=RNG.uniform(-8.9,8.5) if j<196 else RNG.uniform(-3.3,4.2)
        cluster=math.sin(x*.71+y*.38)+.84*math.sin(y*.62)+.45*math.cos(x*1.36-y*.19)
        if cluster < .11:
            continue
        key=(int(x>0),int(y>0))
        batch=regions.setdefault(key,MeshBatch(f"Pavimento_{key[0]}_{key[1]}"))
        sx,sy=RNG.uniform(.21,.57),RNG.uniform(.19,.42)
        batch.box((x,y,.025),(sx,sy,RNG.uniform(.05,.074)),
                  STONE if j%5 else "Basamento",.039,RNG.uniform(-.39,.39),RNG.uniform(.66,.94))
    for j in range(245):
        x,y=RNG.uniform(-29.1,29.1),RNG.uniform(-28.9,28.9)
        key=(int(x>0),int(y>0))
        batch=regions.setdefault(key,MeshBatch(f"Pavimento_{key[0]}_{key[1]}"))
        z=terrain_height(x,y)+.015
        size=RNG.uniform(.10,.30)*(2.18 if (abs(x)>23 or abs(y)>24) and j%5==0 else 1)
        batch.box((x,y,z),(size,size*RNG.uniform(.58,1.21),size*.37),
                  "Basamento",size*.16,RNG.random()*math.tau,RNG.uniform(.53,.87))
    for section in regions.values():
        section.build(stage.visual)


def building(stage, data, index):
    name,x,y,w,d,h,r,form,finish,tone=data
    module = bpy.data.collections.new(name)
    stage.visual.children.link(module)
    module.instance_offset = (x,y,0)
    module.asset_mark()
    module.asset_data.description = f"Recinto 1180 · {name}. Escala 1 unidad = 1 m."
    body=MeshBatch(f"Edificio_{index+1:02}_{name}")
    roofer=MeshBatch("Roof_Interior_Posada" if index==5 else f"Cubierta_{index+1:02}")
    front,back=y-d/2,y+d/2
    left,right=x-w/2,x+w/2
    door=(.8 if index in (2,4) else -.5,2.15 if index==5 else 1.55,0,2.64,index!=5)
    facade(body,x,front,w,h,opening=door,finish=finish)
    win=(-w*.22,1.27,h*.46,h*.76,True)
    facade(body,x,back,w,h,opening=win,rear=True,finish=finish)
    for side in (left,right):
        walls(body,(side,front),(side,back),0,.87)
        walls(body,(side,front),(side,back),.87,h-.87,finish=finish)
        body.beam((side,front-.32,.91),(side,back+.29,.91),.2,WOOD,.60,4)
        body.beam((side,front-.34,h-.1),(side,back+.32,h-.1),.23,WOOD,.73,4)
        # Regular timber posts with imperfect spacing and secondary braces.
        if index in (0,2,3,5,6):
            for j in range(5):
                yp=front+(.04+j*.23)*d
                body.beam((side,yp,.81),(side,yp-.035,h),.19,WOOD,RNG.uniform(.59,.83),4)
                if j<4:
                    body.beam((side,yp,h-.12),(side,yp+.89,h-1.11),.14,WOOD,.72,4)
        # Distinct blind openings with recessed shutters and external lintels.
        side_sign=-1 if side==left else 1
        for j in range(2 if index!=0 else 1):
            yp=y + (-.68+j*1.72)
            z=h*.66
            body.box((side+side_sign*.294,yp,z),(.15,.75,1.02),WOOD,.028,tint=.31)
            for k in range(4):
                body.box((side+side_sign*.381,yp+(k-1.5)*.177,z),(.041,.15,.94),
                         WOOD,.013,tint=RNG.uniform(.54,.92))
            body.box((side+side_sign*.333,yp,z-.53),(.31,.98,.15),STONE,.029,tint=.85)
    body.beam((left-.32,front,h-.15),(right+.33,front,h-.15),.21,WOOD,.66,4)
    if index == 5:
        for a,b in [(left-.32,x+door[0]-door[1]/2),(x+door[0]+door[1]/2,right+.33)]:
            body.beam((a,front,.86),(b,front,.86),.21,WOOD,.66,4)
    else:
        body.beam((left-.32,front,.86),(right+.33,front,.86),.21,WOOD,.66,4)
    for i, xp in enumerate((left+.55,left+1.53,right-1.0)):
        if h>4.5 or i==0:
            z=h*.73 if h>4.5 else 2.33
            body.box((xp,front-.307,z),(.62,.136,.91),WOOD,.028,tint=.35)
            for j in range(3):
                body.box((xp+(j-1)*.18,front-.394,z),(.14,.053,.86),WOOD,.011,tint=.72+j*.07)
            body.box((xp,front-.37,z-.45),(.85,.35,.12),STONE,.02,tint=.87)
    for sx in (left,right):
        for sy in (front,back):
            body.box((sx,sy,.43),(.91,.86,.86),STONE,.048,tint=.85)
            if index in (0,2,5):
                body.beam((sx,sy,.84),(sx+.035,sy-.018,h),.29,WOOD,.66,4)
    if index in (1,2,5):
        chim_x=x+w*.25
        chimney = roofer if index==5 else body
        walls(chimney,(chim_x-.44,y+.88),(chim_x+.44,y+.88),h-.15,r+1.07,.72)
        chimney.box((chim_x,y+.88,h+r+.92),(1.17,.98,.22),STONE,.046,tint=.78)
        chimney.box((chim_x,y+.88,h+r+1.04),(.70,.56,.035),IRON,.014,tint=.37)
    if index == 2:  # Overhanging timber gallery and bracing.
        for j in range(17):
            xp=left+.25+j*(w-.50)/16
            body.box((xp,front-.57,3.98),(.35,.76,.14),WOOD,.015,tint=RNG.uniform(.58,.98))
            body.beam((xp,front-.87,4),(xp,front-.87,4.81),.092,WOOD,.78,4)
        body.beam((left,front-.87,4.81),(right,front-.87,4.81),.11,WOOD,.67,4)
        for xp in (left+.4,x,right-.4):
            body.beam((xp,front-.21,3.2),(xp,front-.82,4.05),.19,WOOD,.70,4)
    if index in (0,1,3,5,6):
        aw=2.7 if index!=3 else 5.3
        ax=x+(1.45 if index==5 else -w*.17)
        ay=front-1.08
        for xp in (ax-aw*.48,ax+aw*.48):
            body.beam((xp,ay-1.06,0),(xp,ay-1.06,2.72),.21,WOOD,.72,4)
            body.beam((xp,ay-1.07,1.98),(xp+(ax-xp)*.32,ay-1.06,2.67),.13,WOOD,.63,4)
        # Roof profile slopes from front apron toward the wall.
        awning = MeshBatch(f"Porche_{index+1:02}")
        for k in range(round(aw/.235)):
            xp=ax-aw/2+(k+.5)*.235
            vs=[(xp-.13,ay-1.16,2.71),(xp+.13,ay-1.16,2.71),
                (xp+.13,ay+1.14,3.35),(xp-.13,ay+1.14,3.35),
                (xp,ay-1.16,2.82),(xp,ay+1.14,3.46)]
            awning.shape(vs,[(0,4,5,3),(4,1,2,5)],TILE,tone*RNG.uniform(.55,.99))
            body.beam((xp,ay-1.12,2.64),(xp,ay+1.12,3.29),.105,WOOD,.67,4)
        awning.build(module)
    detail_facade(body,index,x,y,w,d,h)
    body.build(module)
    roof(roofer,(x,y),w+.85,d+.87,h,r,form,tone)
    roofer.build(module)
    if index == 5:
        # Walkable floor, doorway and solid walls share the architectural coordinates.
        for a,b in [(left,x+door[0]-door[1]/2),(x+door[0]+door[1]/2,right)]:
            stage.wall_collider((a+b)/2,front,b-a,.63,0,h)
        stage.wall_collider(x,back,w,.63,0,h)
        for sx in (left,right):
            stage.wall_collider(sx,y,.63,d,0,h)
        interior(stage,x,y,w,d,module)
    else:
        stage.wall_collider(x,y,w+.58,d+.58,0,h)
        if index == 3:
            for xp in (x-4.1,x-1.42,x+1.32,x+4.0):
                stage.wall_collider(xp,front-1.264,.52,.56,0,2.55)


def interior(stage,x,y,w,d,module):
    batch=MeshBatch("Interior_Posada")
    for i in range(18):
        xp=x+(i-8.5)*.41
        batch.box((xp,y,.045),(.397,d-.55,.09),WOOD,.011,tint=RNG.uniform(.76,1))
    # Furniture forms two bays around the path from the doorway.
    for xp,yp in [(x-2.24,y+.86),(x+2.09,y+1.4)]:
        for i in range(5):
            batch.box((xp,yp+(i-2)*.22,.93),(2.28,.208,.12),WOOD,.018,
                      tint=RNG.uniform(.64,.95))
        for dx in (-.81,.81):
            for dy in (-.37,.37):
                batch.box((xp+dx,yp+dy,.45),(.12,.12,.90),WOOD,.016,tint=.72)
        for dy in (-.87,.87):
            batch.box((xp,yp+dy,.44),(2,.31,.12),WOOD,.023,tint=.82)
            for dx in (-.75,.75):
                batch.box((xp+dx,yp+dy,.22),(.13,.25,.44),WOOD,.017,tint=.67)
        for dx in (-.66,0,.68):
            basket(batch,xp+dx,yp,.99,True,.69)
        stage.wall_collider(xp,yp,2.28,1.13,0,1)
    for i in range(4):
        barrel(batch,x-2.8+i*.77,y+d*.37,0,.84)
    batch.box((x+3.26,y-1.48,.64),(.73,1.95,1.28),STONE,.047,tint=.71)
    batch.box((x+3.18,y-1.49,1.32),(.93,2.15,.20),STONE,.045,tint=.86)
    batch.box((x+2.85,y-1.49,.66),(.06,1.28,.67),IRON,.020,tint=.30)
    stage.wall_collider(x+3.26,y-1.48,.86,1.95,0,1.4)
    batch.build(module)
    stage.collider("Step",(x,y,.045),(w-.50,d-.53,.09))


def fortifications(stage):
    for segment,(a,b) in enumerate([((-23.5,19),(23.5,19)),((-23.5,-18),(-23.5,19)),
                ((23.5,5),(23.5,19)),((-22,-22),(-4,-22)),((2,-22),(10,-22))]):
        batch=MeshBatch(f"Cortina_{segment:02}")
        length=math.dist(a,b)
        horizontal=abs(a[1]-b[1])<.001
        h=4.2 if a[1]<-20 else 5.25
        walls(batch,a,b,0,h,1.36)
        walls(batch,a,b,h-.31,.29,1.68)
        walls(batch,a,b,h,.22,1.68)
        stage.wall_collider((a[0]+b[0])/2,(a[1]+b[1])/2,length if horizontal else 1.37,
                            1.37 if horizontal else length,0,h)
        n=max(1,int(length/1.53))
        for i in range(n):
            t=(i+.5)/n
            p=(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
            batch.box((*p,h+.56),(.90,.77,.71) if horizontal else (.77,.90,.71),
                      STONE,.065,tint=RNG.uniform(.67,.99))
            batch.box((*p,h+.951),(1.01,.90,.15) if horizontal else (.90,1.01,.15),
                      STONE,.032,tint=.84)
        for i in range(1,max(2,round(length/6.7))):
            t=i/max(2,round(length/6.7))
            px,py=a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t
            sign=1 if segment in (0,2) else -1
            if horizontal:
                px,py=px,py+.82*sign
            else:
                px,py=px+.82*sign,py
            for row in range(4):
                foot=1.13-row*.17
                batch.box((px,py,.25+row*.48),(foot,.84,.49) if horizontal else (.84,foot,.49),
                          "Basamento",.075,tint=.82+row*.036)
        batch.build(stage.visual)
    batch=MeshBatch("Puerta_del_recinto")
    # A true walk-through opening with a voussoir arch and a sunken portcullis.
    cx,cy=-1,-22
    span=3.0
    for side in (-1,1):
        tx=cx+side*3.25
        tower(batch,tx,cy,2.07,5.93,8)
        stage.wall_collider(tx,cy,3.61,3.61,0,5.93)
    for i in range(15):
        theta0,theta1=i*math.pi/15,(i+1)*math.pi/15
        pts=[]
        for yy in (cy-.81,cy+.81):
            for r,t in [(span,theta0+.006),(span+.51,theta0+.006),
                        (span+.51,theta1-.006),(span,theta1-.006)]:
                pts.append((cx+r*math.cos(t),yy,1.28+r*math.sin(t)))
        batch.shape(pts,[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],
                    STONE,RNG.uniform(.66,.94))
    for j in range(7):
        x=cx+(j-3)*.51
        batch.beam((x,cy-.46,3.15),(x,cy-.46,4.45-abs(j)*.19),.115,IRON,.70,4)
    batch.build(stage.visual)
    for i,(x,y,r,h) in enumerate([(-23.5,19,3.17,8.65),(23.5,19,2.72,7.88),(-23.5,-17.5,2.34,6.65)]):
        batch=MeshBatch(f"Torre_{i}")
        tower(batch,x,y,r,h,10 if i!=1 else 8)
        stage.wall_collider(x,y,r*1.68,r*1.68,0,h)
        batch.build(stage.visual)


def tower(batch,x,y,radius,h,sides):
    polygon=[(x+radius*math.cos((i+.5)*math.tau/sides),y+radius*math.sin((i+.5)*math.tau/sides))
             for i in range(sides)]
    for i, a in enumerate(polygon):
        b=polygon[(i+1)%sides]
        walls(batch,a,b,0,h,.64)
        walls(batch,a,b,h-.24,.23,.90)
        mx,my=(a[0]+b[0])/2,(a[1]+b[1])/2
        angle=math.atan2(b[1]-a[1],b[0]-a[0])
        batch.box((mx,my,h+.47),(1.12,.84,.83),STONE,.051,angle,tint=RNG.uniform(.68,1))
        batch.box((mx,my,h+.94),(1.23,.96,.16),STONE,.041,angle,tint=.81)
        if i%2==0:
            a = math.atan2(my-y,mx-x)
            sx,sy=mx+.36*math.cos(a),my+.36*math.sin(a)
            batch.box((sx,sy,h*.68),(.18,.085,1.04),WOOD,.015,angle,tint=.25)
    batch.shape([(a,b,h-.72) for a,b in polygon],[tuple(range(sides))],MORTAR,.71)


def market(stage):
    batch=MeshBatch("Mercado_y_atrezzo")
    for x,y,color,w in [(-6.3,-4.7,"Lino granate",3.9),(-6.8,-9.6,"Lino azafrán",3.35),
                        (6.6,-7.3,"Lino índigo",3.9),(5.4,-12.1,"Lino",3.1),
                        (4.9,1.1,"Lino granate",3.2)]:
        market_stall(batch,x,y,color,w)
        stage.wall_collider(x,y-.04,w*.91,.95,0,1.02)
    # Dressed-stone well with cap, coping and windlass.
    x,y=-.9,-4.0
    corners=[(x+1.07*math.cos(i*math.tau/10),y+1.07*math.sin(i*math.tau/10)) for i in range(10)]
    for i,a in enumerate(corners):
        b=corners[(i+1)%10]
        walls(batch,a,b,0,.83,.34)
        walls(batch,a,b,.83,.18,.51)
    batch.organic((x,y,.075),(.81,.81,.032),IRON,.31,12,4,0)
    for dx in (-1.18,1.18):
        batch.beam((x+dx,y,.1),(x+dx,y,2.64),.25,WOOD,.67,4)
    batch.beam((x-1.32,y,2.39),(x+1.34,y,2.39),.28,WOOD,.75)
    batch.beam((x,y,2.38),(x,y,.75),.057,"Mimbre",.67)
    stage.wall_collider(x,y,2.26,2.26,0,1.04)
    for ax,ay in [(-11.8,-7.4),(-12.2,6.1),(8.2,-4.0),(18.1,6.3),(10,-17.0),(-8.1,-15.0)]:
        crate(batch,ax,ay,size=.79)
        barrel(batch,ax+.98,ay+.45,size=.97)
        for j in range(3):
            batch.organic((ax-.36+j*.38,ay+.95,.29),(.34,.45,.32),"Lino",
                          RNG.uniform(.52,.94),9,7)
        stage.wall_collider(ax+.43,ay+.22,1.85,1.27,0,.9)
    for x,y in [(-9.3,-1.3),(8.9,6.8)]:
        cart(batch,x,y)
        stage.wall_collider(x,y,2.34,2.85,0,1.17)
    batch.build(stage.visual)


def cart(batch,x,y):
    width, length=1.69,2.44
    for i in range(8):
        batch.box((x+(i-3.5)*.204,y,1.02),(.194,length,.15),WOOD,.020,tint=RNG.uniform(.55,.86))
    for side in (-1,1):
        xp=x+side*.86
        for z in (1.19,1.39):
            batch.box((xp,y,z),(.11,length,.17),WOOD,.024,tint=.78)
        batch.beam((xp,y-1.19,.99),(x+side*.63,y-2.57,.74),.13,WOOD,.74,4)
        xp=x+side*1.04
        n=14
        for i in range(n):
            t0,t1=i*math.tau/n,(i+1)*math.tau/n
            a=(xp,y+.71*math.cos(t0),.74+.71*math.sin(t0))
            b=(xp,y+.71*math.cos(t1),.74+.71*math.sin(t1))
            batch.beam(a,b,.148,WOOD,.61,5)
            if i%2==0:
                batch.beam((xp,y,.74),a,.091,WOOD,.87,4)
        batch.beam((xp-.17,y,.74),(xp+.18,y,.74),.31,IRON,.67,7)
    for k in range(3):
        barrel(batch,x+(k%2-.5)*.67,y+(k-1)*.52,1.12,.74)


def gardens(stage):
    rng=RNG
    sections={}
    for x,y,size,color in [(-25.8,8,1.15,"Encina"),(-26.5,-5.7,.98,"Olivo"),(-15.8,-21.7,1.11,"Olivo"),
                           (25.7,-13.6,1.33,"Encina"),(25.1,-17.9,.88,"Olivo"),(24.1,-5.0,1.04,"Olivo"),
                           (26.0,9.3,1.12,"Encina"),(11.9,23.1,1.28,"Encina"),(5.2,23.3,.96,"Olivo"),
                           (-11.6,22.3,1.13,"Olivo"),(-13.0,-2.8,.82,"Olivo"),(11.8,-18.3,.94,"Olivo")]:
        i=(int(x>0),int(y>0))
        batch=sections.setdefault(i,MeshBatch(f"Vegetación_{i[0]}_{i[1]}"))
        hero_tree = MeshBatch(f"Follaje_{x}_{y}")
        state = rng.getstate()
        branched_tree(hero_tree,x,y,size,color)
        hero_tree.build(stage.visual)
        end_state = rng.getstate()
        rng.setstate(state)
        lod = MeshBatch(f"FollajeLOD_{x}_{y}")
        branched_tree(lod,x,y,size,color,coarse=True)
        lod.build(stage.visual)
        rng.setstate(end_state)
        stage.wall_collider(x,y,.41*size,.41*size,0,2.45*size)
        for j in range(12):
            xx, yy=x+rng.uniform(-2.6,2.6), y+rng.uniform(-2.6,2.6)
            rr=rng.uniform(.14,.61)
            scrub(batch,xx,yy,rr,"Olivo")
    for k in range(440):
        x,y=rng.uniform(-28.8,28.8),rng.uniform(-28.8,28.8)
        if abs(x)<20 and abs(y)<16 and rng.random()<.77:
            continue
        if any(abs(x-b[1]) < b[3]/2 and abs(y-b[2]) < b[4]/2 for b in BUILDINGS):
            continue
        i=(int(x>0),int(y>0))
        batch=sections[i]
        for j in range(rng.randint(3,8)):
            a=rng.random()*math.tau
            l=rng.uniform(.09,.27)
            h=rng.uniform(.12,.42)
            wx,wy=math.cos(a)*l,math.sin(a)*l
            batch.shape([(x-wy*.21,y+wx*.21,.014),(x+wy*.21,y-wx*.21,.014),
                         (x+wx*.59,y+wy*.59,h*.62),(x+wx,y+wy,h)],[(0,1,2),(2,1,3)],
                        "Hierba seca" if k%4 else "Olivo",rng.uniform(.64,1))
    for batch in sections.values():
        batch.build(stage.visual)


def terrace(stage):
    batch=MeshBatch("Terraza_escalonada")
    for j in range(6):
        y=6.7+j*.55
        h=(j+1)*.17
        batch.box((-8.1,y,h/2),(2.85,.56,h),STONE,.028,tint=.82)
        stage.collider("Step",(-8.1,y,h/2),(2.85,.55,h))
    batch.box((-8.1,11.24,.51),(2.85,3.65,1.02),STONE,.046,tint=.78)
    stage.collider("Step",(-8.1,11.24,.51),(2.85,3.65,1.02))
    for k in range(5):
        batch.box((-9.59,7.4+k*1.02,.37+k*.105),(.30,.96,.73+k*.20),
                  STONE,.029,tint=.76)
        stage.wall_collider(-9.59,7.4+k*1.02,.30,.96,0,.73+k*.20)
    batch.build(stage.visual)


def create_settlement():
    init_materials()
    stage=Stage()
    terrain(stage)
    for index,data in enumerate(BUILDINGS):
        building(stage,data,index)
    fortifications(stage)
    market(stage)
    workshop_props(stage,BUILDINGS)
    gardens(stage)
    terrace(stage)
    return stage
