"""Stargrim habitat, flyby and convoy instruments.
No input recordings, impulse responses, sound banks, models or external services.
"""
import argparse, hashlib, io, json, math, zlib
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR=48000
compare_only=False
from studio_paths import ROOT
OUT=ROOT/'masters'
QA=ROOT/'qa'
TAU=math.tau
root=np.random.default_rng(580498)
def seed(k):
    global root
    root=np.random.default_rng(zlib.crc32(k.encode('ascii'))+2411)
def r(a,b):return root.uniform(a,b)
def n(s):return int(round(s*SR))
def t(s):return np.arange(n(s))/SR
def rms(x):return np.sqrt(np.mean(x*x)+1.e-30)
def unit(x):return x/rms(x)
def fade(t,d,a,b):
    return np.sin(np.clip(t/a,0,1)*1.570796)**2*np.sin(np.clip((d-t-1/SR)/b,0,1)*1.570796)**2
def curve(t,ys):
    return np.interp(t,np.linspace(0,max(t[-1],.00001),len(ys)),ys)
def lfo(t,f):
    return np.sin(TAU*(f*t+r(0,1)))
def wander(x,f=20):
    k=max(3,int(len(x)*f/SR))
    return np.interp(x,np.linspace(0,x[-1],k),root.standard_normal(k))
def put(y,at,x,a=1,pan=0):
    j=n(at); nn=min(len(y)-j,len(x))
    if nn<=0:return
    if y.ndim==1:y[j:j+nn]+=x[:nn]*a
    else:
        y[j:j+nn,0]+=x[:nn]*a*np.sqrt(1-pan)
        y[j:j+nn,1]+=x[:nn]*a*np.sqrt(1+pan)
def filt(v,lo,hi,order=2):
    return signal.sosfilt(signal.butter(order,[lo,hi],fs=SR,btype='band',output='sos'),v,axis=0)
def noise(x,lo,hi):
    return unit(filt(root.standard_normal(len(x)),lo,hi))
def phase(freq):return TAU/SR*np.cumsum(freq)
def breath(d,lo,hi,a=.003,rel=.86,fl=.2,f=90):
    x=t(d)
    return noise(x,lo,hi)*fade(x,d,a,rel*d)*np.maximum(.02,1+fl*wander(x,f))
def transient(d,f,a=.001,decay=.19,drop=.34):
    x=t(d)
    return np.sin(TAU*f*(x+drop*(1-np.exp(-x*83))/83))*np.exp(-x/(d*decay))*fade(x,d,a,d*.20)
def glue(z,rt=.25,wet=.15):
    # Density follows an expanding cone of scattering paths, with less top end on later paths.
    a=t(rt); bright=noise(a,1800,12800)*np.exp(-a*15/rt)
    tail=noise(a,120,2050)*np.exp(-a*7/rt)
    ir=(bright*.65+tail)*(1-np.exp(-a*63/rt))**2
    ir[:n(.005)]=0
    for q in (.0084,.0138,.0163,.0249,.0306):
        ir[n(q*r(.92,1.12))]+=r(-1,1)*7
    ir=ir/np.sqrt(np.dot(ir,ir))
    return z+wet*signal.oaconvolve(z,ir)[:len(z)]
def pressure(d,F,tough=1):
    # Impulse from a blunt instrument. The crushing front and the open chassis answer separately.
    z=t(d)*0
    put(z,0,transient(d,F,.002,.15,2*tough),.67)
    put(z,0,transient(d*.7,F*1.61,.0015,.17,.42),.27)
    put(z,0,breath(d*.66,45,F*1.9,.002,.97),.23)
    put(z,0,breath(d*.118,120,570*tough,.0004,.97),.42)
    put(z,.001,breath(d*.043,780,5300*tough,.0003,.91),.17*tough)
    return z
def panel(d,f,alloy=.7,stretch=.012,dec=.19,p=.345,width=1.63):
    # Orthotropic plate. Hand detuning and a second damped surface stand in for bent ribs.
    a=t(d); y=a*0
    modes=sorted([(m*m+width**2*k*k,m,k) for m in range(1,9) for k in range(1,6)])
    size=min(25,len(modes)) if d>.19 else 13
    for i,(u,m,k) in enumerate(modes[:size]):
        ff=f*(u/(1+width*width))**r(.994,1.006)
        if ff>14900:continue
        strength=np.sin(p*m*math.pi)*np.sin(.419*k*math.pi)*r(.77,1.16)
        w=(ff/f)**(-.81+.39*alloy)
        tr=dec*(ff/f)**(-.37)*r(.72,1.15)
        ll=min(n(tr*6),len(a)); x=a[:ll]
        component=np.sin(TAU*ff*(x+stretch*(1-np.exp(-38*x))/38))*np.exp(-x/tr)
        y[:ll]+=component*(strength*w)
    for ratio in [2.842,3.836,6.699,11.1,15.68]:
        if f*ratio<13900:
            y+=transient(d,ratio*f*r(.996,1.007),.0002,.105,.009)*(.195*alloy)
    return y*fade(a,d,.00043,d*.21)
def friction(d,f,speed,power=.42):
    # A spring slips across a textured plate. Random asperity contacts excite two bending modes.
    x=t(d); speed=np.maximum(.075,curve(x,speed)+.05*wander(x,18))
    travel=np.cumsum(speed)/SR
    slip=np.sin(TAU*(travel*43+.75*np.sin(travel*9)+.37*wander(x,77)))
    rub=np.maximum(0,slip)**13
    pat=(.32+.61*speed+rub*power)*(1+.23*wander(x,37))
    excitation=noise(x,146,1850)*pat
    v=excitation*.245+noise(x,2100,6710)*pat*.123*speed
    for ratio,w in [(1,.32),(1.964,.25),(3.514,.21),(4.401,.113)]:
        b,a=signal.iirpeak(f*ratio,25+ratio*6,fs=SR)
        v+=w*unit(signal.lfilter(b,a,excitation))
    fq=phase(f*(1+.07*speed+.022*wander(x)+.01*lfo(x,8)))
    v+=np.tanh(.8*np.sin(fq)+.21*np.sin(3.526*fq))*(.6+rub)*power
    return v*np.sqrt(speed)*fade(x,d,.022,.12)
def export(k,x,d=0):
    z=filt(x,29,18200,3)
    if d:
        a=len(x)-n(d); u=np.linspace(0,np.pi/2,a)
        if z.ndim==2:u=u[:,None]
        z[:a]=z[-a:]*np.cos(u)+z[:a]*np.sin(u)
        z=z[:n(d)]
    else:
        z*=fade(t(len(z)/SR),len(z)/SR,.00023,min(len(z)/SR*.1,.056))
    a=z.ravel()
    env=np.mean(a[:len(a)//2400*2400].reshape(-1,2400)**2,axis=1)
    target=-20 if z.ndim==2 else (-17.4 if 'doorHit' not in k else -19.4+.62*int(k[-1]))
    gain=10**(target/20)/(rms(z) if d else np.sqrt(np.mean(env[env>env.max()*.00398])))
    y=z*gain
    if not d:y=signal.resample_poly(y,2,1)
    # Round only the strongest excursions. Soft knee prevents clicky hard clipping.
    above=np.maximum(0,np.abs(y)-.42)
    y+=np.sign(y)*(.305*np.tanh(above/.305)-above)
    if not d:
        y=signal.resample_poly(y,1,2)
        # Guard against filter ringing after resampling sharp electrical arcs.
        tp=np.max(abs(signal.resample_poly(y,4,1)))
        if tp>.750:
            y*=.747/tp
            y[:8]*=np.sin(np.linspace(0,np.pi/2,8))**2
            y[-8:]*=np.cos(np.linspace(0,np.pi/2,8))**2
    assert np.isfinite(y).all()
    y=y*32767+root.random(y.shape)-root.random(y.shape)
    destination=OUT/(k+'.wav')
    pcm=np.rint(y).astype('int16')
    if compare_only:
        with io.BytesIO() as buf:
            wavfile.write(buf,SR,pcm)
            if buf.getvalue()!=destination.read_bytes():
                raise ValueError('Rendered bytes differ from '+str(destination))
    else:
        wavfile.write(destination,SR,pcm)
    print(k,flush=True)

def overflight(d,f,closest=.46,speed=.34):
    x=t(d); off=x-d*closest; dist=np.sqrt(off**2+(d*.102)**2)
    amp=(dist.min()/dist)**1.55*fade(x,d,d*.26,d*.25)
    angle=phase(f*(1-speed*off/dist+.007*wander(x,12)))
    y=np.sin(angle+.47*np.sin(angle*1.99))+.6*np.sin(angle*.501)+.48*np.sin(angle*2.495)
    y+=.21*np.sin(angle*6.017+.6*lfo(x,28))
    y+=noise(x,49,242)*1.3+noise(x,270,1800)*.58+noise(x,1320,8190)*.24*amp
    return np.tanh(y*.57)*amp+noise(x,56,270)*.45*amp

def bed(k):
    d=26.25; x=t(d); z=np.zeros((len(x),2))
    # Chassis, local air and high leakage have independent spatial footprints.
    sub,body,top,hum={'city':(62,610,4200,.18),'gallery':(51,219,2810,.32),
        'bridge':(72,420,4500,.56),'vault':(49,141,1120,.42),'flats':(95,395,8110,.04),
        'wind':(117,560,8900,0),'hum':(77,277,3090,.82),'rumble':(54,109,502,0),
        'cave':(56,271,2225,.066)}[k]
    tide=.83+.12*lfo(x,.18)+.18*wander(x,.4)
    put(z,0,noise(x,29,sub+34)*tide,.64)
    for side in [-.85,.85]:
        wind=np.maximum(.24,tide+.22*wander(x,.58))
        put(z,0,noise(x,sub,body)*wind,.46,side)
        put(z,0,noise(x,body,top)*wind**1.6,.154,side)
        put(z,0,noise(x,body*.72,body*1.1)*(.7+.3*lfo(x,.14)),.164,side)
    # Warm low harmonics can sit under a scene without a permanent whistle.
    hum*=.59
    if hum:
        for i,f in enumerate([55.,73.42,110.,146.83,220.]):
            freq=f*(1+r(-.003,.003)+.00093*wander(x,3))
            a=phase(freq)
            b=np.sin(a+.17*np.sin(2.009*a))*(.76+.18*lfo(x,r(.07,.26)))
            put(z,0,b,hum/(1+.27*i),r(-.66,.66))
    if k=='city':
        for a,p in [(1.5,-.68),(8.7,.61),(18.6,-.36)]:
            put(z,a,filt(overflight(5.7,r(109,150),.44,.13),57,1460),.89,p)
        # Nonverbal formant murmur. Independent pulse groups disappear behind the concourse.
        for i in range(86):
            dt=r(.39,1.74); q=t(dt)
            f=r(87,213)
            p=phase(f*(1+.061*wander(q,5)+.028*lfo(q,2.9)))
            v=signal.sawtooth(p,.19)*(.55+.43*lfo(q,r(2.7,5.1)))
            u=filt(v,320,700)+.26*filt(v,1070,1610)
            put(z,r(.03,24.4),unit(u)*fade(q,dt,.162,.23),r(.037,.118),r(-.76,.85))
        for a,pan in [(3.9,.79),(13.3,-.49),(21.1,.29)]:
            put(z,a,breath(1.95,298,3448,.16,.9),.41,pan)
            put(z,a+.21,breath(.91,109,362,.074,.79),.22,pan)
        for a in [6.26,16.13]:
            put(z,a,breath(3.79,62,247,.86,.77,.18,6),.35,r(-.59,.59))
    elif k in ['wind','flats','rumble']:
        for a in [.68,6.31,12.27,18.54,20.82]:
            pan=r(-.91,.91)
            put(z,a,breath(4.7,41,156,.48,.76,.32,7),.41,pan)
            if k=='flats' or k=='rumble':
                for j in range(int(r(1,5))):
                    stamp=a+j*.179+r(0,.13)
                    put(z,stamp,filt(pressure(.72,r(50,76),1.17),32,442),1.11,pan)
                    put(z,stamp+.11,breath(1.61,48,210,.087,.83),.48,pan)
            else:
                put(z,a,breath(5.3,630,2100,1.8,.59,.11,11),.137,pan)
        if k=='flats':
            put(z,10.76,filt(overflight(7.74,127),58,870),.59,.68)
    elif k=='cave':
        for a in [1.48,2.31,6.7,9.44,14.12,15.79,22.1]:
            # Surface wetness comes from air and disturbance of a pool.
            put(z,a,glue(breath(.28,250,960,.009,.21),.55,.67),.27,r(-.91,.91))
        put(z,11.6,breath(7.2,173,2824,2.71,.61,.14,18),.24,.56)
    else:
        for j,a in enumerate([.92,5.73,14.41,18.83,22.13]):
            pan=r(-.88,.88); fq=r(79,166)
            put(z,a,breath(3.11,194,top,.64,.76,.22,7),.229,pan)
            if k=='hum':continue
            put(z,a+r(.14,.71),filt(friction(1.995,fq,[.04,.83,.29,.55,.02]),69,body*1.37),.34,pan)
            if k=='gallery':
                put(z,a+.31,breath(1.69,62,131,.25,.88,.11,5),.43,pan)
                if j in (1,3):
                    put(z,a+.39,glue(breath(.357,119,290,.009,.28),.71,.36),.28,pan)
            if k=='vault':
                put(z,a+1,panel(1.92,73.42,.54,.013,.44),.64,pan)
            if k=='bridge':
                put(z,a+.81,filt(overflight(2.79,106,.37,.11),63,470),.42,pan)
    return z

def flight(mission,convoy):
    if convoy:
        z=t(6.04)*0
        for q,d,f,w in [(0,4.12,82,.83),(.72,3.82,109,.66),(1.76,4.25,64,1)]:
            put(z,q,overflight(d,f,.408,.24),w)
            put(z,q+d*.54,pressure(.681,f*.71,.64),w*.4)
            put(z,q+.15,breath(d-.22,73,230,.73,.76,.062,4),w*.35)
            put(z,q+d*.39,breath(d*.58,217,2100,.044,.78,.22,12),w*.20)
    else:
        d=3.91 if mission else 2.71
        z=overflight(d,83 if mission else 127,.398,.357 if mission else .433)
        put(z,.14,breath(d-.3,85,429,.76,.68,.075,6),.22)
        put(z,d*.429,pressure(.661,52,1.28),.81)
        put(z,d*.476,pressure(.649,72,.79),.47)
        put(z,d*.429,breath(d*.54,71,1690,.016,.969,.17),.287)
    return glue(z,.596,.167)

# The identifier, and nothing else, seeds an event's small-scale surface detail.
BEDS=['orbit.room.gallery','orbit.room.vault','orbit.room.flats','orbit.room.bridge',
      'bank.wind','bank.hum','bank.cave','bank.rumble','city.ambience']
NAMES=BEDS+['orbit.flyby','orbit.convoy']
def render(name):
    seed(name)
    if name in BEDS:
        return export(name,bed(name.split('.')[-1] if name!='city.ambience' else 'city'),25.6)
    return export(name,flight(True,name=='orbit.convoy'))
def db(x):return float(np.round(20*np.log10(max(1.e-12,float(x))),3))
def inspect(name):
    path=OUT/(name+'.wav')
    sr,data=wavfile.read(path)
    ch=2 if name in BEDS else 1
    loop=name in BEDS
    assert sr==SR and data.dtype==np.int16 and data.ndim==ch
    if ch==2:assert data.shape[1]==ch
    if name=='orbit.transmat':assert len(data)==n(2.35)
    if loop:assert len(data)==n(25.6 if ch==2 else 6.4)
    z=data.astype(float)/32768
    peak=0.
    for s in range(0,len(z),SR):
        a=z[max(0,s-64):s+SR+64]
        up=signal.resample_poly(a,4,1,axis=0)
        peak=max(peak,np.max(np.abs(up[0 if s==0 else 256:4*SR+(0 if s==0 else 256)])))
    m=z[:,None] if ch==1 else z
    blocks=np.mean(m[:len(z)//2400*2400].reshape(-1,2400,ch)**2,axis=(1,2))
    active=np.sqrt(np.mean(blocks[blocks>blocks.max()*.00398]))
    q={'seconds':len(z)/SR,'channels':ch,'peak_dBFS':db(np.max(abs(z))),'peak_4x_dBTP':db(peak),
       'rms_dBFS':db(rms(z)),'active_dBFS':db(active),'dc_dBFS':db(np.max(abs(m.mean(axis=0)))),
       'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
    if loop:
        derivative=np.diff(m,axis=0)
        q['boundary_delta_sigma']=float(np.round(np.max(np.abs(m[0]-m[-1])/np.std(derivative,axis=0)),4))
        q['edge_rms_difference_dB']=round(db(rms(z[:n(.15)]))-db(rms(z[-n(.15):])),3)
        if ch==2:
            q['mono_change_dB']=round(db(rms(m.mean(axis=1)))-q['rms_dBFS'],3)
            q['lr_correlation']=float(np.round(np.corrcoef(m.T)[0,1],4))
    else:q['edge_dBFS']=db(np.max(abs(z[[0,-1]])))
    return q
def verify():
    report={name:inspect(name) for name in NAMES}
    assert len(report)==len(set(v['sha256'] for v in report.values()))==len(NAMES)
    QA.mkdir(exist_ok=True)
    (QA/'hull-report.json').write_text(json.dumps(report,indent=2)+'\n')
    for k,v in report.items():
        assert v['peak_4x_dBTP']<-2 and -24<v['active_dBFS']<-14 and v['dc_dBFS']<-52, (k,v)
        assert v.get('boundary_delta_sigma',0)<4 and v.get('edge_dBFS',-100)<-70,(k,v)
        assert v.get('mono_change_dB',0)>-4.5,(k,v)
    print('Verified %s distinct masters.'%len(report))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names',nargs='*',help='Optional exact cue names')
    parser.add_argument('--verify-only',action='store_true',help='Measure existing masters')
    parser.add_argument('--compare',action='store_true',help='Re-render and compare WAV bytes without replacing masters')
    opts=parser.parse_args()
    compare_only=opts.compare
    if compare_only and opts.verify_only:parser.error('Choose --compare or --verify-only')
    OUT.mkdir(exist_ok=True)
    if not opts.verify_only:
        for name in opts.names or NAMES:
            if name not in NAMES:parser.error('Unknown asset '+name)
            render(name)
    if opts.verify_only or not opts.names:verify()
