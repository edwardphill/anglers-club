# Paints the home page's picture: Mount Le Conte and the Smokies from above Pigeon Forge, in the muted greys, violets and
# browns of the region's early landscape painters. The land is real: public domain USGS elevations, from the Terrain Tiles
# open dataset on AWS. Light, smoke and brush strokes are ours; it isn't a copy of anyone's painting.
# pip install numpy scipy pillow opencv-python-headless; python3 scripts/make_smokies.py [work folder]
import os,sys
WORK=sys.argv[1] if len(sys.argv)>1 else "/tmp/smokies"; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","public","home")
os.makedirs(WORK,exist_ok=True); os.chdir(WORK)

# elevations
import math,io,os,urllib.request,numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
Z=12
def xy(lat,lon):
    n=2**Z; r=math.radians(lat); return (lon+180)/360*n,(1-math.asinh(math.tan(r))/math.pi)/2*n
x0,y0=xy(36.10,-84.10); x1,y1=xy(35.25,-83.0)
X0,Y0,X1,Y1=int(x0),int(y0),int(x1),int(y1)
def get(t):
    x,y=t; b=urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png",timeout=60).read()
    a=np.asarray(Image.open(io.BytesIO(b)).convert("RGB")).astype(float); return t,a[...,0]*256+a[...,1]+a[...,2]/256-32768
H=np.zeros(((Y1-Y0+1)*256,(X1-X0+1)*256),np.float32)
with ThreadPoolExecutor(8) as p:
    for (x,y),a in p.map(get,[(x,y) for x in range(X0,X1+1) for y in range(Y0,Y1+1)]): H[(y-Y0)*256:(y-Y0+1)*256,(x-X0)*256:(x-X0+1)*256]=a
np.savez("dem.npz",H=H,o=[X0,Y0]); print(H.shape,H.min(),H.max())

# the view
import numpy as np, math
from scipy.ndimage import map_coordinates, gaussian_filter
d=np.load("dem.npz"); H=d["H"]; X0,Y0=d["o"]; n=2**12
def px(lat,lon):
    r=math.radians(lat); return ((lon+180)/360*n-X0)*256,((1-math.asinh(math.tan(r))/math.pi)/2*n-Y0)*256
MPP=156543.03*math.cos(math.radians(35.65))/n
gy,gx=np.gradient(gaussian_filter(H,1.0),MPP)
flat=(np.hypot(gx,gy)<.004)
flat=gaussian_filter(flat.astype(np.float32),1.2)
def render(lat,lon,alt,az,fov,pitch,W,Ht,vex=1.6,far=75000):
    """alt: metres above ground. returns depth, elev, light, water for each pixel (nan depth=sky)"""
    cx,cy=px(lat,lon); g=map_coordinates(H,[[cy],[cx]],order=1)[0]; eye=(g+alt)
    f=(W/2)/math.tan(math.radians(fov/2)); ang=math.radians(az)+np.arctan((np.arange(W)-W/2+.5)/f)
    cosc=np.cos(ang-math.radians(az)); hor=Ht/2+math.tan(math.radians(pitch))*f
    dep=np.full((Ht,W),np.nan,np.float32); E=dep.copy(); L=dep.copy(); Wm=np.zeros((Ht,W),np.float32); PX=dep.copy(); PY=dep.copy()
    top=np.full(W,Ht,int); r=60.; cols=np.arange(W); rows=np.arange(Ht)[:,None]
    while r<far:
        X=cx+np.sin(ang)*r/MPP; Y=cy-np.cos(ang)*r/MPP
        h=map_coordinates(H,[Y,X],order=1,mode="nearest")
        ok=(X>1)&(Y>1)&(X<H.shape[1]-2)&(Y<H.shape[0]-2)
        z=r*cosc; drop=r*r/(2*6371000*1.15)
        y=hor-f*((h-drop-eye)*vex)/z
        yi=np.where(ok,np.clip(y,0,Ht),Ht).astype(int)
        new=yi<top
        if new.any():
            m=(rows>=yi)&(rows<top)
            c=np.nonzero(m)
            dep[c]=r; E[c]=h[c[1]]; PX[c]=X[c[1]]; PY[c]=Y[c[1]]
            top=np.minimum(top,yi)
        r+=max(6,r*.0022)
    m=~np.isnan(dep)
    a=map_coordinates(gx,[PY[m],PX[m]],order=1); b=map_coordinates(gy,[PY[m],PX[m]],order=1)
    return dict(dep=dep,E=E,m=m,gx=a,gy=b,w=map_coordinates(flat,[PY[m],PX[m]],order=1),PX=PX,PY=PY,hor=hor,az=az)

# the painting
import cv2
from scipy.ndimage import gaussian_filter as G
rng=np.random.default_rng(1849)
W,Hh=2400,1150
o=render(35.80,-83.55,250,165,48,1.5,W,Hh)
m=o["m"]
def noise(h,w,scale,ax=1.,oct=4,seed=0):
    r=np.random.default_rng(seed); out=0;amp=1;t=0
    for i in range(oct):
        s=scale/2**i; a=r.random((int(h/s)+3,int(w/(s*ax))+3)).astype(np.float32)
        out=out+amp*cv2.resize(a,(w,h),interpolation=cv2.INTER_CUBIC); t+=amp; amp*=.5
    return out/t
C=lambda h:np.array([int(h[i:i+2],16) for i in(0,2,4)],np.float32)/255
def ramp(t,stops):
    xs=[s[0] for s in stops]; cs=np.array([C(s[1]) for s in stops]); return np.stack([np.interp(t,xs,cs[:,i]) for i in range(3)],-1).astype(np.float32)
yy,xx=np.mgrid[0:Hh,0:W].astype(np.float32)
# sky: grey violet above, warm smoke at the ridge, long soft clouds
hz=.40*Hh; t=np.clip(yy/hz,0,1)
sky=ramp(t,[(0,"8E93A0"),(.35,"AAA9AE"),(.7,"CFC4B6"),(1,"E2D2BA")])
cl=noise(Hh,W,230,3.2,5,3); cl2=noise(Hh,W,120,4,4,9)
k=np.clip((cl-.47)*5,0,1)[...,None]*(1-t[...,None]*.6); sky=sky*(1-k*.62)+C("E6DCCB")*k*.62
k=np.clip((cl2-.55)*5,0,1)[...,None]*(1-t[...,None])*.5; sky=sky*(1-k)+C("7F8290")*k
glow=np.exp(-(((xx-W*.72)/(W*.26))**2+((yy-hz*.72)/(Hh*.17))**2))[...,None]*.6; sky=sky*(1-glow)+C("F1DDB6")*glow
# land
az=math.radians(165+75); lit=np.zeros((Hh,W),np.float32); lit[m]=np.clip(.42+1.25*(-o["gx"]*math.sin(az)+o["gy"]*math.cos(az)),0,1)
D=np.where(m,o["dep"],1e6).astype(np.float32); E=np.where(m,o["E"],0).astype(np.float32)
lit=np.clip(lit+(noise(Hh,W,60,1.5,4,5)-.5)*.35,0,1)
near=ramp(lit,[(0,"1F261F"),(.35,"36402F"),(.6,"5C5B3B"),(.82,"7C6A44"),(1,"9A7F52")])
aut=ramp(lit,[(0,"2C2122"),(.4,"5A3A30"),(.7,"7A4C36"),(1,"9C6C46")])
au=np.clip((noise(Hh,W,90,2,4,11)-.53)*7,0,1)[...,None]*.6; near=near*(1-au)+aut*au
far=ramp(lit,[(0,"464758"),(.4,"575666"),(.75,"6F6C7C"),(1,"8D858F")])
f=np.clip((D-3500)/8500,0,1)[...,None]**.8; land=near*(1-f)+far*f
haze=(1-np.exp(-D/30000))[...,None]*.9; land=land*(1-haze)+C("A2A1AE")*haze
# smoke lies in the low ground, thicker with distance, torn by noise
low=np.exp(-np.clip(E-330,0,None)/230); fog=low*(1-np.exp(-np.clip(D-2600,0,None)/4200))*(.55+1.15*noise(Hh,W,150,3.5,4,21))
fog=np.clip(G(fog,(5,16))*1.0,0,.93)[...,None]; land=land*(1-fog)+C("D3CCC8")*fog
base=np.where(m[...,None],land,sky)
vg=1-.16*np.clip((yy/Hh-.72)/.28,0,1)[...,None]; base=np.clip(base*vg,0,1).astype(np.float32)
nearland=cv2.dilate(m.astype(np.uint8),np.ones((61,61),np.uint8))>0
# paint: strokes laid big to small, following the slopes; paint thickness is kept and lit at the end
g=G(base.mean(-1),3); sx=G(cv2.Sobel(g,cv2.CV_32F,1,0,ksize=5),6); sy=G(cv2.Sobel(g,cv2.CV_32F,0,1,ksize=5),6)
th=np.arctan2(sy,sx)+np.pi/2; mag=np.hypot(sx,sy); wk=np.clip(mag/np.percentile(mag,60),0,1)
flow=(noise(Hh,W,300,3,2,31)-.5)*.9
th=np.where(m&(wk>.25),th,flow)
def brush(L,B,r):
    a=np.zeros((B,L),np.float32); br=cv2.GaussianBlur(r.random((B,1)).astype(np.float32),(1,3),0); a[:]=.35+.65*br/br.max()
    a*=.8+.2*cv2.resize(r.random((B,max(2,L//8))).astype(np.float32),(L,B))
    u=np.linspace(-1,1,L); v=np.linspace(-1,1,B)[:,None]; e=np.clip((1-np.abs(v)**3)*3,0,1)*np.clip((1-np.abs(u)**4)*2.2-r.random((B,1))*.5*(u>0),0,1); return a,e.astype(np.float32)
canvas=cv2.GaussianBlur(base,(0,0),22)*.93; hgt=np.zeros((Hh,W),np.float32)
def layer(B,L,n,op,jit,tol):
    global canvas,hgt
    ref=cv2.GaussianBlur(base,(0,0),B*.22); bank=[brush(L,B,rng) for _ in range(14)]; R=int(math.hypot(L,B)/2)+2
    err=np.abs(ref-canvas).sum(-1); pts=np.stack([rng.integers(0,Hh,n),rng.integers(0,W,n)],1)
    for y,x in pts:
        if tol and not nearland[y,x] and B<20: continue
        if tol and np.abs(ref[y,x]-canvas[y,x]).sum()<tol*(.3+rng.random()): continue
        a,e=bank[rng.integers(14)]; ang=math.degrees(th[y,x])+rng.normal(0,9); s=.7+.6*rng.random()
        M=cv2.getRotationMatrix2D((L/2,B/2),-ang,s); M[0,2]+=R-L/2; M[1,2]+=R-B/2
        ea=cv2.warpAffine(e,M,(2*R,2*R)); ha=cv2.warpAffine(a,M,(2*R,2*R))
        y0,y1,x0,x1=max(0,y-R),min(Hh,y+R),max(0,x-R),min(W,x+R); q=np.s_[y0-y+R:y1-y+R,x0-x+R:x1-x+R]; p=np.s_[y0:y1,x0:x1]
        al=(ea[q]*op*(.55+.45*ha[q]))[...,None]; col=ref[y,x]*(1+rng.normal(0,jit))+rng.normal(0,jit*.35,3)
        canvas[p]=canvas[p]*(1-al)+np.clip(col,0,1)*al; hgt[p]=hgt[p]*(1-ea[q]*.8)+ha[q]*ea[q]*.8
layer(46,150,9000,.8,.02,0); layer(26,90,26000,.75,.022,.05); layer(14,52,60000,.7,.028,.06); layer(8,30,60000,.6,.03,.1)
h=G(hgt,.8); lx=cv2.Sobel(h,cv2.CV_32F,1,0); ly=cv2.Sobel(h,cv2.CV_32F,0,1); rel=np.clip((lx+ly)*.05,-.09,.09)[...,None]
weave=(np.sin(xx*2*np.pi/4.2)*np.sin(yy*2*np.pi/4.2)*.007)[...,None]
out=np.clip(canvas*(1+rel)+weave,0,1); a=Image.fromarray((out*255).astype(np.uint8))
o=dict(optimize=True,progressive=True)
a.save(OUT+"/smokies-2400.jpg",quality=80,**o); a.resize((1400,671),Image.LANCZOS).save(OUT+"/smokies-1400.jpg",quality=80,**o)
a.crop((120,60,1220,1150)).resize((1000,991),Image.LANCZOS).save(OUT+"/smokies-phone.jpg",quality=78,**o)
