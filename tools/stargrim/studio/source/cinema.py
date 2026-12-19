"""Stargrim • scored picture masters / 48 kHz, stereo.
The studio driver renders the five shared effects ahead of this mix. No external
recording, instrument, impulse response, sound font or previous bank is read.
"""
import json, os, time
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
from scipy import signal, ndimage
from scipy.io import wavfile

from studio_paths import ROOT as HERE
OUT=HERE/'masters'
QA=HERE/'qa'
for path in OUT,QA: path.mkdir(exist_ok=True)
R=48000
TAU=2*np.pi
B=.8                 # quarter at 75 BPM
bar=4*B
start=time.time()
def frames(s):return round(s*R)
def clock(s):return np.arange(frames(s),dtype='f')/R
def rms(x):return float(np.mean(x*x)**.5)
def db(x):return round(float(20*np.log10(max(1e-9,x))),3)
def unit(x): return x/max(1e-9,rms(x))
def soft(x):return .5-.5*np.cos(np.pi*np.clip(x,0,1))
def window(t,a,r):return soft(t/a)*soft((t[-1]-t)/r)
def curve(t,*points):return np.interp(t,*zip(*points)).astype('f')
def hz(n):return 440*2**((n-69)/12)
def noise(t,lo,hi):
    x=rng.standard_normal(len(t),dtype='f')
    return unit(signal.sosfilt(signal.butter(2,[lo,hi],btype='bandpass',fs=R,output='sos').astype('f'),x))
def phi(freq):return (np.cumsum(freq,dtype='d')*(TAU/R)).astype('f')
def put(bus,at,wave,vol,pan=0):
    n=len(bus); i=frames(at)
    if wave.ndim==1:wave=np.stack([wave*np.sqrt(1-pan),wave*np.sqrt(1+pan)],axis=1)
    x=(vol*wave).astype('f')
    if loop:i%=n
    if i<0:x=x[-i:];i=0
    if i>=n:return
    used=min(len(x),n-i)
    bus[i:i+used]+=x[:used]
    if loop and used<len(x):bus[:len(x)-used]+=x[used:]
def setup(dur,repeat,seed):
    global orchestra,action,loop,rng
    rng=np.random.default_rng(seed)
    orchestra=np.zeros((frames(dur),2),'f')
    action=np.zeros_like(orchestra)
    loop=repeat
def note(at,n,d,vol,voice='bow',pan=0):
    """Chamber voices. No pitch-shifted samples. Each player has fresh breath/intonation."""
    if voice=='bell': voice,n,vol='bow',n-12,vol*.56
    f=hz(n)
    rand=rng.uniform
    t=clock(d)
    if voice in ('bow','horn','reed'):
        brass=voice=='horn'
        reed=voice=='reed'
        attack=min(d*.32, (.17 if brass else .24)*rand(.7,1.1))
        env=window(t,attack,min(d*.38,.34))
        env*=1+.07*np.sin(TAU*t*rand(.5,1.2))
        # Bows change pressure through the note. Horn starts with a rising lip slur.
        env*=.76+.24*soft(t/d)
        x=0
        section=1 if reed else 2 if brass else 3
        for j in range(section):
            cents=rand(-4,4)+((j-1)*5 if section==3 else 0)
            weld=(.0035 if brass else .005)*soft(t/.46)
            f0=f*2**(cents/1200)*(1+weld*np.sin(TAU*t*rand(4.6,5.75)+rand(0,5))
                                  -(.019 if brass else .005)*np.exp(-t/.065))
            a=phi(f0)+rand(0,TAU)
            pressure=env*(.98+.07*np.sin(t*rand(3,6)+j))
            part=np.zeros_like(t)
            # Resonances of body/bell shape the overtones. Reed favours odd harmonics.
            for k in range(1,min(16,int(15000/f))+1):
                if brass: w=(1+.78*np.exp(-((f*k-700)/310)**2))*np.exp(-k*.35)
                elif reed:w=(1 if k%2 else .22)/k**1.18
                else:w=(.78+.52*np.exp(-((f*k-480)/220)**2)+.59*np.exp(-((f*k-2380)/720)**2))/k**1.08
                if k>4: w*=.8
                part+=float(w)*np.sin(a*k)*(pressure if k>=3 else 1)
            x+=part
        x+=noise(t,1750,5400)*(.014 if brass else .025)
        x=unit(x)*env
    else:
        glass=voice=='bell'
        # Dampened hammer, linked strings, shrinking high partials and inharmonic bridge.
        x=0; dur=3.9 if glass else 1.85 if voice=='felt' else .43
        partials=(1,2.007,2.725,4.33,5.21,7.3,9.44) if glass else range(1,12)
        for k in partials:
            fk=f*k*(1+(.000115*k*k if not glass else 0))
            if fk>15000:break
            a=TAU*fk*t
            x+=(np.sin(a)+.46*np.sin(a*1.00165+.41))*np.exp(-t*(1+k*.43)/dur)*float(k**-1.32)
        x+=noise(t,840,3800)*.11*np.exp(-t/.019)
        x*=window(t,.003 if glass else .008,min(.31,d*.24))
    put(orchestra,at,x,vol,pan)
def drum(at,v=1,p=0,f=58,fx=False):
    t=clock(1.45)
    a=phi(f*(1+.82*np.exp(-t/.038)+.13*np.exp(-t/.19)))
    x=np.sin(a)*np.exp(-t/.32)+.52*np.sin(1.542*a+.41)*np.exp(-t/.17)
    x+=.28*noise(t,75,430)*np.exp(-t/.18)+.11*noise(t,340,4100)*np.exp(-t/.03)
    put(action if fx else orchestra,at,x*window(t,.002,.13),v,p)
def chord(at,notes,v=.15,length=bar,voice='bow',rise=.18):
    for i,n in enumerate(notes):
        p=(-.04,.34,-.46,.54,-.29,.12)[i%6]
        note(at+rise*i/len(notes),n,length+.23,v*(.85 if i>0 else 1),voice,p)
def line(at,notes,v=.28,voice='horn',pan=-.13):
    for b,n,beats in notes:note(at+b*B,n,beats*B+.115,v,voice,pan)
def keys(at,pitches,v=.15,gap=1,voice='felt'):
    for k,n in enumerate(pitches):
        if n is not None:note(at+k*gap*B,n,3.25 if voice!='pluck' else 1,v*(1 if k%3==0 else .76),voice,(-.31,.16,.4,-.17)[k%4])
def pulse(at,root,v):
    # A measured bow ostinato with hand-placed gaps and alternating seats.
    for i,dn in enumerate([0,None,7,12,None,7,14,12]):
        if dn is not None:note(at+i*B/2,root+dn,.38 if i%3 else .56,v*(.76 if i%3 else 1),'bow',-.19 if i%2 else .28)
def air(at,d,v,lo,hi,p0,p1,a=.33):
    t=clock(d)
    p=p0+(p1-p0)*soft(t/d)
    w=window(t,a*d,(1-a)*d)
    put(action,at,noise(t,lo,hi)*w,v,p)
    put(action,at+.008,noise(t,lo*1.13,hi*1.21)*w,v*.53,-p*.72)
def motor(at,d,v,f0,f1,p0,p1):
    t=clock(d)
    run=soft((t/d-.17)/.64)
    p=p0+(p1-p0)*run
    a=phi((f0+(f1-f0)*run)*(1+.021*np.sin(t*2.74)+.004*np.sin(t*52)))
    x=(np.sin(a)+.57*np.sin(a*2.01)+.19*np.sin(a*5.997)+.086*np.sin(a*13.2))
    x*=.79+.21*np.sin(a*.22)
    x+=noise(t,62,306)*.65+noise(t,303,1720)*.12+noise(t,1620,4380)*.052
    put(action,at,x*window(t,d*.45,d*.55),v,p)
    air(at,d,.27*v,108,829,p0,p1,.54)
def pressure_lock(at,n,v,p,d=.53):
    # Swell of hydraulic pressure through insulation and a short seal release.
    t=clock(d)
    body=noise(t,64+n*.45,191+n*1.21)
    hiss=noise(t,243,693)+.23*noise(t,470,1740)
    w=body*np.exp(-t*5.25/d)+.32*hiss*np.exp(-t*10/d)
    put(action,at,w*window(t,.012,min(.096,d*.25)),v*.72,p)
def impact(at,v,f=44,p=0):
    drum(at,v,p,f,True)
    t=clock(2.33)
    wave=(.58*noise(t,44,161)+.21*noise(t,175,680)+.07*noise(t,940,5000))*np.exp(-t/.47)
    put(action,at,wave*window(t,.003,.3),v,p)
    for i in range(3):
        put(action,at+.006+i*.022,noise(t,1540,6000)*window(t,.001,.13)*np.exp(-t/.041),.08*v,(-1)**i*.64)
def gliss(at,d,v,low,high,p0,p1):
    t=clock(d)
    u=t/d
    a=phi(low*(high/low)**u)
    x=(np.sin(a)+.44*np.sin(a*2.006)+.26*np.sin(a*3.01))*window(t,d*.47,d*.53)
    put(action,at,x,v,p0+(p1-p0)*u)
def space(x,amount,decay):
    # Designed stereo room. Paired early reflections, diffuse tail, HF damping.
    y=x.copy()
    mono=np.mean(x,axis=1,dtype='f')
    for i in (0,1):
        t=clock(decay)
        ir=.54*noise(t,180,1750)*np.exp(-6.8*t/decay)+.34*noise(t,1750,6200)*np.exp(-11.8*t/decay)
        ir*=window(t,.092,.14);ir[:frames(.023)]=0
        ir*=.69/np.linalg.norm(ir)
        for tap,g in zip([.027+i*.009,.049-i*.008,.083+i*.01,.105-i*.003],[.34,.28,-.23,.19]):
            ir[frames(tap)]+=g
        tail=signal.oaconvolve(mono,ir)
        y[:,i]+=amount*tail[:len(x)]
        if loop:y[:len(tail)-len(x),i]+=amount*tail[len(x):]
    return y
def mix(target,fxratio=.55,ducks=(),verb=.34):
    s=space(orchestra,verb,2.64)
    f=space(action,.21,1.67)
    s/=rms(s)
    if np.any(f):f*=fxratio/rms(f)
    gain=np.ones(len(s),'f')
    for time_,depth,attack,release in ducks:
        at=frames(time_)
        a=min(at,frames(attack)); b=min(len(s)-at,frames(release))
        if a:gain[at-a:at]*=1-depth*soft(np.linspace(0,1,a,dtype='f'))
        if b:gain[at:at+b]*=1-depth*soft(np.linspace(1,0,b,dtype='f'))
    s*=gain[:,None]
    print('  FX/score dB',db(rms(f)/rms(s)),'cue duck dB',db(gain.min()),flush=True)
    x=s+f
    x*=10**(target/20)/rms(x)
    return ceiling(x)

def ceiling(x):
    # Stereo-linked anticipatory peak envelope. Circular lookahead for repeat sections.
    mode='wrap' if loop else 'nearest'
    key=np.max(np.abs(x),axis=1)
    key=ndimage.maximum_filter1d(key,frames(.061),mode=mode)
    gain=np.minimum(1,.69/(key+1e-8))
    for _ in range(3):gain=ndimage.uniform_filter1d(gain,frames(.018),mode=mode)
    x*=gain[:,None]
    if not loop:x[:960]*=soft(np.linspace(0,1,960,dtype='f'))[:,None]
    return x
def splice(intro,repeat,sec,hold):
    l=frames(sec); n=l-frames(hold)
    blend=soft(np.linspace(0,1,n,dtype='f'))[:,None]*np.pi/2
    intro[-l:][:n]=np.cos(blend)*intro[-l:][:n]+np.sin(blend)*repeat[-l:][:n]
    intro[-l+n:]=repeat[-l+n:]
def save(name,mix,sec,repeat=None):
    assert len(mix)==frames(sec) and mix.shape[1]==2 and np.isfinite(mix).all()
    peak=0.
    for n in range(0,len(mix),R*8):
        block=mix[max(0,n-128):n+R*8+128]
        peak=max(peak,float(np.max(np.abs(signal.resample_poly(block,4,1,axis=0,padtype='line')))))
    assert db(peak)<-2.5,peak
    row=dict(frames=len(mix),seconds=sec,rms_dbfs=db(rms(mix)),peak_dbfs=db(np.abs(mix).max()),true_peak_db_4x=db(peak),mono_sum_db=db(rms(mix.mean(1))),window_db_4s=[db(rms(mix[i:i+4*R])) for i in range(0,len(mix),4*R)])
    if repeat is not None:
        jump=float(np.max(np.abs(mix[-1]-mix[frames(repeat)])))
        local=float(np.max(np.abs(np.diff(mix[-4800:],axis=0))))
        row.update(loop_start=repeat,step=jump,local_max_step=local)
        assert jump<=local
    print(name,round(time.time()-start,2),row,flush=True)
    qa[name]=row
    wavfile.write(OUT/f'film.{name}.wav',R,mix.astype('f'))
qa={}

# Orchestrations. MIDI numbers with explicit durations in quarter notes in the lines.
# Cadence can hand off to the mission score on D / F / A / C / E.
Dm=[38,45,53,60,64]
Bb=[34,41,53,57,62]
Gm=[31,43,53,58,62]
As=[33,45,52,55,62]
A7=[33,45,52,55,61]
F=[41,48,57,60,67]
C=[36,43,52,55,62]
G=[31,43,50,59,64]
Em=[40,47,55,59,62]
Eb=[39,46,55,62,65]
Theme=[(0,62,1.5),(1.5,69,1.5),(3,67,1),(4,65,1.5),(5.5,64,.5),(6,62,2),
       (8,58,1),(9,65,2),(11,67,1),(12,69,2),(14,64,1)]
def title():
    """After the strike. 24 bars, four + four, answer in six, six-bar swell and four-bar turn."""
    setup(76.8,True,805)
    harmony=[Dm,Bb,Gm,As,Dm,C,Bb,A7,F,C,Gm,Bb,G,As,Dm,Bb,Gm,A7,Dm,C,Gm,Bb,As,A7]
    for i,c in enumerate(harmony):
        at=i*bar
        chord(at,c,[.125,.117,.083,.109,.14,.108][i//4])
        if i in (0,4,8,14,16,18,20):
            drum(at,.38 if i<14 else .49,-.12,49)
        if 2<=i<7 or 14<=i<20:
            pulse(at,c[0],.087 if i<7 else .117)
        if i in (3,7,15,17,19):
            drum(at+1.2,.24,.27,73);drum(at+2.39,.31,-.28,91)
        if i in (2,6,9,12,16,22):
            note(at+.4,c[-1]+12,4.7,.078,'bell',.44)
    line(0,Theme,.225)
    line(4*bar,[(0,50,2.5),(3,53,1),(4,55,3),(7,60,1),(8,58,2),(10,57,1),(11,53,1),(12,52,3)],.197,'bow',.21)
    keys(4*bar,[62,None,69,67,64,67,None,72,70,None,65,62,61,None,64,69],.211)
    keys(8*bar,[65,69,72,76,74,None,67,64,62,65,69,None,70,65,62,57],.221)
    line(8*bar,[(0,57,4),(4,55,3.5),(8,53,2.5),(11,55,1),(12,57,3),(15,53,1),(16,52,4),(20,50,2),(22,49,1.5)],.163,'reed',.2)
    keys(12*bar,[59,64,67,74,69,None,64,61],.156)
    for b in range(4):
        drum(14*bar-.8+b*.2,.065+.049*b,.22,98)
    line(14*bar,Theme,.275)
    line(14*bar,[(0,50,4),(4,53,3),(7,50,1),(8,43,2),(10,46,2),(12,45,3.75)],.174,'horn',.27)
    line(18*bar,[(0,69,3.34),(3.5,72,.5),(4,76,1.5),(5.5,74,1.5),(7,72,1),(8,70,3),(11,69,1),(12,65,3.5),(16,64,2),(18,62,1.5),(20,61,2.5)],.193,'bow',-.32)
    for i in range(18,22):
        c=harmony[i]
        keys(i*bar,[c[1],c[2],c[3],c[4],c[3],c[2],c[1],None],.123,.5,'pluck')
    keys(22*bar,[57,None,64,62,61,None,57,64],.19)
    note(76.8-1.2,69,4.2,.097,'bell',.43)
    return mix(-20.15,verb=.42)

def film():
    """The Flight from Sol. Hit points are seconds on the 25 fps picture clock."""
    setup(91.2,False,945)
    # 0 Vestige. Strike the V, leave space below it.
    note(.27,50,4.56,.122,'bow',-.06)
    keys(.58,[62,69,76],.162,.5,'bell')
    air(.12,2.77,.029,640,4200,-.58,.65,.35)
    pressure_lock(1.36,86,.048,.08,2.6)
    # Sol, Earth and the outer worlds. Warp tide on the limb and the satellite over Mars.
    chord(4.8,Dm,.13,4.8)
    line(4.8,Theme[:4],.189)
    air(4.18,3.61,.071,74,360,-.6,.7)
    gliss(4.88,2.3,.046,116,212,-.45,-.18)
    air(6.32,2.92,.035,723,4010,-.68,.76,.54)
    drum(4.8,.39)
    chord(9.6,Bb,.122,3.2)
    keys(9.6,[65,None,64,62],.18)
    motor(9.21,4.32,.089,143,85,-.53,.8)
    chord(12.8,[38,45,51,57,63],.126,3.96)
    line(12.8,[(0,50,2),(2,51,1),(3,57,1.71)],.191,'horn')
    for i in range(8):
        drum(13.6+.4*i,.08+.043*i,(-1)**i*.22,81)
    # Cracking mantle, falling satellite, gravity well, evacuee fly-bys.
    air(12.42,4.94,.105,42,200,-.24,.19,.86)
    for t,v,p in [(13.43,.11,-.5),(14.37,.19,.25),(15.82,.28,-.13),(16.26,.18,.43)]:
        impact(t,v,74,p)
        air(t,.74,.032,1370,4900,p,-p,.1)
    impact(16.8,.813,41)
    gliss(16.86,3.14,.204,94,31,.15,-.1)
    chord(16.8,[26,38,45,51,57],.144,3.2)
    chord(20,[27,39,46,52,57],.117,3.2)
    chord(23.2,[26,38,45,51,62],.152,3.11)
    line(17.51,[(0,63,1.65),(2,62,3.8),(6,57,2),(8,51,2.94)],.132,'bow')
    impact(18.87,.39,48)
    air(17.55,9,.116,44,225,-.22,.25,.32)
    motor(19.94,2.68,.142,99,56,.91,-.92)
    motor(21.66,2.02,.134,146,83,-.83,.92)
    motor(22.52,2.61,.174,107,53,.14,.97)
    motor(24.06,2.96,.158,168,80,-.86,.14)
    gliss(23.92,2.5,.094,150,390,-.44,.63)
    # 26.4 Orion Spur. Both scale and orchestration recede.
    drum(26.4,.55,.03,47)
    air(25.38,5.4,.093,73,1360,-.04,.5,.26)
    for i,c in enumerate((Bb,F,C)):
        chord(26.4+bar*i,c,.127-.015*i)
    keys(26.4,[58,65,69,None,72,69,None,65,64,None,62,55],.208)
    line(27.2,[(0,62,3),(3,60,4),(7,55,3.5)],.142,'reed')
    note(32.8,79,4.27,.11,'bell',-.37)
    note(34.4,50,3.44,.11,'bow',.2)
    # 37.2 Andromeda. Three hulls peel away at different depths.
    chord(37.2,Dm,.121,4.4)
    chord(41.6,G,.123);chord(44.8,As,.136)
    line(37.2,[(0,57,1.5),(1.5,62,2.5),(4,65,1.5),(5.5,67,3),(8.5,69,1),(9.5,64,3.3)],.212)
    for t,d,v,a,b,p in [(38.25,3.34,.138,86,41,.81),(40.61,3.49,.152,124,61,-.88),(42.4,2.95,.103,150,80,.46)]:
        motor(t,d,v,a,b,p,.04)
    pulse(41.6,43,.093);pulse(44.8,45,.108)
    for j in range(6):drum(45.6+j*.4,.11+.04*j,.27*(-1)**j,87)
    air(45.8,2.46,.104,155,3120,.18,-.33,.76)
    # Hyperspace, exit and three systems. Speed rises, pitch falls with each pass.
    impact(48,.513)
    gliss(47.07,4.87,.172,83,305,-.72,.46)
    motor(47.71,5.42,.151,148,72,-.14,.11)
    for t,p in [(48.66,.63),(49.34,-.47),(50.34,.67),(51.4,-.73)]:
        air(t,1.01,.047,720,7100,-p,p,.67)
    chord(48,Dm,.142,4.66)
    keys(48,[50,57,62,69,65,64,62,69,74,69,76,81],.14,.5,'pluck')
    impact(52.8,.52,62)
    chord(52.8,F,.128,2.4);chord(55.2,C,.129,2.4);chord(57.6,Eb,.116,2.4)
    line(52.8,[(0,69,2.5),(3,67,2.5),(6,63,2.68)],.176)
    for t,p,f in [(53.51,.68,110),(55.84,-.79,128),(58.45,.84,167)]:
        motor(t,1.72,.121,f,f*.46,.13,p)
        air(t+.26,1.33,.046,279,2650,-p,p)
    # Present-day Raum. Choke the pickup just before the type hits at frame 1724.
    chord(60,Dm,.131);chord(63.2,Bb,.146);chord(66.4,As,.121,2.16)
    line(60,Theme[:6],.206)
    pulse(60,38,.098);pulse(63.2,34,.114)
    motor(61.65,4.08,.153,111,52,-.91,.42)
    for t,v in [(60,.55),(61.6,.31),(63.2,.51),(64.4,.29),(65.6,.33),(66.4,.46),(67.2,.3),(67.6,.31),(68,.32)]:
        drum(t,v,-.12,62)
    air(66.1,2.63,.106,187,2440,-.45,.46,.79)
    gliss(66.5,2.13,.142,74,180,.18,-.2)
    # One-shot title stamp, counterstrike and red slash, with the entirety outside the loop.
    hit=68.96
    impact(hit,.94,45)
    drum(hit,.71,.01,66)
    chord(hit,[26,38,45,53,62],.172,3.04,rise=.009)
    line(hit,[(0,50,3.6),(4,53,2.9)],.227)
    for t in (hit,hit+.083,hit+.148):
        pressure_lock(t,50,.163,-.2,1.39)
        pressure_lock(t,74,.063,.3,1.74)
    for t,p in [(70.93,.49),(71.28,-.39),(71.56,.65)]:
        air(t,.56,.063,977,5710,p,-p,.21)
        gliss(t,.36,.054,510,117,p,-p)
    chord(72.16,Bb,.125,2.24)
    chord(74.4,Gm,.11,3.2)
    keys(74.4,[62,69,67,None,65,64,62,None],.2)
    note(74.4,74,3.9,.08,'bell',.29)
    chord(77.6,As,.113);chord(80.8,Dm,.127);chord(84,Bb,.114);chord(87.2,A7,.107,4)
    line(80.8,[(0,57,1.5),(1.5,62,1.5),(3,60,1),(4,58,2),(6,53,2),(8,52,2)],.162,'reed')
    keys(84,[58,None,65,62,61,64,69],.173)
    return mix(-18.9,.66,[(t,d,.17,r) for t,d,r in [(4.8,.17,.7),(16.8,.44,1.41),(18.87,.26,.59),(26.4,.21,.61),
        (39.73,.21,.8),(42.16,.18,.94),(48,.26,1.02),(52.8,.31,.81),(68.96,.51,1.21),(71.24,.26,.52)]])

def opening():
    body=film()
    repeat=title()
    splice(body,repeat,2.42,.55)
    assert np.array_equal(body[-24000:],repeat[-24000:])
    save('opening',np.concatenate([body,repeat]),168,91.2)

# Homecoming. The shared in-house effects are rendered by hull, movement15, wreck15 and signals15.
def new_fx(name):
    rate,x=wavfile.read(OUT/f'{name}.wav')
    assert rate==R
    if np.issubdtype(x.dtype,np.integer):x=x.astype('f')/float(2**(np.iinfo(x.dtype).bits-1))
    return x.astype('f')

def transfer():
    """Separate transfer for repeat visits. Same complete 3.5 s print is set into the flight."""
    setup(3.5,False,88)
    scan=new_fx('orbit.transmat')
    # Center the release impulse on the exact picture sample at scanner cover.
    put(action,1.5-np.argmax(np.abs(scan))/R,scan,1)
    # Opposed currents converge at the scanner. The folded air opens into
    # a wide diffuse afterimage rather than a ladder of pitched beeps.
    air(.045,1.54,.11,47,194,-.82,.08,.82)
    air(.29,1.26,.072,148,470,.78,-.13,.85)
    air(.42,1.06,.031,565,2650,.35,0,.86)
    air(1.485,.56,.054,383,2070,-.08,.70,.04)
    gliss(1.495,.51,.069,135,39,.02,.13)
    air(1.54,1.73,.082,82,282,-.12,-.84,.095)
    air(1.66,1.67,.044,163,818,.07,.83,.19)
    air(2.16,1.05,.022,532,1770,-.54,.15,.31)
    x=space(action,.156,1.46)
    x[-frames(.27):]*=soft(np.linspace(1,0,frames(.27),dtype='f'))[:,None]
    x*=10**(-20.4/20)/rms(x)
    return ceiling(x)

def arrival(tx):
    """The Kestrel leaves Iron Vow. First chord admits the remaining 1.2 s of Venn."""
    setup(57,False,176)
    # Bow emerges at 2.48 s. Closest pass at 5.2 s, then drive bells arc to camera left.
    keys(.16,[57,65,69],.13)
    chord(.12,[41,53,57,64],.076,3.04)
    gliss(.32,2.192,.125,44,345,.24,0)
    air(.08,2.46,.113,68,713,-.37,.04,.85)
    air(1.41,1.21,.04,1353,6370,.65,.09,.71)
    impact(2.48,.693,41)
    gliss(2.44,1.29,.146,142,34,-.02,.01)
    motor(2.52,5.93,.24,89,41,.11,-.6)
    air(3.24,3.13,.076,120,1440,-.06,.58,.62)
    air(4.2,1.87,.035,1350,4630,.13,-.83,.56)
    for i,t in enumerate([5.17,5.51,5.99,6.65,7.39]):
        gliss(t,.83,.081-.009*i,188-13*i,74-i*6,.2,-.74)
    chord(3.2,Dm,.124);chord(6.4,Bb,.123)
    for i,t in enumerate([3.2,4.4,5.6]):drum(t,[.51,.37,.49][i],.21*(-1)**i,[47,83,61][i])
    keys(6.4,[57,62,65,69],.217)
    # Raum above the clamps. Pull the section back for two opposed catches and vent.
    line(8.4,[(0,69,1.5),(1.5,67,1),(2.5,65,1),(3.5,62,1.5)],.182,'bow')
    chord(9.6,Gm,.099,2.34)
    for t,p,f,v in [(11.87,-.22,119,.21),(12.044,.43,172,.31),(12.252,-.54,113,.38),(12.452,.39,89,.27)]:
        drum(t,v,p,f,True)
        pressure_lock(t,62+int(p*24),.071,p,.33)
        air(t,.14,.049,610,4270,p,p/2,.088)
    air(12.433,.91,.058,877,5320,.47,-.35,.12)
    gliss(13.14,1.31,.105,47,161,.26,-.18)
    impact(13.972,.394,51,-.22);impact(14.043,.297,69,.4)
    motor(13.93,7.42,.195,65,114,-.27,.43)
    air(14.01,5.53,.061,128,1093,.51,-.44,.24)
    # Accelerating 3+3+2 under the flight. Dialogue between bows and brass.
    harmony=[As,Dm,Bb,Gm,Eb,As]
    for i,c in enumerate(harmony):
        at=12.8+bar*i
        chord(at,c,.111 if i in (0,4) else .128)
        if i in (1,3,5):
            pulse(at,c[0],.118)
        elif i:
            keys(at,[c[0],c[1],None,c[2],c[1],c[2],None,c[3]],.201,.5,'pluck')
        if i and i!=5:
            drum(at,.41,.2,56);drum(at+1.2,.26,-.17,86);drum(at+2.4,.31,.26,68)
    line(14.4,[(0,57,2),(2,62,1.5),(3.5,65,1.5),(5,69,2.5),(7.5,67,.5),(8,65,2),(10,62,1.68)],.239)
    # Underside of the shuttle, heat along the tiles, left to right, double compression.
    motor(20.74,7.12,.216,128,58,-.84,.89)
    air(20.88,6.7,.115,87,600,-.58,.67,.57)
    air(21.27,5.95,.037,952,5400,-.9,.91,.57)
    for _ in range(41):
        u=rng.uniform()
        t=21.5+u*5.19
        p=u*1.65-.83+rng.uniform(-.119,.119)
        air(t,rng.uniform(.028,.17),rng.uniform(.011,.032),1250,8100,p,.5*p,.13)
    impact(24.74,.584,62,-.43);impact(24.816,.44,43,.57)
    # Chase camera. At dense cloud keep the high moving edge brief, hold a common E.
    motor(27.12,4.93,.098,133,79,.16,-.09)
    for t,d,p in [(27.4,1.91,.76),(28.6,1.86,-.61),(30.67,1.62,.41)]:
        air(t,d,.108,93,779,p,-p,.5)
        air(t+.08,d*.62,.046,1075,3820,-p,p,.55)
    line(26.4,[(0,63,1.5),(1.5,62,1.5),(3,64,4.52)],.161,'reed',.21)
    # Harbour opens in F(add9). Contrary motion above an expanding lower line.
    for i,c in enumerate([F,C,Dm,Bb,G,As]):
        at=32+i*bar
        chord(at,c,.144 if i<4 else .117,bar if i<5 else 2.94)
        if i<5:
            keys(at,[c[1],c[2],c[3],c[4],c[3],c[2],c[4],None],.142,.5,'pluck')
        if i<3:drum(at,.429,-.12,[61,50,58][i])
    line(32,[(0,65,1.5),(1.5,69,1.5),(3,72,1),(4,76,1.5),(5.5,74,.5),(6,72,2),
             (8,69,1.5),(9.5,67,.5),(10,65,2),(12,62,2),(14,65,1),(15,69,1),(16,67,3)],.244)
    line(32,[(0,60,4),(4,55,3),(7,57,1),(8,62,2),(10,60,2),(12,58,3.7),(16,59,3)],.148,'bow',.37)
    note(32.12,81,4.61,.126,'bell',-.38)
    air(31.85,9.9,.076,150,2250,-.53,.73,.28)
    motor(31.88,9.7,.121,83,109,.27,-.56)
    air(39.81,7.69,.074,124,1723,.67,-.71,.56)
    motor(40.23,9.54,.159,115,48,-.39,.5)
    motor(46.24,4.86,.087,99,43,.32,.05)
    # Brake to the fixed camera. Music recedes as the transfer and pad come forward.
    line(46.4,[(0,67,1.5),(1.5,64,.5),(2,62,2),(4,57,1.76)],.141,'reed',.21)
    keys(47.2,[69,64,62,57],.177)
    chord(51.2,[38,45,53,64],.069,3.8)
    gliss(53.015,.43,.063,132,55,.21,-.18)
    boot=new_fx('bank.boot')
    cloth=new_fx('bank.cloth')
    put(action,53.006,boot,.61,-.18)
    put(action,53.057,signal.resample_poly(boot,8,9),.49,.16)
    for at,p in [(53.83,-.16),(54.17,.21),(56.11,.08)]:put(action,at,cloth,.236,p)
    air(53.014,1.86,.021,630,5010,-.21,.22,.76)
    air(53.24,1.61,.046,131,535,.65,-.02,.77)
    air(53.59,1.24,.036,258,1130,-.52,.03,.63)
    pressure_lock(54.90,62,.115,-.1,.58)
    put(action,54.90,new_fx('orbit.courtOpen'),.47,.03)
    mixdown=mix(-19.28,.641,[(t,d,.166,r) for t,d,r in [
        (2.48,.46,1.16),(5.2,.19,1.27),(12.044,.46,1.39),(13.972,.42,.93),
        (24.74,.37,.79),(27.4,.16,.79),(32,.08,.4),(52.5,.51,1.91),(54.9,.28,.62)]])
    mixdown[frames(51):frames(54.5)]+=.88*tx
    return ceiling(mixdown)

def court():
    """Sol Court, 30 bars. Two six-bar phrases, eight in counterpoint, six and a four-bar turnaround."""
    setup(96,True,109)
    harmony=[Dm,Bb,Gm,As,F,C,  Dm,C,Bb,G,Em,As,
             F,C,Dm,Bb,Gm,Dm,Em,As,  Bb,C,Dm,F,G,Em,  Gm,Bb,As,A7]
    for i,c in enumerate(harmony):
        t=i*bar
        # Shelter some dialogue space in the middle register.
        voicing=[c[0],c[1],c[2],c[-1]] if i<12 or i>=20 else c
        if i in (8,9,18,25): voicing=[c[1],c[3],c[4]]
        chord(t,voicing,[.102,.094,.11,.104,.095][i//6])
        if i in (3,7,13,19,24,29):note(t+1.18,c[-1]+12,4.72,.071,'bell',.41)
        if i in (1,3,4,6,9,11,17,20,22,24,26):
            keys(t,[c[1],None,c[2],c[3],None,c[4],None,c[3]],.127,.5,'pluck')
    keys(0,[62,None,69,67,65,None,64,62,58,65,None,67,69,None,64,None],.24)
    line(0,[(0,50,3.5),(4,53,3.5),(8,55,2.5),(11,53,.87),(12,52,3.5)],.131,'reed',.23)
    line(4*bar,[(0,57,3),(3,60,.85),(4,64,1.5),(5.5,62,1.5),(7,60,1),(8,57,3)],.151,'bow',-.3)
    keys(5*bar,[60,64,None,67,69,None,65,62,60,None,64,67],.17)
    line(8*bar,[(0,58,1.5),(1.5,62,1.5),(3,65,1),(4,67,2),(6,71,1.5),
                (8,67,1.5),(9.5,64,2.5),(12,62,2.5),(14.5,61,1)],.148,'reed',.32)
    # Public square opens towards the water. The theme enters in the relative major.
    line(12*bar,[(0,65,1.5),(1.5,69,1.5),(3,67,1),(4,64,1.5),(5.5,62,.5),(6,60,2),
                 (8,62,1),(9,65,2),(11,67,1),(12,69,2),(14,65,1)],.156)
    line(12*bar,[(0,57,4),(4,55,3.5),(8,53,4),(12,50,4),(16,46,2),(18,50,2),(20,53,3)],.132,'bow',.3)
    for i in range(12,16):
        c=harmony[i];keys(i*bar,[c[2],c[3],c[4],None],.177)
    keys(16*bar,[67,None,65,62,65,None,64,None,67,71,76,None,74,None,73,69],.176)
    line(20*bar,[(0,62,2.5),(3,65,1),(4,64,2.5),(7,67,1),(8,69,1.5),(9.5,65,1.5),(11,62,1),
                 (12,60,2),(14,57,1.5),(16,59,3),(19,62,.94),(20,64,2.75)],.144,'reed',-.25)
    keys(21*bar,[55,60,64,67,69,65,62,None,57,None,60,65],.174)
    keys(26*bar,[58,None,62,65,69,None,65,62,64,None,62,57,61,None,57,64],.197)
    note(95.2,69,4.2,.104,'bell',-.31)
    # Four unpitched passes of the original 25.6 s market. Crosslap each by 1.6 s
    # and alternate the facing pair. Keep the clock and the pitches independent.
    market=new_fx('city.ambience')
    assert market.shape==(frames(25.6),2)
    fade=np.linspace(0,np.pi/2,frames(1.6),dtype='f')[:,None]
    market[:len(fade)]*=np.sin(fade)
    market[-len(fade):]*=np.cos(fade)
    for i in range(4):
        put(action,i*24-3.3,market if i%2==0 else market[:,::-1],[.97,.83,1,.88][i])
    for at,p in [(11.23,-.41),(30.18,.27),(72.42,.53)]:
        motor(at,6.24,.039,105,58,p,-p)
    return mix(-20.92,.33,verb=.44)

def home():
    tx=transfer()
    save('transmit',tx,3.5)
    flight=arrival(tx)
    city=court()
    splice(flight,city,4,.58)
    assert np.array_equal(flight[-24000:],city[-24000:])
    save('arrival',flight,57)
    save('court',city,96,0)
    qa['arrival']['court_step']=float(np.max(np.abs(flight[-1]-city[0])))
    embedded=flight[frames(51):frames(54.5)].mean(1)
    standalone=tx.mean(1)
    lag=int(np.argmax(signal.correlate(embedded,standalone,'full'))-len(standalone)+1)
    assert lag==0,lag
    qa['arrival']['transfer_offset_samples']=frames(51)+lag
    qa['arrival']['shared_tail_samples']=24000
if __name__=='__main__':
    home()
    opening()
    (QA/'cinema.json').write_text(json.dumps(qa,indent=2)+'\n')
