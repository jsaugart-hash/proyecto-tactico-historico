"""Street furniture, rock outcrops and procedural Mediterranean plants."""
from math import cos, sin, tau, pi
from random import Random
from mesh import Mesh
from village import height, HOUSES, WALLS, dist_line


def bottle(mesh, x,y,z, radius, h, surface="tile"):
    mesh.profile([(x,y,z+h*t,radius*k,radius*k) for t,k in
                  ((0,.65),(.16,.88),(.53,1),(.73,.73),(.77,.40),(1,.42))],surface,.92,9)


def barrel(mesh,x,y,z,scale):
    for i in range(12):
        def stave(h,r):
            angle=i*tau/12
            return [(x+scale*r*cos(t),y+scale*r*sin(t),z+scale*h) for t in (angle,angle+.49)]
        rings=[stave(h,r) for h,r in ((0,.29),(.34,.36),(.68,.30))]
        for a,b in zip(rings,rings[1:]):
            mesh.face((a[0],a[1],b[1],b[0]),"wood",.63+.065*(i%5))
    for h in (.09,.51):
        mesh.profile([(x,y,z+h*scale,.343*scale,.343*scale),
                      (x,y,z+(h+.042)*scale,.348*scale,.348*scale)],"iron",.65,12)
    mesh.profile([(x,y,z+.665*scale,.30*scale,.30*scale),
                  (x,y,z+.68*scale,.30*scale,.30*scale)],"wood",.73,12)


def furniture():
    batches=[]
    well = Mesh()
    x,y=1.6,2.1
    z=height(x,y)-.05
    for row in range(3):
        for i in range(14):
            a=(i+.5*(row%2))*tau/14
            b=a+tau/14-.032
            outline=[(x+r*cos(t),y+r*sin(t),z+row*.27)
                     for r,t in ((.75,a),(1.03,a),(1.03,b),(.75,b))]
            well.prism(outline,[(u,v,w+.25) for u,v,w in outline],"limestone",.70+.04*(i%7))
    well.profile(((x,y,z+.1,.72,.72),(x,y,z+.13,.72,.72)),"water",.45,14)
    for dx in (-.97,.97):
        well.box(x+dx,y,z,.16,.17,2.30,"wood",.69,cut=.025)
        well.tube((x+dx,y,z+1.50),(x,y,z+2.25),.06,.06,"wood",.70)
    well.tube((x-1.10,y,z+2.15),(x+1.10,y,z+2.15),.087,.087,"wood",.77)
    well.tube((x,y,z+2.15),(x,y,z+1.22),.021,.021,"sand",.83,5)
    bottle(well,x,y,z+1.0,.13,.23,"wood")
    batches.append(("Pozo_de_la_plaza",well))
    for k,(x,y) in enumerate(((9.2,3.8),(10.7,7.3),(13.5,1.0))):
        stand=Mesh()
        z=height(x,y)
        for dx in (-.87,.87):
            for dy in (-.47,.47):
                stand.box(x+dx,y+dy,z-.08,.10,.10,2.10,"wood",.7,cut=.02)
        stand.box(x,y,z+.86,2.14,1.17,.10,"wood",.83,cut=.035)
        for i in range(7):
            a=x-1.2+i*.34
            stand.face(((a,y-.74,z+1.95),(a+.34,y-.74,z+1.95),
                        (a+.34,y+.70,z+2.28),(a,y+.70,z+2.28)),"cloth" if (i+k)%3 else "lime",.80+.03*i)
        for i in range(4):
            bottle(stand,x-.78+i*.43,y+.06,z+.96,.13+.02*i,.28+(i%2)*.13)
        barrel(stand,x+1.26,y+.26,z,.79)
        stand.profile([(x-.7,y-.9,z+t,.34*r,.28*r) for t,r in ((0,.63),(.07,.79),(.34,1),(.41,.96))],
                      "sand",.77,12)
        for i in range(8):
            a=i*tau/8
            bottle(stand,x-.7+.18*cos(a),y-.9+.18*sin(a),z+.34,.062,.105,"leaf")
        batches.append((f"Puesto_{k}",stand))
    for k,(x,y) in enumerate(((-7.3,-7.2),(8.2,11),(13.7,-10.7))):
        cart=Mesh()
        z=height(x,y)
        cart.box(x,y,z+.51,1.10,1.95,.16,"wood",.67,cut=.026)
        for dx in (-.50,.50):
            for i in range(3):
                cart.box(x+dx,y,z+.61+i*.12,.07,1.91,.094,"wood",.76-.04*i,cut=.014)
            cart.tube((x+dx,y-.70,z+.57),(x+dx*.92,y-2.28,z+.40),.046,.036,"wood",.78)
        for dx in (-.69,.69):
            axle=(x+dx,y+.12,z+.47)
            cart.tube((x+dx-.09,y+.12,z+.47),(x+dx+.10,y+.12,z+.47),.13,.14,"iron",.68)
            for i in range(12):
                a=i*tau/12;b=(i+1)*tau/12
                u=(x+dx,y+.12+.43*cos(a),z+.47+.43*sin(a))
                v=(x+dx,y+.12+.43*cos(b),z+.47+.43*sin(b))
                cart.tube(u,v,.055,.055,"wood",.69,5)
                if i%2==0:
                    cart.tube(axle,u,.028,.024,"wood",.82,5)
        for dy in (-.41,.2,.65):
            cart.profile([(x+.14,y+dy,z+t,r,r*.79) for t,r in ((.66,.25),(.76,.27),(.94,.24),(1.02,.08))],
                         "sand",.79,9)
        batches.append((f"Carro_{k}",cart))
    for k,(x,y) in enumerate(((-12,-7),(-10,6),(6,12),(16,-2),(-5,9),(-4,-15),(16,-10))):
        batch=Mesh()
        z=height(x,y)
        for i in range(3):
            barrel(batch,x+.62*i,y+.18*(i%2),z,.67+.10*i)
        for i in range(3):
            batch.profile([(x+.36*i,y-.65,z+t,r,r*.70) for t,r in ((0,.16),(.12,.22),(.27,.20),(.35,.07))],"sand",.78,8)
        batch.tube((x-.51,y-.16,z),(x-.44,y+.25,z+1.1),.027,.023,"wood",.76,6)
        batch.box(x-.51,y-.18,z,.12,.27,.12,"iron",.63,cut=.023)
        batches.append((f"Enseres_{k}",batch))
    stones=Mesh()
    rng=Random(4012)
    for i in range(990):
        x,y=rng.uniform(-12,10),rng.uniform(-20,17)
        if not (abs(x-1)<1.50+.32*sin(y*.75) or (x*x+(y-2)**2)<25 or abs(y+5)<1.4):
            continue
        if any(abs(x-hx)<w*.5+.35 and abs(y-hy)<d*.5+.35 for _,hx,hy,w,d,*_ in HOUSES):
            continue
        stones.box(x,y,height(x,y)-.018,rng.uniform(.19,.39),rng.uniform(.14,.37),
                   rng.uniform(.033,.081),"slate",rng.uniform(.72,.99),rng.uniform(0,tau),.035)
    for row in range(-9,10):
        for col in range(-8,9):
            x=1.6+col*.39+.16*(row%2)+rng.uniform(-.05,.05)
            y=2.1+row*.36+rng.uniform(-.06,.06)
            radius=((x-1.6)**2+(y-2.1)**2)**.5
            if radius<1.10 or radius>3.5+rng.uniform(-.35,.4) or rng.random()<(radius/3.5)*.24:
                continue
            stones.box(x,y,height(x,y)-.035,rng.uniform(.29,.37),rng.uniform(.24,.35),
                       rng.uniform(.040,.069),"limestone" if rng.random()>.48 else "slate",
                       rng.uniform(.68,.92),rng.uniform(-.37,.37),.055)
    batches.append(("Empedrado_discontinuo",stones))
    for i,(x,y,size) in enumerate(((-8,-1,4.2),(6,-4,4.3),(-7,8,2.8),(12,10,3.8),(-21,-6,3.1))):
        batch=Mesh()
        z=height(x,y)
        for j in range(round(size/.55)):
            for row in range(2):
                batch.box(x+j*.57+(row%2)*.11,y,z-.11+row*.31,.55,.44,.30,
                          "limestone",rng.uniform(.70,.97),cut=.055)
        batches.append((f"Cerca_{i}",batch))
    stairs=Mesh()
    for i in range(6):
        x,y=-19.8+i*.53,18.3+i*.10
        stairs.box(x,y,height(x,y)-.08, .68,1.58,.18+.025*i,"slate",.88,cut=.09)
        stairs.box(x,y-.81,height(x,y)-.11,.58,.32,.49,"limestone",.76,cut=.06)
    batches.append(("Escalinata_del_adarve",stairs))
    return batches


def foliage(kind, detailed):
    rng=Random({"Olivo":29,"Cipres":191,"Retama":653,"Hierba":718,"Roca":342}[kind])
    m=Mesh()
    if kind=="Roca":
        m.profile([(0,0,t,r,r*.78) for t,r in ((-.10,.76),(.16,1),(.54,.77),(.67,.42))],"slate",.83,7 if detailed else 5)
        return m
    if kind=="Hierba":
        for i in range(21 if detailed else 6):
            a=i*2.39
            r=rng.uniform(.08,.33)
            x,y=r*cos(a),r*sin(a)
            h=rng.uniform(.17,.57)
            m.face(((x-.026,y,0),(x+.026,y,0),(x*1.22,y*1.22,h*.57),(x*1.65,y*1.65,h)),
                   "olive" if i%3 else "sand",rng.uniform(.64,1))
        return m
    trunk = {"Olivo":1.93,"Cipres":4.65,"Retama":.58}[kind]
    extent = {"Olivo":1.82,"Cipres":.77,"Retama":.76}[kind]
    if kind=="Olivo":
        trunk_points=[(0,0,-.08),(-.13,.03,.62),(.13,.13,1.21),(.03,.13,trunk)]
        for i,(a,b) in enumerate(zip(trunk_points,trunk_points[1:])):
            m.tube(a,b,.26-.055*i,.21-.055*i,"wood",.68+i*.061,8)
        for i in range(5):
            a=i*tau/5
            m.tube((0,0,.24),(.64*cos(a),.64*sin(a),-.02),.085,.019,"wood",.70,6)
    else:
        m.tube((0,0,-.06),(.02,.02,trunk),.10 if kind=="Cipres" else .042,.018,"wood",.75,7)
    count= 22 if kind=="Olivo" else 23 if kind=="Cipres" else 13
    for i in range(count):
        a=i*2.399
        t=i/(count-1)
        if kind=="Cipres":
            r=extent*(1-t)**.60*(.71+.30*rng.random())
            x,y,h=r*cos(a),r*sin(a),.69+t*4.85
            w=(.44-.23*t)*rng.uniform(.80,1.20)
        elif kind=="Olivo":
            r=extent*(.38+.62*t)*rng.uniform(.75,1.14)
            x,y,h=r*cos(a),r*sin(a),trunk+rng.uniform(-.22,1.12)-.26*t
            w=rng.uniform(.39,.72)
            if i%3==0:
                m.tube((.04,.08,1.05),(.60*x,.61*y,h*.81),.092,.047,"wood",.76,6)
                m.tube((.60*x,.61*y,h*.81),(x,y,h),.048,.014,"wood",.83,6)
        else:
            r=rng.uniform(.10,.74); x,y,h=r*cos(a),r*sin(a),rng.uniform(.25,.91)
            w=rng.uniform(.28,.43)
            if i%3==0:
                m.tube((0,0,.01),(x,y,h),.036,.01,"wood",.75,5)
        surface="cypress" if kind=="Cipres" else ("olive" if i%3 else "leaf")
        sides=8 if detailed else 6
        twist=rng.random()*tau
        corners=[rng.uniform(.73,1.18) for _ in range(sides)]
        rings=[]
        for k,radius in ((-.55,.37),(-.19,.82),(.16,1),(.54,.61),(.72,.23)):
            ring=[]
            for j in range(sides):
                angle=twist+j*tau/sides+k*.22
                size=w*radius*corners[j]
                ring.append((x+size*cos(angle)+k*w*.17,
                             y+size*.81*sin(angle),h+w*(k+.11*sin(j*2.39+twist))))
            rings.append(ring)
        tint=rng.uniform(.64,.99)
        for lower,upper in zip(rings,rings[1:]):
            m.prism(lower,upper,surface,tint,caps=False)
        m.face(tuple(reversed(rings[0])),surface,tint*.83)
        m.face(tuple(rings[-1]),surface,tint)
        if detailed:
            for j in range(18):
                b=j*2.399+a
                r=w*rng.uniform(.49,1.22)
                xx,yy,zz=x+r*cos(b),y+r*sin(b),h+w*rng.uniform(-.29,.71)
                length=rng.uniform(.09,.27)
                m.face(((xx,yy,zz),(xx-length*sin(b)*.43,yy+length*cos(b)*.43,zz+.052),
                        (xx+length*cos(b),yy+length*sin(b),zz+.021),
                        (xx+length*sin(b)*.36,yy-length*cos(b)*.36,zz-.025)),
                       surface,rng.uniform(.74,1))
    return m


def placement():
    rng=Random(633)
    items=[]
    for kind,coords in {
        "Olivo": [(-26,-13),(-24,-24),(-16,-26),(22,-25),(26,-18),(27,13),(-11,21),(-20,7),
                  (8,14),(7,-8),(-12,-2),(-20,17),(24,24),(-26,22),(18,24),(12,-23)],
        "Cipres": [(-21,18),(-17,21),(-7,24),(18,22),(20,21),(11,19),(23,-19),(-25,13),(-22,-9)],
    }.items():
        for x,y in coords:
            items.append((kind,x,y,height(x,y)-.06,rng.uniform(.72,1.27),rng.random()*tau))
    for i in range(640):
        x,y=rng.uniform(-29.5,29.5),rng.uniform(-29.5,29.5)
        if any(abs(x-hx)<w*.5+.52 and abs(y-hy)<d*.5+.54 for _,hx,hy,w,d,*_ in HOUSES):
            continue
        if any(dist_line(x,y,a,b)<.85 for a,b in WALLS) or (abs(x)<2.3 and y<12) or x*x+(y-2)**2<43:
            continue
        kind=rng.choices(("Hierba","Retama","Roca"),(.72,.17,.11))[0]
        if abs(x)<20 and abs(y)<18 and kind=="Roca":
            continue
        items.append((kind,x,y,height(x,y)-.045,rng.uniform(.38,1.19),rng.random()*tau))
    return items
