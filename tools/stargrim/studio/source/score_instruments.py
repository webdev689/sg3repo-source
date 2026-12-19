"""Stargrim • The Hollow Orbit | Score, orchestrations and mastering

No instrument library, recording or reverb file is read. All articulations live here
and in score_voices.cpp. Tempo is 75 quarter notes/minute. Middle C = c4.
A note length is in beats, e.g. 'd4:1.5' is a dotted quarter. '-' is a rest.
Chords are spelled out from the bass upward. Instrument placement is -1 to +1.
"""
import os,ctypes,subprocess,zlib,tempfile
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import numpy as np
from scipy import signal, fft
from scipy.io import wavfile
from studio_paths import ROOT
OUT=ROOT/'masters'
QA=ROOT/'qa'

def load_voices():
    src = Path(__file__).with_name("score_voices.cpp")
    with tempfile.TemporaryDirectory(dir=ROOT / "compose") as build:
        lib = Path(build) / "score_voices.so"
        subprocess.run(["g++", "-std=c++17", "-O3", "-fPIC", "-shared", str(src), "-o", str(lib)], check=True)
        return ctypes.CDLL(str(lib))

voice = load_voices()
I=ctypes.c_int; D=ctypes.c_double; X=np.ctypeslib.ndpointer(dtype=np.float32,ndim=2,flags='C_CONTIGUOUS')
voice.section.argtypes=[X,I,I,D,D,D,D,D,I]
voice.struck.argtypes=[X,I,I,D,D,D,I]
voice.struck.restype=voice.section.restype=None
fs=48000
q=.80
def frames(sec):return round(fs*sec)
def pitch(name):
    if isinstance(name,(int,float)):return name
    return {'c':0,'d':2,'e':4,'f':5,'g':7,'a':9,'b':11}[name[0]]+12*(1+int(name[-1]))+{'':0,'b':-1,'#':1}[name[1:-1]]
def freq(n):return 440.*2**((pitch(n)-69)/12)
def seed(label):return zlib.crc32(str(label).encode())&0x7fffffff
def db(d):return 10**(d/20)
def rms(y):return np.sqrt(np.mean(np.square(y),dtype=np.float64)+1e-16)
def norm(y,level=1):return y*(level/rms(y))
def trace(level):return float(20*np.log10(max(level,1e-12)))
def filt(y,hz,typ='low',order=2):
    return signal.sosfilt(signal.butter(order,hz,btype=typ,fs=fs,output='sos').astype('f'),y.astype('f'),axis=0)
def noise(rng,n,l,h):
    return norm(filt(rng.standard_normal(n,dtype=np.float32),[l,h],'band'))
def stereo(a,p):return np.stack([a*np.sqrt(1-p),a*np.sqrt(1+p)],axis=1).astype('f')
def wrapadd(bus,y,t,level):
    pos=round(t*fs)%len(bus)
    n=len(y)
    i=0
    while i<n:
        span=min(n-i,len(bus)-pos)
        bus[pos:pos+span]+=y[i:i+span]*level
        i+=span;pos=0
def tick(seconds):return np.arange(frames(seconds),dtype='f')/fs
def fade(y,t=.082):
    a=frames(t)
    y[-a:]*=np.cos(.5*np.pi*np.arange(a,dtype='f')/a).reshape((-1,)+(1,)*(y.ndim-1))**2
    return y

# Source timbres at the conductor's stand. Dynamics are set before the room is printed.
sections={'strings':0,'horn':1,'choir':2,'brass':3,'bow':4,'sub':5,'cello':6,'breath':7}
releases=[.53,.19,.86,.16,.086,.34,.245,.16]
peaks={'piano':2.1,'bell':1.2,'rail':1.32}
def drum(name,f,rand,p):
    # Shell and membrane modes, a brief head drop, wood attack and shell air.
    rng=np.random.default_rng(rand)
    kind={'war':(1.72,54,.343),'tom':(1.02,92,.208),'rim':(.43,295,.085),
          'snare':(.49,211,.109),'kick':(.71,52,.148),'pin':(.19,844,.031),
          'march':(.34,154,.088),'slap':(.53,353,.13),'impact':(2.33,44,.503)}
    dur,f0,tail=kind[name]
    if f:f0=f
    f0*=1.+rng.uniform(-.044,.044)
    t=tick(dur);n=len(t);a=0.
    for i,(ratio,amp) in enumerate([(1,1.),(1.53,.57),(2.093,.33),(2.33,.25),(2.72,.22),(3.89,.19),(5.92,.115),(8.3,.06)]):
        beta=.33/(i+1)**.7
        h=2*np.pi*ratio*f0*(t+beta*.046*(1-np.exp(-t/.046)))
        a+=np.sin(h+rng.uniform(-.7,.7))*np.exp(-(1+.52*i)*t/tail)*amp
    stick=noise(rng,n,740,4900)
    wood=noise(rng,n,207,920)
    air=noise(rng,n,77,197)
    a+=.13*stick*np.exp(-t/.009)+.36*wood*np.exp(-t/.018)+.17*air*np.exp(-t/.12)
    if name in ['snare','march','slap']:
        wire=noise(rng,n,1100 if name=='snare' else 650,8000)
        a+=wire*.72*np.exp(-t/(.076 if name!='march' else .043))*(.83+.17*np.sin(2*np.pi*t*83))
        a+=noise(rng,n,250,1450)*.48*np.exp(-t/.06)
    if name=='pin':a=.22*a+.47*stick*np.exp(-t/.034)
    if name=='kick':a+=1.18*np.sin(2*np.pi*f0*(t+.037*(1-np.exp(-t/.024))))*np.exp(-t/.133)
    if name=='impact':a+=.24*noise(rng,n,33,570)*np.exp(-t/.56)+.5*np.sin(2*np.pi*39*(t+.132*(1-np.exp(-t/.26))))*np.exp(-t/.715)
    a=np.tanh(a*.94)*(1-np.exp(-t/.0018))
    return stereo(fade(a,.05),p)

def sweep(name,seconds,rand,p,f):
    # A reversed metal scrape, brushed snare roll, cymbal swell or room breath.
    rng=np.random.default_rng(rand)
    t=tick(seconds);n=len(t)
    y=np.zeros((n,2),'f')
    for k in [0,1]:
        if name=='wash':
            env=(t/seconds)**2.45*(1-np.exp(-(seconds-t)/.06))
            a=noise(rng,n,780,8200)+.6*noise(rng,n,220,900)
        elif name=='crash':
            env=(1-np.exp(-t/.009))*np.exp(-t/(seconds*.23))
            a=noise(rng,n,2400,10400)+.27*noise(rng,n,710,3300)
            for partial in [922,1148,1754,2408,2714,3337,3656,4122,7400]:
                a+=.14*np.sin(2*np.pi*t*partial*rng.uniform(.988,1.015))*np.exp(-t/1.6)
        elif name=='roll':
            env=(t/seconds)**1.7*(1-np.exp(-(seconds-t)/.027))
            a=noise(rng,n,830,4600)*(.78+.22*np.sin(2*np.pi*t*15))+.73*noise(rng,n,180,640)
        elif name=='scrape':
            env=(t/seconds)**1.85*(1-np.exp(-(seconds-t)/.019))
            a=noise(rng,n,440,2130)*.4
            for pf in [1.,1.497,2.76,4.15,5.71,6.23,11.3]:
                a+=np.sin(2*np.pi*f*pf*(t+.087*t*t/seconds)*rng.uniform(.991,1.015))/pf**.38
        elif name=='ghost':
            env=np.sin(np.pi*t/seconds)**2
            a=noise(rng,n,325,386)+.47*noise(rng,n,436,453)+.28*noise(rng,n,565,607)
            a+=.49*noise(rng,n,150,815)
        else:
            env=np.sin(np.pi*t/seconds)**1.6
            a=noise(rng,n,65,263)+.29*noise(rng,n,370,1550)
        y[:,k]=fade(a*env,.08)*np.sqrt(1+(2*k-1)*p)
    return norm(y)

# Each call is an individual player, section or gesture.
class Score:
    def __init__(self,key,bars,hall,tail):
        self.key=key;self.bars=bars;self.hall=hall;self.tail=tail
        self.n=frames(bars*4*q)
        self.r=np.random.default_rng(seed(key))
        self.direct=np.zeros((self.n,2),'f');self.fx=self.direct.copy()
        self.count=0
    def add(self,v,start,note,length,level,pan=0.,expression=.2,send=None,shift=None):
        if note=='-' or not level:return
        self.count+=1
        t=start*q
        t+=self.r.uniform(-.009,.009) if shift is None else shift
        hold=length*q
        f=freq(note) if note else 0
        rand=int(self.r.integers(1000000000))
        # Replace the previous hard-struck bell with a quiet octave-down
        # bowed response. A second breath partially masks the onset in the tail.
        if v=='bell':
            v='breath'
            f*=.5
            level*=.63
            expression=.33
        if v in sections:
            k=sections[v]
            n=frames(hold+releases[k])
            a=np.zeros((n,2),'f')
            voice.section(a,n,k,f,hold,1.,expression,pan,rand)
            a*=.848/min(1.4,max(.63,rms(a)))
            send0=[.67,.87,1.08,.74,.54,.043,.49,.82][k]
        elif v in peaks:
            dur=min(hold+.29,5.24)
            a=np.zeros((frames(dur),2),'f')
            voice.struck(a,len(a),{'piano':0,'bell':1,'rail':2}[v],f,min(hold*.51,peaks[v]),pan,rand)
            t0=tick(dur)
            a*=((1-np.exp(-t0/(.005 if v=='piano' else .0021)))).reshape(-1,1)
            a*=.95/rms(a[:frames(.14)])
            if v=='piano':
                felt=noise(np.random.default_rng(rand),len(a),380,2160)*np.exp(-t0/.021)*(1-np.exp(-t0/.001))
                a+=stereo(felt,pan)*.193
            fade(a,.155)
            send0=1.19 if v!='piano' else .69
        elif v in ['wash','roll','scrape','crash','air','ghost']:
            a=sweep(v,hold,rand,pan,f);send0=1.22
        else:
            a=drum(v,f or None,rand,pan);a*=.91/rms(a[:frames(.075)])
            send0=.18 if v=='kick' else .72 if v!='impact' else .415
        wrapadd(self.direct,a,t,level)
        wrapadd(self.fx,a,t,level*(send if send!=None else send0))
    def line(self,v,t,phrase,level,pan=0.,leg=.95,expression=.2,trans=0,send=None):
        for token in phrase.split():
            if token=='|':continue
            n,_,m=token.partition(':');dur=float(m or 1)
            if n!='-':
                for j,p in enumerate(n.split('/')):
                    self.add(v,t+j*.017,pitch(p)+trans,dur*leg,level*self.r.uniform(.91,1.06),pan,expression,send)
            t+=dur
        if t>4*self.bars+.01:raise ValueError((self.key,t,phrase))
        return t
    def hit(self,v,beats,level,pan=0.,n=0):
        for t in beats:
            if isinstance(t,tuple):pos,weight=t
            else:pos,weight=t,1
            self.add(v,pos,n,1,level*weight*self.r.uniform(.96,1.025),pan)
    def swell(self,v,start,duration,level,pan=0,n='d3'):
        self.add(v,start,n,duration,level,pan,shift=0)
    def finish(self,target):
        # Impulse response built at render time, with different first reflections
        # on either ear and frequency-dependent absorption in the late field.
        rng=np.random.default_rng(seed('room'+str(self.tail)))
        n=self.n
        t=tick(self.tail*1.12)
        wet=np.zeros_like(self.direct)
        mono=.5*(self.fx[:,0]+self.fx[:,1])
        for k in [0,1]:
            a=(.68*mono+.32*self.fx[:,k])
            noise0=rng.standard_normal(len(t),dtype=np.float32)
            ir=np.zeros(len(t),'f')
            for high,rt,amp in [(1000,1.,1.),(2900,.73,.73),(8500,.45,.33)]:
                ir+=filt(noise0,high)*np.exp(-t*6.9077/(self.tail*rt))*amp
            ir*=1-np.exp(-t/.036)
            ir=filt(ir,135,'high')
            ir*=.905/np.sqrt(np.sum(ir*ir))
            for i,g in enumerate([.31,-.156,.216,-.137,.12,.087,.049]):
                ir[frames(.007+.0097*i+rng.uniform(.001,.006))]+=g
            ir=np.pad(ir,(frames(.023),n-frames(.023)-len(t)))
            wet[:,k]=fft.irfft(fft.rfft(a)*fft.rfft(ir))
        mix=self.direct+self.hall*wet
        # Warm up filters with the end of the loop, then write exactly N samples.
        def filter_loop(x,hz,typ='low',order=2):
            return filt(np.concatenate([x[-fs:],x]),hz,typ,order)[fs:]
        mix=filter_loop(mix,27,'high',3)
        low=filter_loop((mix[:,0]-mix[:,1])*.5,128)
        mix[:,0]-=low;mix[:,1]+=low
        mix=filter_loop(mix,15100,'low')
        # Slow, bounded crest control, circular around the seam.
        env=np.sqrt(np.mean(mix.reshape(-1,480,2)**2,(1,2))+1e-9)
        w=signal.windows.hann(81);w/=w.sum()
        smooth=np.convolve(np.pad(env,40,mode='wrap'),w,'valid')
        curve=(np.maximum(smooth/rms(mix),1.03))**-.32
        a=np.interp(np.arange(n),np.arange(len(env))*480+240,curve,period=n).astype('f')
        mix*=a[:,None]
        mix=norm(mix,db(target))
        # Very soft analog knee, preserving low-level harmonics and headroom.
        mix=.72*np.tanh(mix/.72)
        mix=norm(mix,min(db(target),db(-2.95)*rms(mix)/np.max(np.abs(mix))))
        destination=OUT/(self.key+'.wav')
        c=np.round(mix*32767.).astype(np.int16)
        wavfile.write(destination,fs,c)
        return analyze(destination,self.count,self.tail)

def analyze(file,count=None,tail=None):
    rate,v=wavfile.read(file);u=v.astype('f')/32768.
    assert rate==fs and len(u)%frames(4*q)==0 and u.shape[1]==2
    assert np.isfinite(u).all()
    jump=np.max(np.abs(u[0]-u[-1]))
    typical=rms(np.diff(u,axis=0))
    rms3=np.sqrt(np.mean(u.reshape((-1,fs//10,2))**2,axis=(1,2)))
    mono=u.mean(1)
    true=max(np.max(np.abs(signal.resample_poly(u[:,i],4,1))) for i in [0,1])
    report={'seconds':len(u)/fs,'bars':int(len(u)/fs/(4*q)+.01),'gesture_count':count,'hall_t60_sec':tail,
       'rms_dbfs':round(trace(rms(u)),2),'peak_dbfs':round(trace(np.max(np.abs(u))),2),'true_peak_dbfs_x4':round(trace(true),2),
       'mono_loss_db':round(trace(rms(mono)/rms(u)),2),'seam_step_dbfs':round(trace(jump),2),
       'seam_vs_rms_derivative':round(float(jump/typical),3),
       'range_db_p90_p10':round(trace(np.percentile(rms3,90)/np.percentile(rms3,10)),2)}
    assert true<.86 and rms(mono)/rms(u)>.6 and jump<max(.026,typical*9) and np.max(np.abs(u))>.1,report
    return report
