"""Original settlement layout and construction, in metres in Blender Z-up."""
from math import atan2, cos, hypot, pi, sin, sqrt
from random import Random
from mesh import Mesh

SPAWN = (1.5, -12.0)
HOUSES = (
    ("Horno", -17, -10, 7.3, 5.3, 2.95, "adobe", "tile", -.08),
    ("Casa_del_patio", -16, 1, 8.5, 6, 3.65, "limestone", "tile", .10),
    ("Vivienda_alta", -15, 13, 7.4, 6.5, 4.6, "lime", "slate", -.12),
    ("Taller", -5, 17, 7.0, 5.0, 3.1, "adobe", "tile", .20),
    ("Casa_del_concejo", 5, 18, 8.6, 6.7, 4.5, "limestone", "tile", -.03),
    ("Almacen", 16, 14, 7.4, 5.45, 3.45, "limestone", "slate", -.10),
    ("Mercado", 15, 5, 7.0, 5.0, 3.1, "lime", "tile", .16),
    ("Establo", 18, -8, 8.2, 5.8, 3.05, "wood", "slate", -.18),
    ("Casa_del_arriero", 8.8, -15.0, 5.7, 4.3, 3.1, "adobe", "tile", .15),
    ("Casa_del_puente", -9, -15.0, 5.4, 4.5, 3.25, "limestone", "slate", -.14),
)
WALLS = (
    ((-3.1, -22.1), (-18, -22.5)), ((-18, -22.5), (-23, -18.3)),
    ((-23, -18.3), (-24, 10)), ((-24, 10), (-20.6, 22.8)),
    ((-20.6, 22.8), (-7.1, 26)), ((-7.1, 26), (10.4, 25.4)),
    ((10.4, 25.4), (22.5, 20.2)), ((22.5, 20.2), (25, 10)),
    ((25, 10), (25, -13)), ((25, -13), (19.9, -21.7)),
    ((19.9, -21.7), (3.3, -22.1)),
)
PATHS = (
    ((0,-30),(0,-22)), ((0,-22),(-1,-9)), ((-1,-9),(1,3)),
    ((1,3),(3,12)), ((3,12),(1,17)), ((-18,-4),(-1,-5)),
    ((-13,11),(0,4)), ((1,3),(15,0)), ((1,-9),(15,-12)),
)
TOWERS = ((-3.75,-22.1,2.4,5.3), (3.95,-22.1,2.4,5.3), (-19,21.5,4.0,8.0), (23,11,2.8,4.8))


def height(x,y):
    # A south-facing saddle and a raised north-west ridge.
    return .023*y - .011*x + .37*sin((x+y)*.12) + .24*cos(y*.30-x*.13) + 1.28*max(0, 1-hypot(x+22,y-20)/16)**2


def dist_line(x, y, start, end):
    a,b = start
    u,v = end[0]-a,end[1]-b
    t = max(0, min(1, ((x-a)*u+(y-b)*v)/(u*u+v*v)))
    return hypot(x-a-u*t,y-b-v*t)


def terrain():
    meshes = []
    collision = Mesh()
    for tile_y in range(-30, 30, 10):
        for tile_x in range(-30, 30, 10):
            mesh = Mesh()
            for y in range(tile_y, tile_y+10):
                for x in range(tile_x, tile_x+10):
                    points = [(a,b,height(a,b)) for a,b in ((x,y),(x+1,y),(x+1,y+1),(x,y+1))]
                    for tri in ((0,1,2),(0,2,3)):
                        vertices = tuple(points[index] for index in tri)
                        a,b = (sum(point[i] for point in vertices)/3 for i in (0,1))
                        d = min(dist_line(a,b,*path) for path in PATHS)
                        plaza = hypot((a-.6)*.8,b-1.6)
                        road = d < 1.58+.32*sin(a*2+b) or plaza < 5.4+.22*cos(b*2)
                        base = .88 + .07*sin(a*.55+b*.48) + .04*cos(a*1.52-b*.93)
                        contact = max((max(0, 1 - max(abs(a-hx)-w/2, abs(b-hy)-dep/2)/2.0)
                                       for _,hx,hy,w,dep,*_ in HOUSES), default=0)
                        surface = "sand" if road else ("olive" if not contact and sin(a*.55-b*.46)>.55 else "soil")
                        mesh.face(vertices,surface,base*(1-.18*min(1,contact)))
                        collision.face(vertices,"soil")
            meshes.append((f"Suelo_{tile_x+30}_{tile_y+30}",mesh))
    rim = Mesh()
    for i in range(-30,30):
        for a,b in [((i,-30),(i+1,-30)),((i+1,30),(i,30)),((-30,i+1),(-30,i)),((30,i),(30,i+1))]:
            rim.face(((*a,height(*a)),(*a,-3.3),(*b,-3.3),(*b,height(*b))),
                     "slate",.56+.12*sin(i*1.26))
    meshes.append(("Corte de roca",rim))
    return meshes, collision


def masonry(mesh, start, end, thickness, bottom, height_, seed, course=.43, stone="limestone"):
    rng = Random(seed)
    dx,dy = end[0]-start[0],end[1]-start[1]
    length = hypot(dx,dy)
    angle = atan2(dy,dx)
    cx,cy = (start[0]+end[0])*.5,(start[1]+end[1])*.5
    mesh.box(cx,cy,bottom,length,thickness,height_,stone,.59,angle,.035)
    rows = max(1, round(height_/course))
    row_height = height_/rows
    for row in range(rows):
        offset = 0
        while offset < length-.04:
            width = min(length-offset, rng.uniform(.40,1.10))
            location = offset+width/2
            x,y = start[0]+dx/length*location,start[1]+dy/length*location
            z = bottom+row*row_height+rng.uniform(.012,.036)
            for sign in (-1,1):
                reach = sign*(thickness*.5-.007)
                breadth = max(.025,width-.036)
                rise = row_height-rng.uniform(.035,.058)
                relief = rng.uniform(.048,.101)
                shade = rng.uniform(.67,1)
                def point(u, v, r):
                    distance = reach+sign*r
                    return (x+cos(angle)*u-sin(angle)*distance,
                            y+sin(angle)*u+cos(angle)*distance,z+v)
                border = [(-breadth/2,0),(breadth/2,0),(breadth/2,rise),(-breadth/2,rise)]
                face = [(-breadth*.47,rise*.10),(breadth*.47,rise*.06),
                        (breadth*.43,rise*.9),(-breadth*.45,rise*.97)]
                base = [point(u,v,0) for u,v in border]
                top = [point(u,v,relief) for u,v in face]
                for i in range(4):
                    j=(i+1)%4
                    quad=(base[i],base[j],top[j],top[i])
                    mesh.face(quad if sign<0 else tuple(reversed(quad)),stone,shade*(.80+.03*i))
                mesh.face(top if sign<0 else tuple(reversed(top)),stone,shade)
            offset += width


def transform(mesh, x,y,z,angle):
    mesh.vertices = [(x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),z+w)
                     for u,v,w in mesh.vertices]


def building(spec, seed):
    name,x,y,w,d,h,stone,tiles,angle = spec
    rng = Random(seed)
    wall, roof, trim, collision = Mesh(), Mesh(), Mesh(), Mesh()
    base = height(x,y)-.25
    a,b = w/2,d/2
    door = w*(-.16 if seed%2 else .12)
    door_width = 1.75 if name=="Establo" else 1.03
    wall.box(0,0,-.35,w+.20,d+.18,.70,"slate",.74,cut=.15)
    wall.box(0,0,.2,w,d,h-.2,stone,.83,cut=.12)
    for i,(start,end) in enumerate((((-a,-b),(a,-b)),((a,-b),(a,b)),((a,b),(-a,b)),((-a,b),(-a,-b)))):
        if stone == "limestone":
            masonry(wall,start,end,.16,.29,h-.31,seed*10+i,stone=stone)
        else:
            masonry(wall,start,end,.18,.25,.68,seed*10+i,stone="limestone")
    if stone in ("wood","lime") or seed%3==0:
        for xx in (-a+.13,a-.13,0):
            if abs(xx-door)>.65:
                trim.box(xx,-b-.14,.75,.19,.19,h-.65,"wood",.68,cut=.025)
        trim.box(0,-b-.14,h-.36,w,.20,.17,"wood",.65,cut=.028)
        if stone=="wood":
            for j in range(round(w/.23)):
                xx = -a+.13+j*.23
                if abs(xx-door)>door_width*.5+.13:
                    trim.box(xx,-b-.105,.87,.19,.11,h-.96,"wood",rng.uniform(.62,.95),cut=.018)
    # Dark recesses, plank shutters, lintels and wedge voussoirs are separated in the library.
    trim.box(door,-b-.205,.22,door_width,.14,1.82,"wood",.31,cut=.047)
    for j in range(6):
        trim.box(door+door_width*((j+.5)/6-.5),-b-.285,.27,door_width/6-.015,.065,1.65,
                 "wood",rng.uniform(.53,.73),cut=.014)
    for z in (.64,1.59):
        trim.box(door,-b-.334,z,door_width*.92,.038,.074,"iron",.55)
    trim.box(door+door_width*.34,-b-.365,1.06,.08,.08,.085,"iron",.86,cut=.019)
    for side in (-1,1):
        for course in range(5):
            trim.box(door+side*(door_width/2+.11),-b-.32,.22+course*.34,.24,.31,.32,
                     "limestone",rng.uniform(.71,.95),cut=.042)
    for i in range(9):
        theta = i*pi/9
        following = (i+1)*pi/9-.035
        r = door_width*.52
        outer = r+.24
        coords = [(door+rr*cos(t),1.88+rr*sin(t)) for rr,t in
                  ((r,theta),(outer,theta),(outer,following),(r,following))]
        trim.prism([(u,-b-.40,z) for u,z in coords],[(u,-b-.19,z) for u,z in coords],
                   "limestone",rng.uniform(.76,1))
    for j, xx in enumerate((-a*.61,a*.63)):
        z = 2.69 if h>3.7 else 1.66
        if abs(xx-door)<.63 and z<2:
            continue
        trim.box(xx,-b-.225,z,.68,.10,.65,"wood",.31,cut=.04)
        trim.box(xx-.11,-b-.28,z+.04,.39,.075,.56,"wood",.68,cut=.02)
        trim.box(xx,-b-.33,z-.11,.91,.33,.15,"slate",.82,cut=.035)
        trim.box(xx,-b-.28,z+.66,.83,.21,.15,"limestone",.84,cut=.035)
    trim.box(a+.14,b*.10,h*.56,.13,.48,.68,"wood",.32,cut=.036)
    trim.box(a+.19,b*.10,h*.56-.12,.31,.66,.15,"limestone",.88,cut=.035)
    rise = (.25+seed%4*.045)*d
    skew = (seed%3-1)*.27
    for xx in (-a,a):
        pts = [(xx,-b,h-.01),(xx,b,h-.01),(xx,skew,h+rise)]
        wall.face(tuple(pts if xx>0 else reversed(pts)),stone,.87)
    for side in (-1,1):
        over = b+.36
        edge = side*over
        z_eave = h-.12
        lower = [(-a-.32,edge,z_eave), (a+.33,edge,z_eave),(a+.36,skew,h+rise),(-a-.34,skew,h+rise)]
        roof.face(tuple(lower if side<0 else reversed(lower)),tiles,.75)
        rows = max(6,round(over/.37))
        columns = max(8,round((w+.60)/.39))
        for row in range(rows):
            ratio = row/rows
            q = (row+1.24)/rows
            z1,z2 = z_eave+(h+rise-z_eave)*ratio,z_eave+(h+rise-z_eave)*q
            y1,y2 = edge+(skew-edge)*ratio,edge+(skew-edge)*q
            for col in range(columns):
                span = (w+.61)/columns
                xx = -a-.305 + (col+.5)*span
                ww = span*rng.uniform(.92,.99)
                lift = rng.uniform(.012,.064)
                if tiles=="tile":
                    def section(yy, zz):
                        return [(xx+ww*u,yy,zz+lift+curve) for u,curve in ((-.5,0),(-.24,.058),(.22,.075),(.5,0))]
                    lead,trail = section(y1,z1),section(y2,z2)
                    for k in range(3):
                        face = (lead[k],lead[k+1],trail[k+1],trail[k])
                        roof.face(face if side<0 else tuple(reversed(face)),tiles,rng.uniform(.70,.99))
                    roof.face(tuple(reversed(lead)) if side<0 else tuple(lead),tiles,.65)
                else:
                    face = ((xx-ww/2,y1,z1+lift),(xx+ww/2,y1,z1+lift),
                            (xx+ww/2,y2,z2+lift),(xx-ww/2,y2,z2+lift))
                    roof.face(face if side<0 else tuple(reversed(face)),tiles,rng.uniform(.64,.98))
        trim.box(0,edge,h-.19,w+.71,.17,.22,"wood",.68,cut=.035)
    roof.tube((-a-.36,skew,h+rise+.045),(a+.36,skew,h+rise+.045),.121,.115,tiles,.93,6)
    if seed%3!=1:
        masonry(wall,(a*.39-.27,.34),(a*.39+.27,.34),.49,h+rise*.62,1.30,seed+200,.24)
        roof.box(a*.39,.34,h+rise*.62+1.24,.73,.68,.14,"slate",.76,cut=.06)
    for index in range(3):
        trim.box(door,-b-.45-index*.23,.13-index*.105,door_width+.32+index*.17,.42,.13,
                 "slate",.83-.05*index,cut=.078)
    if name in ("Casa_del_patio","Vivienda_alta","Casa_del_concejo"):
        xx=a*.42
        trim.box(xx,-b-.69,2.40,w*.42,1.18,.19,"wood",.77,cut=.03)
        for ii in range(7):
            u=xx+w*.39*(ii/6-.5)
            trim.box(u,-b-1.24,2.57,.098,.103,.75,"wood",.70,cut=.014)
        trim.box(xx,-b-1.26,3.28,w*.43,.14,.12,"wood",.83,cut=.021)
        for u in (xx-w*.155,xx+w*.155):
            trim.tube((u,-b-.09,1.90),(u,-b-1.10,2.42),.095,.079,"wood",.66,6)
    if name in ("Horno","Establo"):
        lower=[(-a,-b-1.42,2.09),(a,-b-1.42,2.06),(a,-b,2.58),(-a,-b,2.57)]
        roof.prism(lower,[(u,v,z+.14) for u,v,z in lower],tiles,.82)
        for u in (-a+.20,a-.20):
            trim.box(u,-b-1.25,.04,.16,.17,2.05,"wood",.68,cut=.023)
            trim.tube((u,-b-1.29,1.49),(u,-b-.59,2.15),.067,.066,"wood",.78,6)
    collision.box(0,0,-.35,w,d,h+.34,stone,cut=.08)
    for mesh in (wall,roof,trim,collision):
        transform(mesh,x,y,base,angle)
    return wall,roof,trim,collision


def fortification():
    items = []
    colliders = []
    for index,(start,end) in enumerate(WALLS):
        wall,collider = Mesh(),Mesh()
        x,y = (start[0]+end[0])/2,(start[1]+end[1])/2
        z = min(height(*start),height(*end),height(x,y))-.30
        dx,dy = end[0]-start[0],end[1]-start[1]
        q = atan2(dy,dx)
        count = round(hypot(dx,dy)/1.15)
        masonry(wall,start,end,1.05,z,2.9,index+40)
        wall.box(x,y,z+2.85,hypot(dx,dy),1.19,.17,"slate",.81,q,.035)
        for k in range(count):
            if k%2==0:
                t=(k+.55)/count
                bx,by=start[0]+dx*t,start[1]+dy*t
                wall.box(bx,by,z+2.95,.89,1.05,.60,"limestone",.82,q,.055)
                wall.box(bx,by,z+3.51,.96,1.12,.15,"slate",.89,q,.041)
        collider.box(x,y,z,hypot(dx,dy)+.10,1.16,3.55,"limestone",angle=q)
        items.append((f"Muralla_{index:02}",wall))
        colliders.append((f"Muralla_{index:02}",collider))
    for index,(x,y,width,h) in enumerate(TOWERS):
        tower,collider=Mesh(),Mesh()
        z=height(x,y)-.43
        a=width/2
        for side,(u,v) in enumerate((((-a,-a),(a,-a)),((a,-a),(a,a)),((a,a),(-a,a)),((-a,a),(-a,-a)))):
            masonry(tower,(x+u[0],y+u[1]),(x+v[0],y+v[1]),.34,z,h,index*4+side+90,.35)
        tower.box(x,y,z,width,width,h,"limestone",.63,cut=.12)
        tower.box(x,y,z+h-.40,width+.38,width+.38,.36,"slate",.8,cut=.13)
        for side in (-1,1):
            for i in range(4):
                t=(i/3-.5)*width
                tower.box(x+t,y+side*a,z+h,.49,.5,.75,"limestone",.87,cut=.05)
                if i not in (0,3):
                    tower.box(x+side*a,y+t,z+h,.5,.49,.75,"limestone",.87,cut=.05)
            tower.box(x,y+side*(a+.19),z+h*.58,.172,.12,.75,"wood",.24,cut=.027)
        collider.box(x,y,z,width+.31,width+.31,h,"limestone")
        items.append((f"Torre_{index}",tower))
        colliders.append((f"Torre_{index}",collider))
    gate = Mesh()
    y = -22.1
    base = height(0,y)
    # Segmental arch over the traversable opening.
    for i in range(17):
        theta=i*pi/17; end=(i+1)*pi/17-.013
        inner,outer = 2.76,3.25
        ring = [(r*cos(t)+.10,base+1.12+.68*r*sin(t))
                for r,t in ((inner,theta),(outer,theta),(outer,end),(inner,end))]
        gate.prism([(x,y-1.15,z) for x,z in ring],[(x,y+1.1,z) for x,z in ring],
                   "limestone",.77+.13*sin(i*3.1)**2)
    masonry(gate,(-3.1,y),(3.3,y),1.88,base+3.40,1.35,98,.32)
    for x in (-2.4,-1.2,0,1.2,2.4):
        gate.box(x,y,base+4.72,.71,2.02,.58,"limestone",.93,cut=.06)
    for side in (-1,1):
        gate.box(side*2.35,y+.65,base+.04,1.01,.22,2.62,"wood",.66,angle=side*.82,cut=.04)
    items.append(("Puerta_almenada",gate))
    return items,colliders
