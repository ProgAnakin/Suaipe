"""standing.py's pieces → src/assets/kiosk/r-<topic>.webp, all in one frame: the floor is at 82% of the height, the piece in the middle"""
from PIL import Image
import numpy as np, os
H=os.path.dirname(os.path.abspath(__file__))+'/'; D=H+'../../../../src/assets/kiosk/'
def L(n): return np.asarray(Image.open(H+'r/app_'+n+'.png').convert('RGBA')).astype(np.float32)/255
def save(a,n,q):
    a=a.copy(); a[...,:3]=np.where(a[...,3:]>0,a[...,:3]/np.maximum(a[...,3:],1e-4),0); i=Image.fromarray((a.clip(0,1)*255+.5).astype(np.uint8)); i.save(D+n+'.webp',quality=q,method=6,alpha_quality=80); print(n,i.size,round(os.path.getsize(D+n+'.webp')/1024,1),'KB')
def soft(ch,r):
    k=np.exp(-np.arange(-int(3*r),int(3*r)+1)**2/(2*r*r)); k/=k.sum(); f=lambda v:np.convolve(v,k,'same'); return np.apply_along_axis(f,0,np.apply_along_axis(f,1,ch)).astype(np.float32)
T='sport audio recovery travel productivity wellness tech style plain'.split()
for t in T:
    if not os.path.exists(H+'r/app_r_'+t+'.png'): continue
    a,s=L('r_'+t),L('r_'+t+'_s'); h,w=a.shape[:2]; free=1-a[...,3]
    veil=np.median(s[int(h*.86):int(h*.92),int(w*.02):int(w*.08),3]); sh=np.clip((s[...,3]-veil-.015)/(1-veil),0,1)*free # the room's own light also darkens the catcher a little: only the shadow stays
    x=np.linspace(0,1,w)[None]; y=np.linspace(0,1,h)[:,None]; sh=soft((sh*np.clip((1-x)/.16,0,1)*np.clip(x/.08,0,1)*np.clip((1-y)/.1,0,1)*(y>.5)).astype(np.float32),2.2)*.8
    o=np.zeros_like(a); al=a[...,3]; o[...,:3]=a[...,:3]*al[...,None]+np.array([24,52,140],np.float32)/255*(sh*(1-al))[...,None]; o[...,3]=al+sh*(1-al); save(o,'r-'+t,84)
