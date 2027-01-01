"""The topic objects taken apart for the live icons: python rig_bake.py sport …  ->  r/rig_<topic>.npz, which export_rigs.py packs for the app.

The icon must look exactly like the still picture and yet its parts must move. So every part is rendered twice: once with all the others (what the
still shows) and once alone (what the others hide), and the geometry itself is measured with rays: how far each part is from the eye, and which part
is in front where. LAYERS = the parts, back to front, as numbers of the objects in the order their t_ function makes them. A part that slides out of
another one (a handle, a pin) belongs BEHIND it: the front part is cut along the line where they meet, and the hidden rest slides in that slot."""
import sys, numpy as np, bpy, lib, assets
from mathutils import Vector
from mathutils.bvhtree import BVHTree
LAYERS={'sport':[[4],[3],[0],[1],[2]],'audio':[[0],[2],[1],[3],[4]],'productivity':[[0]],'wellness':[[0,1,2,3,4,5,6,7]],'recovery':[[0]],
        'travel':[[5,6],[1],[0,2,3,4]],'tech':[list(range(2,14)),[0],[1]],'style':[[1],[3],[4],[0],[2]],'plain':[[0]]}
S=560; CELL=20; N=S//CELL
made=[]
def spy(add):
    def f(o):
        if o.type in ('MESH','CURVE'): made.append(o)
        return add(o)
    return f
lib.add=spy(lib.add); assets.add=lib.add
def shot(name):
    lib.render(name); i=bpy.data.images.load(lib.HERE+'r/'+name+'.png'); i.colorspace_settings.name='Non-Color'; w,h=i.size; a=np.empty(w*h*4,'f'); i.pixels.foreach_get(a); return a.reshape(h,w,4)[::-1].copy()
def tree(objs):
    d=bpy.context.evaluated_depsgraph_get(); V=[]; F=[]
    for o in objs:
        e=o.evaluated_get(d); m=e.to_mesh(); n=len(V); V+=[o.matrix_world@v.co for v in m.vertices]; F+=[[n+i for i in p.vertices] for p in m.polygons]; e.to_mesh_clear()
    return BVHTree.FromPolygons(V,F)
def bake(t):
    made.clear(); getattr(assets,'t_'+t)(); bpy.context.view_layer.update(); layers=LAYERS[t]; s=bpy.context.scene; H=s.camera.data.ortho_scale
    full=shot('rig_'+t); R=full.shape[0]; y,x=np.where(full[...,3]>0); x0,x1,y0,y1=x.min(),x.max()+1,y.min(),y.max()+1
    cx,cy,half=(x0+x1)/2,(y0+y1)/2,max(x1-x0,y1-y0)/2 # the same frame as export.py gives the still
    k=H/R; X=lambda u:(cx+u*half-R/2)*k; Z=lambda v:-(cy+v*half-R/2)*k # u,v: -1..1 over the still, v downwards
    alone=[]
    for n,l in enumerate(layers):
        if len(layers)==1: alone.append(full); break
        for j,o in enumerate(made): o.hide_render=j not in l
        alone.append(shot(f'rig_{t}_{n}'))
    trees=[tree([made[j] for j in l]) for l in layers]; down=Vector((0,1,0))
    def rays(us,vs):
        out=np.full((len(layers),len(vs),len(us)),np.nan,'f')
        for n,b in enumerate(trees):
            for i,v in enumerate(vs):
                z=Z(v)
                for j,u in enumerate(us):
                    h=b.ray_cast(Vector((X(u),-10,z)),down)[0]
                    if h: out[n,i,j]=-h.y/(half*k)
        return out
    g=np.arange(-1,N+2)*CELL/S*2-1; q=(np.arange(S*2)+.5)/S-1 # the grid's corners with one cell of margin; four samples per pixel
    e=made[0].parent; M=np.array(e.matrix_world if e else [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]); c=np.array([(cx-R/2)*k,0,-(cy-R/2)*k]); u=half*k
    P=np.array([[1,0,0],[0,0,1],[0,-1,0]]); view=np.c_[P@M[:3,:3]/u,P@(M[:3,3]-c)/u] # from the model's own space to the icon's: x right, y up, z to the eye
    np.savez_compressed(lib.HERE+f'r/rig_{t}.npz',full=full,alone=np.array(alone),frame=(cx,cy,half),z=rays(g,g),front=rays(q,q) if len(layers)>1 else 0,view=view); print(t,'baked',flush=True)
if __name__=='__main__':
    import os; os.makedirs(lib.HERE+'r',exist_ok=True)
    for t in sys.argv[1:]: bake(t)
