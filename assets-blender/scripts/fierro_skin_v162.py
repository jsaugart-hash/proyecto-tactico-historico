"""Find accessories and sleeves across duplicate UV seam vertices."""
from collections import defaultdict
from math import cos, sin
from mathutils import Vector

def islands(mesh,points,limit=None):
    keys = [tuple(round(c,5) for c in point) for point in points]
    graph = defaultdict(set)
    for edge in mesh.edges:
        a,b = (keys[i] for i in edge.vertices)
        if limit is None or all(.74 < key[2] < limit for key in (a,b)):
            graph[a].add(b)
            graph[b].add(a)
    pending = set(graph)
    membership = {}
    groups = []
    while pending:
        stack = [pending.pop()]
        group = []
        while stack:
            key = stack.pop()
            membership[key] = len(groups)
            group.append(key)
            for neighbour in graph[key]:
                if neighbour in pending:
                    pending.remove(neighbour)
                    stack.append(neighbour)
        groups.append(group)
    return groups,[membership.get(key) for key in keys]

def classify(mesh,points):
    groups,ids = islands(mesh,points)
    rigid = {}
    for number,group in enumerate(groups):
        if len(group) < 8:
            continue
        low = min(p[2] for p in group)
        high = max(p[2] for p in group)
        width = max(p[0] for p in group)-min(p[0] for p in group)
        if .79 < low < high < 1.16 and width < .24:
            rigid[number] = 'Hips'
        elif 1.15 <= low < high < 1.48 and width < .12:
            rigid[number] = 'Spine'
    parts,slice_ids = islands(mesh,points,1.20)
    sleeves = {i for i,g in enumerate(parts) if len(g)>400 and max(abs(p[0]) for p in g)>.42}
    assert len(sleeves)==2 and rigid
    return [rigid.get(i) for i in ids],[i in sleeves for i in slice_ids]

def curled_point(point,wrist,fingertips):
    axis = (fingertips-wrist).normalized()
    normal = Vector((0,-1,0))
    normal = (normal-axis*normal.dot(axis)).normalized()
    distance = (point-wrist).dot(axis)-.089
    if distance <= 0:
        return point
    radius = .072
    angle = distance/radius
    return point+axis*(radius*sin(angle)-distance)+normal*(radius*(1-cos(angle)))
