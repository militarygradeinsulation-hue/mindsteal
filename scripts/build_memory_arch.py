"""blender -b -t 2 --python scripts/build_memory_arch.py (from repo root)."""
import bpy, bmesh, json, math, random
from mathutils import Vector
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(117)
parts = {}
def solid(name, position, base, top, height, sides=8, tilt=0):
    mesh = parts.setdefault(name, bmesh.new())
    verts = bmesh.ops.create_cone(mesh, cap_ends=True, cap_tris=False, segments=sides,
                                  radius1=base, radius2=top, depth=height)["verts"]
    for v in verts:
        v.co.x += v.co.z * tilt
        v.co += Vector(position)

# Stepped basalt shelf, floating crystal buttresses and a circular transit gate.
for i in range(5):
    solid("stone", (0,0,-.1-i*.24), 1.47-i*.27, 1.65-i*.27, .24, 12)
for side in (-1,1):
    for i in range(4):
        height = 3.8 - i*.78
        x = side*(1.1+i*.18)
        solid("stone",(x,.14*i,height*.46),.29,.08,height,5,side*.08)
        solid("light",(x,-.19+.14*i,height*.46),.032,.01,height,4,side*.08)
for radius, thickness, depth in [(1.14,.12,0),(.94,.024,-.12),(1.36,.017,.12)]:
    bpy.ops.mesh.primitive_torus_add(major_segments=28,minor_segments=5,major_radius=radius,minor_radius=thickness)
    obj=bpy.context.object
    mesh=bmesh.new()
    mesh.from_mesh(obj.data)
    for v in mesh.verts:
        x,y,z=v.co
        v.co=Vector((x,depth-z,y+1.49))
    parts["ring" if radius>1.1 and thickness>.1 else "halo"+str(radius).replace(".","")]=mesh
# A closed, irregular peak with ridgelines for the distant mountain chain.
mount=bmesh.new()
bmesh.ops.create_icosphere(mount,subdivisions=2,radius=1)
for v in mount.verts:
    z=v.co.z
    v.co *= rng.uniform(.78,1.2)
    v.co.x += z*.24
    v.co.z = (z+1)*.5 + rng.uniform(-.09,.09)
    v.co.xy *= 1.1-z*.6
parts["peak"]=mount
data={}
for key,mesh in parts.items():
    bmesh.ops.triangulate(mesh,faces=list(mesh.faces))
    mesh.verts.index_update()
    coords=[round(n,3) for v in mesh.verts for n in (v.co.x,v.co.z,-v.co.y)]
    indices=[v.index for f in mesh.faces for v in f.verts]
    assert max(indices)<len(coords)//3
    data[key]={"vertices":coords,"faces":indices}
    mesh.free()
target=Path("src/components/mp/memory-arch.ts")
target.parent.mkdir(parents=True,exist_ok=True)
target.write_text("// Generated in Blender with scripts/build_memory_arch.py\nexport const arch = "+json.dumps(data,separators=(",",":"))+";\n")
