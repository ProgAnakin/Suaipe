from PIL import Image;import glob,os,numpy as np
for f in sorted(glob.glob('/home/user/Suaipe/public/products/*.png')):
    n=os.path.basename(f)[:-4];im=Image.open(f).convert('RGBA');a=np.array(im)[...,3]>24
    ys=np.where(a.sum(1)>3)[0];xs=np.where(a.sum(0)>3)[0]
    im=im.crop((xs[0],ys[0],xs[-1]+1,ys[-1]+1))
    if n in('echobox-riff','brevia-gopress','aeris-glow','nimbus-sip'): im.save(f'img/{n}.webp',quality=88)
    t=im.copy();t.thumbnail((200,170));t.save(f'img/t-{n}.webp',quality=84)
# foto opaca, como a app grava hoje (JPEG de fundo preto) e uma com fundo claro
o=Image.open('/home/user/Suaipe/public/products/brevia-gopress.png').convert('RGBA');bg=Image.new('RGBA',o.size,(236,236,234,255));bg.alpha_composite(o);bg.convert('RGB').resize((1024,571)).save('img/opaca.webp',quality=80)
l=Image.open('/home/user/Suaipe/src/assets/suaipe-logo.png').convert('RGBA');l=l.crop(l.getbbox());l.thumbnail((300,300));l.save('img/logo.webp',quality=92);print(l.size)
