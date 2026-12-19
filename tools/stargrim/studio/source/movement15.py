"""Worn militia kit.
All excitations, resonators, impacts and textures are authored here. No sound inputs.
The master clock is 96 kHz. The printed delivery clock is 48 kHz.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
from functools import lru_cache
import zlib
import numpy as np
from scipy import signal as sig
from scipy.io import wavfile
from studio_paths import ROOT
SR=96000
R=SR//2
N=lambda t: round(t*SR)
def ts(d): return np.arange(N(d))/SR
def rms(y):return np.mean(y*y)**.5
def unit(y):return y/(rms(y)+1e-12)
def db(y):return 20*np.log10(max(1e-9,y))
@lru_cache(None)
def band(lo,hi):
    return sig.butter(3,(lo,hi),fs=SR,btype='bandpass',output='sos')
def filt(x,lo,hi):return sig.sosfilt(band(lo,hi),x)
def window(t,attack,decay):
    # Smooth rising edge. Avoid stimulating the same leading sample in each layer.
    y=(1-np.exp(-t/attack))**1.7*np.exp(-t/decay)
    return y/(y.max()+1e-12)
def gesture(t,curve):
    a,b=np.array(curve).T
    u=np.clip((t/t[-1]-a[0])/(a[-1]-a[0]),0,1)
    j=np.clip(np.searchsorted(a,u)-1,0,len(a)-2)
    frac=(u-a[j])/(a[j+1]-a[j])
    return b[j]+(b[j+1]-b[j])*frac**2*(3-2*frac)
def bell(t,center,rise,fall):
    return np.exp(-.5*((t-center)/np.where(t<center,rise,fall))**2)
def shade(y,ms=3):
    n=min(N(ms*.001),len(y)//3)
    y[-n:]*=np.linspace(1.,0.,n)**2
    return y
class Rig:
    def __init__(self,k,d):
        self.key=k
        self.rng=np.random.default_rng(zlib.crc32(('Militia 15 '+k).encode()))
        self.y=np.zeros(N(d))
        self.r=self.rng.uniform
    def mix(self,when,x,g):
        a=N(when); n=min(len(self.y)-a,len(x))
        if n<=0:return
        self.y[a:a+n]+=x[:n]*g
    def noise(self,t,lo,hi):
        pad=max(N(.012),N(2/lo))
        return unit(filt(self.rng.standard_normal(len(t)+pad),lo,hi)[pad:])
    def drift(self,t,rate,amt):
        # Velocity of fabric and changes in surface compliance are correlated,
        # but no regular stick-slip repetition is imposed on the gesture.
        change=self.noise(t,rate*.45,rate*1.5)
        return 1+amt*np.tanh(change)
    def rub(self,when,length,curve,level,material=1,force=1):
        t=ts(length)
        env=gesture(t,curve)
        pressure=env*self.drift(t,14,.42)*self.drift(t,56,.25)
        def grain(a,b):
            return self.noise(t,a*material,b*material)
        # A brushed canvas jacket. Faster movements expose the fine face of
        # the weave. The underside is softer and dulls the final fold.
        undershirt=grain(112,410)*.43+grain(348,885)*.50
        face=grain(772,1810)*.52+grain(1680,4020)*.32+grain(4220,9100)*.124
        edge=self.drift(t,104,.49)*face
        y=pressure*undershirt+edge*pressure**1.48*force*.81
        self.mix(when,shade(y),level)
    def compression(self,when,level,k=1.,rate=1.,grip=.68):
        # Flattening heel cavity and worn foam. Three non-harmonic thuds
        # with a changing loaded area, under a single broadband pressure pulse.
        t=ts(.238*rate);w=t/rate
        lobe=window(w,.0027,.031)
        cavity=np.zeros_like(t)
        for hz,amp,contact in [(78,.38,.008),(124,.35,.017),(217,.19,.013),(308,.13,.007)]:
            freq=hz*k*self.r(.88,1.12)
            phase=t+.78*contact*rate*(1-np.exp(-w/contact))
            jitter=self.r(.025,.065)*np.tanh(self.noise(t,24,86))
            cavity+=amp*np.sin(2*np.pi*(freq*phase+jitter)+self.r(0,1.7))*np.exp(-w*freq*.058)
        wool=self.noise(t,62*k,209*k)*.46+self.noise(t,150*k,354*k)*.41+self.noise(t,315*k,623*k)*.255
        material=(self.noise(t,425,1360)*.25+self.noise(t,1300,2580)*.152+self.noise(t,2200,5280)*.092)
        pressure=window(w,.0017,.016)*material*grip+self.noise(t,82,277)*.16*window(w,.010,.041)
        self.mix(when,shade(lobe*(cavity+wool)+pressure),level)
    def deck(self,when,level,scale,angle):
        # Strike a stiffened plate through a pad. Lateral strike position and
        # distance to a weld control the family of bending modes. Steel response
        # is heavily loaded by the sole, so the metallic body ends with the step.
        t=ts(.329)
        x=angle; z=self.r(.27,.72)
        tone=np.zeros_like(t)
        for m in range(1,8):
            for n in range(1,6):
                hz=(38+17.3*(m*m+1.65*n*n))*self.r(.979,1.026)*scale
                if hz>1510:continue
                shape=np.sin(m*x*np.pi)*np.sin(n*z*np.pi)
                life=(.073/(1+(hz/434)**1.34)+.007)*self.r(.8,1.14)
                amp=shape*self.r(.53,1.03)/(1+(hz/635)**1.38)
                tone+=amp*np.cos(2*np.pi*hz*t+self.r(-1.1,1.1))*np.exp(-t/life)
        # Convolving with direct and later force prevents identical bright taps.
        drive_t=ts(.025)
        driver=self.noise(drive_t,85,2060)*window(drive_t,.0015,.004)
        bend=sig.fftconvolve(driver,tone)[:len(t)]
        bend/=rms(bend[:N(.039)])+1e-9
        diffuse=(self.noise(t,142,469)*.46+self.noise(t,407,1000)*.45+self.noise(t,966,2160)*.28)*window(t,.002,.041)
        steel=(self.noise(t,1320,3680)*.29+self.noise(t,4210,7040)*.13)*window(t,.0014,.013)
        # The underside of the plate arrives late. There is enough air behind
        # it for the floor to sound hollow without a sustained chime.
        edge=self.noise(t,222,460)*.25+self.noise(t,410,796)*.19
        underside=edge*window(t,.018,.070)
        self.mix(when,shade(bend*.53+diffuse+steel+underside),level)
    def bed(self,when,length,v,p,loose=1):
        # A moving patch of soil breaks down under the tread. Correlated grains
        # form a *continuous* shifting crust. No independent click one-shots.
        t=ts(length)
        load=gesture(t,p)*self.drift(t,44,.44)
        shift=self.drift(t,110,.55)
        coarse=self.noise(t,98,431)*.36+self.noise(t,343,866)*.35
        mid=self.noise(t,739,1690)*.33+self.noise(t,1472,3300)*.155
        grit=self.noise(t,3170,5620)*.13+self.noise(t,5020,9560)*.082
        mass=coarse*load+(mid+.76*grit)*load**1.3*loose*shift
        self.mix(when,shade(mass,7),v)
    def crust(self,when,length,g,drag):
        # Compressive failure of adjacent soil grains. Several hundred tiny
        # pressure releases, each sharing a common varying normal load. The
        # modes are broad, inharmonic and damped within a few milliseconds.
        t=ts(length)
        squeeze=gesture(t,[(0,0),(.067,.5),(.22,1),(.33,.84),(.51,.68),(.74,.37),(1,0)])
        squeeze*=self.drift(t,23,.28)*self.drift(t,73,.47)
        x=np.zeros_like(t)
        for lo,hi,density,level in [(392,1050,1300,.69),(1150,2480,1810,.52),(2360,5850,3470,.36),(4370,9300,4920,.125)]:
            pops=np.zeros_like(t)
            indices=self.rng.integers(0,len(t),round(density*length))
            np.add.at(pops,indices,self.rng.normal(size=len(indices)))
            texture=unit(filt(pops,lo,hi))
            x+=level*np.tanh(texture*.9)
        self.mix(when,shade(x*squeeze,9),g*(1+drag*.4))
    def boot(self,when,level,surface,take):
        # heel pressure, contact transition duration, ball pressure, sole
        # stiffness, forefoot slip, webbing level, distance from bulkhead
        heel,duration,toe,stiff,slip,gear,angle=[
            (1.07,.043,.53,.94,.23,.21,.38),
            (.84,.038,.79,1.06,.39,.19,.55),
            (1.0,.053,.62,.985,.27,.29,.72),
            (.91,.031,.73,.90,.48,.18,.46),
            (.89,.040,.66,1.01,.36,.235,.61),
            (.70,.037,.95,1.05,.42,.19,.21),
        ][take]
        # Damping on a broken surface broadens the leading edge.
        firmness={'steel':1.12,'grit':.74,'rubber':.98}[surface]
        self.compression(when,level*heel,stiff,1/firmness,.63*firmness)
        self.compression(when+duration,level*toe,stiff*1.14,.97/firmness,.52*firmness)
        t=ts(.233)
        roll=bell(t,.84*duration,.35*duration,.044)*window(t,.001,.105)
        slipVel=(self.noise(t,203,559)*.6+self.noise(t,500,1270)*.49+self.noise(t,1350,3670)*.25)
        # Tie the two contact patches together with rubber under shear.
        self.mix(when,roll*slipVel,level*(.39+slip*.58))
        if surface=='steel':
            self.deck(when+.001,level*.643,self.r(.9,1.12),angle)
            self.deck(when+duration,level*.211*toe,self.r(.95,1.06),angle+.039)
            self.rub(when+.018,.150,[(0,0),(.13,.8),(.4,1),(.86,.09),(1,0)],slip*.22*level,.81)
        elif surface=='grit':
            self.crust(when+.002,.219+slip*.19,level*.539,slip)
            self.bed(when,.246+slip*.09,level*.58,[(0,0),(.066,.90),(.18,.88),(.35,.64+slip*.46),(.58,.36),(.78,.104),(1,0)],1.08)
            self.bed(when+.036,.266,level*.21,[(0,0),(.08,.21),(.28,.91),(.47,.68),(.67,.42),(1,0)],.91)
        else:
            self.bed(when,.169,level*.27,[(0,0),(.14,1),(.45,.64),(.73,.34),(1,0)],.57)
        # A single cinched strap and trouser cuff lose momentum with the leg.
        d=self.r(.195,.261)
        self.rub(when+.008,d,[(0,0),(.16,.54),(.38,.81),(.52,.51),(.71,.39),(1,0)],level*gear,.9,.84)
        self.rub(when+d*.6,.168,[(0,0),(.24,.55),(.41,.67),(.74,.16),(1,0)],level*gear*.32,.75,.8)
    def boost(self,index):
        # Two separately excited nozzles light together. Feed turbulence is
        # correlated. Their spectra cool as they expand away from the listener.
        speed,pressure,delay,rise=[
            (1.,1.,.0085,.08),(.976,.92,.011,.09),(1.075,1.04,.004,.12),(1.038,.91,.013,.105)
        ][index]
        self.compression(.001,.72,.805,1.62,.31)
        t=ts(1.14)
        rush=gesture(t,[(0,0),(.038,.47),(.16,.8),(.34,1),(.6,.72),(.83,.21),(1,0)])
        steam=window(t,.005,.064)*(.20*self.noise(t,1420,3690)+.10*self.noise(t,3450,7250))
        surge=self.drift(t,32,.3)*self.drift(t,82,.175)*pressure
        self.mix(0,steam,.59)
        for j in range(2):
            s=speed*self.r(.946,1.07)
            ignition=window(t,.0029,.056)*(self.noise(t,44,192)*.71+self.noise(t,162,383)*.52+self.noise(t,294,954)*.34)
            fuel=gesture(t,[(0,0),(.012,.69),(rise,1),(.23,.78),(.32,.71),(.411,.40),(.468,.09),(.59,0),(1,0)])
            body=self.noise(t,66*s,206*s)*.42+self.noise(t,141*s,372*s)*.33
            mid=self.noise(t,320*s,850*s)*.258+self.noise(t,702*s,1700*s)*.145
            spray=self.noise(t,1410*s,4170*s)*.169+self.noise(t,3700*s,7780*s)*.061
            chuff=self.drift(t,17,.35)
            combustion=np.tanh((body+mid)*1.27)*.93+spray*np.exp(-t*3.5)
            self.mix(.003+j*delay,(.78*ignition+combustion*fuel*surge)*chuff,.76)
        # Pressure in the chamber briefly couples the two jets. Its broad
        # resonance rises only with injector pressure, then bends downward
        # into the air wash as the feed vents.
        chamber=gesture(t,[(0,.14),(.067,.91),(.15,.81),(.35,.39),(.62,.038),(1,0)])
        hz=(123+211*chamber)*speed*self.drift(t,38,.19)
        mode=np.cos(np.cumsum(hz*2*np.pi/SR))
        self.mix(.011,chamber*mode*self.drift(t,71,.44)*window(t,.019,.239),.224)
        flow=(self.noise(t,41,185)*.54+self.noise(t,166,588)*.375+self.noise(t,583,1730)*.13)
        self.mix(.006,flow*rush*self.drift(t,7.6,.39),.33)
        self.rub(.104,.803,[(0,0),(.17,.46),(.44,.84),(.58,.69),(.73,.88),(1,0)],.135,1.18,.86)
        self.rub(.483,.539,[(0,0),(.23,1),(.37,.53),(.56,.32),(.72,.31),(1,0)],.10,.75,1.04)
    def recover(self):
        # recovery.ts. The left glove takes the load as the head tucks.
        self.rub(0,.73,[(0,0),(.11,.24),(.23,.79),(.41,.47),(.73,.14),(.82,.34),(1,0)],.23,.84)
        self.bed(.063,.33,.195,[(0,0),(.12,.45),(.38,.7),(.58,1),(.76,.41),(1,0)],.68)
        self.rub(.343,.764,[(0,0),(.17,.44),(.31,1),(.54,.60),(.80,.87),(1,0)],.29,.73)
        # Weight rolls onto the knees. The left hand peels away at 1.08 s.
        self.compression(.801,.29,.81,2.09,.24)
        self.bed(.777,.556,.341,[(0,0),(.19,.49),(.36,.76),(.57,1),(.78,.19),(1,0)],.57)
        self.rub(1.063,.29,[(0,0),(.126,.96),(.38,.61),(.51,.53),(.83,.24),(1,0)],.276,1.13)
        self.rub(1.18,.76,[(0,0),(.12,.54),(.29,.79),(.47,.59),(.69,.89),(.83,.61),(1,0)],.37,.674,.79)
        self.bed(1.343,.54,.168,[(0,0),(.34,.48),(.74,.95),(1,0)],.56)
        # Final rise near 1.94 s. Coat adjusts with the wearer's breath.
        self.compression(1.81,.32,.86,1.61,.26)
        self.rub(1.785,.39,[(0,0),(.12,.61),(.35,.76),(.72,.29),(1,0)],.21,.86)
        for at,v in [(2.29,1),(2.64,.81)]:
            self.rub(at-.166,.171,[(0,0),(.21,.33),(.62,.79),(.82,1),(1,0)],.205*v,1.03)
            self.compression(at-.001,.78*v,1.85,.744,1.2)
            t=ts(.11)
            slap=window(t,.00069,.014)*(self.noise(t,440,1350)*.43+self.noise(t,1060,3240)*.54+self.noise(t,2750,6330)*.25)
            self.mix(at,slap,.67*v)
            self.rub(at,.257,[(0,0),(.118,.72),(.26,.81),(.43,.91),(.73,.39),(1,0)],.328*v,1.09,1.01)
            self.bed(at+.052,.262,.135*v,[(0,0),(.21,.55),(.39,.75),(.61,.49),(.81,.12),(1,0)],1.36)
        # Wrist rolls in, pause as the eyes focus, then sleeve slides into place.
        self.rub(2.951,.67,[(0,0),(.146,.51),(.27,.42),(.53,.83),(.79,.41),(.92,.18),(1,0)],.29,.81,.8)
        self.rub(3.259,.45,[(0,0),(.21,.48),(.45,.83),(.69,.34),(1,0)],.156,1.02)
        self.rub(3.51,.50,[(0,0),(.13,.53),(.34,.28),(.73,.46),(1,0)],.086,.78)
        self.rub(4.128,.72,[(0,0),(.17,.39),(.41,.82),(.54,.43),(.72,.65),(.86,.31),(1,0)],.304,.842)
        self.compression(4.686,.197,1.17,.842,.41)
        self.rub(4.647,.301,[(0,0),(.19,.68),(.4,.89),(.67,.49),(1,0)],.14,1.03)
    def slide(self):
        # The player pushes off with the trailing foot. Coarse fabric contacts
        # the floor before the plate on the knee takes the heaviest load.
        self.compression(.002,.29,.89,1.58,.54)
        self.rub(.001,.611,[(0,0),(.13,.91),(.26,.88),(.59,.63),(.71,.54),(1,0)],.42,.82,1.26)
        self.bed(.013,.738,.58,[(0,0),(.08,.61),(.18,1),(.39,.91),(.72,.66),(.86,.41),(1,0)],.84)
        self.bed(.104,.611,.39,[(0,0),(.16,.86),(.25,.93),(.59,.71),(.88,.44),(1,0)],.78)
        self.rub(.315,.436,[(0,0),(.25,.85),(.35,.72),(.54,.77),(.77,.3),(1,0)],.19,1.22)
        t=ts(.715)
        pressure=gesture(t,[(0,0),(.18,.88),(.47,.72),(.75,.73),(.89,.44),(1,0)])
        contact=self.noise(t,54,213)*.51+self.noise(t,206,494)*.41
        self.mix(.014,contact*pressure*self.drift(t,33,.54),.51)
    def settle(self):
        self.boot(.001,.78,'rubber',5)
        self.boot(.023,.687,'rubber',0)
        self.compression(.013,.835,.715,1.919,.57)
        self.bed(.021,.365,.295,[(0,0),(.15,1),(.31,.91),(.47,.44),(.84,.28),(1,0)],.88)
        self.rub(.04,.529,[(0,0),(.13,.88),(.34,.61),(.57,.53),(.85,.17),(1,0)],.375,.93,.84)
        self.rub(.325,.311,[(0,0),(.24,.84),(.51,.54),(1,0)],.109,1.04)
    def cloth(self):
        self.rub(0,.322,[(0,0),(.12,.77),(.46,.94),(.57,.81),(.77,.29),(1,0)],.64,.921)
        self.rub(.051,.448,[(0,0),(.19,.43),(.41,.88),(.55,.6),(.66,.69),(.77,.26),(1,0)],.52,1.246)
        self.compression(.046,.29,1.46,1.469,.49)
        self.bed(.024,.191,.204,[(0,0),(.13,.51),(.44,.88),(.67,.57),(1,0)],.59)
    def finish(self):
        # A close microphone on the chest hears a short deck reflection. The
        # listener-dependent room response is applied separately by the mixer.
        y=filt(self.y,39,12500)
        direct=y.copy()
        for dt,coef,fc in [(.0026,.121,3300),(.0063,-.092,2230),(.0142,.075,1470)]:
            n=N(dt+self.r(-.00033,.00033))
            y[n:]+=coef*filt(direct,90,fc)[:-n]
        y=shade(y,13)
        # Tape compression upstream of the anti-alias filter. Preserve the
        # leading edge whilst controlling high instantaneous crest factors.
        ref=np.quantile(abs(y),.991)
        x=sig.resample_poly(np.tanh(.67*y/ref),1,2)
        x[:22]*=np.linspace(0,1,22)
        x[-120:]*=np.linspace(1,0,120)
        x*=min(.665/tp(x),.121/active(x))
        d=(self.rng.random(len(x))-self.rng.random(len(x)))/65536
        out=np.rint((x+d)*32768).astype('<i2')
        out[0]=out[-1]=0
        return out

def active(x):
    p=np.mean(x[:len(x)//960*960].reshape(-1,960)**2,axis=1)
    return np.mean(p[p>p.max()*.0025])**.5
def tp(x):return float(abs(sig.resample_poly(x,4,1)).max())
def deliver():
    out={}
    def add(rig):out[rig.key]=rig.finish()
    for tag,surface in [('metal','steel'),('dust','grit')]:
        for i in range(4):
            s=Rig('orbit.'+tag+str(i),.5)
            s.boot(.00043,1,surface,i)
            add(s)
    for key,surface,index in [('orbit.step','rubber',4),('bank.boot','rubber',5),('bank.metalstep','steel',4),('bank.gritstep','grit',4)]:
        s=Rig(key,.421)
        s.boot(.00041,1,surface,index)
        add(s)
    for i,key in enumerate(('orbit.dash','orbit.dash1','orbit.dash2','bank.boost')):
        s=Rig(key,1.17);s.boost(i);add(s)
    for key,d,fn in [('orbit.rise',4.96,'recover'),('bank.landing',.67,'settle'),('bank.scrape',.755,'slide'),('bank.cloth',.502,'cloth')]:
        s=Rig(key,d);getattr(s,fn)();add(s)
    return out

def measure(x):
    f=np.fft.rfftfreq(len(x),1/R)
    p=abs(np.fft.rfft(x))**2
    def proportion(low,high):return 100*p[(f>=low)&(f<high)].sum()/p.sum()
    def band(x,l,h):return sig.sosfilt(sig.butter(3,(l,h),fs=R,btype='bandpass',output='sos'),x)
    # This is a bandwidth stress proxy. Real phone voicing is still a listening check.
    return [db(tp(x)),db(active(x)),db(rms(band(x,190,8500))/rms(x)),proportion(0,280),proportion(280,1400),proportion(3400,24000)]

def sequence(out,surface,spacing):
    takes=[0,1,3,2,1,0,2,3]
    # Native 60 Hz traversal clock, 0.31 s -> 19 ticks and 0.46 -> 28.
    hop=spacing*(R//60)
    m=np.zeros(hop*(2*len(takes)-1)+R//2)
    for i,index in enumerate(takes*2):
        key='orbit.'+surface+str(index)
        x=out[key].astype(float)/32768
        m[hop*i:hop*i+len(x)]+=x
    return m

def qa(out):
    from titles import ITEMS
    assert set(out)=={i['id'] for i in ITEMS if i['cat'] in ('Movement','Shared · Movement')}
    assert len({x.tobytes() for x in out.values()})==20
    report=['# Movement and worn kit','','The 20 mono 48 kHz takes use continuous pressure, variable sole compression and linked surface texture. There are no clocked gear taps or sampled loops. Four launch variations model nozzle ignition, turbulent fuel and the delayed wash against the jacket.','','The get-up follows the 4.96-second rig. The hand releases at 1.08 seconds and the two coat slaps land at 2.29 and 2.64 seconds. No repeated ratchets accompany the arm lift.','','Rebuild with `python3 tools/stargrim/studio/render.py ../steps --only movement15`.','','## Measurements','','Peaks use fourfold resampling. Active RMS uses 20 ms blocks within 26 dB of the strongest block. The phone column shows RMS change in dB through a 190 Hz to 8.5 kHz bandpass. It is a bandwidth approximation. The final three columns show energy as percentages of full-band power.','','| Source | Peak dBTP | Active dBFS | Phone dB | Below 280 Hz | 280–1400 Hz | Above 3400 Hz |','|---|---:|---:|---:|---:|---:|---:|']
    def row(k,x):
        m=measure(x)
        report.append('| '+k+' | '+' | '.join(f'{v:.2f}' for v in m)+' |')
        assert db(tp(x))<-3.0
        assert np.max(abs(x))>.05
        assert np.isfinite(x).all()
    for k,b in out.items():
        assert b.dtype==np.int16 and b.ndim==1 and b[0]==b[-1]==0
        row(k,b.astype(float)/32768)
    for surface in ('metal','dust'):
        for spacing in (19,28):row(surface+' × 16 at '+str(spacing)+' ticks',sequence(out,surface,spacing))
    report.extend(['','The last four rows use the movement sequencer with two full eight-step rotations at 60 ticks per second, before gameplay attenuation. The camera and room echoes are separate.'])
    return '\n'.join(report)+'\n'

if __name__=='__main__':
    out=deliver()
    summary=qa(out)
    (ROOT/'qa').mkdir(exist_ok=True)
    (ROOT/'qa'/'movement15.md').write_text(summary,encoding='utf-8')
    (ROOT/'masters').mkdir(exist_ok=True)
    for ident,b in out.items():wavfile.write(ROOT/'masters'/(ident+'.wav'),R,b)
    print(summary)
