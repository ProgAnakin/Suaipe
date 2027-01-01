"""The glass and plaster pieces of the kiosk, one transparent PNG each (r/<name>.png); export.py turns them into src/assets/kiosk.

    python -m venv v && v/bin/pip install bpy shapely pillow
    Q=.3 SP=12 v/bin/python assets.py t_sport s_top          # drafts; Q=.9 SP=40 for the real thing (the S: Q=1.05), 5-60 s each
    v/bin/python export.py

Pieces: t_<topic>, t_plain, s_top, s_low, podium, slab_w, slab_b, mail, btn_main, btn_no, btn_yes. A new topic = one more t_ function."""
import time
from lib import *
Q=float(os.environ.get('Q','.9')); SP=int(os.environ.get('SP','40'))
def view(center,H=5.6,camz=1.8,d=14):
    lens=d*24/H; return cam((0,-d,camz),(0,0,camz),lens,(0,(center-camz)/H))
def dumbbell(mat,mat2,loc,s=1,rot=(0,0,0)):
    e=add(bpy.data.objects.new('e',None)); e.location=loc; e.rotation_euler=rot; e.scale=(s,)*3
    hexp=lambda r:round_poly([(r*math.cos(math.radians(60*i)),r*math.sin(math.radians(60*i))) for i in range(6)],r*.5) # six soft corners
    parts=[(circle(.13),1.5,0,mat2,.03)]
    for sx in (-1,1): parts+=[(hexp(.62),.36,sx*.62,mat,.1),(hexp(.46),.26,sx*.98,mat,.09)]
    for P,h,x,m,b in parts:
        o=shape(P,m,h,b,(x,0,0),(0,math.pi/2,0)); o.parent=e
    return e
def S3(mats,rim,x=0,y=1,z=2.2,s=1.7,depth=.32,bev=.09,rot=(math.pi/2,0,0),r=.007,sep=0):
    for i in (0,1):
        P=pts(i); dx=(-sep,sep)[i]
        shape(P,mats[i],depth,bev,(x+dx,y,z),rot,s)
        if rim: 
            o=tube(inset(P,.07),rim,r,(x+dx,y,z),rot,s,z=(depth/2+bev+.004))
def round_poly(P,rs,n=16):
    out=[]; N=len(P)
    for i,p in enumerate(P):
        r=rs[i] if isinstance(rs,(list,tuple)) else rs
        a=Vector(P[i-1])-Vector(p); b=Vector(P[(i+1)%N])-Vector(p); ua,ub=a.normalized(),b.normalized(); ang=ua.angle(ub); t=min(r/math.tan(ang/2),a.length*.499,b.length*.499); r2=t*math.tan(ang/2)
        p=Vector(p); c=p+(ua+ub).normalized()*(r2/math.sin(ang/2)); s=p+ua*t; e=p+ub*t; a0=math.atan2(*(s-c).yx); a1=math.atan2(*(e-c).yx); d=(a1-a0+math.pi)%(2*math.pi)-math.pi
        out+=[tuple(c+Vector((math.cos(a0+d*k/n),math.sin(a0+d*k/n)))*r2) for k in range(n+1)]
    return out
def glass2(): return grad('#4ccaff','#0a48d8',lo=-1,hi=.7,rough=.06,c3='#2a9dff'),grad('#041a6a','#0a46d8',lo=-.8,hi=1,rough=.06,c3='#35a6ff')
def lights2(): light((-5,-5,7),(0,0,1),1.6,400,'#fff4e4'); light((5,-4,4),(0,0,1.5),4,70,'#dfeeff'); light((0,-3,8),(0,1,0),5,60)
def rimB(): return pbr('#e2f8ff',.1,emit='#c9f2ff',estr=.8)
def ortho(w,h,H,world='#dfeaff',st=.7):
    s=reset(int(w*2*Q),int(h*2*Q),world,st,samples=SP); s.render.film_transparent=True
    c=cam((0,-12,0),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=max(H,H*w/h); c.data.sensor_fit='AUTO'
    light((-3,-5,6),(0,0,0),2,300,'#ffffff'); light((3,-6,-2),(0,0,0),3,60)
def torus(R,r,mat,a0,a1,loc,rot,n=48):
    c=bpy.data.curves.new('a','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=8; c.use_fill_caps=True; s=c.splines.new('POLY'); s.points.add(n)
    for k,q in enumerate(s.points): a=a0+(a1-a0)*k/n; q.co=(R*math.cos(a),R*math.sin(a),0,1)
    c.materials.append(mat); o=add(bpy.data.objects.new('a',c)); o.location=loc; o.rotation_euler=rot; return o
def bar(w,h,kind):
    """button outlines cut like each logo; units: 1 = 100 px"""
    k=h*.42
    if kind=='logo':  P=round_poly([(w/2,h/2),(-w/2,h/2),(-w/2,-h/2),(w/2-h*.62,-h/2)],[h*.2,h*.499,h*.499,h*.55])
    elif kind=='logo2': P=[(-x,-y) for x,y in bar(w,h,'logo')]
    return P
G=lambda:glass2()[0]; W=lambda:pbr('#e6eefc',.14,metal=.55,coat=.6)
def grp(rot,x=0,z=0):
    e=add(bpy.data.objects.new('e',None)); e.location=(x,0,z); e.rotation_euler=rot; return e
def put(e,*ps):
    for p in ps: p.parent=e
def obj(H=2.9): ortho(400,400,H)
def t_sport(): obj(3.1); dumbbell(G(),W(),(0,0,0),1.06,(.5,-.35,.75))
def t_audio():
    obj(2.9); e=grp((.1,.12,.5),z=-.1); m,w=G(),W(); put(e,torus(.9,.13,m,-.12,math.pi+.12,(0,0,.1),(math.pi/2,0,0)))
    for s in (-1,1): put(e,shape(rrect(.7,1.02,.34),m,.24,.1,(s*.96,0,-.4),(math.pi/2,0,math.pi/2)),shape(rrect(.56,.86,.27),w,.14,.05,(s*.74,0,-.4),(math.pi/2,0,math.pi/2)))
def t_recovery():
    from shapely.geometry import Point
    obj(3.15); m=Point(0,0).buffer(1.12,quad_segs=48).difference(Point(.56,.38).buffer(.9,quad_segs=48)).buffer(-.2,quad_segs=24).buffer(.2,quad_segs=24)
    e=grp((0,.1,-.45),x=.12); put(e,shape(list(m.exterior.coords)[:-1],G(),.36,.17))
def t_travel():
    obj(3.0); e=grp((.14,-.08,.6),z=-.06); m,w=G(),W()
    put(e,shape(rrect(1.7,1.75,.32),m,.62,.12,(0,0,-.24)),shape(rrect(.8,.7,.2),w,.1,.05,(0,0,.78)))
    for z in (.22,-.24,-.7): put(e,shape(rrect(1.2,.13,.06),w,.07,.028,(0,-.44,z)))
    for x in (-.55,.55): put(e,shape(circle(.13,48),w,.2,.04,(x,0,-1.22),(math.pi/2,0,math.pi/2)))
def t_productivity():
    obj(3.15); P=round_poly([(.55,1.25),(-.85,-.16),(-.1,-.16),(-.5,-1.25),(.87,.28),(.14,.28)],[.17,.17,.12,.17,.17,.12]); e=grp((0,.08,.42)); put(e,shape(P,G(),.46,.13,scale=1.02))
def t_wellness():
    obj(2.9); n=40
    L=[(-1.0+2.0*k/n,.62*math.sin(math.pi*(k/n)**.82)) for k in range(n+1)]+[(1.0-2.0*k/n,-.62*math.sin(math.pi*((n-k)/n)**.82)) for k in range(1,n)]
    e=grp((.1,.72,.38),z=.05); w=W(); from shapely.geometry import Polygon
    p=Polygon(L).buffer(.06,quad_segs=8).buffer(-.02); L=list(p.exterior.coords)[:-1]
    put(e,shape([(-x,y) for x,y in L][::-1],G(),.3,.15,scale=1.12))
    put(e,shape(rrect(2.1,.09,.04),w,.05,.03,(.2,-.32,0)))
    for x,a in ((-.42,.8),(-.05,.8),(.32,.8)):
        for s in (-1,1): put(e,shape(rrect(.46,.07,.03),w,.04,.024,(x-.13,-.32,s*.17),(math.pi/2,s*a,0)))
def t_tech():
    obj(3.0); e=grp((.42,-.12,.5)); m,w=G(),W(); put(e,shape(rrect(1.75,1.75,.32),m,.3,.12),shape(rrect(.92,.92,.18),w,.1,.05,(0,-.3,0)))
    for k in (-.5,0,.5):
        for s in (-1,1): put(e,shape(rrect(.44,.2,.09),w,.08,.045,(s*1.0,0,k)),shape(rrect(.2,.44,.09),w,.08,.045,(k,0,s*1.0)))
def t_style():
    obj(3.75); e=grp((.16,-.06,.42)); m,w=G(),W()
    lens=round_poly([(.62,.42),(-.6,.46),(-.52,-.3),(-.1,-.56),(.36,-.5),(.6,-.1)],[.24,.2,.34,.34,.34,.3])
    for s in (-1,1):
        P=lens if s>0 else [(-x,y) for x,y in lens][::-1]
        put(e,shape(P,m,.14,.09,(s*.74,0,0),scale=1.06)); put(e,shape(rrect(.13,1.5,.06),w,.07,.045,(s*1.34,.72,.34),(0,0,0)))
    put(e,torus(.2,.075,w,.15,math.pi-.15,(0,0,.12),(math.pi/2,0,0)))
def t_plain(): # a topic without an object of its own: a shopping bag, the shop itself
    obj(2.95); m,w=G(),W(); e=grp((.14,.06,.5),z=-.28)
    put(e,torus(.42,.075,w,0,math.pi,(0,.12,.82),(math.pi/2,0,0)),torus(.42,.075,w,0,math.pi,(0,-.2,.82),(math.pi/2,0,0)),shape(round_poly([(.78,.9),(-.78,.9),(-.92,-.95),(.92,-.95)],[.2,.2,.24,.24]),m,.66,.12))
def half(i):
    """one of the two pieces of the S, in its own picture: laid over each other they are the sculpture, moved apart it opens"""
    s=reset(int(1400*Q),int(1500*Q),'#cfe0f7',.62,samples=SP); s.render.film_transparent=True
    P=pts(i); at=(0,1.0,1.92); rot=(math.pi/2,0,0); shape(P,glass2()[i],.5,.09,at,rot,1.72); tube(inset(P,.07),rimB(),.007,at,rot,1.72,z=.344); lights2(); view(1.92,H=3.7)
def s_top(): half(0)
def s_low(): half(1)
def podium():
    s=reset(int(1500*Q),int(700*Q),'#cfe0f7',.62,samples=SP); s.render.film_transparent=True
    fl=plane(30,30,pbr('#dbe7f8',.55),(0,0,-.001)); fl.visible_camera=False; cyl(1.42,.34,pbr('#ffffff',.3,coat=.3,emit='#eaf2ff',estr=.24),(0,-1.1,.17),.05); lights2(); view(.12,H=1.75)
def slab_w():
    s=reset(int(900*Q),int(900*Q),'#cfe0f7',.62,samples=SP); s.render.film_transparent=True
    c=cam((0,-12,0),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=4.4
    shape(rrect(4,4,.5),pbr('#ffffff',.3,coat=.3,emit='#f4f8ff',estr=.42),.28,.1); light((-5,-5,5),(0,0,0),1.6,400,'#fff4e4'); light((5,-4,2),(0,0,0),4,70,'#dfeeff')
def slab_b():
    s=reset(int(900*Q),int(900*Q),'#cfe0f7',.62,samples=SP); s.render.film_transparent=True
    c=cam((0,-12,0),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=4.4
    P=rrect(4,4,.5); shape(P,grad('#38acff','#0a48d8',lo=-2.2,hi=2.2,rough=.1,c3='#2a9dff'),.28,.1); tube(inset(P,.12),rimB(),.011,z=.244); light((-5,-5,5),(0,0,0),1.6,400,'#fff4e4'); light((5,-4,2),(0,0,0),4,70,'#dfeeff')
def mail():
    ortho(560,460,2.6); e=grp((.12,-.07,.44)); m,w=G(),W()
    B=rrect(2.5,1.7,.24); put(e,shape(B,m,.26,.11))
    F=round_poly([(1.22,.82),(-1.22,.82),(0,-.3)],[.17,.17,.2])
    put(e,shape(F,m,.12,.06,(0,-.2,0)))
    R=round_poly([(1.02,.72),(-1.02,.72),(0,-.2)],[.12,.12,.16]); put(e,tube(R,pbr('#ffffff',.1,emit='#ffffff',estr=.9),.02,(0,-.325,0)))
    for s in (-1,1): put(e,shape(rrect(.66,.07,.03),w,.05,.03,(s*.8,-.25,-.47),(math.pi/2,s*.72,0)))
def plate(name,left,right,c3,rim,w):
    """a glass button bar: 864 or 424 wide, 150 high, cut at the logo's angle"""
    ortho(w+40,190,1.9); P=bar(w/100,1.5,'logo'); P=[(-x,-y) for x,y in P] if name=='yes' else P
    shape(P,grad(left,right,lo=-4 if name!='no' else -2,hi=4 if name!='no' else 2,rough=.1,c3=c3),.25,.255); tube(inset(P,.195),rim(),.011,z=.384)
def btn_main(): plate('main','#22b4ff','#0a45d6','#1f96ff',rimB,864)
def btn_no(): plate('no','#04134e','#0a3cc4','#1f8dff',rimB,424)
def btn_yes(): plate('yes','#22b4ff','#0a45d6','#1f96ff',rimB,424)
if __name__=='__main__':
    os.makedirs(HERE+'r',exist_ok=True)
    for n in sys.argv[1:]: t=time.time(); globals()[n](); render('app_'+n); print(n,round(time.time()-t,1),'s',flush=True)
