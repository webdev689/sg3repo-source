"""Stargrim 15 • weapons, grenades and fire support.
The foley renderer builds 51 mono
PCM16 masters. All sources derive from pressure, contact and material models.
The optional --check flag writes scratch masters only, under run/gunpass in the output directory.
"""
from hashlib import sha256
import os, sys
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
import scipy.signal as dsp
from scipy.io import wavfile
from functools import lru_cache
from math import pi

FS=96000; RATE=48000
from studio_paths import ROOT as base
check='--check' in sys.argv
out=base/('run/gunpass' if check else 'masters')
qa=out if check else base/'qa'
out.mkdir(parents=True,exist_ok=True)
qa.mkdir(parents=True,exist_ok=True)
N=lambda x: round(FS*x)
T=lambda d: np.arange(N(d))/FS
db=lambda x: round(float(20*np.log10(max(1.e-10,x))),3)
rms=lambda x:np.sqrt(np.mean(x*x)+1.e-16)
def active(x):
    n=len(x)//480
    e=np.mean(np.square(x[:480*n].reshape(n,480)),axis=1)
    return np.sqrt(np.mean(e[e>=max(e)*.006]))
def truepeak(x):
    return np.max(abs(dsp.resample_poly(x,4,1)))
def contour(u,points):
    return np.interp(u,*zip(*points))
@lru_cache(None)
def filterbank(lo,hi):
    return dsp.butter(2,[lo,hi],btype='bandpass',fs=FS,output='sos')
def band(x,lo,hi):
    return dsp.sosfilt(filterbank(lo,hi),x)
def fade(x,n):
    n=min(len(x)//2,n)
    if n:x[-n:]*=np.cos(np.linspace(0,pi/2,n))**2
    return x
def normalized(x):
    return x/rms(x)

# Shells are excited by force histories, not note generators. Each tuple gives
# frequency, bandwidth and dry blend. Upper modes are intentionally broad and
# lossy. A hand, a sling and the magazine all absorb vibration in the receiver.
shells={
 'grip':[(121,108,1),(316,260,.46),(687,446,.21),(1460,1180,.09)],
 'well':[(194,129,.89),(496,172,.68),(838,457,.49),(1370,781,.4),(3410,1800,.23)],
 'lock':[(245,115,.81),(582,309,.87),(1194,460,.53),(2256,1048,.5),(4938,2400,.28)],
 'tray':[(126,67,.94),(239,99,.78),(470,194,.51),(994,428,.41),(1608,833,.28),(4250,2710,.17)],
 'deck':[(105,50,.88),(221,71,.91),(318,125,.79),(689,294,.54),(1460,516,.37),(2891,1260,.26)],
 'glass':[(188,81,.96),(478,213,.66),(964,287,.59),(1847,706,.47),(3770,1450,.25)]}
class Take:
    def __init__(self,name,duration):
        self.name=name
        self.d=duration
        self.x=np.zeros(N(duration))
        self.r=np.random.default_rng(int.from_bytes(sha256(('Raum 15 / '+name).encode()).digest()[:8],'big'))
        self.u=self.r.uniform
    def add(self,at,x,g=1):
        p=N(at);n=max(0,min(len(x),len(self.x)-p))
        if n:self.x[p:p+n]+=x[:n]*g
    def rand(self,t,lo,hi):
        pad=min(4300,round(FS/lo))
        return normalized(band(self.r.standard_normal(len(t)+pad),lo,hi)[pad:])
    def air(self,at,d,lo,hi,g,a=.001,f=.25,flutter=0,level=None):
        t=T(d)
        y=self.rand(t,lo,hi)
        curve=contour(t/d,level) if level else (1-np.exp(-t/a))*np.exp(-t/(f*d))
        if flutter:curve*=1+.44*np.tanh(self.rand(t,flutter*.29,flutter))
        self.add(at,fade(y*curve,min(2400,N(d*.15))),g)
    def shell(self,drive,mat,k):
        x=drive*.21
        for fc,w,v in shells[mat]:
            h=fc*self.u(.956,1.047)*k
            y=band(drive,max(52,h-.5*w*k),h+.5*w*k)
            x+=normalized(y)*v*self.u(.86,1.06)*rms(drive)
        return normalized(x)
    def contact(self,at,mat,v,k=1):
        # Finite travel to the stop, compression of the face, then pressure
        # rebounding through the action. Micro-slips share a single envelope.
        hardness={'lock':1.4,'well':1.,'glass':1.21,'grip':.47,'tray':.91,'deck':.77}[mat]*k
        d=.125/hardness
        t=T(d);du=t*hardness
        a=(1-np.exp(-du/.000135))*np.exp(-du/.011)
        slip=self.rand(t,285,9900)
        x=self.rand(t,101,4200)*a
        x+=slip*np.exp(-du/.0024)
        # Local grain and a flexure at the stop give the contact an edge
        # clearly separate from the displacement sound of the part in motion.
        attack=np.minimum(1,du/.000115)*np.exp(-du/.0039)
        self.add(at,slip*attack,v*.363)
        self.add(at,(slip*self.rand(t,71,160))*attack,v*.181)
        x+=2.1*(1-du/.0019)*np.exp(-du/.0013)
        x+=.63*self.rand(t,75,1060)*np.exp(-du/.022)
        self.add(at,fade(self.shell(x,mat,k),N(.019)),v*.32)
    def slide(self,at,d,mat,g,k=1,back=False):
        # Sliding force follows a curved travel with speed-dependent roughness.
        # The whole path is driven by one continuous grain field. No stamped teeth.
        t=T(d);u=t/d
        pressure=np.sin(pi*u)**.47
        speed=.18+np.sin(pi*(u**(.65 if back else 1.36)))**1.54
        phase=np.cumsum(speed)/FS
        raw=self.r.standard_normal(len(t))
        surface=np.interp(phase,t,raw)
        y=normalized(band(surface,111,5100 if mat!='grip' else 2300))
        normal=.8+.36*np.tanh(self.rand(t,9,43))
        driven=self.shell(y*normal,mat,k)
        z=.34*self.rand(t,50,390)*pressure
        z+=.108*self.rand(t,890,7820)*speed**1.46
        z+=.48*driven*(.21+.84*speed)
        self.add(at,z*pressure,g*.701)
    def fabric(self,at,d,g,reverse=False):
        path=[(0,0),(.23,.68),(.57,1),(.79,.31),(1,0)]
        if reverse:path=[(1-u,v) for u,v in path[::-1]]
        self.air(at,d,132,830,.59*g,flutter=38,level=path)
        self.air(at+.002,.968*d,642,4260,.27*g,flutter=85,level=path)
        self.air(at+.018*d,.884*d,2930,9800,.085*g,flutter=141,level=path)
    def piston(self,at,v,f=125,scale=1):
        # A seal buckles. Limit the travel to one positive and one negative lobe.
        t=T(.079*scale);u=t*f
        pulse=(1-np.exp(-u*29))*np.sin(2*pi*(u+.094*(1-np.exp(-4*u))))*np.exp(-u*1.28)
        self.add(at,pulse,v*1.36)
        self.air(at+.00045,.145*scale,69,450,.61*v,.0011,.14,45)
        self.air(at+.003,.135*scale,161,780,.23*v,.0015,.157,113)
    def jet(self,at,d,g,k=1):
        # Expanding compressed gas. Vent cross-section increases as pressure falls.
        self.air(at,d,141,730,.57*g,.004,.31,33)
        self.air(at+.003,d*.87,580,3310,.38*g,.003,.265,91)
        self.air(at+.001,d*.78,2110,9960,.264*g,.003,.201,113)
        self.air(at,d*.52,730*k,1220*k,.185*g,.009,.24,118)
    def surge(self,at,d,g,k=1):
        # Turbulence around a pressure-activated field. A sliding low-pass formant
        # comes from a deformed broadband source; the low winding is aperiodic.
        t=T(d);u=t/d
        f=(71+112*u**1.65)*k*(1+.087*np.tanh(self.rand(t,12,56)))
        env=contour(u,[(0,0),(.31,.43),(.68,.71),(.93,1),(1,0)])
        drive=np.sin(np.cumsum(f)*2*pi/FS+.68*self.rand(t,16,82))
        x=self.rand(t,104,381)+.64*drive+.47*drive*self.rand(t,348,1340)
        x+=.21*self.rand(t,970,2940)+.16*self.rand(t,2020,6650)
        self.add(at,x*env,g*.43)
    def report(self,at,g,k=1):
        # Asymmetric pressure front, gas recompression and hot wake. The two
        # fronts interact before downsampling. Fast upward edge at the shot gate.
        t=T(.044*k);u=t/(.00236*k)
        wave=(1-np.exp(-u*96))*(1-1.98*u)*np.exp(-u*1.71)
        wave+=.39*np.sin(2*pi*u*2.72)*np.exp(-u*2.77)
        self.add(at,wave,3.8*g)
        self.air(at,.049*k,1470,15800,1.08*g,.000064,.111,173)
        self.air(at+.00011,.083*k,820,4390,.89*g,.00016,.144,156)
        self.air(at+.00034,.134*k,231,1770,.85*g,.00027,.165,94)
        self.piston(at+.00061,1.13*g,111/k,k)
        self.air(at+.003,.241*k,64,396,.81*g,.0013,.174,38)
        self.air(at+.006,.318*k,107,865,.43*g,.003,.188,59)
        self.air(at+.014,.183*k,425,4300,.29*g,.003,.19,78)
    def body(self,at,d,g,k=1):
        # Far side of the muzzle: air column and delayed low-pressure wash.
        self.air(at,d,63,308,.71*g,.024,.194,28)
        self.air(at,d*.921,145,834,.43*g,.011,.228,52)
        self.air(at+.003,d*.712,642,2860,.24*g,.005,.227,67)
        self.air(at+.006,d*.58,2080,6730,.102*g,.003,.17,98)
    def print(self,split=None):
        # Mic capsule coupling and short diffraction around the weapon. The room
        # tail remains on the game bus. No fixed-delay train or imported responses.
        x=band(self.x,32,16250)
        body=band(x,103,880);close=band(x,145,8520)
        early=np.zeros(N(.02))
        for lo,hi,v in [(.00041,.0011,.102),(.0014,.0033,.109),(.0042,.0081,.097),(.009,.019,.071)]:
            start=N(lo);stop=N(hi)
            y=self.r.standard_normal(stop-start)*np.hanning(stop-start)
            early[start:stop]=v*y/np.linalg.norm(y)
        x=x+.156*body+dsp.fftconvolve(close,early)[:len(x)]
        # A short inertial edge conveys attack on low-volume playback,
        # independent of the quieter 2-4 kHz body of the event.
        edge=band(x,2800,11600)
        def detect(ms):
            decay=np.exp(-1/(ms*FS*.001))
            return np.sqrt(dsp.lfilter([1-decay],[1,-decay],x*x)+1e-9)
        rise=np.clip(detect(1.0)/detect(17)-1.06,0,1.21)
        x+=edge*(rise*.264+.043)
        x=x*(.178/active(dsp.resample_poly(x,1,2)))
        # Body distortion adds density through small speakers without flattening air.
        x=.816*np.tanh(x/.816)
        x=dsp.resample_poly(x,1,2)
        x[:9]*=np.sin(np.linspace(0,pi/2,9))**2
        fade(x,round(.012*RATE))
        if split:
            n=round(split*RATE)
            fade(x[:n],78)
            x[n:n+9]*=np.sin(np.linspace(0,pi/2,9))**2
        x*=min(.142/active(x),.666/truepeak(x))
        pcm=np.rint(x*32767+self.u(-.5,.5,len(x))+self.u(-.5,.5,len(x))).astype('<i2')
        pcm[0]=pcm[-1]=0
        if split:
            pcm[n-1:n+1]=0
            for part,b in [('magout',pcm[:n]),('seat',pcm[n:])]:
                save(self.name.replace('reload',part),b)
        save(self.name,pcm)

def spectral(x):
    # A bell forms a narrow, sustained ridge in the audible presence region.
    # Look for high, stationary energy as a share of each non-silent 40 ms window.
    n=1920
    frames=np.lib.stride_tricks.sliding_window_view(x,n)[::480]
    energy=np.mean(frames**2,axis=1)
    audible=energy>np.max(energy)*.001
    p=np.abs(np.fft.rfft(frames*np.hanning(n),axis=1))**2
    p/=np.sum(p,axis=1)[:,None]+1e-30
    ridge=p[:,39:399]+p[:,40:400]+p[:,41:401]
    s=np.mean(ridge[audible].max(axis=1))
    ridge[~audible]=0
    # An isolated bright transient is acceptable. A persistent whistle is not.
    strength=float(ridge.max())
    if len(ridge)>4:
        strength=float(np.lib.stride_tricks.sliding_window_view(ridge,5,axis=0).mean(axis=-1).max())
    return round(100*s,3),round(100*strength,3)

report={}
def save(name,pcm):
    p=out/(name+'.wav')
    wavfile.write(p,RATE,pcm)
    r,b=wavfile.read(p)
    assert r==RATE and np.array_equal(b,pcm) and b.ndim==1 and b.dtype==np.int16
    x=b/32768.
    level=active(x)
    phone=rms(dsp.sosfilt(dsp.butter(3,[190,8000],btype='bandpass',fs=RATE,output='sos'),x))/rms(x)
    peak=truepeak(x)
    assert x[0]==x[-1]==0 and abs(x.mean())<.001 and peak<.698 and .084<level<.19,(name,x.mean(),peak,level)
    assert name not in report
    onset=round(float(np.flatnonzero(abs(x)>.012)[0])*1000/RATE,2)
    mean,tone=spectral(x)
    assert tone<10.,(name,tone)
    report[name]=dict(frames=len(x),seconds=round(len(x)/RATE,5),activeDB=db(level),peak4xDB=db(peak),attackMS=onset,
                      phoneBandDB=db(phone),presenceRidgePercent=mean,sustainedRidgePercent=tone,sha256=sha256(p.read_bytes()).hexdigest())
