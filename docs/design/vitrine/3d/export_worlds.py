"""rendered places -> the app's webp files + src/components/kiosk/places-boxes.json. python export_worlds.py [folder with the PNGs]"""
import sys,os,json
from PIL import Image,ImageEnhance
H=os.path.dirname(os.path.abspath(__file__))+'/'; R=(sys.argv[1] if len(sys.argv)>1 else H+'r')+'/'; APP=sys.argv[2] if len(sys.argv)>2 else H+'../../../../src/'; D=APP+'assets/kiosk/'
B=json.load(open(H+'boxes.json')); T='sport audio productivity wellness travel tech style recovery plain'.split(); tot=0
WARM=dict(sport=.62,productivity=.6,travel=.66,style=.66,wellness=.8)
def save(i,n,q):
    global tot
    i.save(D+n+'.webp',quality=q,method=6); s=os.path.getsize(D+n+'.webp')//1024; tot+=s; print(n,i.size,s,'KB')
def fit(i,w): return i if i.width<=w else i.resize((w,round(i.height*w/i.width)),3)
for t in T:
    if not os.path.exists(R+f'w_q_{t}.png'): continue
    save(fit(Image.open(R+f'w_q_{t}.png').convert('RGB'),2400),'w-'+t,80); o=Image.open(R+f'o_q_{t}.png').convert('RGBA'); 
    # blue glass in a warm light turns grey: give the logo's blue back to it
    if t in WARM: a=o.getchannel('A'); r,g,b=o.convert('RGB').split(); m=ImageEnhance.Brightness(ImageEnhance.Color(Image.merge('RGB',(r.point(lambda v:int(v*WARM[t])),g,b.point(lambda v:min(255,int(v*1.14)))))).enhance(1.25)).enhance(1.08); o=m.convert('RGBA'); o.putalpha(a)
    save(fit(o,1000),'o-'+t,86)
for n,m in (('welcome','room-morning'),('result','room-door'),('success','room-counter')):
    if os.path.exists(R+f'w_{n}.png'): save(fit(Image.open(R+f'w_{n}.png').convert('RGB'),2400),m,80)
for n in 'blue ice coral sun mint'.split():
    if os.path.exists(R+f'w_n_{n}.png'): save(fit(Image.open(R+f'w_n_{n}.png').convert('RGB'),700),'niche-'+n,80)
for n in ('yes','no'):
    if os.path.exists(R+f'w_d_{n}.png'): i=Image.open(R+f'w_d_{n}.png').convert('RGBA'); save(fit(i.crop(i.getbbox()),420),'disc-'+n,86)
json.dump({k[2:]:v for k,v in B.items() if k.startswith('q_')},open(APP+'components/kiosk/places-boxes.json','w'),indent=1); print('total',tot,'KB')
