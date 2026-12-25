import math,itertools
C=dict(noite='#001E60',azul='#004BAB',azul_press='#003B8E',vivo='#007CE9',ceu='#72DBF8',gesso='#F4F8FA',branco='#FFFFFF',tangerina='#FF8B52',coral='#FF8068',amarelo='#FFCB2E',ardosia='#40557F',linha='#6F86AB',erro='#B3261E',erro_f='#FDECEA',ok='#0B6B4F',futuro='#1F63BC',atencao_eq='#C16302',atencao_nova='#7A5600',atencao_f='#FFF2C7',erro_eq='#9C012C',certo_eq='#02906A',equipe='#045FBB')
def rgb(h):return [int(h[i:i+2],16)/255 for i in(1,3,5)]
lin=lambda c:c/12.92 if c<=.04045 else((c+.055)/1.055)**2.4
def L(h):
    r,g,b=map(lin,rgb(h));return .2126*r+.7152*g+.0722*b
def cr(a,b):
    x,y=sorted((L(a),L(b)),reverse=True);return (x+.05)/(y+.05)
def lab(h):
    r,g,b=map(lin,rgb(h));l=(.4122214708*r+.5363325363*g+.0514459929*b)**(1/3);m=(.2119034982*r+.6806995451*g+.1073969566*b)**(1/3);s=(.0883024619*r+.2817188376*g+.6299787005*b)**(1/3)
    return .2104542553*l+.7936177850*m-.0040720468*s,1.9779984951*l-2.4285922050*m+.4505937099*s,.0259040371*l+.7827717662*m-.8086757660*s
de=lambda a,b:100*math.dist(lab(a),lab(b))
P='''noite branco|noite gesso|noite ceu|noite tangerina|ardosia branco|ardosia gesso|branco azul|branco azul_press|branco vivo|branco noite|branco tangerina|ceu azul|ceu noite|linha branco|vivo branco|vivo noite|azul noite|tangerina azul|tangerina ceu|tangerina branco|erro branco|erro erro_f|ok branco|branco futuro|ceu branco|noite atencao_f|atencao_nova atencao_f|atencao_nova branco|noite coral|erro_eq branco|branco equipe'''
for p in P.split('|'):
    a,b=p.split();print(f'{a:13}{b:13}{cr(C[a],C[b]):6.2f}')
print('--- distancia OKLab x100');
for a,b in [('coral','erro'),('tangerina','erro'),('tangerina','atencao_eq'),('tangerina','atencao_nova'),('amarelo','atencao_nova'),('amarelo','atencao_eq'),('atencao_nova','erro_eq'),('atencao_nova','certo_eq'),('coral','erro_eq'),('tangerina','erro_eq')]: print(f'{a:13}{b:13}{de(C[a],C[b]):6.1f}')
