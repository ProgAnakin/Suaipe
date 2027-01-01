"""The building behind the podium: openings and steps in pale plaster, as LIGHT AND SHADE ONLY (transparent where the wall is flat).

    bash ../../../../kit/slot.sh blend env Q=.5 SP=16 python building.py window arch door niche      # drafts; Q=1 SP=64 for the real thing

Every set is rendered twice with the same camera and light: once as an empty wall and floor, once built. Only the difference is kept
(kit colours: one blue for shade, white for light), so a plate has no ground of its own, lies on whatever the page paints and cannot
show a seam. The camera is the podium's: 1 unit here = 27.27 % of the width of .k-stage, v = 0 is 20.75 % of it above its bottom."""
import time
from lib import *
from assets import view, G, rimB
from shapely.geometry import Polygon, Point, box
from shapely.ops import unary_union
import numpy as np
Q=float(os.environ.get('Q','.5')); SP=int(os.environ.get('SP','16')); PX=230
WALL=2.0; K=14/(14+WALL)          # the wall stands 2 units behind; what is on it looks K times as large
up=lambda v:1.8+(v-1.8)/K         # height on the plate -> height on the wall
PL=lambda:pbr('#e3ecfb',.95); FL=lambda:pbr('#edf3fd',.8)
def poly(P,mat,depth,bev,loc,rot=(math.pi/2,0,0)):
    """a slab with holes; its edges are rounded"""
    P=P.buffer(-bev,quad_segs=24); c=bpy.data.curves.new('s','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=depth/2-bev; c.bevel_depth=bev; c.bevel_resolution=6
    for g in (P.geoms if hasattr(P,'geoms') else [P]):
        for r in [g.exterior,*g.interiors]:
            q=list(r.coords)[:-1]; s=c.splines.new('POLY'); s.points.add(len(q)-1); s.use_cyclic_u=True
            for a,(x,y) in zip(s.points,q): a.co=(x,y,0,1)
    c.materials.append(mat); o=add(bpy.data.objects.new('s',c)); o.location=loc; o.rotation_euler=rot; return o
def wall(hole,d,bev=.035): return poly(box(-40,-.0,40,30).difference(hole) if hole is not None else box(-40,0,40,30),PL(),d,bev,(0,WALL+d/2,0))
def arch(r,spring,x=0,base=-1): return unary_union([box(x-r,base,x+r,spring),Point(x,spring).buffer(r,quad_segs=64)])
def sun(a=(-9,-10,13),size=2.6): light(a,(0,WALL,1.6),size,1750,'#ffffff')
def start(W,v0,v1):
    s=reset(int(W*PX*Q),int((v1-v0)*PX*Q),'#cfe0f7',.4,samples=SP); s.cycles.max_bounces=5; view((v0+v1)/2,H=v1-v0); return s
def shot(n): render('b_'+n)
def lum(n):
    from PIL import Image
    a=np.asarray(Image.open(HERE+'r/b_'+n+'.png').convert('RGB')).astype(float)/255
    return a@np.array([.3,.55,.15])
def keep(n,empty,built,dark=1.,lite=1.,ink=(78,112,196),feather=.07):
    """the difference between the two pictures, as one colour of shade and white"""
    from PIL import Image,ImageFilter
    E,S=lum(empty),lum(built); r=S/np.maximum(E,.02); page=.845; f=(np.array(ink)/255)@np.array([.3,.55,.15])
    a=np.where(r<1,(1-r)*dark*page/(page-f),(r-1)*lite*page/(1-page)); a=np.where(np.abs(r-1)<.004,0,a).clip(0,1)
    if feather:                    # nothing may end at the edge of the picture
        h,w=a.shape; m=feather*max(w,h); x=np.minimum(np.arange(w),np.arange(w)[::-1])/m; y=np.minimum(np.arange(h),np.arange(h)[::-1])/m
        e=np.minimum(x[None],y[:,None]).clip(0,1); a=a*(e*e*(3-2*e))
    o=np.zeros(a.shape+(4,)); o[...,:3]=np.where((r<1)[...,None],np.array(ink),255); o[...,3]=a*255
    i=Image.fromarray(o.round().astype('uint8'),'RGBA')
    i.save(HERE+'r/set_'+n+'.png'); print(n,i.size)
def ground(): plane(80,40,FL(),(0,-6,0))
def window(only='ab'):
    """attract: a round window; the light comes in twice, a little later the second time"""
    f=(5.4,-.75,5.0); c=Point(0,up(2.15)).buffer(2.12*K,quad_segs=96)
    for k,a in (('a',(-9,-10,13)),('b',(-11.5,-10,10.5))):
        if k not in only: continue
        for n in ('empty','built'):
            start(*f); ground(); wall(c if n=='built' else None,.75 if n=='built' else .5)
            if n=='built': plane(30,30,pbr('#ffffff',.95),(0,WALL+.75,5),(math.pi/2,0,0))
            sun(a); shot(f'window_{k}_{n}')
        keep('window_'+k,f'window_{k}_empty',f'window_{k}_built')
def window_a(): window('a')
def window_b(): window('b')
def match():
    """result: an arch in two steps, a thin line of blue glass on the inner one"""
    f=(5.6,-.75,5.0); r,sp=1.72,2.7
    for n in ('empty','built','line'):
        s=start(*f); ground(); on=n!='empty'
        o=[wall(arch(r+.34,sp) if on else None,.3 if on else .5)]
        if on:
            o.append(poly(box(-40,0,40,30).difference(arch(r,sp)),PL(),.7,.035,(0,WALL+.3+.35,0))); o.append(plane(30,30,PL(),(0,WALL+1.0,5),(math.pi/2,0,0)))
        if n=='line':
            for q in o: q.is_holdout=True
            for q in bpy.context.scene.objects:
                if q.name.startswith('p'): q.is_holdout=True
            P=[(-r-.02,0)]+[(-(r+.02)*math.cos(math.pi*k/90),sp+(r+.02)*math.sin(math.pi*k/90)) for k in range(91)]+[(r+.02,0)]
            c=bpy.data.curves.new('g','CURVE'); c.dimensions='3D'; c.bevel_depth=.026; c.bevel_resolution=6; q=c.splines.new('POLY'); q.points.add(len(P)-1)
            for a,(x,y) in zip(q.points,P): a.co=(x,y,0,1)
            c.materials.append(grad('#2f9df5','#0a48d8',axis='Y',lo=4.4,hi=0,rough=.12)); g=add(bpy.data.objects.new('g',c)); g.location=(0,WALL+.285,0); g.rotation_euler=(math.pi/2,0,0); s.render.film_transparent=True
        sun(); shot('match_'+n)
    keep('match','match_empty','match_built',feather=.15)     # export_building.py lays the line of glass on it
def door():
    """success: the way out, four low steps up to an opening full of light"""
    f=(5.6,-1.0,5.0); h,t,w=.2,.4,2.1
    for n in ('empty','built'):
        start(*f); ground(); on=n=='built'
        wall(box(-1.5,-1,1.5,4.6).buffer(-.12).buffer(.12) if on else None,.6)
        if on:
            for i in range(4): y0=WALL-t*(4-i); poly(box(-w,0,w,h*(i+1)),FL(),WALL-.004-y0,.022,(0,(y0+WALL-.004)/2,0))
            poly(box(-1.49,0,1.49,h*4),FL(),4,.01,(0,WALL+1.98,0))
            plane(30,30,pbr('#ffffff',.9,emit='#ffffff',estr=.8),(0,WALL+3.4,5),(math.pi/2,0,0))
        sun(); shot('door_'+n)
    keep('door','door_empty','door_built',feather=.13)
def niche():
    """welcome, quiz: a shallow recess with round corners, cut into nine for border-image"""
    for n in ('empty','built'):
        s=reset(int(900*Q),int(900*Q),'#cfe0f7',.4,samples=SP); c=cam((0,-12,0),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=5
        poly(box(-30,-30,30,30).difference(Polygon(rrect(4.4,4.4,.62,24))) if n=='built' else box(-30,-30,30,30),PL(),.24,.035,(0,.12,0))
        if n=='built': plane(30,30,PL(),(0,.24,0),(math.pi/2,0,0))
        light((-9,-11,12),(0,0,0),2.6,1700); shot('niche_'+n)
    keep('niche','niche_empty','niche_built',feather=0)
if __name__=='__main__':
    os.makedirs(HERE+'r',exist_ok=True)
    for n in sys.argv[1:]: t=time.time(); globals()[n](); print(n,round(time.time()-t,1),'s',flush=True)
