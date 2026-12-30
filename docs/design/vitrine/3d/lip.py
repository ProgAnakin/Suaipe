"""After export.py: the render leaves a matte grey lip along the gap of the S, which reads as a second, dirty outline. Carry the glass's own blue over it (once per export)."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
D=os.path.dirname(os.path.abspath(__file__))+'/../../../../src/assets/kiosk/'
def lip(i,low):
    a=np.array(i.convert('RGBA')).astype(float); c=a[...,:3]; mx=c.max(-1); s=(mx-c.min(-1))/np.maximum(mx,1); inside=a[...,3]>200
    core=nd.binary_opening(inside&(s<.36)&(mx<224)&(mx>105),iterations=1)
    if low: core[1130:]=False                       # the side of the gap only, not the S's own foot
    m=inside&nd.binary_dilation(core,iterations=8)&(mx<228); clean=inside&~nd.binary_dilation(m,iterations=2)&(s>.6)
    y,x=nd.distance_transform_edt(~clean,return_distances=False,return_indices=True); f=c[y,x]; w=np.maximum(nd.gaussian_filter((m|clean).astype(float),14),1e-3)
    f=np.stack([nd.gaussian_filter(np.where(m|clean,f[...,k],0),14)/w for k in range(3)],-1)
    k=np.clip(nd.gaussian_filter(m.astype(float),1.6)*1.25,0,1)[...,None]*inside[...,None]; a[...,:3]=c*(1-k)+f*.92*k
    return Image.fromarray(a.clip(0,255).round().astype('uint8'))
for n in('s-top','s-low'): lip(Image.open(D+n+'.webp'),n=='s-low').save(D+n+'.webp',quality=84,method=6)
