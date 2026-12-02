"""Reusable masonry, roofs, timber frames and courtyard props."""
import math

from geometry import MeshBatch, RNG

STONE, MORTAR, ADOBE, WOOD, TILE = "Caliza", "Mortero", "Adobe", "Roble envejecido", "Teja"
IRON, CLOTH, OLIVE, EARTH = "Hierro", "Lino", "Olivo", "Tierra"


def walls(batch, start, end, lower, height, thickness=.55, finish=STONE):
    """Build core and staggered facing blocks in an arbitrary horizontal orientation."""
    x0, y0 = start
    dx, dy = end[0]-x0, end[1]-y0
    length = math.hypot(dx, dy)
    angle = math.atan2(dy, dx)
    def pos(t, offset, z):
        return (x0 + (dx*t-dy*offset)/length, y0 + (dy*t+dx*offset)/length, z)
    batch.box(pos(length/2, 0, lower+height/2), (length, thickness, height),
              MORTAR if finish == STONE else finish, .018, angle, .94)
    rows = max(1, round(height / (.40 if finish == STONE else .64)))
    row_height = height / rows
    for row in range(rows):
        t = 0
        while t < length - .04:
            span = min(length-t, RNG.uniform(.43, .96) if finish == STONE else RNG.uniform(.72, 1.38))
            if length-t-span < .24:
                span = length-t
            # Adobe gets worn patches of exposed aggregate and larger plaster variation.
            if finish == STONE or RNG.random() < .44:
                side_thickness = thickness + RNG.uniform(.015, .07)
                batch.box(pos(t+span/2, 0, lower+(row+.5)*row_height),
                          (span-.026, side_thickness, row_height-.028),
                          "Basamento" if finish == STONE and (lower+row*row_height < .68 or RNG.random() < .065) else finish,
                          .027 if finish == STONE and RNG.random() < .29 else 0,
                          angle + RNG.uniform(-.019,.019), min(1,RNG.uniform(.64,.99)-.09*math.exp(-(lower+row*row_height)/.53)+.07*math.sin((t+lower)*.75)),
                          bevel_z=False)
            t += span


def facade(batch, x, y, width, height, *, opening=None, rear=False, finish=STONE, z=0):
    """Real opening with reveal, dressed jambs and a lintel."""
    if opening is None:
        walls(batch, (x-width/2,y), (x+width/2,y), z, height, finish=finish)
        return
    offset, span, sill, head, shutter = opening
    lo, hi = x+offset-span/2, x+offset+span/2
    for a,b in [(x-width/2,lo),(hi,x+width/2)]:
        walls(batch,(a,y),(b,y),z,height,finish=finish)
    for lower,h in [(0,sill),(head,height-head)]:
        if h > .01:
            walls(batch,(lo,y),(hi,y),z+lower,h,finish=finish)
    sign = 1 if rear else -1
    for xp in (lo,hi):
        batch.box((xp,y,z+(head+sill)/2),(.18,.66,head-sill+.12),WOOD,.028,tint=.71)
    batch.box(((lo+hi)/2,y,z+head),(span+.28,.69,.22),WOOD,.025,tint=.76)
    if sill:
        batch.box(((lo+hi)/2,y+.08*sign,z+sill),(span+.29,.78,.17),STONE,.034,tint=.87)
    if shutter:
        n = max(3,round(span/.23))
        for i in range(n):
            batch.box((lo+(i+.5)*span/n,y,z+(head+sill)/2),(span/n-.014,.12,head-sill),WOOD,.014,
                      tint=RNG.uniform(.40,.74))
        for h in (.24,.73):
            batch.box(((lo+hi)/2,y+.08*sign,z+sill+(head-sill)*h),(span,.08,.105),IRON,.013)


def roof(batch, center, width, depth, eave, rise, form="gable", tone=1):
    """Chamfered gable, hipped or lean-to shell with rounded overlapping tile courses."""
    x,y = center
    hx,hy = width/2,depth/2
    def profile(u):
        if form == "lean":
            return eave+rise*(.5+u*.5)
        return eave+rise*(1-abs(u))
    def point(u,v):
        h = profile(u)
        if form == "hip":
            h = min(h, eave+rise*min(1,(1-abs(v))*2.3))
        return (x+u*hx,y+v*hy,h)
    for v in (-1,1):
        pts = [point(-1,v),point(0,v),point(1,v)]
        for a,b in zip(pts,pts[1:]):
            batch.beam(a,b,.19,WOOD,.61,4)
        if form == "gable":
            # End screen follows the profile with a sequence of tapered boards.
            for j in range(max(4,round(width/.26))):
                n = max(4,round(width/.26))
                u = 2*(j+.5)/n-1
                px,py,h = point(u,v*.92)
                if h-eave > .04:
                    batch.box((px,py,(h+eave)/2),(width/n-.014,.16,h-eave),WOOD,.01,tint=RNG.uniform(.55,.88))
    for u in (-1,1):
        batch.beam(point(u,-1),point(u,1),.23,WOOD,.62,4)
        for j in range(max(4,round(depth/.63))):
            v = (j+.5)/round(depth/.63)*2-1
            a = point(u,v)
            batch.beam((a[0],a[1],a[2]-.16),(a[0]-u*.49,a[1],a[2]+.01),.14,WOOD,.65,4)
    for side in (-1,1):
        corners = [point(side,-1),point(0,-1),point(0,1),point(side,1)]
        if side > 0:
            corners.reverse()
        if form != "hip":
            batch.shape(corners,[(0,1,2,3)],TILE,tone*.63)
        across, courses = max(6,round(depth/.34)),max(4,round(hx/.49))
        for i in range(courses):
            u0, u1 = side*(1-i/courses), side*(1-(i+1.12)/courses)
            u1 = max(0,u1) if side > 0 else min(0,u1)
            for j in range(across):
                v0,v1 = j/across*2-1,(j+1.035)/across*2-1
                if i%2 and 0 < j < across-1:
                    v0, v1 = v0-.29/across,v1-.29/across
                tile = []
                ripple = RNG.uniform(-.025,.024)
                for u in (u0,u1):
                    for step in (0,.25,.5,.75,1):
                        px,py,pz = point(u,v0+(v1-v0)*step)
                        tile.append((px,py,pz+.014+.10*math.sin(math.pi*step)+ripple))
                faces = [(q,q+5,q+6,q+1) for q in range(4)]
                if side > 0:
                    faces = [tuple(reversed(f)) for f in faces]
                batch.shape(tile,faces,TILE,tone*RNG.uniform(.66,1)*(1-.13*math.exp(-i*.29)),True)
    if form != "lean":
        for j in range(max(3,round(depth/.40))):
            n = max(3,round(depth/.40))
            a,b = point(0,2*j/n-1),point(0,2*(j+1.12)/n-1)
            batch.beam((a[0],a[1],a[2]+.075),(b[0],b[1],b[2]+.075),.17,TILE,tone*.95,6)


def barrel(batch, x, y, z=0, size=1):
    segments = 14
    rings = [[(x + size*r*math.cos(i*math.tau/segments),
               y + size*r*math.sin(i*math.tau/segments), z+size*h)
              for i in range(segments)] for h,r in [(0,.30),(.12,.34),(.44,.40),(.76,.35),(.85,.31)]]
    batch.loft(rings,WOOD,.82,False)
    for h,r in [(.09,.347),(.22,.38),(.65,.377),(.77,.355)]:
        batch.loft([[(x+size*r*math.cos(i*math.tau/segments),y+size*r*math.sin(i*math.tau/segments),z+size*(h+dz))
                     for i in range(segments)] for dz in (0,.038)],IRON,.71,False)


def crate(batch, x, y, z=0, size=.8):
    for i in range(5):
        h=(i+.5)*size/5
        batch.box((x,y,z+h),(size,size,size/5-.019),WOOD,.018,tint=RNG.uniform(.61,.85))
    for sx in (-1,1):
        for sy in (-1,1):
            batch.box((x+sx*size*.43,y+sy*size*.51,z+size/2),(.1,.085,size),WOOD,.014,tint=.92)


def basket(batch, x, y, z=0, produce=False, scale=1):
    n=12
    rings=[[(x+r*scale*math.cos(j*math.tau/n),y+r*scale*math.sin(j*math.tau/n),z+h*scale)
            for j in range(n)] for h,r in [(0,.20),(.20,.30),(.27,.31),(.26,.26),(.08,.18)]]
    batch.loft(rings,"Mimbre",.86,False)
    for k in range(4):
        h=(.052+k*.052)*scale
        r=(.233+k*.023)*scale
        for j in range(n):
            a,b=j*math.tau/n,(j+1)*math.tau/n
            batch.beam((x+r*math.cos(a),y+r*math.sin(a),z+h),(x+r*math.cos(b),y+r*math.sin(b),z+h),
                       .019,"Mimbre",.68,4)
    if produce:
        for i in range(9):
            a=i*math.tau/9
            batch.organic((x+.19*scale*math.cos(a),y+.19*scale*math.sin(a),z+.23*scale),
                          (.086*scale,.086*scale,.078*scale),"Fruta",RNG.uniform(.53,.97),7,4)


def market_stall(batch, x, y, color, wide=3.0, contents=True):
    depth=1.86
    for dx in (-wide/2,wide/2):
        for dy in (-depth/2,depth/2):
            h=2.64 if dy<0 else 2.98
            batch.beam((x+dx,y+dy,0),(x+dx,y+dy,h),.17,WOOD,.75,5)
            batch.beam((x+dx,y+dy,h-.64),(x+dx*.69,y+dy,h-.03),.094,WOOD,.68,4)
    for dy,h in [(-depth/2,2.64),(depth/2,2.98)]:
        batch.beam((x-wide*.54,y+dy,h),(x+wide*.54,y+dy,h),.12,WOOD,.85)
    strips=10
    for i in range(strips):
        bounds = [x+wide*1.12*(j/strips-.5) for j in (i,i+1)]
        vs=[]
        for j in range(7):
            t=j/6
            yp=y+(t-.5)*depth*1.15
            for k, xp in enumerate(bounds):
                z=2.66+.36*t-.17*math.sin(math.pi*t)+.028*math.sin((i+k)*1.8)
                vs.append((xp,yp,z))
        batch.shape(vs,[(2*j,2*j+1,2*j+3,2*j+2) for j in range(6)],
                    color if i%5 != 0 else CLOTH,.93,True)
        a,b=bounds
        batch.shape([(a,y-depth*.575,2.66),(b,y-depth*.575,2.66),
                     (b,y-depth*.575,2.49),((a+b)/2,y-depth*.603,2.43),(a,y-depth*.575,2.49)],
                    [(0,1,2,3,4)],color if i%5 != 0 else CLOTH,.86)
    for i in range(6):
        batch.box((x,y-.35+i*.13,.91),(wide*.88,.123,.11),WOOD,.017,tint=RNG.uniform(.61,.97))
    if contents:
        for dx in (-.95,0,.91):
            basket(batch,x+dx,y,1,True,.90)
        crate(batch,x+wide*.21,y+depth*.7,size=.67)


def tree(batch, x, y, size=1, color=OLIVE):
    m=(x+.23*size,y-.19*size,2.45*size)
    batch.beam((x,y,-.04),m,.45*size,WOOD,.67,7,.21*size)
    for i in range(7):
        a=i*math.tau/7
        r=RNG.uniform(.75,1.56)*size
        p=(m[0]+math.cos(a)*r,m[1]+math.sin(a)*r,(3.25+RNG.random())*size)
        batch.beam(m,p,.18*size,WOOD,.74,6,.067*size)
        for j in range(3):
            batch.organic((p[0]+RNG.uniform(-.7,.7)*size,p[1]+RNG.uniform(-.6,.6)*size,p[2]+j*.34*size),
                          (RNG.uniform(.70,1.28)*size,.93*size,.84*size),color,RNG.uniform(.49,.99),8,5)
