"""r/rig_<topic>.npz (rig_bake.py) -> src/assets/kiosk/rig-<topic>.webp, the parts of the object side by side, and src/components/kiosk/rig-data.json, their
place, the depth of a grid over them and the matrix from the model to the picture. Prints how far the parts, put together again, are from the still.
    python export_rigs.py            (numpy, scipy, pillow)"""
import glob, json, os, sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, binary_erosion, distance_transform_edt
H=os.path.dirname(os.path.abspath(__file__))+'/'; ART=H+'../../../../src/assets/kiosk/'; DATA=H+'../../../../src/components/kiosk/rig-data.json'
S=560; CELL=20; RELIEF={'productivity':.3,'wellness':.3,'recovery':.5} # how much of its depth, beyond a flat plane, a part keeps (1 = all). A slab wants little: its straight edges stay straight when it turns
PAD=3; WIDE=1024; B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
def still(a,f): # the same crop and size as the still
    i=Image.fromarray((a*255+.5).astype('u1'),'RGBA'); cx,cy,h=f; w=int(np.ceil(h))+8; o=Image.new('RGBA',(2*w,2*w)); o.paste(i,(w-int(cx),w-int(cy))); d=w+cx%1,w+cy%1
    return np.asarray(o.resize((S,S),3,box=(d[0]-h,d[1]-h,d[0]+h,d[1]+h))).astype('f')/255
def spread(D,ok): # what is known goes on, softer and softer, into what is not
    out=np.where(ok[...,None],D,0); have=ok.copy(); dist=distance_transform_edt(~ok)
    for s in (1.5,4,10,24):
        w=blur(ok.astype('f'),s); v=np.stack([blur(np.where(ok,D[...,c],0),s) for c in range(3)],-1)/np.maximum(w,1e-6)[...,None]
        new=~have&(w>.04); out[new]=v[new]; have|=new
    soft=np.stack([blur(out[...,c],2) for c in range(3)],-1); return np.where(ok[...,None],D,soft)*np.exp(-dist/45)[...,None]
over=lambda top,under:np.concatenate([top[...,:3]*top[...,3:]+under[...,:3]*(1-top[...,3:]),top[...,3:]+under[...,3:]*(1-top[...,3:])],-1)
old=json.load(open(DATA)) if os.path.exists(DATA) else {}
for p in sorted(glob.glob(H+'r/rig_*.npz')):
    t=os.path.basename(p)[4:-4]; d=np.load(p); full=still(d['full'],d['frame']); parts=[still(a,d['frame']) for a in d['alone']]; n=len(parts); front=d['front']; out=[]
    for k,a in enumerate(parts):
        a=a.copy()
        if n>1:
            f=np.where(np.isnan(front),-9,front)
            e=np.isnan(front[k]); i=distance_transform_edt(e,return_indices=True); g=np.where(i[0]<5,f[k][tuple(i[1])],-9).reshape(S,2,S,2).transpose(0,2,1,3) # its soft outline belongs to the point beside it
            f=f.reshape(n,S,2,S,2).transpose(0,1,3,2,4)
            seen=(f[k]>=f.max(0)).all((-1,-2))&(a[...,3]>.99); seen=binary_erosion(seen,iterations=2)
            a[...,:3]=np.clip(a[...,:3]+spread(full[...,:3]-a[...,:3],seen),0,1)
            inner=binary_erosion(a[...,3]>.99,iterations=2); below=np.max([q[...,3] for q in parts[:k]],0)>.9 if k else inner; w=blur(inner.astype('f'),1.5)
            rim=~inner&(a[...,3]>0)&below&(w>.02); a[rim,:3]=(np.stack([blur(a[...,c]*inner,1.5) for c in range(3)],-1)/np.maximum(w,.02)[...,None])[rim] # alone, an outline mirrors the empty room: a pale line on the part behind
            if k: a[...,3]*=1-((f[:k].max(0)>g)&(g>-9)).mean((-1,-2)) # the slot a part behind comes out of
        out.append(a)
    whole=np.zeros((S,S,4),'f')
    for a in out: whole=over(a,whole) # premultiplied
    ref=np.asarray(Image.open(ART+f't-{t}.webp').convert('RGBA')).astype('f')/255; e=(whole[...,:3]+(1-whole[...,3:]))-(ref[...,:3]*ref[...,3:]+1-ref[...,3:])
    x=y=row=0; layers=[]; tiles=[]
    for a,z in zip(out,d['z']): # back to front
        ys,xs=np.where(a[...,3]>.004); c0,c1,r0,r1=(int(v) for v in (xs.min()//CELL,xs.max()//CELL+1,ys.min()//CELL,ys.max()//CELL+1)); x0,x1,y0,y1=c0*CELL,c1*CELL,r0*CELL,r1*CELL
        if x+x1-x0+2*PAD>WIDE: x=0; y+=row; row=0
        tiles.append((x+PAD,y+PAD,a[y0:y1,x0:x1]))
        ok=~np.isnan(z); i=distance_transform_edt(~ok,return_distances=False,return_indices=True); gy,gx=np.mgrid[:z.shape[0],:z.shape[1]]; A=np.stack([gx,gy,np.ones_like(gx)],-1)
        flat=A@np.linalg.lstsq(A[ok],z[ok],rcond=None)[0]; z=(flat+RELIEF.get(t,.8)*blur((z-flat)[tuple(i)],1.3))[r0+1:r1+2,c0+1:c1+2] # soft: a sharp step in depth would saw at the lines that cross it when the part turns. +1: the lattice starts one cell outside
        on=(a[y0:y1,x0:x1,3]>.004).reshape(r1-r0,CELL,c1-c0,CELL).any((1,3)).ravel(); on=np.append(on,np.zeros(-on.size%6,bool)).reshape(-1,6)@np.array([32,16,8,4,2,1]) # cells with nothing in them are not drawn
        q=np.clip(np.round((z+2)*1024),0,4095).astype(int).ravel()
        layers.append(dict(at=[c0,r0,c1-c0,r1-r0],tile=[int(x+PAD-x0),int(y+PAD-y0)],on=''.join(B64[v] for v in on),z=''.join(B64[v>>6]+B64[v&63] for v in q))); x+=x1-x0+2*PAD; row=max(row,y1-y0+2*PAD)
    size=(WIDE if n>1 else max(q[0]+q[2].shape[1]+PAD for q in tiles),y+row); atlas=Image.new('RGBA',size)
    for tx,ty,a in tiles: atlas.paste(Image.fromarray((a*255+.5).astype('u1'),'RGBA'),(tx,ty))
    atlas.save(ART+f'rig-{t}.webp',quality=86,alpha_quality=92,method=6); old[t]=dict(size=size,view=[round(float(v),4) for v in d['view'].ravel()],layers=layers)
    print(f"{t:13} {n} parts, atlas {size}, {os.path.getsize(ART+f'rig-{t}.webp')/1024:.0f} KB, grid {len(json.dumps(old[t]))/1024:.1f} KB, together vs still: rms {np.sqrt((e**2).mean())*255:.2f}/255, worst {np.abs(e).max()*255:.0f}")
json.dump(old,open(DATA,'w'),separators=(',',':'))
