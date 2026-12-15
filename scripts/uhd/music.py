"""Original 120 bpm instrumental 'In the Light — Wuxi University'. All voices below are synthesized locally."""
from pathlib import Path
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve,resample_poly
from scipy.io import wavfile
from fractions import Fraction
import sys
p=Path('.build/uhd')
sr=48000
rng=np.random.default_rng(224)
ta=lambda d:np.arange(round(sr*d))/sr
t=ta(54); tau=np.pi*2
a=np.zeros((t.size,2));fx=a.copy();perc=a.copy();b=a.copy();amb=a.copy();voice=a.copy()
def filt(x,hz,mode='lowpass',n=2):
 return sosfilt(butter(n,hz,mode,fs=sr,output='sos'),x,axis=0)
def noise(x,lo,hi):
 y=filt(rng.normal(0,1,len(x)),[lo,hi],'bandpass')
 return y/max(.00001,np.std(y))
def add(bus,x,T,vol=1,pan=0,send=0):
 offset=round(T*sr);skip=max(-offset,0);offset=max(0,offset)
 x=x[skip:skip+len(bus)-offset]*vol
 if not len(x):return
 if x.ndim==1:x=x[:,None]*np.sqrt([1-pan,1+pan])
 bus[offset:offset+len(x)]+=x
 if send:amb[offset:offset+len(x)]+=x*send
def freq(n):return 440*2**((n-69)/12)
def osc(n,t):return t*tau*freq(n)
def env(x,atk,rel):
 return np.minimum(1,x/atk)**.82*np.minimum(1,np.maximum(0,(x[-1]-x)/rel))**1.3
def keys(n,T,vol=.12,pan=0,dur=1.9,bell=0):
 x=ta(dur);phi=osc(n,x)
 y=sum((np.sin(phi*h*(1+h*h*.00013))*v*np.exp(-x*(1.9+h*.78))) for h,v in [(1,1),(2,.43),(3,.21),(4,.17),(6,.085),(8,.02)])
 y+=.5*np.sin(phi*.9975)*np.exp(-x*2.1)
 if bell:y+=bell*np.sin(phi*2.782)*np.exp(-x*3.2)
 y+=noise(x,1850,6900)*np.exp(-x*54)*.045
 add(a,y*env(x,.004,.24),T,vol,pan,.49)
def synth(n,T,dur,vol=.115,pan=0):
 x=ta(dur+.33);phi=osc(n,x)+.14*np.sin(tau*5.5*x)+1.3*np.exp(-x*57)
 y=0
 for k in [1,1.004,.9961,1.009,.991]:
  ph=phi*k+rng.uniform(-.25,.25)
  y+=sum((np.cos(ph*i)*np.exp(-x*i*1.82)/i**1.19) for i in range(1,13))
 y=y*.195+.33*np.cos(.5*phi)*np.exp(-2*x)+.18*np.sin(phi*2+.6*np.sin(phi))*np.exp(-x*3.2)
 y*=env(x,.017,.36)
 add(a,y,T,vol,pan,.57)
 add(a,y,T+.375,.2*vol,-.46,.2);add(a,y,T+.75,.1*vol,.54,.3)
def pad(notes,T,vol=.04):
 x=ta(3.5)
 for i,n in enumerate(notes):
  phi=osc(n,x)
  for j,pan in enumerate([-.69,.69]):
   w=phi*(1+(1-2*j)*.0033)+rng.random()*6+.24*np.sin(2.31*x)
   q=np.sin(w)+.36*np.sin(w*2)+.24*np.sin(3*w)+.17*np.sin(4*w)+.07*np.sin(6*w)
   add(a,q*env(x,.73,1.48),T-.37,vol,pan,.29)
def bass(n,T,dur,vol=.18):
 x=ta(dur);ph=osc(n,x)+.12*np.exp(-x*32)
 y=np.tanh(1.32*np.sin(ph)+.37*np.sin(2*ph)+.18*np.sin(ph*3))
 add(b,y*env(x,.014,.065),T,vol)
def kick(T,V=1):
 x=ta(.42)
 y=np.sin(tau*(48*x+2.47*(1-np.exp(-x*46))+.195*(1-np.exp(-x*420))))*np.exp(-x*10)
 y+=noise(x,1250,2800)*.032*np.exp(-x*400)
 add(perc,np.tanh(1.39*y)*env(x,.0004,.13),T,.48*V)
def clap(T,V=1):
 x=ta(.33);sn=noise(x,970,9000)
 sn=sn*(.46*np.exp(-x*15)+.47*np.exp(-x*92)+.59*np.exp(-abs(x-.015)*226)+.42*np.exp(-abs(x-.027)*340))
 sn+=.85*np.sin(x*202*tau+np.exp(-x*120))*np.exp(-x*30)
 add(perc,sn*env(x,.001,.08),T,.115*V,.07,.21)
def hat(T,V=1,long=False):
 x=ta(.28);w=noise(x,5800,14600)
 add(perc,w*np.exp(-x*(22 if long else 60))*env(x,.002,.025),T,.05*V,rng.uniform(-.49,.49),.12)
def wind(T,span,vol,where=.58):
 x=ta(span);p0=x/span;shape=np.exp(-np.square((p0-where)*5))
 for i in [-1,1]:
  y=(noise(x,170,1150)*.7+noise(x,650,5800)*.26)*shape
  y+=.3*np.sin(tau*145*x+20*np.sin(p0*np.pi))*shape**2
  add(fx,y*env(x,.09,.21),T-span*where,vol,.47*i,.2)

F=(30,[49,54,57,61,68]);A=(33,[52,57,61,64,71]);D=(38,[50,54,57,61,64]);E=(28,[52,56,59,64,66]);B=(35,[50,54,59,61,66])
def section(chord,T,dur,gain):
 x=ta(dur+.52)
 for j,n in enumerate(chord):
  for l in [-1,1]:
   p=osc(n,x)*(1+rng.uniform(.002,.0053)*l)+rng.random()*6+.31*np.sin(31*x+j*3)+.5*np.sin(x*3+l)
   s=np.zeros_like(x)
   for h in range(1,13):
    s+=np.sin(h*p+rng.random()*.5)/(h**1.15)
   shape=env(x,.32,.53)*(.63+.37*np.sin(np.pi*(x/(dur+.52)))**2)
   add(a,s*shape,T-.12,gain,l*.78,.6)
def impact(T,v):
 x=ta(2.67)
 add(fx,(np.sin(tau*46.25*x-11*np.exp(-x*12))+.4*noise(x,51,115)+.14*noise(x,131,252))*env(x,.002,.68)*np.exp(-x*2),T,v*.195,0,.42)
 for i in [-1,1]:
  add(fx,(.3*noise(x,1450,12200)+.4*noise(x,4900,13900))*env(x,.015,.75)*np.exp(-x*2.4),T,.092*v,.73*i,.7)
def fall(T,d,g):
 x=ta(d)
 for l in [-1,1]:
  phi=osc(42,x)*(.996 if l==1 else 1.004)+4.2*np.sin(x*1.55)-3.9*x**2
  s=sum(np.sin(phi*k)/k**1.19 for k in range(1,13))
  add(fx,s*env(x,.042,1.2),T,g,l*.39,.47)
def rise(T,d,v):
 x=ta(d);q=x/d
 for side in (-1,1):
  p0=tau*freq(54)*d*(2**q-1)/np.log(2)
  u=sum(np.sin(k*p0*(1+.002*side))/k**1.1 for k in range(1,8))
  u+=.58*noise(x,600,9600)+.86*noise(x,220,530)
  add(fx,u*env(x,d*.98,.045)*q,T-d,v,side*.64,.23)
bars=[A,D,F,E,D,E, F,D,A,E,F,D,A,E,B,D,E,E, F,D,A,E,A,A]
for m,(rt,notes) in enumerate(bars):
 T=m*2;full=m in range(6,10) or m in range(12,15) or 18<=m<=21
 pad(notes,T,.025 if full else .021)
 if m!=23:
  bass(rt,T,2,.14 if full else .097)
  section(notes[:4],T,2,.027 if full or m in (4,5,15,16,21,22) else .012)
 if full or 2<=m<=5 or m==17:
  for j in range(4):
   if m==5 and j==3:break
   bass(rt,T+.19+j*.5,.28,.152 if full else .084)
   bass(rt+12,T+.175+j*.5,.186,.063)
   if j%2==1:bass(rt+12,T+.385+j*.5,.092,.055)
   for k in [0,1]:
    if k and j==0:continue
    synth(notes[(j*2+k)%4],T+.25*k+.5*j,.092,.069 if full else .048,(-1)**(j+k)*.35)
  if full:
   for j,i in enumerate([0,2,3,2,1,2,4,3]):
    keys(notes[i]+12,T+.25*j,.031 if j%2 else .022,.59*(-1)**j,.94,.14)
 if m in (2,3,4,5,17):
  for j in range(4):
   if m==5 and j==3:continue
   kick(T+j*.5,.5+j*.072+.075*(m-2 if m<6 else 0))
   if m in [4,5,17] and j%2:clap(T+j*.5,.68)
 if full:
  for j in range(4):
   kick(T+j*.5,1.1 if not j else .95)
   if j%2:clap(T+.5*j,1.1)
   hat(T+.25+.5*j,.9,True)
   hat(T+.385+.5*j,.32)
   if j==3 and m%2:hat(T+.123+.5*j,.46)
 if m in (5,9,14,17):
  for j in range(8):clap(T+(.52 if m==5 else 1)+j*.125,.09+j*.058)
 if m in [0,15,16,22]:kick(T)
# Pentatonic figure, reprised over the train and again on the final chord
for T,n,d in [(0,78,1.1),(.75,81,.6),(1.5,85,.75),(2.5,83,.5),(3,81,.6),(3.5,78,1.7),(6,76,1),(7,73,1),(8,69,1),(8.75,73,.75),(9.5,76,.5),(10,78,1),
 (12,78,.68),(12.75,81,.58),(13.5,85,1.25),(15,83,.45),(15.5,81,.5),(16,76,.72),(16.75,73,1.09),(18,71,.6),(18.75,73,.48),(19.5,76,.52),
 (20,78,.65),(20.75,81,.5),(21.5,85,.93),(22.5,88,.7),(23.5,85,.46),(24,81,1),(25,76,.48),(25.75,73,.55),(26.5,76,.51),(27.5,78,.48),(28,71,1),(28.75,73,.71),(29.5,76,.45),
 (30,78,1),(30.75,81,.62),(31.5,85,.98),(32.5,88,.71),(33.5,83,1),(36,78,.54),(37,81,.4),(37.5,85,1.23),(39,83,.49),(39.5,81,.41),(40,76,.74),(41,73,1.1),(42,71,.6),(42.75,73,.52),(43.5,76,.5),(44,81,2.4)]:
 bright=12<=T<30 or 36<=T<44
 keys(n,T,.072 if bright else .094,.11,2.5,.16)
 if bright:
  synth(n-12,T,d,.143)
  section([n-12,n],T,d,.024)
 else:keys(n-12,T,.046,-.22,2.45)
for T in [0,3.5,6.5,12,19.5,23.5,27.5,30,34,37,41,44]:
 impact(T,.63 if T in (6.5,23.5,27.5,37) else 1.03)
for T,d,V in [(3.64,2.35,.034),(6.4,1.32,.087),(8.31,1.18,.056),(10.6,1.94,.066),(12,1.11,.085),(15.15,1.7,.059),(17.55,1.2,.052),(19.5,1.8,.086),(23.5,1.61,.067),(27.5,1.85,.063),(30,2.08,.084),(34,1.29,.084),(37,1.08,.067),(41,2.06,.09),(44,2.7,.049)]:wind(T,d,V)
for T,d,v in [(3.5,2.8,.023),(30,3.4,.038)]:fall(T,d,v)
rise(11.54,3.55,.062);rise(19.45,1.9,.042);rise(29.95,2.44,.042);rise(36,2.4,.052);rise(43.97,2.6,.036)
x=ta(3.28);q=x/x[-1]
y=(np.sin(tau*356*x+45*np.sin(q*np.pi))*.21+noise(x,70,350)*.9+noise(x,1430,8000)*(.37+.12*np.sin(x*75)))*env(x,.64,.72)
add(fx,y*(1-q),33.89,.095,-.85);add(fx,y*q,33.89,.121,.86)
for pan in [-.77,.77]:
 x=ta(7.3);add(fx,(noise(x,400,1460)*.5+noise(x,2200,5300)*.26)*env(x,.44,.65),12,.025,pan)

# Weather sound design. Sound from the first distant rumble follows the timed native cloud flash.
for pan in [-.78,.78]:
 x=ta(10.55)
 amount=np.interp(x,[0,1.44,3.38,5,8.6,9.2,10.55],[0,.46,.50,1,1,.43,0])
 layer=(noise(x,670,3800)*.54+noise(x,190,1300)*.30+noise(x,3300,9600)*.29)
 add(fx,layer*amount*env(x,.32,.86),12,.074,pan)
 for i in range(172):
  dur=rng.uniform(.03,.11);q=ta(dur);u=rng.uniform(.7,9.35)
  drop=(np.sin(tau*rng.uniform(850,2530)*q*(1+1.93*q))*np.exp(-q*67)+noise(q,2600,6600)*np.exp(-q*139))*.5
  add(fx,drop*env(q,.001,.02),12+u,rng.uniform(.011,.029),pan,.19)
 q=ta(3.78)
 thunder=(noise(q,46,138)*.83+noise(q,103,436)*.18+noise(q,175,1250)*.07)
 thunder*=np.exp(-1.12*q)*(.68+.16*np.cos(14.3*q)+.16*np.sin(20.2*q))
 add(fx,thunder*env(q,.065,1.02),20.61+.06*pan,.215,pan,.55)
 q=ta(6.55)
 add(fx,noise(q,185,888)*env(q,2.5,1.98),22.88,.013,pan,.32)
# Airy, two-note birdsong and high piano notes reappear on the return to sun.
for tick,base,pan in [(.36,2430,-.62),(1.32,2570,.48),(5.7,2260,-.8),(8.62,2400,.53),(29.02,2240,-.56),(30.14,2550,.67),(32.3,2130,.26)]:
 for i in range(2):
  q=ta(.132+.07*i)
  tone=np.sin(tau*(base*q+195*q*np.sin(13*q)+3000*q*q-13800*q*q*q))
  add(fx,tone*env(q,.046,.115),tick+i*.185,.021,pan,.27)
for i,note in enumerate([88,85,81,76,73]):
 keys(note,5.87+i*.088,.044,(-1)**i*.5,1.7,.13)
for i,note in enumerate([76,81,85,88,92]):keys(note,23.92+i*.18,.053,(-1)**i*.48,2,.34)
for i,note in enumerate([57,61,64,73,76,81,88]):keys(note,44+i*.118,.068,(i-3)*.17,3.05,.12)
# The final ascent now has three extra bars. Sustain the map reveal, then resolve softly.
for t0,(root,chord) in [(46,D),(48,E),(50,A)]:
 pad(chord,t0,.026)
 bass(root,t0,2.05,.12)
 section(chord[:3],t0,2.33,.024)
 if t0<50:
  kick(t0,.67);kick(t0+1,.52)
 for i in range(4):keys(chord[[0,1,3,2][i]]+12,t0+i*.375,.039,(-1)**i*.4,1.73,.12)
wind(47.62,2.35,.042)
for t0,n in [(46,78),(46.75,81),(47.5,85),(48,83),(48.75,80),(49.5,76),(50,81),(50.75,85),(51.5,88)]:
 keys(n,t0,.082,.09,2.35,.22);keys(n-12,t0,.044,-.23,1.65)
impact(50,.38)
# reverb
x=ta(2.9);wet=np.zeros_like(a)
for i in range(2):
 ir=noise(x,225,7500)*np.exp(-3.23*x)*env(x,.047,1.05)
 ir[:1460]=0
 ir/=np.linalg.norm(ir)
 wet[:,i]=fftconvolve(amb[:,i],ir)[:len(a)]

pump=np.interp(t,[0,3.5,4,11.5,12,29.9,30,33.8,34,43.94,44,54],[0,0,.55,.7,1,1,0,0,.75,1,0,0])
pulse=1-.51*pump*np.exp(-np.mod(t,.5)*8)
breath=np.interp(t,[0,3.5,5,9,11.49,11.56,11.91,12,14.35,16.5,19.77,20.15,22.95,24,29.98,30,32,34,35.8,36,44,46,48,50,52,54],[.77,.78,.89,.94,.95,.1,.05,.8,.69,.73,.72,.39,.46,.85,1,.77,.86,.91,.85,1,1,.81,.9,.87,.66,0])
music=((a+.58*wet+b)*pulse[:,None]+perc)*breath[:,None]+fx*.88
def save(name,z):
 z=z*np.clip(t[:,None]/.012,0,1)*np.clip((54-t[:,None])/.135,0,1)
 peaks=np.max(abs(z),axis=0)
 z=filt(z,26,'highpass')
 z=np.tanh(z*1.6)*.945
 print(name,'peak',peaks,'rms',np.sqrt(np.mean(z**2)))
 wavfile.write(p/(name+'.wav'),sr,np.array(z*32767,dtype=np.int16))
save('score',music)

