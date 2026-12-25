"""PNG → the app's webp files; the soft blue shadow of the showroom is baked in, so the iPad has no filter to compute"""
from PIL import Image,ImageFilter,ImageChops,ImageEnhance
import os
H=os.path.dirname(os.path.abspath(__file__))+'/'; D=H+'../../../../src/assets/kiosk/'; os.makedirs(D,exist_ok=True)
def L(n): return Image.open(H+'r/'+n+'.png').convert('RGBA')
def pad(i,l,t,r,b): o=Image.new('RGBA',(i.width+l+r,i.height+t+b)); o.paste(i,(l,t)); return o
def shadow(i,dx,dy,blur,op,col=(38,78,170),sy=1):
    a=i.getchannel('A'); a=ImageChops.offset(a,dx,dy) if sy==1 else a; a=a.filter(ImageFilter.GaussianBlur(blur)).point(lambda v:int(v*op)); s=Image.new('RGBA',i.size,col+(0,)); s.putalpha(a); s.alpha_composite(i); return s
def save(i,n,q=88): i.save(D+n+'.webp',quality=q,method=6); print(n,i.size,os.path.getsize(D+n+'.webp')//1024,'KB')
for t in 'sport audio recovery travel productivity wellness tech style plain'.split():
    i=L('app_t_'+t); b=i.getbbox(); i=i.crop(b); m=max(i.size); o=Image.new('RGBA',(m,m)); o.paste(i,((m-i.width)//2,(m-i.height)//2)); save(o.resize((560,560),3),'t-'+t)
A,B=L('app_s_top'),L('app_s_low'); u=ImageChops.lighter(A.getchannel('A'),B.getchannel('A')).getbbox() # both halves in the same frame: laid over each other they fit
for i,n in ((A,'s-top'),(B,'s-low')): i=pad(i.crop(u),110,140,250,230); i=shadow(shadow(i,96,64,58,.38),20,24,18,.22); save(i.resize((round(i.width*.8),round(i.height*.8)),3),n,84)
p=L('app_podium'); p=p.crop(p.getbbox()); w,h=p.size; o=pad(p,60,10,140,110)
from PIL import ImageDraw
g=Image.new('L',o.size); d=ImageDraw.Draw(g); d.ellipse((60+w*.03,10+h*.62,60+w*1.05,10+h*1.13),fill=150); g=g.filter(ImageFilter.GaussianBlur(26)); sh=Image.new('RGBA',o.size,(38,78,170,0)); sh.putalpha(g); sh.alpha_composite(o); save(sh,'podium')
for n,m in (('slab_w','card'),('slab_b','card-back')): i=L('app_'+n); save(i.crop(i.getbbox()),m)
for n,m in (('app_btn_main','btn-main'),('app_btn_no','btn-no'),('app_btn_yes','btn-yes')): i=L(n); i=i.crop(i.getbbox()); k=300/i.height; i=i.resize((round(i.width*k),300),3); a=i.getchannel('A'); i=ImageEnhance.Brightness(i.convert('RGB')).enhance(.93); i.putalpha(a); save(i,m)
i=L('app_mail'); i=i.crop(i.getbbox()); k=700/i.width; i=i.resize((700,round(i.height*k)),3); save(shadow(pad(i,20,20,90,70),30,26,20,.42),'mail',86)
