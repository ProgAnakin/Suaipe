"""building.py's plates (r/set_<name>.png) -> src/assets/kiosk/b-<name>.webp. Light and shade only: see building.py.
WebP keeps transparency without loss, so the grain of a render costs more than its picture: whatever is flat is smoothed first, edges stay,
and only the steps of transparency an eye could tell apart are kept (one is a third of a step of colour here)."""
from PIL import Image
import numpy as np, os, sys
H=os.path.dirname(os.path.abspath(__file__))+'/'; D=H+'../../../../src/assets/kiosk/'; INK=np.array([78,112,196])
def blur(a,s):
    r=int(s*3); k=np.exp(-.5*(np.arange(-r,r+1)/s)**2); k/=k.sum()
    for ax in (0,1): p=np.pad(a,[(r,r) if i==ax else (0,0) for i in (0,1)],mode='edge'); a=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),ax,p)
    return a
def smooth(a):
    out=a.copy()
    for s in (1.2,3,8,16): g=blur(a,s); w=(1-(blur(np.abs(a-g),s)-.8)/1.2).clip(0,1); out=out*(1-w)+g*w # the flatter it is, the wider it is smoothed
    return out
for n in sys.argv[1:] or 'window_a window_b match door niche'.split():
    i=Image.open(H+'r/set_'+n+'.png')
    if n=='niche': m=round(i.width*(.3-.05)/5); i=i.crop((m,m,i.width-m,i.height-m)) # the opening fills the picture
    o=np.asarray(i).astype(float); s=o[...,3]*np.where(o[...,0]>200,1,-1) # white = light, blue = shade
    W=int(os.environ.get('W','1000')) if n!='niche' else 600; size=(W,round(i.height*W/i.width))
    s=smooth(np.asarray(Image.fromarray(s.astype('float32')).resize(size,3)).astype(float))
    s=np.sign(s)*(np.abs(s)-3).clip(0)   # what is hardly there would show as a stain
    s=np.where(s>0,(s/5).round()*5,(s/3).round()*3); out=np.zeros(s.shape+(4,))
    light=blur((s>0).astype(float)*np.abs(s),1.2)/(blur(np.abs(s),1.2)+.01); out[...,:3]=255*light[...,None]+INK*(1-light[...,None]); out[...,3]=np.abs(s).clip(0,255)
    p=Image.fromarray(out.round().astype('uint8'),'RGBA')
    if n=='match': p.alpha_composite(Image.open(H+'r/b_match_line.png').convert('RGBA').resize(size,3)) # the line of glass
    f=D+'b-'+n.replace('_','-')+'.webp'; p.save(f,quality=int(os.environ.get('CQ','70')),method=6); print(n,p.size,round(os.path.getsize(f)/1024,1),'KB')
