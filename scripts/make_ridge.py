# Draws public/ridge.svg, the flat color bands under the logo on the home page: the skyline of Mount Le Conte and the hills in
# front of it, seen from above Pigeon Forge. Each band is a real ridge line at its own distance, taller than life. Elevations are
# public domain USGS data from the Terrain Tiles open dataset on AWS.
# pip install numpy scipy pillow; python3 scripts/make_ridge.py [work folder]
import os,sys
WORK=sys.argv[1] if len(sys.argv)>1 else "/tmp/ridge"; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","public","ridge.svg")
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

# the skyline, one line for each band of distance
import numpy as np, math
from scipy.ndimage import map_coordinates
d=np.load("dem.npz"); H=d["H"]; X0,Y0=d["o"]; n=2**12
def px(lat,lon):
    r=math.radians(lat); return ((lon+180)/360*n-X0)*256,((1-math.asinh(math.tan(r))/math.pi)/2*n-Y0)*256
MPP=156543.03*math.cos(math.radians(35.65))/n
from scipy.ndimage import gaussian_filter1d as g1
cx,cy=px(35.80,-83.55); eye=map_coordinates(H,[[cy],[cx]],order=1)[0]+250
N=400; fov=math.radians(62); az=math.radians(170)+np.linspace(-fov/2,fov/2,N)
bands=[(13000,60000,2.2),(8200,13000,3),(5200,8200,4),(3000,5200,6),(1300,3000,9)]
out=[]
for a,b,s in bands:
    m=np.full(N,-9.); r=a
    while r<b:
        h=map_coordinates(H,[cy-np.cos(az)*r/MPP,cx+np.sin(az)*r/MPP],order=1,mode="nearest"); m=np.maximum(m,(h-eye-r*r/1.46e7)/r); r+=25
    out.append(g1(m,s))

# the drawing: farthest first
W=2400; x=np.linspace(0,W,N)
def band(o,stretch,base,color):
    y=base-(o-o.mean())*stretch; pts=list(zip(x[::3],y[::3]))+[(W,y[-1])]
    return f'<path fill="{color}" d="M'+"L".join(f"{a:.0f},{c:.1f}" for a,c in pts)+f'L{W},300L0,300Z"/>'
S=[(2900,118,"#EBC07A"),(1900,158,"#DB7B32"),(1900,196,"#A8321F"),(2300,238,"#1D5C63"),(2600,268,"#0F3D2E")]
open(OUT,"w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 40 {W} 260" preserveAspectRatio="none" width="{W}" height="260">'+"".join(band(o,*s) for o,s in zip(out,S))+"</svg>\n")
