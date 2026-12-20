"""Generate the four v21 dialogue recordings at 48 kHz and deliver mono 24 kHz PCM.
The seeds, pressure sources and levels are the original studio recipes.
"""

import argparse
from pathlib import Path
import numpy as np
from scipy import signal, interpolate
from scipy.io import wavfile

REPO = Path(__file__).resolve().parents[4]
SR = 48000
TAU = np.pi * 2
sin = np.sin
exp = np.exp
rng = np.random.default_rng(3)


def rms(x): return np.sqrt(np.mean(x*x))
def unit(x): return x / max(rms(x), 1e-9)
def axis(d): return np.arange(round(SR*d)) / SR
def osc(hz): return np.cumsum(hz)/SR


def env(t, *points):
    knots = np.asarray(points, dtype=float).reshape(-1,2)
    xs, ys = knots.T
    return interpolate.PchipInterpolator(xs,ys)(np.clip(t,xs[0],xs[-1]))


def band(x, low, high, order=2):
    sos = signal.butter(order,[low,high],'bandpass',fs=SR,output='sos')
    return signal.sosfilt(sos,x)


def noise(t, low=50, high=8000):
    return unit(band(rng.standard_normal(t.size),low,high))


def drift(t, rate=12):
    xs=np.arange(-2, np.ceil(t[-1]*rate)+3)/rate
    return interpolate.CubicSpline(xs,rng.normal(size=len(xs)))(t)


def resonant(x, f, bw):
    """Continuously swept vocal tract mode, driven by acoustic airflow."""
    a = np.exp(-np.pi*bw/SR)
    pole = 2*a*np.cos(TAU*f/SR)
    damp = a*a
    last,prev=0.,0.
    out=np.empty_like(x)
    for n, (sample, feedback) in enumerate(zip(x, pole)):
        val=sample + feedback*last - damp*prev
        out[n]=val
        prev,last=last,val
    return unit(out)


def voice(t, f0, effort, openness, formants, grain, split, air, lag=0):
    # A short glottal closure adds the upper harmonics of a strained throat.
    # Two moving vibratory surfaces drift between locking and breaking apart.
    f0=f0*(1 + grain*(.012*drift(t,73)+.018*drift(t,243)+.011*drift(t,430)))
    false=osc(f0*(.498+grain*(.013*drift(t,22)+.021*drift(t,113))))
    coupled=sin(TAU*false)
    cyc=osc(f0*(1+grain*.016*noise(t,8,135)))
    phase=(cyc+lag + .013*grain*drift(t,165)+.024*grain*coupled)%1
    rise=.41+.09*openness+.021*drift(t,39)
    fall=np.clip(.151-.073*effort+.023*drift(t,71),.042,.211)
    ratio=np.clip((phase-rise)/fall,0,1)
    openphase=np.minimum(1,phase/rise)
    flow=.5-.5*np.cos(openphase*np.pi)
    flow*=(.5+.5*np.cos(ratio*np.pi))
    flow*=1+split*.36*coupled+grain*.119*drift(t,185)
    pulse=unit(np.gradient(flow))
    # Turbulent breath through the glottis and unvoiced air around the teeth.
    burst=noise(t,205,6150)
    grind=.095*grain*noise(t,22,145)
    source=(pulse*(1+grind)+air*burst*(.68+.64*flow)+.08*grain*noise(t,130,700))
    result=source*.16
    for f,bw,gain in formants:
        freq=f*np.exp(.012*drift(t,14)+grain*.005*drift(t,55))
        result+=gain*resonant(source, freq,bw)
    return unit(result)


def room(x, t, decay, refl=.25, diffuse=.18):
    # Close wall, deck return and the opposite side of a damaged metal hull.
    size=int(SR*decay)
    local=np.arange(size)/SR
    imp=np.zeros(size)
    for dt,mag in [(.0072,.84),(.0128,-.51),(.0183,.49),(.0272,-.34),
                   (.0319,-.21),(.0498,.19),(.0673,.095)]:
        imp[int(SR*dt)]+=mag
    rough = rng.normal(size=size)*np.exp(-6.9078*local/decay)
    rough*=np.minimum(1,np.maximum(local-.012,0)/.037)
    wet=band(rough,260,4620)
    wet+=.46*band(rough*np.exp(-9*local/decay),3400,8100)
    wet+=.58*band(rough,116,1070)
    response=refl*imp+diffuse*wet/np.linalg.norm(wet)
    return x+signal.fftconvolve(x,response)[:len(t)]


def strike(t,at,hz,life,pitch=.12):
    q=np.maximum(0,t-at)
    phase=TAU*hz*(q+pitch*.006*(1-exp(-q/.006)))
    return sin(phase)*exp(-q/life)*np.minimum(1,q/.0009)


def grit(t,lo,hi,num,length):
    dust=np.zeros_like(t)
    for at,level in zip(rng.uniform(0,t[-1],num),rng.normal(size=num)):
        n0=int(at*SR)
        n1=min(len(t), n0+int(length*SR))
        step=t[n0:n1]-at
        dust[n0:n1]+=level*exp(-step*4.8/length)*rng.normal(size=n1-n0)
    return unit(band(dust,lo,hi))


def static(t):
    # Receiver opens under load. A saturated AGC swallows the first transient,
    # catches the carrier twice, then lets go of the channel.
    body=env(t,0,0,.004,.62,.018,.96,.053,.49,.091,.39,.133,.78,.18,.61,
             .217,.24,.235,.27,.274,.93,.318,.68,.432,.64,.493,.34,.540,.53,
             .594,.06,.608,.42,.625,.46,.649,.21,.671,0)
    chop=env(t,0,1,.084,.86,.089,.035,.101,.046,.109,.95,.225,.99,.228,.05,
             .247,.04,.252,.86,.381,.87,.388,.15,.390,.98,.523,.88,.525,.03,
             .535,.05,.539,.93,.57,.97,.575,0,.606,0,.608,.92,.654,.88,.663,0)
    taper=np.clip(1+.15*drift(t,58)+.114*drift(t,274),.33,1.44)
    rough=noise(t,102,1100)+.96*noise(t,690,3830)+.42*noise(t,2650,7280)
    rf=unit(np.sign(noise(t,43,2700)))*.18
    crackle=grit(t,300,5650,167,.008)*.38
    signal_loss=body*chop*taper
    carrier=sin(TAU*osc(634+19*drift(t,45)+534*exp(-t*17)))
    flutter=sin(TAU*(73*t+2.3*t*t)+.4*drift(t,59))
    static=np.tanh(.65*(rough+rf+crackle+.105*carrier+.1*flutter)*signal_loss)
    pulses=strike(t,.001,168,.012,.85)*.78+strike(t,.003,630,.006)*.32
    pulses+=strike(t,.606,146,.014,.56)*.51+strike(t,.611,781,.004)*.28
    pulses+=strike(t,.641,194,.009)*.26
    return band(static+pulses,125,6420,3)


def scream(t):
    # Single vocal gesture. Constricted onset, a rapid drop into an open ah,
    # a rough octave fracture, one more effort and a strangled-off exhale.
    effort=env(t,0,.17,.041,.5,.09,.82,.175,1,.335,.84,.485,.79,.531,.38,
               .593,.87,.735,.74,.831,.53,.944,.2,1.03,.08)
    gape=env(t,0,.16,.043,.21,.079,.48,.144,.86,.25,1,.49,.83,.541,.63,
             .655,.95,.82,.64,.98,.1)
    f=env(t,0,151,.035,201,.06,251,.091,361,.13,424,.164,458,.211,452,
          .275,429,.322,443,.415,402,.478,389,.507,401,.535,381,
          .579,391,.616,370,.687,336,.731,311,.812,291,.856,286,
          .906,223,.944,184,1.04,151)
    f+=5*drift(t,31)+6*sin(TAU*osc(5.7+drift(t,7)))
    air=.27+.44*(1-effort)
    strain=.63+.67*(1-effort)
    # A single tract shifts the high front vowel into an open mouth.
    modes=[(435+459*gape,193,.92),(1660-318*gape,198,1.07),
           (2270+310*gape,212,.63),(3510-145*gape,341,.33),(4450-180*gape,540,.18)]
    throat=voice(t,f,effort,gape,modes,strain,1.05,air)
    tension=1+.107*drift(t,59)+.067*drift(t,117)+.088*noise(t,32,84)
    gain=env(t,0,0,.023,.012,.045,.21,.082,.57,.124,.81,.195,1,.276,.88,
             .373,.77,.458,.69,.493,.57,.516,.43,.532,.38,.566,.53,
             .62,.69,.704,.61,.764,.47,.821,.45,.892,.33,.932,.13,.97,.02,.992,0)
    throat*=gain*tension
    breath=env(t,0,0,.017,.2,.049,.29,.102,.14,.362,.086,.486,.071,.538,.162,
               .562,.095,.769,.07,.9,.17,.998,.051,1.052,0)
    aspirate=breath*(.6*noise(t,600,2800)+.4*noise(t,1820,3700)+.25*noise(t,92,518))
    raw=np.tanh(.85*throat+aspirate)
    raw+=.08*band(raw,335,860)
    return room(band(raw,160,5950),t,.54,.18,.22)


def scrabble(t,at,density):
    # Offset claw and brittle shard contacts near the mic.
    out=np.zeros_like(t)
    for i in range(density):
        arrival=at+rng.uniform(0,.135)
        rate=rng.uniform(.66,1.67)
        hit=(strike(t,arrival,180*rate,.009,.4)+.38*strike(t,arrival,843*rate,.012)
             +.098*strike(t,arrival,1491*rate,.024))
        tail=np.maximum(0,t-arrival)
        click=(1-exp(-tail*4e3))*exp(-tail*363)
        out+=(hit+.65*click*noise(t,971,6100))*rng.uniform(.16,.83)
    return out


def lattice(t,distant=False):
    # Two fused throats. Their maxima are deliberately out of phase.
    if distant:
        f=env(t,0,508,.033,667,.078,718,.12,793,.177,715,.224,745,.275,792,
              .319,768,.357,619,.452,571,.552,466,.604,488,.748,349,.846,241)
        snarl=env(t,0,111,.045,178,.13,146,.18,187,.421,122,.618,93,.787,91)
        openjaw=env(t,0,.25,.041,.62,.078,.63,.153,1,.273,.71,.48,.64,.618,.43,.756,.13)
        bass=env(t,0,0,.012,.34,.062,.44,.164,.53,.31,.16,.391,.3,.532,.15,.706,0)
        upper=env(t,0,0,.012,.24,.059,.53,.13,.61,.216,.71,.289,.91,.35,.66,
                  .392,.17,.456,.58,.54,.39,.624,.24,.727,.13,.783,0)
    else:
        f=env(t,0,314,.047,346,.126,438,.163,598,.224,931,.29,852,.358,872,.435,786,
              .483,817,.563,715,.635,681,.722,582,.779,473,.846,736,
              .895,739,.92,685,1.046,412,1.18,324)
        snarl=env(t,0,89,.037,65,.096,92,.172,184,.24,159,.311,144,.387,131,
                  .52,171,.64,131,.771,93,.873,151,.979,93,1.173,66)
        openjaw=env(t,0,.06,.07,.23,.106,.41,.194,1,.335,.76,.559,.87,.726,.51,
                    .808,.72,.862,.82,1.018,.41,1.211,.07)
        bass=env(t,0,0,.008,.29,.023,.5,.063,.37,.106,.72,.199,1,.29,.49,
                 .408,.33,.528,.58,.686,.42,.769,.19,.856,.61,.978,.31,1.137,.13,1.244,0)
        upper=env(t,0,0,.062,.022,.1,.2,.156,.59,.212,.92,.345,.71,.399,.66,
                  .502,.88,.572,.63,.68,.52,.751,.29,.788,.16,.827,.52,.867,.65,
                  .942,.37,1.024,.19,1.126,.07,1.172,0)
    # The lower animal voice is ragged, phase-slipping and wet.
    false=sin(TAU*osc(snarl*.317))
    throat=voice(t,snarl,openjaw,openjaw,[
        (239+428*openjaw,175,1),(858+396*openjaw,256,.69),
        (2155-675*openjaw,303,.26),(3731-526*openjaw,390,.18)],2.5,1.85,.28)
    throat=throat*(.9+.20*drift(t,41)+.36*false)
    close=unit(band(throat,67,850))
    bottom=(.83*throat+.25*close+.32*noise(t,62,244))*bass
    # The upper reed splits into inharmonic sidebands as pressure builds.
    f=f*(1+.015*drift(t,108)+.018*drift(t,48))
    whistle=osc(f)
    flutter=sin(TAU*osc(28+34*(1-openjaw)+2*drift(t,18)))
    other=osc(f*(1.26+.195*openjaw+.03*drift(t,71)))
    side=sin(TAU*other+.85*sin(TAU*whistle)+.5*drift(t,211))
    crest=sin(TAU*whistle+1.27*side+1.22*flutter+1.53*false)
    shriek=voice(t,f*.526,openjaw,1-openjaw,[
        (685+526*openjaw,253,1.0),(1348+518*openjaw,291,.74),
        (2785-372*openjaw,401,.45),(3100+287*openjaw,543,.23)],2.87,1.28,.61,.188)
    scratch=grit(t,830,5380,370,.021)
    texture=unit(band(.44*crest+.29*side+.62*shriek+.23*scratch,535,4850))
    # Serrated glass whine audible as the crest opens, bent by the bellow.
    # The reed is more stable than the animal underneath it.
    edge=sin(TAU*(whistle+other*.251)+.42*side+.61*false+.58*drift(t,77))
    edge+=.43*sin(TAU*other*1.713+.57*side+.44*false+.64*flutter)
    texture=unit(texture+.62*edge)
    top=texture*(.91+.12*drift(t,66)+.22*flutter)*upper
    shell=scrabble(t,.001,7)+.32*scrabble(t,.455 if distant else .755,5)
    if not distant:
        shell+=strike(t,.002,118,.045,1.31)*1.02
        shell+=.16*scrabble(t,1.076,4)
    rasp=unit(noise(t,510,1850)+.55*noise(t,1850,5680))*(.22*upper+.24*bass)
    mix=.74*bottom+.82*top+.56*shell+rasp
    mix+=.18*band(np.tanh(.51*top*bottom),320,5300)
    mix=np.tanh(.96*mix)
    mix=band(mix,85,5080)
    if distant:
        # Hull return reaches the pickup through a damaged channel. The
        # buffer hangs twice and sheds part of the direct sound.
        mix=room(mix,t,.59,.51,.83)
        echo=np.interp(t-.036, t, mix, left=0)
        glitch=env(t,0,0,.24,0,.245,1,.285,1,.291,0,.39,0,.393,.95,.414,.95,.418,0)
        mix=mix*(1-glitch)+echo*glitch
        mix*=env(t,0,.35,.043,.76,.138,.86,.162,.046,.192,.10,.2,.83,.325,.88,
                 .353,.11,.379,.17,.395,.86,.452,.88,.488,.42,.528,.73,.64,.42,.91,.18)
        hiss=.035*grit(t,700,4100,139,.019)+.046*noise(t,500,3500)
        mix=np.tanh(1.66*mix+hiss*env(t,0,0,.014,1,.64,.93,.785,0))
        return band(mix,268,3580,3)
    return room(mix,t,.472,.31,.36)


def deliver(output,name,duration,recipe,level,seed):
    global rng
    rng=np.random.default_rng(seed)
    t=axis(duration)
    x=recipe(t)
    # Shape for earbuds. Keep a little low midrange under each cry, soften
    # the outer ear resonance region and protect room for the speech bus.
    x=band(x,78,7320,3)
    x-=.15*band(x,2410,4210)
    x=unit(x)*10**(level/20)
    # Mild analogue soft knee. The peak target leaves space for overlap.
    for _ in range(3):
        x=.624*np.tanh(x/.624)
        x=unit(x)*10**(level/20)
    x=signal.sosfilt(signal.butter(2,45,'highpass',fs=SR,output='sos'),x)
    x=signal.resample_poly(x,1,2,window=('kaiser',8.0))
    x*=min(1,.643/np.max(abs(x)))
    x*=np.minimum(1,np.linspace(0,len(x)/39,len(x)))**2
    x[-384:]*=np.sin(np.linspace(np.pi/2,0,384))**2
    x+=(rng.random(len(x))-rng.random(len(x)))/65536
    samples=np.round(x*32767).astype('<i2')
    wavfile.write(output/(name+'.wav'),24000,samples)
    return samples


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New folder outside the checkout")
    output = parser.parse_args().output.resolve()
    if output.is_relative_to(REPO):
        parser.error("Choose an output folder outside the checkout.")
    output.mkdir(parents=True)
    deliver(output,'static',.72,static,-20,151100)
    deliver(output,'lattice',1.5,lattice,-17.6,6544)
    deliver(output,'scream',1.25,scream,-18.2,4901)
    deliver(output,'screech',1.05,lambda t:lattice(t,True),-19.4,9680)
