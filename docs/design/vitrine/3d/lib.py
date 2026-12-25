"""A small Blender (bpy) kit: materials, extruded outlines, lights, cameras."""
import bpy, json, math, sys, os
from mathutils import Vector
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
CUT=HERE+'../../../../public/products/cut/'
L=json.load(open(HERE+'logo.json'))
def lin(h,a=1):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(a,)
def reset(w,h,world,strength=1,exposure=0,samples=72):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles
    c.device='CPU'; c.samples=samples; c.use_adaptive_sampling=True; c.adaptive_threshold=.03; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'
    c.max_bounces=8; c.transmission_bounces=6; c.transparent_max_bounces=12; c.sample_clamp_indirect=6; c.caustics_reflective=False; c.caustics_refractive=False
    s.render.resolution_x=w; s.render.resolution_y=h; s.view_settings.view_transform='Standard'; s.view_settings.exposure=exposure
    s.render.threads_mode='FIXED'; s.render.threads=4
    W=bpy.data.worlds.new('w'); s.world=W; W.use_nodes=True; b=W.node_tree.nodes.get('Background') or W.node_tree.nodes.new('ShaderNodeBackground')
    b.inputs[0].default_value=lin(world); b.inputs[1].default_value=strength
    return s
def add(o): bpy.context.scene.collection.objects.link(o); return o
def cam(loc,look,lens=60,shift=(0,0)):
    c=bpy.data.cameras.new('c'); c.lens=lens; c.sensor_fit='VERTICAL'; c.shift_x,c.shift_y=shift
    o=add(bpy.data.objects.new('c',c)); o.location=loc; o.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o; return o
def light(loc,look,size,power,color='#ffffff',size_y=None,cam_vis=False,gloss=True):
    l=bpy.data.lights.new('l','AREA'); l.energy=power; l.color=lin(color)[:3]; l.size=size
    if size_y: l.shape='RECTANGLE'; l.size_y=size_y
    o=add(bpy.data.objects.new('l',l)); o.location=loc; o.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=cam_vis; o.visible_glossy=gloss; return o
def pbr(color,rough=.3,metal=0,coat=0,trans=0,ior=1.45,emit=None,estr=0,sss=0):
    m=bpy.data.materials.new('m'); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; I=p.inputs
    I['Base Color'].default_value=lin(color); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal; I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.04
    I['Transmission Weight'].default_value=trans; I['IOR'].default_value=ior
    if sss: I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(.2,.2,.2)
    if emit: I['Emission Color'].default_value=lin(emit); I['Emission Strength'].default_value=estr
    return m
def grad(c1,c2,axis='X',rough=.12,coat=1,c3=None,lo=-1,hi=1,emit=0,trans=0):
    """glossy body whose colour runs from c1 to c2 along an object axis"""
    m=pbr(c1,rough,coat=coat,trans=trans); t=m.node_tree; N=t.nodes; K=t.links
    tc=N.new('ShaderNodeTexCoord'); sx=N.new('ShaderNodeSeparateXYZ'); mr=N.new('ShaderNodeMapRange'); cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.interpolation='EASE'
    mr.inputs['From Min'].default_value=lo; mr.inputs['From Max'].default_value=hi
    K.new(tc.outputs['Object'],sx.inputs[0]); K.new(sx.outputs[axis],mr.inputs['Value']); K.new(mr.outputs['Result'],cr.inputs[0])
    e=cr.color_ramp.elements; e[0].color=lin(c1); e[1].color=lin(c2)
    if c3: x=e.new(.5); x.color=lin(c2); e[-1].color=lin(c3)
    p=N['Principled BSDF']; K.new(cr.outputs[0],p.inputs['Base Color'])
    if emit: K.new(cr.outputs[0],p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value=emit
    return m
def pts(i): return [((x-256)/235,(256-y)/235) for x,y in L[i]]
def shrink(P,d):
    from shapely.geometry import Polygon
    b=Polygon(P).buffer(-d,quad_segs=12); b=b if b.geom_type=='Polygon' else max(b.geoms,key=lambda g:g.area); b=b.simplify(.0008); return list(b.exterior.coords)[:-1]
def shape(P,mat,depth=.16,bevel=.05,loc=(0,0,0),rot=(math.pi/2,0,0),scale=1,fill=True):
    P=shrink(P,bevel)
    c=bpy.data.curves.new('s','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH' if fill else 'NONE'; c.extrude=depth/2; c.bevel_depth=bevel; c.bevel_resolution=8
    for poly in (P if isinstance(P[0][0],(list,tuple)) else [P]):
        s=c.splines.new('POLY'); s.points.add(len(poly)-1)
        for q,(x,y) in zip(s.points,poly): q.co=(x,y,0,1)
        s.use_cyclic_u=True
    c.materials.append(mat); o=add(bpy.data.objects.new('s',c)); o.location=loc; o.rotation_euler=rot; o.scale=(scale,)*3
    bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.convert(target='MESH'); bpy.ops.object.shade_auto_smooth(angle=.9) if hasattr(bpy.ops.object,'shade_auto_smooth') else None; o.select_set(False)
    return o
def inset(P,d):
    n=len(P); out=[]
    area=sum(P[i][0]*P[(i+1)%n][1]-P[(i+1)%n][0]*P[i][1] for i in range(n)); sg=1 if area>0 else -1
    for i in range(n):
        a,b=P[i-3],P[(i+3)%n]; tx,ty=b[0]-a[0],b[1]-a[1]; k=math.hypot(tx,ty) or 1
        out.append((P[i][0]-sg*ty/k*d,P[i][1]+sg*tx/k*d))
    return out
def tube(P,mat,r,loc=(0,0,0),rot=(math.pi/2,0,0),scale=1,z=0):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=4
    s=c.splines.new('POLY'); s.points.add(len(P)-1)
    for q,(x,y) in zip(s.points,P): q.co=(x,y,z,1)
    s.use_cyclic_u=True; c.materials.append(mat); o=add(bpy.data.objects.new('t',c)); o.location=loc; o.rotation_euler=rot; o.scale=(scale,)*3; return o
def rrect(w,h,r,n=14):
    P=[]
    for cx,cy,a0 in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for k in range(n+1): a=math.radians(a0+90*k/n); P.append((cx+r*math.cos(a),cy+r*math.sin(a)))
    return P
def circle(r,n=96): return [(r*math.cos(2*math.pi*k/n),r*math.sin(2*math.pi*k/n)) for k in range(n)]
def plane(sx,sy,mat,loc=(0,0,0),rot=(0,0,0)):
    m=bpy.data.meshes.new('p'); m.from_pydata([(-sx/2,-sy/2,0),(sx/2,-sy/2,0),(sx/2,sy/2,0),(-sx/2,sy/2,0)],[],[(0,1,2,3)]); u=m.uv_layers.new()
    for l,c in zip(u.data,((0,0),(1,0),(1,1),(0,1))): l.uv=c
    m.materials.append(mat); o=add(bpy.data.objects.new('p',m)); o.location=loc; o.rotation_euler=rot; return o
def sweep(mat,y_back=3,width=30,h=14,r=1.6,front=-14):
    """studio floor curving into the wall"""
    P=[(front,0)]+[(y_back-r+r*math.sin(a),r-r*math.cos(a)) for a in [math.pi/2*k/24 for k in range(25)]]+[(y_back,h)]
    v=[(x*width/2,y,z) for y,z in P for x in (-1,1)]; f=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(P)-1)]
    m=bpy.data.meshes.new('w'); m.from_pydata(v,[],f); [setattr(p,'use_smooth',True) for p in m.polygons]; m.materials.append(mat); return add(bpy.data.objects.new('w',m))
def product(name,h,x=0,y=0,z=0,shadow=.42,glow=.92,tilt=0):
    img=bpy.data.images.load(CUT+name+'.webp'); w=h*img.size[0]/img.size[1]
    m=bpy.data.materials.new('i'); m.use_nodes=True; t=m.node_tree; N=t.nodes; K=t.links; N.clear()
    im=N.new('ShaderNodeTexImage'); im.image=img; im.interpolation='Cubic'; e=N.new('ShaderNodeEmission'); e.inputs[1].default_value=glow; tr=N.new('ShaderNodeBsdfTransparent'); mx=N.new('ShaderNodeMixShader'); o=N.new('ShaderNodeOutputMaterial')
    K.new(im.outputs[0],e.inputs[0]); K.new(im.outputs[1],mx.inputs[0]); K.new(tr.outputs[0],mx.inputs[1]); K.new(e.outputs[0],mx.inputs[2]); K.new(mx.outputs[0],o.inputs[0])
    p=plane(w,h,m,(x,y,z+h/2),(math.pi/2,tilt,0)); p.visible_diffuse=False
    if shadow:
        b=bpy.data.meshes.new('b'); import bmesh; bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=32,v_segments=16,radius=.5); bm.to_mesh(b); bm.free()
        o=add(bpy.data.objects.new('b',b)); o.scale=(w*shadow*2,w*shadow*.8,h*.5); o.location=(x,y+.02,z+h*.26); o.visible_camera=False; o.visible_glossy=False; o.visible_transmission=False; o.visible_diffuse=True
        b.materials.append(pbr('#101828',.9))
    return p
def cyl(r,h,mat,loc,bev=.04): return shape(circle(r),mat,h,bev,loc,(0,0,0))
def render(name): bpy.context.scene.render.image_settings.file_format='PNG'; bpy.context.scene.render.filepath=HERE+'r/'+name+'.png'; bpy.ops.render.render(write_still=True)
