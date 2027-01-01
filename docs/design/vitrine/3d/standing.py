"""The topics as things that stand in the building: the same models as the icons (assets.py), once more.

    python standing.py r_audio r_plain …      # r/app_r_<topic>.png, and …_s.png = with its shadow; then export_standing.py

Clear glass, put down on a floor seen like the podium's, with the shadow it really casts there"""
import assets as A
from assets import *
import bpy
from mathutils import Vector
# (tilt, roll, turn) of each piece, put down
DOWN=dict(sport=(math.pi/6,0,.62),audio=(0,0,.52),recovery=(0,-.32,-.4),travel=(0,0,.62),productivity=(0,.1,.42),wellness=(-.1,.28,.4),tech=(0,0,.5),style=(0,0,.42),plain=(0,0,.5))
def build(t,rot):
    keep=A.grp,A.dumbbell; A.grp=lambda r,x=0,z=0:keep[0](rot,0,0); A.dumbbell=lambda a,b,l,s,r:keep[1](a,b,l,s,rot)
    try: globals()['t_'+t]()
    finally: A.grp,A.dumbbell=keep
def r(t): # Q=.7 gives the app's 630×532
    build(t,DOWN[t]); s=bpy.context.scene
    for o in list(s.objects):
        if o.type in ('LIGHT','CAMERA'): bpy.data.objects.remove(o)
    bpy.context.view_layer.update(); D=bpy.context.evaluated_depsgraph_get()
    low=min((o.matrix_world@v.co).z for o in s.objects if o.type in ('MESH','CURVE') for v in o.evaluated_get(D).to_mesh().vertices)
    for o in s.objects:
        if o.type=='EMPTY' and not o.parent: o.location.z-=low
    s.render.resolution_x=int(900*Q); s.render.resolution_y=int(760*Q)
    d,z,H=30,4.3,3.55; cam((0,-d,z),(0,0,z),d*24/H,(0,(1.15-z)/H))
    light((-6.5,-3.2,9.5),(0,0,.8),3.4,950,'#ffffff'); light((5,-7,3),(0,0,1),4,160,'#dfeeff')
    render('app_r_'+t)
    p=plane(40,40,pbr('#dbe7f8',.6)); p.is_shadow_catcher=True; render('app_r_'+t+'_s')
if __name__=='__main__':
    os.makedirs(HERE+'r',exist_ok=True)
    for n in sys.argv[1:]: t0=time.time(); globals()[n[0]](n[2:]); print(n,round(time.time()-t0,1),'s',flush=True)
