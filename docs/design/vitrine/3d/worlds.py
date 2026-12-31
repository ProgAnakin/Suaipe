"""The places of the visit: one rendered room per moment. python worlds.py <name>...  Q = scale of 1024x1366, SP = samples"""
import os,sys,time,random
import assets as A
from lib import *
import lib
Q=float(os.environ.get('Q','.45')); SP=int(os.environ.get('SP','20')); A.Q=1
A.obj=lambda H=0:None
WIDE=1.75; OBJ=[]
def start(world,strength=.6,exp=0):
    s=reset(int(WIDE*1366*Q),int(1366*Q),world,strength,exp,SP); s.render.threads=int(os.environ.get('TH','3')); s.view_settings.view_transform='Standard'; return s
def place(fn,loc=(0,0,0),s=1,rot=(0,0,0)):
    before=set(bpy.data.objects); fn(); new=[o for o in bpy.data.objects if o not in before]
    e=add(bpy.data.objects.new('g',None)); e.location=loc; e.scale=(s,)*3; e.rotation_euler=rot
    for o in new:
        if o.parent is None: o.parent=e
    OBJ.extend(o for o in new if o.type in('MESH','CURVE')); return e
def ball(r,mat,loc,scale=(1,1,1),seg=48):
    import bmesh; b=bpy.data.meshes.new('b'); bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=seg//2,radius=r); bm.to_mesh(b); bm.free()
    for p in b.polygons: p.use_smooth=True
    b.materials.append(mat); o=add(bpy.data.objects.new('b',b)); o.location=loc; o.scale=scale; return o
def box(sx,sy,sz,mat,loc,bev=.05,rot=(0,0,0)):
    o=shape(rrect(sx,sy,min(sx,sy)*.12),mat,sz,bev,loc,rot); return o
def surf(f,x0,x1,y0,y1,nx,ny,mat,loc=(0,0,0),rot=(0,0,0)):
    v=[(x0+(x1-x0)*i/nx,y0+(y1-y0)*j/ny) for j in range(ny+1) for i in range(nx+1)]; v=[(x,y,f(x,y)) for x,y in v]
    q=[(j*(nx+1)+i,j*(nx+1)+i+1,(j+1)*(nx+1)+i+1,(j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    m=bpy.data.meshes.new('s'); m.from_pydata(v,[],q); [setattr(p,'use_smooth',True) for p in m.polygons]; m.materials.append(mat); o=add(bpy.data.objects.new('s',m)); o.location=loc; o.rotation_euler=rot; return o
def sun(rot,strength,color='#ffffff',angle=.02):
    l=bpy.data.lights.new('sun','SUN'); l.energy=strength; l.color=lin(color)[:3]; l.angle=angle; o=add(bpy.data.objects.new('sun',l)); o.rotation_euler=rot; return o
def glow(c,e): return pbr(c,.4,emit=c,estr=e)
def view(at=(0,0,1.6),dist=13,h=1.9,H=6.4,shift=0):
    return cam((0,-dist,h),(at[0],at[1],at[2]),dist*24/H,(0,shift))
def holed(w,h,holes,mat,depth,loc,bev=.03):
    """a wall of w x h with rounded openings (x,z,w,h,r); r='arch' = a doorway"""
    c=bpy.data.curves.new('h','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=depth/2; c.bevel_depth=bev; c.bevel_resolution=4
    def ring(P):
        s=c.splines.new('POLY'); s.points.add(len(P)-1)
        for q,(x,y) in zip(s.points,P): q.co=(x,y,0,1)
        s.use_cyclic_u=True
    ring([(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)])
    for x,z,a,b,r in holes:
        ring([(x+p,z+q) for p,q in rrect(a+2*bev,b+2*bev,r)])
    c.materials.append(mat); o=add(bpy.data.objects.new('h',c)); o.location=loc; o.rotation_euler=(math.pi/2,0,0); return o

# ── the eight places of the questions: each has a light, a ground and a temperature of its own; the glass object is what they share ──
def back(mat,y=16,z=0): return plane(120,70,mat,(0,y,z),(math.pi/2,0,0))
def q_sport():
    start('#ffd9c2',.42); view((0,0,1.55),H=6.4,h=3.0)
    plane(120,60,pbr('#e8502f',.7),(0,-6,0)); back(pbr('#f7764f',.9),24); w=pbr('#ffffff',.6,emit='#ffffff',estr=.12)
    for k in range(10):
        R=7.4+k*1.45; P=[(R*math.cos(a),R*math.sin(a)) for a in [math.pi*2*i/240 for i in range(240)]]; tube(P,w,.045,(-6.4,6.4,-.02),(0,0,0))
    place(A.t_sport,(.2,0,1.2),1.15,(0,0,.25)); sun((.75,-.15,-.8),2.6,'#ffe9cf',.05); light((5,-5,5),(0,0,1),4,160,'#ffd2c0'); light((-3,-8,2),(0,0,1.2),3,90)
def q_audio():
    start('#0a1a5c',.55); view((0,0,2.1),H=6.4,h=2.3)
    m=pbr('#2a2fd0',.42,coat=.45)
    def f(x,y): r=math.hypot(x,y); return .2*math.cos(r*5.2)*math.exp(-r*.16)
    surf(f,-13,13,-7,7,420,240,m,(0,2.6,2.55),(math.pi/2,0,0))
    place(A.t_audio,(0,.1,2.6),1.45,(0,0,-.35)); light((-5,-4,6),(0,2,2.4),1.4,760,'#ffe3f3'); light((5,-1,1.4),(0,2,2.4),2,460,'#21c8ff'); light((0,-7,3),(0,0,2.5),4,60)
def q_productivity():
    start('#fff1c9',.62); view((0,0,1.9),H=6.6,h=3.0)
    y=pbr('#ffc928',.6); plane(120,60,y,(0,-6,0)); back(pbr('#ffd34d',.85),9)
    for k in range(9): box(1.5,1.7,.42*(k+1),pbr('#fff6da',.55) if k%2 else pbr('#ffbe0f',.5),(-3.6+k*1.3,1.3+.22*k,.21*(k+1)),.06)
    place(A.t_productivity,(.1,-.4,2.1),1.18,(0,.12,-.1)); sun((.85,.1,-.75),2.3,'#fff3dd',.03); light((5,-5,4),(0,0,1.5),4,90,'#ffffff')
def q_wellness():
    start('#c9f3ea',.62); view((0,0,1.0),H=6.0,h=3.7)
    def f(x,y): r=math.hypot(x-.1,(y+.1)); return .05*math.sin(r*7.0)*math.exp(-r*.3)
    surf(f,-22,22,-7,24,700,480,pbr('#1fae9d',.07,coat=.6)); back(pbr('#a9ead9',.9),24); place(A.t_wellness,(0,-.1,1.15),1.25,(.18,0,.1))
    s=pbr('#f4fbff',.6)
    for r,z in ((.8,.14),(.56,.6),(.36,.96)): ball(r,s,(-2.3,3.4,z+.1),(1,.9,.42))
    light((-5,2,8),(0,0,0),3,760,'#fff4df'); light((4,-6,4),(0,0,.5),4,120,'#d5fff6')
def q_travel():
    start('#ffc7a8',.72); view((0,0,2.0),H=6.6,h=2.0)
    back(A.grad('#ff9b6a','#ffb98f',axis='Y',rough=.95,coat=0,c3='#7db4ff',lo=-5,hi=9),20,4); ball(2.15,glow('#fff0cf',1.0),(1.3,14,4.0)); c=pbr('#ffe9e2',.95,sss=.3); random.seed(4)
    for x,y,z,s in ((-2.7,3,.1,1.25),(2.8,2.2,-.2,1.2),(0,.6,-.55,1.35),(-5.5,2.5,-.2,1.4),(5.9,2.6,-.1,1.4),(-4.0,7,3.1,.8),(4.6,8,5.0,.6)):
        for k in range(9): ball(random.uniform(.45,.85)*s,c,(x+random.uniform(-1.3,1.3)*s,y+random.uniform(-.3,.4),z+random.uniform(-.15,.3)*s),(1.1,1,.85),40)
    place(A.t_travel,(-.1,-.7,2.05),1.15,(0,.14,.1)); sun((.9,.2,.5),2.0,'#fff0d8',.05); light((-5,-6,4),(0,0,2),4,130,'#ffe1e6')
def q_tech():
    start('#040b26',.4); view((0,0,.95),H=6.0,h=5.2)
    plane(120,120,pbr('#07174f',.3,coat=.6),(0,0,0)); g=glow('#39b6ff',3.0); random.seed(7)
    for s in range(4):
        for k in range(7):
            o=-1.05+k*.35; L1=1.0+random.uniform(.2,1.4); d=random.choice((-1,1))*random.uniform(.4,1.1); P=[(o,.9),(o,L1+.5),(o+d,L1+.5+abs(d)),(o+d,14)]
            c=bpy.data.curves.new('l','CURVE'); c.dimensions='3D'; c.bevel_depth=.022; q=c.splines.new('POLY'); q.points.add(3)
            for t,(x,y) in zip(q.points,P): t.co=(x,y,.02,1)
            c.materials.append(g if k%2==0 else pbr('#1c55e8',.3)); u=add(bpy.data.objects.new('l',c)); u.rotation_euler=(0,0,math.pi/2*s+.5)
    place(A.t_tech,(0,0,.75),1.15,(-1.0,0,0)); light((-4,-4,6),(0,0,.4),1.4,600,'#e6f3ff'); light((4,3,3),(0,0,.4),2,300,'#2fb4ff',gloss=False)
def q_style():
    start('#fff0e2',.42); view((0,0,1.9),H=6.4,h=2.2)
    w=pbr('#efcdb4',.85); plane(120,60,w,(0,-6,0)); plane(120,70,w,(0,2.6,10),(math.pi/2,0,0))
    cyl(.95,1.5,pbr('#fff5ea',.6),(.6,.5,.75),.05); cyl(1.35,.7,pbr('#e07a4f',.55),(-.9,1.0,.35),.05); shape(circle(1.55),pbr('#e39a78',.8),.24,.05,(-.6,2.2,2.9))
    place(A.t_style,(.4,.0,2.3),1.0,(0,0,-.1)); f=pbr('#ffffff',.9)
    for x in (-3.2,-1.6,0,1.6,3.2): o=box(.16,9,.1,f,(x-4.5,-5.5,7.4),.01,(.9,0,.5)); o.visible_camera=False
    sun((.95,-.1,-.62),2.7,'#fff0d2',.006); light((5,-6,5),(0,0,1.5),5,90,'#ffe9dc')
def q_recovery():
    start('#1a1f6b',.5); view((0,0,2.2),H=6.6,h=2.0)
    random.seed(3); st=glow('#fff3d6',4); back(A.grad('#5a3fb0','#241f7a',axis='Y',rough=.95,coat=0,c3='#0a1040',lo=-9,hi=6),22,4)
    for k in range(150): ball(random.uniform(.012,.035),st,(random.uniform(-14,14),12,random.uniform(1.8,9)),(1,1,1),8)
    for k,(c,z) in enumerate((('#2b2a94',-.1),('#3a3ab8',-.55),('#5450d6',-1.0))):
        surf(lambda x,y,k=k:.55*math.sin(x*.7+k*1.9)+.25*math.sin(x*1.3+k)-.09*(y-2)**2,-16,16,-3,7,240,60,pbr(c,.8,sss=.2),(0,5-2.4*k,z))
    place(A.t_recovery,(.15,0,2.85),1.3,(0,0,0)); light((-4,-4,7),(0,0,2.5),1.3,560,'#fff6e6'); light((4,1,3),(0,0,2),2,240,'#8f7bff'); light((0,-6,5),(0,3,0),4,150,'#8f8cff')
def q_plain():
    start('#dfeaff',.6); view((0,0,1.9),H=6.4,h=2.4)
    m=pbr('#6fb4ff',.75); plane(120,60,m,(0,-6,0)); back(m,9)
    for k in range(4): shape(circle(1.7+k*1.25),pbr(('#8cc6ff','#7dbcff','#74b7ff','#6fb4ff')[k],.8),.3,.05,(0,4+k*.6,2.4))
    place(A.t_plain,(0,0,2.2),1.0); light((-5,-5,7),(0,0,1),2,520,'#fff4e4'); light((5,-4,4),(0,0,1),4,90)

# ── the rooms ──
def niche(col,W,H,name,power,lamp='#fff1d8'):
    """one lit recess of the shop window, seen straight on; outside its opening there is nothing"""
    s=reset(int(W*190*Q*2),int(H*190*Q*2),'#0a1c60',.25,samples=SP); s.render.film_transparent=True; d=9; cam((0,-d,0),(0,0,0),d*24/H)
    m=pbr(col,.75); D=1.5; plane(W+1,H+1,m,(0,D,0),(math.pi/2,0,0)); plane(W,D,m,(0,D/2,-H/2)); plane(W,D,m,(0,D/2,H/2))
    for k in(-1,1): plane(D,H,m,(k*W/2,D/2,0),(0,math.pi/2,0))
    light((0,.5,H/2-.05),(0,D*.7,-H/2),W*.5,power,lamp,.25); lib.render('w_'+name); return False
def n_blue(): return niche('#1c62ff',2.1,2.5,'n_blue',70)
def n_ice(): return niche('#cfe4ff',2.1,2.5,'n_ice',58)
def n_coral(): return niche('#ff7a52',2.1,2.5,'n_coral',62)
def n_sun(): return niche('#ffce3a',2.1,2.5,'n_sun',56)
def n_mint(): return niche('#4fd0bd',2.1,2.5,'n_mint',60)
def disc(name,c1,c2,c3):
    s=reset(int(900*Q),int(900*Q),'#dfeaff',.6,samples=SP); s.render.film_transparent=True; c=cam((0,-12,0),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=3.05
    shape(circle(1.45),pbr('#eef3ff',.3,coat=.6),.3,.1,(0,.2,0)); shape(circle(1.2),grad(c1,c2,axis='X',lo=-1.2,hi=1.2,rough=.08,c3=c3),.5,.22,(0,-.1,0)); light((-3,-5,6),(0,0,0),2,260); light((3,-6,-2),(0,0,0),3,50); lib.render('w_'+name); return False
def d_yes(): return disc('d_yes','#22b4ff','#0a45d6','#1f96ff')
def d_no(): return disc('d_no','#0a2a8c','#04134e','#0a3cc4')
def welcome():
    start('#fff4e4',.4); view((0,0,2.0),H=6.6,h=2.6)
    w=pbr('#f3ede6',.9); plane(120,60,pbr('#fbf7f1',.6),(0,-6,0)); plane(120,70,w,(0,3,10),(math.pi/2,0,0)); f=pbr('#ffffff',.9)
    for k in range(-5,7): o=box(.22,16,.1,f,(k*1.9-5.2,-6,8),.01,(.9,0,.5)); o.visible_camera=False
    for y in (-4.5,0,4.5): o=box(30,.22,.1,f,(-5.2,-6+y*.62,8+y*.78),.01,(.9,0,.5)); o.visible_camera=False
    sun((.92,-.1,-.66),2.3,'#ffe9c8',.012); light((5,-6,5),(0,0,1.5),5,90,'#dbe6ff')
def result():
    start('#0b2a86',.45); view((0,0,2.35),H=7.2,h=2.2)
    wall=pbr('#0d3fcb',.55); arch=rrect(4.0,7.6,1.95)
    holed(60,22,[(0,1.35,4.0,7.6,1.95)],wall,1.0,(0,3.2,0.0),.08); plane(40,40,A.grad('#ffb84d','#ffd98f',axis='Y',rough=1,coat=0,c3='#fff0cf',lo=-8,hi=0,emit=.8),(0,12,8),(math.pi/2,0,0)); plane(120,60,pbr('#1450e0',.4,coat=.3),(0,0,-.001))
    for k,(r,z) in enumerate(((2.75,.16),(2.1,.48))): cyl(r,.32,pbr('#ffffff',.45),(0,.4,z),.05)
    light((0,9,5.5),(0,0,.6),4,2600,'#ffe6bd'); light((-5,-5,7),(0,0,1),2,420,'#dbe9ff'); light((5,-5,3),(0,0,1),4,120,'#5fb0ff')
def success():
    start('#e2f6ee',.55); view((0,0,2.0),H=6.8,h=3.4)
    plane(120,70,pbr('#ff8a66',.9),(0,5,10),(math.pi/2,0,0)); box(40,5.2,1.6,pbr('#0f4fe2',.3,coat=.6),(0,1.3,-.55),.08); box(3.9,.34,.16,pbr('#06184f',.4),(-.0,-.2,.34),.03)
    light((-5,-5,7),(0,0,1),2,520,'#fff1da'); light((5,-4,4),(0,0,1),4,120,'#ffffff')
if __name__=='__main__':
    import json
    from bpy_extras.object_utils import world_to_camera_view as proj
    boxes=json.load(open(HERE+'boxes.json')) if os.path.exists(HERE+'boxes.json') else {}
    for n in sys.argv[1:]:
        t=time.time(); OBJ.clear()
        if globals()[n]() is False: print(n,round(time.time()-t,1),'s',flush=True); continue
        s=bpy.context.scene
        for o in OBJ: o.visible_camera=False
        lib.render('w_'+n)
        if OBJ:
            # the object by itself, in the light of its place: the kiosk lays it over the place and moves it
            for o in s.objects:
                if o.type in('MESH','CURVE'): o.visible_camera=o in OBJ
            bpy.context.view_layer.update(); g=bpy.context.evaluated_depsgraph_get(); P=[proj(s,s.camera,o.matrix_world@v.co) for o in OBJ for v in o.evaluated_get(g).to_mesh().vertices]
            x0,x1,y0,y1=min(p.x for p in P)-.004,max(p.x for p in P)+.004,min(p.y for p in P)-.006,max(p.y for p in P)+.006
            boxes[n]=[round(100*v,2) for v in (x0,1-y1,x1-x0,y1-y0)]; r=s.render; r.film_transparent=True; r.use_border=r.use_crop_to_border=True; r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=x0,x1,y0,y1; r.resolution_percentage=170
            lib.render('o_'+n); json.dump(boxes,open(HERE+'boxes.json','w'),indent=0)
        print(n,round(time.time()-t,1),'s',flush=True)
