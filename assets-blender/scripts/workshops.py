"""Small period-inspired architectural and occupational details."""
import math

from architecture import STONE, WOOD, IRON, barrel, basket, crate
from geometry import RNG, MeshBatch


def archway(batch,x,y,base,span,finish=STONE):
    radius=span*.5
    bottom=base+1.12
    for side in (-1,1):
        for i in range(4):
            batch.box((x+side*(radius+.11),y,base+.14+i*.28),(.226,.25,.263),finish,.029,
                      tint=RNG.uniform(.71,.99))
    for j in range(11):
        points=[]
        for yy in (y-.142,y+.147):
            for r,t in ((radius,j*math.pi/11+.012),(radius+.225,j*math.pi/11+.012),
                        (radius+.225,(j+1)*math.pi/11-.012),(radius,(j+1)*math.pi/11-.012)):
                points.append((x+r*math.cos(t),yy,bottom+r*math.sin(t)))
        batch.shape(points,[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],
                    finish,RNG.uniform(.74,1))


def lintelled_window(batch,x,y,z,width,height):
    batch.box((x,y,z),(width,.08,height),WOOD,.02,tint=.31)
    for dx in (-.49,.49):
        batch.box((x+width*dx,y-.067,z),(.096,.16,height+.14),WOOD,.016,tint=.74)
    for dz in (-.48,.48):
        batch.box((x,y-.061,z+height*dz),(width+.08,.16,.091),WOOD,.014,tint=.79)
    for dx in (-.28,0,.28):
        batch.box((x+width*dx,y-.073,z),(.061,.072,height*.93),WOOD,.014,tint=.59)
    for dz in (-.19,.20):
        batch.box((x,y-.105,z+height*dz),(width*.94,.077,.055),WOOD,.011,tint=.68)


def detail_facade(batch,index,x,y,w,d,h):
    front=y-d/2-.334
    left=x-w/2
    if index==2:  # Concejo: exposed structure over pale lime infill, sills and braces.
        za,zb=3.15,h-.27
        for i in range(6):
            a=left+.37+i*(w-.74)/6
            b=left+.37+(i+1)*(w-.74)/6
            tint=RNG.uniform(.76,.97)
            points=[(a+.04,front,za+.07),(b-.032,front,za+.035),(b-.047,front,zb-.06),(a+.04,front,zb-.027)]
            batch.shape(points,[(0,1,2,3)],"Revoco",tint)
            batch.beam((a,front-.056,za-.06),(a-.047,front-.058,zb+.08),.167,WOOD,.83,4)
            batch.beam((a+.07,front-.07,za+.26),(b-.17,front-.063,zb-.14),.12,WOOD,.77,4)
            if i in (0,2,3,5):
                lintelled_window(batch,(a+b)/2,front-.1,4.93,.75,.91)
        for z in (za-.05,zb+.07):
            batch.beam((left+.21,front-.06,z),(left+w-.17,front-.058,z+.026),.216,WOOD,.79,4)
        for i in range(15):
            xp=left+.58+i*.59
            batch.beam((xp,front-.16,h-.15),(xp,front-.62,h+.02),.135,WOOD,.91,4)
    elif index==3:  # Granary: heavy piers carry the loading porch.
        for xp in (x-4.1,x-1.42,x+1.32,x+4.0):
            for row in range(7):
                batch.box((xp,front-.93,.185+.356*row),(.49,.54,.343),"Basamento",.039,
                          RNG.uniform(-.035,.035),RNG.uniform(.69,.98))
            batch.beam((xp,front-.96,2.4),(xp+.61,front-.96,3.05),.161,WOOD,.70,4)
        batch.beam((x-4.6,front-.96,2.99),(x+4.5,front-.96,3.04),.237,WOOD,.74,4)
        for off in (-3.27,-1.03,1.14,3.30):
            lintelled_window(batch,x+off,front-.10,4.12,.72,.68)
    elif index==5:  # Posada: portal dressed in limestone, shop sign and painted shutters.
        archway(batch,x-.5,front-.087,.025,2.15,"Basamento")
        for xp in (x-2.95,x+2.35):
            lintelled_window(batch,xp,front-.11,3.58,1.15,.88)
            for s in (-1,1):
                batch.box((xp+s*.60,front-.20,3.58),(.25,.113,.92),WOOD,.022,s*.32,.75)
        xp=x+1.52
        batch.beam((xp,front,3.21),(xp,front-.88,3.21),.108,WOOD,.93,5)
        for shift in (-.24,.23):
            batch.beam((xp+shift,front-.68,3.22),(xp+shift,front-.68,3.02),.036,IRON,.61,6)
        for j in range(3):
            batch.box((xp,front-.69,2.91-j*.14),(.71,.078,.131),WOOD,.019,tint=.93-j*.105)
        batch.organic((xp,front-.741,2.81),(.125,.014,.103),"Lino azafrán",.78,10,7,0)
    elif index in (0,1,4,6):
        # Localized render wear, visible bases and individual carpentry.
        for j in range(7):
            a=left+.21+j*(w-.42)/7
            span=RNG.uniform(.29,.83)
            high=RNG.uniform(.24,1.05)
            if x-1.55<a<x+.85:
                continue
            batch.shape([(a,front,.12),(a+span,front-.005,.17),(a+span*.85,front,high),
                         (a+span*.36,front+.001,high+.11),(a-.13,front,high*.56)],
                        [(0,1,2,3,4)],"Basamento" if index==1 else "Revoco",RNG.uniform(.62,.83))
        if index in (0,4):
            for xpos in (left+.36,left+w-.36,x+w*.24):
                batch.beam((xpos,front-.04,.82),(xpos+.053,front-.028,h-.1),.16,WOOD,.78,4)
            lintelled_window(batch,x+1.35,front-.088,h*.72,.87,.83)
        elif index==6:
            for xpos in (x-2.85,x+2.15):
                batch.box((xpos,front-.097,1.37),(.98,.117,2.38),WOOD,.022,tint=.63)
                batch.beam((xpos-.46,front-.194,.27),(xpos+.44,front-.196,2.36),.112,WOOD,.9,4)


def handcart_load(batch,x,y,size):
    for i in range(5):
        barrel(batch,x+(i%3)*.51,y+(i//3)*.62,0,size*RNG.uniform(.60,.84))


def workshop_props(stage, buildings):
    for index,data in enumerate(buildings):
        name,x,y,w,d,*_=data
        batch=MeshBatch(f"Oficio_{index:02}")
        fx=x+w*.34
        fy=y-d/2-1.23
        if index==0:  # Curtiduría: húmedas cubas y bastidor de secado.
            for dx in (-.55,.65):
                barrel(batch,fx+dx,fy,0,1.37)
                batch.organic((fx+dx,fy,1.114),(.378,.378,.015),"Hierro",.61,12,4,0)
                stage.wall_collider(fx+dx,fy,1.01,1.01,0,1.15)
            for dx in (-1.88,-1.05):
                batch.beam((fx+dx,fy,0),(fx+dx,fy,2.21),.103,WOOD,.85,5)
            batch.beam((fx-1.97,fy,1.94),(fx-.97,fy,1.94),.09,WOOD,.79,4)
            batch.shape([(fx-1.89,fy-.03,1.91),(fx-1.06,fy-.06,1.92),(fx-.98,fy,.95),
                         (fx-1.54,fy-.05,1.04),(fx-1.97,fy+.01,.88)],[(0,1,2,3,4)],"Lino azafrán",.69)
        elif index==1:  # Herrería: yunque en tocón, pinzas y leña.
            batch.beam((fx,fy,0),(fx,fy,.58),.57,WOOD,.86,9,.53)
            batch.box((fx,fy,.64),(.49,.30,.15),IRON,.025,tint=.7)
            batch.box((fx,fy,.82),(.61,.24,.14),IRON,.037,tint=.84)
            batch.beam((fx+.23,fy,.83),(fx+.63,fy,.816),.182,IRON,.85,6,.035)
            stage.wall_collider(fx,fy,.96,.53,0,.92)
            for i in range(7):
                rx=fx+.93+(i%3)*.24
                batch.beam((rx,fy-.31,(i//3+.42)*.24),(rx,fy+.57,(i//3+.49)*.24),.186,WOOD,.86,8)
            for j in range(2):
                batch.beam((fx-.26,fy+.05,.91),(fx+.22,fy+.12+j*.077,.91),.046,IRON,.72,5)
        elif index==2:
            crate(batch,fx-.63,fy,size=.61)
            basket(batch,fx+.20,fy-.41,scale=1.19)
            batch.beam((fx+.93,fy+.57,0),(fx+.86,fy+.57,1.91),.08,WOOD,.65,6)
        elif index==3:
            handcart_load(batch,fx-1.68,fy-.22,.94)
            for k in range(6):
                batch.organic((fx-.39+(k%3)*.47,fy-.31*(k//3),.20+.21*(k//3)),
                              (.32,.48,.225),"Lino",.73+k*.039,9,7)
        elif index==4:
            for dx in (-.45,.31):
                basket(batch,fx+dx,fy,scale=.99)
                batch.organic((fx+dx,fy,.35),(.20,.20,.27),"Cerámica",.85,13,9)
        elif index==5:
            barrel(batch,fx,fy,size=1.02)
            barrel(batch,fx-.81,fy+.26,size=.74)
            basket(batch,fx-.37,fy-.62,scale=1.05)
        else:
            for k in range(3):
                batch.box((fx,fy-(k-1)*.43,.27),(1.2,.39,.45),"Hierba seca",.055,tint=RNG.uniform(.67,.92))
            for ks in (-1,1):
                batch.beam((fx+ks*.69,fy-.9,0),(fx+ks*.69,fy-.9,1.24),.157,WOOD,.75,5)
            batch.beam((fx-.70,fy-.9,.79),(fx+.70,fy-.9,.84),.127,WOOD,.78,4)
        batch.build(stage.visual)
