"""Stargrim • Broken pressure hull, transit and vehicle materials (v15).

Run after hull.py. The input to every design is force, air or surface roughness
generated here. No recordings, wave tables or external impulse responses.
All durations refer to the clocks in contactSound.ts and the existing events.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import sys, math, hashlib
import numpy as np
from scipy import signal as dsp
from scipy.io import wavfile
from scipy.interpolate import PchipInterpolator

from studio_paths import ROOT as BASE
SR=48000
HULL=dict(ductLeft=2.81,ductRight=2.72,ventWest=1.32,ventEast=1.28,
          doorHit1=.76,doorHit2=.52,doorHit3=1.36,doorHit4=.63,doorHit5=.66,
          doorBreak=1.53,doorRush=2.38,hullFlex=2.79,blindTap=2.14,looseGlass=1.52,
          hatchDrag=2.58,wireSnap=1.04,nestRustle=2.05)
LOOP={'road','engine','drill','thruster'}
BANK=dict(road=6.4,engine=6.4,thruster=6.4,drill=6.4,warp=1.93,door=1.48,repair=1.691,
          metalhit=.831,crash=2.287,glass=1.268,rock=.856,skid=1.365,flyby=2.71)
CUES={**{'hull.'+k:v for k,v in HULL.items()},**{'bank.'+k:v for k,v in BANK.items()},
      'orbit.gate':2.021,'orbit.transmat':2.35}
R=np.random.default_rng(1)
def n(d):return round(SR*d)
def ts(d):return np.arange(n(d))/SR
def u(a,b):return R.uniform(a,b)
def phase(x):return 2*np.pi*np.cumsum(x)/SR
def db(x):return 20*math.log10(max(x,1e-12))
def rms(x):return np.sqrt(np.mean(x*x))
def norm(x):return x/max(rms(x),1e-10)
def pk(x):return x/max(np.max(np.abs(x)),1e-10)
def edge(t,a=.004,b=.03):
    d=t[-1]
    return np.sin(np.minimum(1,t/a)*np.pi/2)**2*np.sin(np.minimum(1,(d-t)/b)*np.pi/2)**2
def env(t,curve):
    x,y=np.array(curve).T
    return np.maximum(0.,PchipInterpolator(x,y)(np.clip(t,x[0],x[-1])))
def smooth(t,rate):
    knots=np.arange(math.ceil(t[-1]*rate)+3)/rate
    return PchipInterpolator(knots,R.uniform(-1,1,len(knots)))(t)
def bp(x,l,h,order=2):
    return dsp.sosfilt(dsp.butter(order,[l,h],btype='band',fs=SR,output='sos'),x)
def noise(t,l,h):
    return norm(bp(R.normal(size=len(t)),l,h))
def mix(y,at,x,amt=1):
    i=n(at);a=max(0,-i);b=min(len(x),len(y)-i)
    if b>a:y[i+a:i+b]+=x[a:b]*amt
def body(y,d,hz):
    """Coupled hull response. Image-source reflections inside an object, then diffuse decay."""
    t=ts(d)
    ir=(.7*noise(t,62,hz*.4)+.54*noise(t,390,hz))*np.exp(-6*t/d)*edge(t,.015,.04)
    ir=ir/np.linalg.norm(ir)
    x=dsp.oaconvolve(y,ir)[:len(y)]
    # Normalize the wet response only once. Quiet regions keep the memory of previous force.
    out=y+.21*norm(x)*rms(y)
    wall=bp(y,82,hz)
    for at,amp in [(.007,.105),(.013,-.092),(.019,.081),(.028,.066),(.047,-.043)]:
        mix(out,at*u(.88,1.09),wall,amp)
    return out
def reson(x,f,q):
    return dsp.lfilter(*dsp.iirpeak(f,q,fs=SR),x)
def shade(t,x,f,spread=1,brightness=.48):
    # A single excitation drives all three resonances. Their frequencies describe
    # the enclosure. Flexion and body mass shift f, an aperture changes brightness.
    return (norm(reson(x,f,4.8*spread))+
        .80*norm(reson(x,2.41*f,4.25*spread))+
        brightness*norm(reson(x,4.76*f,3*spread)))
def air(d,l,h,curve,ruffle=.34,bite=.05):
    t=ts(d)
    x=noise(t,l,h)*(1+ruffle*smooth(t,u(13,22))+bite*smooth(t,111))
    return x*env(t,curve)*edge(t,.001,.027)
def pulse(d,f,fall=.118,bite=.4):
    """Compression of air behind moving metal. Fundamental collapses under load."""
    t=ts(d)
    p=phase(f*(.72+.73*np.exp(-t/.015)+.10*np.exp(-t/.061)+.02*smooth(t,46)))
    return (np.sin(p)+.38*np.sin(p*1.942+.18)+.215*np.sin(p*3.06+.94)
        +bite*noise(t,.76*f,3.44*f))*np.exp(-t/fall)*edge(t,.0018,.023)
def plate(d,f,w,decay,hard=.56,bow=.012):
    """Closed plate bending modes excited by a finite-width contact patch.
    w is distance from the left edge. Bonded layers heavily damp upper modes.
    """
    t=ts(d);y=t*0
    for i,(m,o) in enumerate([(1,1),(1,2),(2,1),(2,2),(1,3),(2,3),(3,1),(3,2),(3,3),(4,1),(1,4),(4,2),(4,3),(2,4),(5,1)]):
        ratio=(m*m+.624*o*o)/1.624
        coupling=np.sin(m*w*np.pi)*np.sin(o*.414*np.pi)
        freq=ratio*f*u(.954,1.042)
        if freq>3200:continue
        damping=decay/(.76+.14*ratio**1.63)
        rise=1.2*np.exp(-t/.011)+np.exp(-t/.089)
        z=phase(freq*(1+bow*rise+.003*smooth(t,8)))
        y+=np.sin(z)*coupling/ratio**(.86-hard*.44)*np.exp(-t/damping)
    return pk(y)*edge(t,.00094,.024)
def contact(d,f,weight=.55,hard=.48,w=.38):
    """A compressible striking object, broad leading edge, membrane and frame."""
    t=ts(d)
    base=.57*plate(d,f,w,.067+.134*weight,hard,bow=u(-.016,.029))
    base+=.36*plate(d,f*1.42,1-w,.055+.055*weight,hard*.73)
    base+=pulse(d,f*.57,.039+.106*weight,.26)*(.26+.45*weight)
    front=(noise(t,f*1.22,820+980*hard)+noise(t,900,2400+4200*hard)*hard*.65)
    base+=front*np.exp(-t/(.013+.013*(1-hard)))*edge(t,.00065,.021)*(.33+.27*hard)
    base+=noise(t,98,405)*np.exp(-t/(.068+.018*weight))*.225*edge(t,.015,.031)
    return base
def drag(d,f,curve,band=.46,breath=.15):
    """Roughness is in spatial coordinates. Slowing an object both lowers the
    pitch of the sliding bed and lets a fixed feature catch longer on the rail."""
    t=ts(d);speed=env(t,curve)
    travel=np.cumsum((.06+speed)*np.maximum(.22,1+.24*smooth(t,11)+.17*smooth(t,41)))
    k=np.arange(int(travel[-1])+3)/SR
    profile=noise(k,210,2400+band*3800)+.52*noise(k,53,758)
    surface=np.interp(travel,np.arange(len(k)),profile)
    pressure=np.maximum(0,speed**.48*(1+.36*smooth(t,14)+.16*smooth(t,63)))
    contact=surface*(.45+.55*smooth(t,93)**2)*pressure
    rub=shade(t,contact,f,1.13,band)*.61
    rub+=band*.6*surface*pressure+breath*noise(t,940,4600)*speed
    rub+=(.30*noise(t,44,150)+.14*noise(t,180,481))*pressure
    return rub*edge(t,.006,.034)
def shards(d,count,lo,hi,spread=.24,soft=.5):
    """Spatially scattered fine impacts, dominated by the short rasp of fragments.
    Independent lengths and contact areas keep glass pressure distinct from a chime."""
    out=ts(d)*0
    for _ in range(count):
        a=min(d-.025,R.exponential(spread))
        if a>=d-.026:continue
        f=np.exp(u(np.log(lo),np.log(hi)))
        dt=u(.0013,.0068)*(550/f)**.45
        t=ts(.008+dt*5.1)
        ex=R.normal(size=len(t))
        ex=dsp.lfilter([1], [1,-u(.53,.92)], ex)
        part=norm(reson(ex,f,u(1.33,3.84)))+.47*norm(reson(ex,1.83*f,u(1.6,2.32)))
        part*=np.exp(-t/dt)*edge(t,.00038,.0021)
        mix(out,a,part,u(.18,1)*(1-.72*a/d))
    grain=noise(np.arange(len(out))/SR,lo*.56,hi*1.45)
    return (pk(out)*1.9+grain*soft*np.exp(-np.arange(len(out))/SR/(spread*1.31))
            )*edge(np.arange(len(out))/SR,.002,.019)
def throat(d,f,shape,close=1):
    """Turbulent double-fold pulse with a moving tract and air leakage."""
    t=ts(d);force=env(t,shape)
    pitch=f*(.61+force*.52+.21*smooth(t,3)+.053*smooth(t,26))
    p=phase(pitch)
    valve=np.maximum(np.sin(p+.27*np.sin(.533*p)),0)**3
    throat=np.tanh(4*valve)*(1+.34*np.sin(p*.517)+.21*smooth(t,42))
    breath=noise(t,370,2080)
    excite=throat-.22+(.071+.24*(1-force))*breath+.041*noise(t,100,650)
    v1=shade(t,excite,221*close,.78,.47)
    v2=shade(t,excite,374*close,.59,.32)
    core=v1*(1-force)+v2*force
    return (.62*core+.14*breath+.22*noise(t,54,222))*force*edge(t,.024,.043)
def duct(east,d):
    y=ts(d)*0
    # Close on two long strides of a dragging body. Let a sharp bend in
    # the conduit swallow the middle movement, then cross the listener.
    if east:
        trace=[(0,.035),(.31,.24),(.49,.09),(.89,.035),(1.144,.67),(1.22,.38),(1.57,.95),(1.92,.125),(2.149,.36),(2.33,.08),(d,0)]
        contacts=[(.231,.23,.56),(1.077,.51,.35),(1.567,.36,.29),(2.253,.64,.53)]
        f=118
    else:
        trace=[(0,.04),(.26,.16),(.62,.47),(.96,.03),(1.46,.04),(1.883,.86),(2.136,.52),(2.33,.068),(2.45,.49),(d,0)]
        contacts=[(.47,.25,.21),(.829,.43,.66),(1.61,.42,.16),(2.36,.81,.45)]
        f=156
    t=ts(d)
    y+=.32*drag(d,f,trace,.47,.25)
    y+=.11*air(d,57,517,[(0,0),(1,.47),(2.17,.96),(d,0)],.28)
    for at,a,w in contacts:
        mix(y,at,contact(.42,f,.36,.42,w),a)
    # Insect starts under compression, hisses through a join near the loose grille.
    mix(y,.755 if east else 1.10,throat(.61,176 if east else 139,[(0,0),(.188,.45),(.36,.109),(.46,.27),(.61,0)],1.31),.155)
    mix(y,1.55 if east else 1.81,air(.722,703,3210,[(0,0),(.24,.7),(.44,.42),(.60,.36),(.722,0)],.32,.19),.17)
    # Distant feed is low-passed by steel until the seam above the listener.
    dark=bp(y,56,950,2)
    reach=env(t,[(0,.08),(1.16,.21),(1.79,.82),(2.45,1),(d,.48)])
    cover=env(t,[(0,.19),(.28,.34),(.56,.51),(.819,.246),(.943,.116),(1.14,.69),
                 (1.30,.298),(1.56,.741),(1.76,.845),(2.11,.66),(2.25,.94),(2.62,.51),(d,.15)]
                  if east else [(0,.12),(.49,.36),(.687,.47),(.817,.301),(.974,.064),
                                (1.36,.178),(1.54,.42),(1.87,.96),(2.205,.58),(2.371,.921),(d,.109)])
    return (dark*(1-reach)+y*reach)*cover
def vent(east,d):
    y=ts(d)*0;f=185 if east else 117
    mix(y,0,contact(.71,f,.81,.99,.44 if east else .28),1.06)
    mix(y,.012,pulse(.6,71 if east else 56,.147,.38),.866)
    mix(y,.015,shards(.45,121,316,2747,.075),.33)
    # Buckling mesh tears, followed by the stale duct dumping pressure.
    mix(y,.031,drag(.43,224,[(0,.56),(.093,.92),(.13,.34),(.27,.78),(.41,0)],.71),.376)
    mix(y,.057,air(.777,249,4512,[(0,0),(.052,.91),(.216,.47),(.72,0)],.26),.198)
    mix(y,.114 if east else .183,throat(.55,169 if east else 198,[(0,0),(.104,.87),(.31,.46),(.44,.65),(.55,0)],1.43),.399)
    # Grille lands on the floor after its edge catches and rotates.
    hit=.462 if east else .353
    mix(y,hit,contact(.52,f*1.22,.43,.72,.255),.624)
    mix(y,hit+.041,drag(.56,114,[(0,.75),(.17,.31),(.366,.21),(.53,0)],.49),.248)
    mix(y,hit+.094,shards(.69,109,251,2628,.206),.173)
    return y
def door(i,d):
    y=ts(d)*0
    width=[0,.54,.28,.46,.34,.52][i]
    f=[0,121,116,115,110,101][i]
    # Dented, badly braced plate flexes lower as the welds yield.
    mix(y,0,contact(min(.82,d),f,.92,.24+.073*i,width),1.16)
    mix(y,.009,pulse(.52,64-2*i,.134,.22),.49+.078*i)
    mix(y,.023,plate(.53,184-.6*i,.22,.121,.56,-.027),.38)
    if i<=3:
        # Aperture transmits short, broadband movement over the dull low thud.
        # Keep the contact legible even with a phone speaker's low cutoff.
        edge_time=ts(.284)
        patch=shade(edge_time,noise(edge_time,200,1570),273+7*i,.65,.64)
        mix(y,.003,patch*np.exp(-edge_time/.046)*edge(edge_time,.002,.027),.316 if i<=2 else .22)
    if i==1:
        mix(y,.131,drag(.52,132,[(0,.28),(.14,.66),(.267,.14),(.52,0)],.17),.13)
    if i==2:
        mix(y,.083,plate(.404,208,.45,.076,.66,-.05),.38)
        mix(y,.092,air(.296,266,1360,[(0,1),(.16,.36),(.296,0)]),.108)
    if i==3:
        mix(y,.087,shards(.61,84,237,1402,.164),.127)
        mix(y,.214,drag(.83,109,[(0,.13),(.181,.44),(.465,.18),(.698,.43),(.82,0)],.19),.142)
        snarl=throat(1.05,88,[(0,0),(.099,.6),(.34,.91),(.59,.43),(.82,.61),(1.05,0)])
        mix(y,.275,bp(snarl,75,531),.233)
    if i==4:
        mix(y,.067,drag(.523,146,[(0,.96),(.11,.416),(.36,.62),(.49,.016)],.46),.274)
        mix(y,.178,contact(.344,181,.27,.51,.2),.473)
    if i==5:
        mix(y,.017,drag(.483,217,[(0,.082),(.061,.722),(.214,.92),(.289,.4),(.441,0)],.57),.351)
        mix(y,.27,contact(.371,156,.43,.89,.12),.712)
        mix(y,.294,air(.335,224,4540,[(0,.931),(.17,.268),(.335,0)]),.243)
    return y
def breach(d):
    y=ts(d)*0
    mix(y,0,contact(.86,92,1,1,.419),1.39)
    mix(y,.008,shards(.565,190,323,3088,.124),.423)
    mix(y,.018,pulse(.835,49,.218,.24),1.073)
    mix(y,.034,drag(.71,130,[(0,.081),(.068,1.15),(.12,.56),(.28,.94),(.46,.318),(.68,.05)],.64),.544)
    mix(y,.033,air(1.31,117,1603,[(0,.387),(.142,.965),(.47,.58),(.78,.17),(1.31,0)],.381),.298)
    mix(y,.148,contact(.44,205,.32,.83,.93),.482)
    mix(y,.379,contact(.876,107,.92,.83,.54),.962)
    mix(y,.451,shards(1.07,248,263,2853,.247),.221)
    mix(y,.548,plate(.811,114,.23,.164,.27,-.044),.456)
    return y
def rush(d):
    y=ts(d)*0
    # Three separate throats at different depths.
    for at,f,amp in [(0,97,.547),(.372,121,.345),(.886,66,.242)]:
        voice=throat(1.34,f,[(0,.085),(.125,.714),(.353,.96),(.476,.677),(.81,.489),(1.09,.626),(1.34,0)],f/113+.1)
        mix(y,at,voice,amp)
    mix(y,.012,drag(1.917,104,[(0,.02),(.215,.67),(.605,.901),(.846,.31),(1.11,.66),(1.51,.163),(1.917,.02)],.284),.28)
    # One body strikes the sill, stumbles, and is forced against the door frame.
    for at,f,power,frac in [(.151,127,.51,.12),(.288,81,.79,.21),(.774,98,.69,.51),(1.164,128,.42,.42),(1.661,112,.29,.25)]:
        mix(y,at,contact(.531,f,.79,.087,frac),power)
    mix(y,.327,shards(.688,109,289,1210,.157),.137)
    return y
def corridor(k,d):
    y=ts(d)*0
    if k=='hullFlex':
        shape=[(0,.033),(.34,.45),(.69,.25),(1.22,.91),(1.3,.313),(1.78,.61),(2.31,.12),(2.79,0)]
        y+=.313*drag(d,81,shape,.12)
        y+=.153*air(d,37,118,shape,.306)
        t=ts(d);load=env(t,shape)
        # The skin carries an uneven howl into the weld before the main slip.
        z=phase(94+37*load-26*env(t,[(0,0),(1.27,0),(1.37,1),(2.66,.72)])+2.3*smooth(t,11))
        y+=load*(np.cos(z)+.26*np.cos(2.241*z)+.43*np.cos(.645*z))*.19
        mix(y,1.312,contact(1,79,.96,.49,.305),.962)
        mix(y,1.337,plate(1.16,68,.48,.301,.38,-.092),.811)
        mix(y,1.76,shards(.933,98,198,1494,.27,.267),.108)
    elif k=='blindTap':
        # A hand tests the wall, comes down hard, slides out of reach.
        mix(y,.001,contact(.484,132,.28,.19,.43),.438)
        mix(y,.075,drag(.42,165,[(0,.09),(.112,.48),(.41,0)],.33),.081)
        mix(y,.736,contact(.662,127,.71,.27,.47),.803)
        mix(y,.821,drag(.81,126,[(0,.32),(.112,.69),(.219,.17),(.471,.29),(.81,0)],.17),.167)
        mix(y,1.70,contact(.43,114,.23,.11,.16),.287)
        y=bp(y,73,1123)
    elif k=='looseGlass':
        # Mixed safety laminate fractures under a wet sole then slides to a stop.
        mix(y,.008,contact(.418,138,.46,.24,.367),.58)
        mix(y,.016,shards(.51,205,427,3878,.061,.47),.334)
        mix(y,.039,drag(.821,183,[(0,.087),(.091,.78),(.223,.933),(.32,.215),(.512,.52),(.79,0)],.53),.274)
        mix(y,.206,shards(.586,182,295,3164,.124,.38),.394)
        mix(y,.77,drag(.59,164,[(0,.031),(.128,.384),(.251,.217),(.55,0)],.49),.10)
        mix(y,.861,shards(.592,71,467,2298,.207,.31),.16)
    elif k=='hatchDrag':
        tr=[(0,0),(.221,.63),(.555,.95),(.711,.31),(1.013,.67),(1.581,.94),(1.79,.326),(1.95,0)]
        y+=.443*drag(d,115,tr,.37)
        y+=.243*air(d,39,179,tr,.291)
        mix(y,.031,contact(.496,118,.69,.58,.33),.807)
        mix(y,.361,drag(1.17,220,[(0,.15),(.183,.43),(.366,.12),(.78,.94),(1.132,0)],.57),.131)
        mix(y,1.747,contact(.751,94,.96,.73,.41),1.28)
        mix(y,1.763,pulse(.697,57,.157,.26),.682)
        mix(y,1.884,shards(.63,62,306,1679,.136),.114)
    elif k=='wireSnap':
        # Reverse-pressure whip, torn sleeve, short and smoke. The electrical layer
        # is a choked noise burst with an asymmetrical wide-band body.
        mix(y,.0,shards(.242,43,681,4211,.031),.382)
        mix(y,.002,contact(.397,208,.38,.831,.221),.758)
        mix(y,.037,air(.231,304,5968,[(0,.947),(.037,.49),(.209,.02)],.49,.267),.222)
        mix(y,.059,pulse(.271,127,.057,.351),.435)
        mix(y,.085,drag(.43,342,[(0,.27),(.122,.89),(.271,.77),(.43,.041)],.5),.202)
        mix(y,.268,shards(.388,118,673,3712,.079,.57),.281)
        mix(y,.269,contact(.401,172,.29,.71,.16),.433)
        mix(y,.3,air(.721,817,4124,[(0,.891),(.122,.314),(.359,.216),(.66,0)],.67,.38),.148)
    elif k=='nestRustle':
        tr=[(0,0),(.289,.49),(.444,.131),(.726,.27),(.938,.076),(1.19,.882),(1.36,.57),(1.544,.961),(1.95,0)]
        y+=.262*drag(d,216,tr,.67,.21)
        y+=.171*air(d,384,3752,tr,.593,.394)
        mix(y,.316,throat(.56,162,[(0,.03),(.16,.27),(.27,.66),(.533,.04)],1.4),.164)
        mix(y,1.047,shards(.691,146,257,1542,.24,.245),.133)
        mix(y,1.156,throat(.667,116,[(0,.07),(.126,.36),(.391,.879),(.429,.317),(.667,.061)],1.127),.243)
        mix(y,1.564,contact(.447,133,.28,.36,.33),.354)
    else:raise KeyError(k)
    return y

def motor(k,d):
    """Rotor and chassis movement are independent. Render a handle on the tail
    for a continuous loop through changes of material and air pressure."""
    d+=.62
    t=ts(d)
    load=.49+.251*smooth(t,1.32)+.086*smooth(t,6.3)+.059*smooth(t,13.7)
    if k=='engine':
        # Load drives a six-cylinder combustion train with distinct pressure per
        # cylinder, block vibration and turbulent exhaust. No repeated sample.
        w=phase((17.46+2.84*load)+.076*smooth(t,23))
        combustion=np.zeros(len(t))
        for j,power in enumerate([1,.96,.88,1.09,1.01,.912]):
            frac=(w/(4*np.pi)-j/6-u(-.003,.003))%1
            combustion+=power*np.exp(-24*frac)*np.sin(2*np.pi*(5.7*frac+.241*(1-np.exp(-73*frac))))
        source=norm(bp(np.tanh(2.26*combustion),31,485))
        y=.61*source+.27*norm(reson(source,164,3.52))
        y+=.184*np.sin(3*w+.61*np.sin(1.51*w))+.108*np.sin(12*w+.938*np.sin(.89*w))
        y+=.25*noise(t,191,614)+.21*noise(t,39,120)
        y+=.19*norm(reson(source,314,3.41))
        y+=(.112+.042*source)*noise(t,537,2836)
        y*=.71+.38*load
    elif k=='road':
        tread=phase(4.61+.49*load)
        y=noise(t,42,163)*(.62+.22*smooth(t,12))+.38*noise(t,154,566)
        y+=noise(t,503,2436)*(.189+.073*smooth(t,22))
        y+=noise(t,86,392)*np.cos(23*tread+1.55*np.sin(tread))*.128
        y*=1+.136*np.sin(2*tread)+.19*smooth(t,5)
        for a,f,w in [(.383,61,.63),(2.052,84,.93),(2.379,72,.64),(5.117,73,.89)]:
            mix(y,a,pulse(.27,f,.059,.565),w)
            mix(y,a+.021,shards(.343,89,150,1662,.104),w*.254)
    elif k=='thruster':
        w=phase(47.2+6.7*load+.56*smooth(t,8))
        # Compression stage and divergent nozzle have very different spectra.
        hot=np.sin(w+.33*np.sin(3.772*w))+.53*np.sin(3.021*w)+.231*np.sin(8.29*w)
        y=.44*hot+.69*noise(t,34,114)+.386*noise(t,122,437)+.191*noise(t,580,2918)
        y+=noise(t,273,883)*(.163+.077*np.sin(w*3.08))+.067*noise(t,1250,5277)*load
        y=np.tanh(y*.867)*(.766+.344*load)+.16*noise(t,38,83)
    elif k=='drill':
        # Rotary mining head under pressure. Load increases grit, pulls the
        # drive down and damps the shaft. No ratchet, electric whistle or bell.
        w=phase(46.2-8.4*load+.39*smooth(t,25))
        motor=np.sin(w*3+.74*np.sin(w*1.561))+.47*np.sin(w*7.73+.54*np.sin(w*2.021))
        grit=(.58+.32*smooth(t,43))*noise(t,355,2390)+.17*noise(t,1826,3851)
        rock=.59*noise(t,84,268)+.21*noise(t,291,711)+.18*noise(t,43,85)
        y=rock*(.78+.37*load)+motor*(.491-.258*load)*(.831+.231*np.cos(1.631*w))
        y+=grit*load*(.75+.21*np.sin(w)+.174*smooth(t,59))
        y+=.23*norm(reson(grit,351,2.761))*load+.21*noise(t,40,136)
    else:raise KeyError(k)
    return y

def transport(k,d):
    y=ts(d)*0;t=ts(d)
    if k in ('transmat','warp'):
        # Audible point of disappearance lines up with scanner cover.
        at=1.4335 if k=='transmat' else .9843
        lift=env(t,[(0,0),(.17*at,.196),(.61*at,.51),(.925*at,1),(at-.034,.13),(at-.021,0)])
        rise=phase((45+117*lift**1.61)*(1+.007*smooth(t,7)))
        y+=lift*(np.sin(rise)+.37*np.sin(rise*2.073+.64*np.sin(.41*rise))+.171*np.sin(3.316*rise))*.204
        y+=lift*(.119*noise(t,231,1584)+.159*noise(t,48,171)+.065*noise(t,814,5640))
        y+=.088*drag(d,91,[(0,.01),(.36,.39),(.79*at,.53),(at-.031,0)],.17)
        mix(y,at,pulse(.796,62,.131,.156),1.437)
        mix(y,at,contact(.656,121,.481,.53,.369),.768)
        mix(y,at+.006,air(.826,79,1762,[(0,.397),(.089,.794),(.244,.347),(.741,0)]),.222)
        mix(y,at+.067,air(.845,667,4229,[(0,.664),(.182,.39),(.286,.52),(.822,0)],.21),.091)
        mix(y,at+.014,plate(.829,77,.318,.172,.28,.136),.317)
    elif k in ('door','gate'):
        big=k=='gate';span=1.252 if big else .711
        h=89 if big else 126
        mix(y,.001,contact(.46,h*1.194,.47,.444,.391),.618)
        mix(y,.053,air(.81*span,277,3714,[(0,.083),(.031,.92),(span*.23,.411),(span*.73,0)]),.172)
        tr=[(0,0),(.102,.16),(span*.33,.74),(span*.59,.96),(span*.864,.61),(span,0)]
        y+=.302*drag(d,h,tr,.317)
        y+=.157*air(d,44,172,tr,.214)
        speed=env(t,tr)
        w=phase((56 if big else 83)+speed*51+2*smooth(t,6))
        y+=.131*speed*(np.sin(w)+.379*np.sin(2.23*w))
        mix(y,span,contact(.697,h,.94,.36,.43),1.016)
        mix(y,span+.011,pulse(.622,h*.61,.128,.254),.562)
        mix(y,span+.087,air(.452,781,3827,[(0,.137),(.044,.686),(.419,.017)]),.092)
        mix(y,span+.149,plate(.52,h*1.46,.371,.139,.562,-.018),.319)
    elif k=='repair':
        # A short welding arc unseats the split seam, then a longer run closes it.
        mix(y,0,contact(.281,122,.31,.49,.27),.75)
        for at,span,power in [(.081,.416,.77),(.677,.674,1.)]:
            a=ts(span)
            breath=(.92+.41*smooth(a,24)+.32*smooth(a,98))
            hot=.46*noise(a,155,487)+.33*noise(a,612,2380)+.15*noise(a,2080,5204)
            mix(y,at,hot*breath*edge(a,.009,.089),power*.382)
            mix(y,at,shards(span,234,427,3161,.175,.228),power*.18)
            mix(y,at,pulse(span,81,.04,.28),power*.347)
        mix(y,1.247,contact(.431,155,.46,.27,.267),.546)
    elif k=='flyby':
        # Rate is the derivative of retarded time. Account for finite sound
        # speed, line-of-sight distance and exposure separately.
        speed=148.;closest=46.;arrival=1.029
        g=np.arange(n(d+2.6))/SR
        pos=(g-1.3-arrival)*speed
        dist=np.sqrt(pos**2+closest**2)
        phase1=phase(69+.61*smooth(g,8)+2.13*smooth(g,2))
        motor=np.sin(phase1)+.27*np.sin(phase1*3.13)+.163*np.sin(phase1*6.47+.23*np.sin(phase1))
        press=.46*motor+.76*noise(g,41,166)+.44*noise(g,150,580)
        jet=noise(g,410,3110)*.311+noise(g,1416,5409)*.089
        amp=(closest/dist)**1.17
        throat=press*amp+jet*amp**1.39*(.75+.54*np.tanh(pos/51))
        y=np.interp(t,g-1.3+(dist-closest)/343,throat)
        y*=edge(t,.264,.48)
    else:raise KeyError(k)
    return y
def fracture(k,d):
    y=ts(d)*0
    if k=='glass':
        mix(y,0,contact(.487,154,.62,.93,.42),.911)
        mix(y,.003,shards(.332,225,451,4081,.041,.69),.539)
        mix(y,.024,drag(.464,281,[(0,.63),(.071,.934),(.258,.28),(.464,0)],.74),.318)
        mix(y,.173,shards(1.079,342,312,3762,.217,.46),.387)
        mix(y,.499,contact(.277,246,.235,.53,.27),.223)
        mix(y,.572,shards(.651,93,293,2594,.147,.292),.17)
    elif k=='rock':
        mix(y,.001,pulse(.43,86,.096,.326),.953)
        mix(y,.006,contact(.48,197,.73,.19,.368),.829)
        mix(y,.013,shards(.547,99,123,1470,.078,.73),.49)
        mix(y,.091,drag(.66,132,[(0,.822),(.251,.41),(.348,.628),(.576,.101),(.659,0)],.592),.233)
        mix(y,.367,shards(.398,76,118,1047,.103,.34),.274)
    elif k=='metalhit':
        mix(y,.001,contact(.793,174,.77,.97,.245),1.144)
        mix(y,.012,pulse(.473,72,.088,.172),.542)
        mix(y,.069,plate(.561,217,.346,.115,.72,-.067),.536)
        mix(y,.147,drag(.45,224,[(0,.63),(.12,.32),(.19,.088),(.44,0)],.33),.154)
    elif k=='skid':
        # Slip and regain of traction, a gravel shoulder, a suspension catch.
        tr=[(0,0),(.113,.53),(.418,.96),(.674,.37),(.823,.787),(1.124,.236),(1.214,.054),(d,0)]
        y+=.55*drag(d,173,tr,.471)
        y+=.316*air(d,61,236,tr,.311)
        y+=.187*air(d,430,2881,tr,.34,.22)
        mix(y,.681,shards(.625,141,247,2117,.197,.319),.223)
        mix(y,1.074,contact(.28,93,.45,.148,.35),.741)
    elif k=='crash':
        # Crumpling nose, safety glass, side strike, suspension and rubble falling away.
        mix(y,0,contact(.877,97,.99,.62,.397),1.12)
        mix(y,.013,pulse(.772,52,.171,.39),1.09)
        mix(y,.035,drag(1.09,127,[(0,.53),(.146,.96),(.29,.65),(.58,.87),(.72,.39),(1.09,0)],.414),.46)
        mix(y,.129,shards(.806,321,345,3119,.142,.404),.348)
        mix(y,.306,contact(.616,143,.62,.43,.224),.719)
        mix(y,.533,air(1.63,92,960,[(0,.63),(.543,.346),(1.503,0)]),.215)
        mix(y,.697,contact(.863,81,.88,.63,.437),.941)
        mix(y,.78,shards(1.241,218,165,2280,.252,.436),.233)
        mix(y,.997,drag(1.16,89,[(0,.597),(.383,.41),(.61,.152),(1.029,0)],.28),.21)
        mix(y,1.472,contact(.487,168,.41,.24,.365),.214)
    else:raise KeyError(k)
    return y

def build(key):
    global R
    R=np.random.default_rng(int(hashlib.sha256(('Raum/hull15/'+key).encode()).hexdigest()[:16],16))
    d=CUES[key];k=key.split('.')[1]
    if k in LOOP:y=motor(k,d)
    elif k.startswith('duct'):y=duct(k=='ductRight',d)
    elif k.startswith('vent'):y=vent(k=='ventEast',d)
    elif k.startswith('doorHit'):y=door(int(k[-1]),d)
    elif k=='doorBreak':y=breach(d)
    elif k=='doorRush':y=rush(d)
    elif k in HULL:y=corridor(k,d)
    elif k in ('crash','metalhit','rock','glass','skid'):y=fracture(k,d)
    else:y=transport(k,d)
    if k not in LOOP:
        rt=.337 if k.startswith('duct') else .612 if k in ['doorBreak','doorRush','warp','transmat','gate','hullFlex'] else .449
        y=body(y,rt,1621 if k.startswith('doorHit') else 2573)
    else:
        assert len(y)>n(d)
    # Gently limit only strong transients. DC-block the low end after contact
    # compression. Add controlled midrange energy to translate on small speakers.
    y=bp(y,32,11400,3)
    y+=.24*bp(y,193,830,1)
    y+=.14*bp(y,571,2360,1)
    energy=np.mean(y[:len(y)//480*480].reshape(-1,480)**2,1)
    live=np.sqrt(np.mean(energy[energy>energy.max()*.0025]))
    y=bp(np.tanh(.313*y/live),31,10700,3)
    if k in ('doorBreak','ventEast','ventWest','crash'):
        # Preserve the window of direct pressure before the long room response.
        # The falling grate and debris must sit behind the actual explosion.
        y*=env(ts(d),[(0,1.27),(.024,1.29),(.087,1.01),(.241,.79),(.51,.822),(d,.66)])
    if k in LOOP:
        # Fade the tail handle into its corresponding samples at the head.
        size=n(d)
        a=np.linspace(0,np.pi/2,len(y)-size)
        y[:len(a)]=np.cos(a)*y[size:]+np.sin(a)*y[:len(a)]
        y=y[:size]
    else:
        y*=edge(ts(d),.00039,.076 if d>1.5 else .044)
    e=np.mean(y[:len(y)//960*960].reshape(-1,960)**2,1)
    active=np.sqrt(np.mean(e[e>e.max()*.0025]))
    gain=min(.135/active,.677/np.max(np.abs(dsp.resample_poly(y,4,1))))
    assert np.isfinite(y).all() and rms(y) > .01, key
    pcm=np.rint(gain*y*32767).astype('<i2')
    assert len(pcm)==n(d)
    return pcm
def stats(key,pcm):
    x=pcm.astype(float)/32768
    peak=db(np.max(np.abs(dsp.resample_poly(x,4,1))))
    assert -14<peak<=-3 and np.isfinite(x).all()
    assert abs(np.mean(x))<.002
    if key.split('.')[-1] in LOOP:
        edge_delta=abs(x[0]-x[-1])
        near=max(np.max(abs(np.diff(a))) for a in [x[:4800],x[-4800:]])
        assert edge_delta<near
        seam=f'{edge_delta:.5f} / {near:.5f}'
    else:
        assert not x[0] and not x[-1]
        seam='–'
    f,s=dsp.welch(x,SR,nperseg=4096,noverlap=3072)
    def part(l,h):return np.sqrt(s[(f>=l)&(f<h)].sum()/s.sum())
    # Narrowest dominant 35 Hz line above 1 kHz, relative to total energy.
    ring=np.sqrt(np.max(np.convolve(s[f>1000],np.ones(3),'valid'))/s.sum())
    phone=db(part(190,8500))
    return (len(x)/SR, peak, db(rms(x)), phone, db(part(3000,18000)),db(ring),seam)
def document(allstats):
    s=['# Stargrim • Pressure hull and vehicles','',
       '32 original mono 48 kHz effects. Rebuild with `python3 tools/stargrim/studio/render.py ../wreck --only wreck15`. A single cue name can be given to audition an isolated revision.','',
       '## Performance notes','',
       '- Both ducts use continuous drag across irregular surfaces. The middle movement recedes behind a bend. A throat resonance leaks through the join before the near-side grille moves. The steel filtering opens with the game’s pan automation.',
       '- Each grille tears free, loses pressure and rotates to the deck at a different time. The shutter bends lower over five blows. The third has a muffled throat behind the metal. The final weld peels. The stampede is driven by three overlapping breaths and a body tripping over the sill.',
       '- Laminated glass uses short, randomly sized fracture events with overlapping rasp. The hatch slides along the rail under changing pressure. A torn wire whips back, arcs and vents.',
       '- The gate lands at 1.252 s. The orbital transfer gathers pressure, inhales briefly, then collapses near 1.43 s. The film places the pressure maximum directly on scanner cover.',
       '- The engine uses six independently weighted cylinders. Tyre and ground texture respond to a separate road load. The cutting head slows as it bites into stone. The flyby accounts for the travel time of sound from each source position.','',
       '## Print checks','',
       'Levels below use the final 16-bit PCM. Peak estimates use fourfold resampling. The phone column gives retained level relative to full bandwidth over 190 to 8,500 Hz. The bright band is the level above 3 kHz. The line column measures the strongest 35 Hz region above 1 kHz relative to the total. The last column compares the loop step to its largest nearby sample step. All measurements are digital.','',
       '| Master | Seconds | dBTP | RMS dBFS | Phone dB | Bright dB | Line dB | Join / nearby |',
       '|---|---:|---:|---:|---:|---:|---:|---:|']
    for name,st in allstats.items():
        d,p,r,b,h,l,j=st
        s.append(f'| {name} | {d:g} | {p:.2f} | {r:.2f} | {b:.2f} | {h:.2f} | {l:.2f} | {j} |')
    (BASE/'qa'/'wreck15.md').write_text('\n'.join(s)+'\n',encoding='utf8')
if __name__=='__main__':
    allstats={}
    keys=sys.argv[1:] or list(CUES)
    for name in keys:
        x=build(name)
        allstats[name]=stats(name,x)
        print(name,*(round(k,2) if isinstance(k,float) else k for k in allstats[name]),flush=True)
        wavfile.write(BASE/'masters'/(name+'.wav'),SR,x)
    if len(keys)==len(CUES):document(allstats)
