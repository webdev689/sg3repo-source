"""Stargrim • Living sounds.

Revision 15. All excitations are created here at render time. Sound design uses a pressure
source, resonant membranes and plates, air, a tract model and grain clouds.
Leave spatialization, room and dialogue mix automation to the game's buses.
"""
import hashlib

import numpy as np
from scipy import signal

SR = 48_000
TAU = 2 * np.pi
BOSS_CONTACTS = (17/20, 32/20, 44/20, 58/20)


def clock(sec):
    return np.arange(round(SR*sec))/SR


def rms(x):
    return float(np.sqrt(np.mean(x*x)))


def norm(x):
    return x/(rms(x)+1e-10)


def db(x):
    return round(20*float(np.log10(max(x, 1e-10))), 3)


def ramp(u):
    v = np.clip(u, 0, 1)
    return v*v*(3-2*v)


def edge(t, attack=.001, release=.009):
    return ramp(t/attack)*ramp((t[-1]-t)/release)


def shape(t, points):
    if np.ndim(points) == 0:
        return points+np.zeros_like(t)
    return np.interp(t, np.linspace(0, t[-1], len(points)), points)


def phase(f):
    return np.cumsum(f)*(TAU/SR)


def air_filter(x, low, high):
    b, a = signal.butter(2, [low, high], btype='bandpass', fs=SR)
    return signal.lfilter(b, a, x)


def mode(x, hz, q):
    return signal.lfilter(*signal.iirpeak(hz, q, SR), x)


def bend(x, curve, q=4, banks=5):
    """Sweep poles by crossfading impulse responses. Avoids zipper artifacts."""
    lo, hi = float(min(curve)), float(max(curve))
    if hi-lo < 2:
        return norm(mode(x, lo, q))
    hz = np.geomspace(lo, hi, banks)
    pos = np.log(curve/lo)/np.log(hi/lo)*(banks-1)
    y = np.zeros_like(x)
    for j, f in enumerate(hz):
        coef = np.maximum(0., 1.-np.abs(pos-j))
        y += coef*norm(mode(x, f, q))
    return norm(y)


class Take:
    def __init__(self, name):
        self.name = name
        self.rng = np.random.default_rng(int.from_bytes(hashlib.sha256(name.encode()).digest()[:8], 'big'))
        self.rand = self.rng.uniform
        self.out = np.zeros(6*SR)
        self.last = 0

    def lay(self, start, signal, amp):
        a = round(SR*start)
        b = a+len(signal)
        assert a >= 0 and b <= len(self.out), (a, b)
        self.out[a:b] += amp*signal
        self.last = max(b, self.last)

    def drift(self, t, hz):
        knots = max(2, round(t[-1]*hz)+1)
        return shape(t, self.rng.standard_normal(knots))

    def air(self, t, low, high):
        return norm(air_filter(self.rng.standard_normal(t.size), low, high))

    def gust(self, at, d, amp, band, env, flutter=28):
        t = clock(d)
        wind = self.air(t,*band)
        gain = np.clip(.95+.25*self.drift(t, flutter), .15, 1.6)
        self.lay(at, wind*gain*shape(t,env)*edge(t, min(.004,d*.12), min(.016,d*.25)), amp)

    def body(self, at, d, amp, hz=67, bite=1):
        """A compressing cavity, skid of the skin and transmitted energy in the ribs.
        Very little of a wet impact is tonal. Decouple the first contact from
        the longer structural response so a heavy hit doesn't become a kick drum.
        """
        t = clock(d)
        decay=.17*d
        f=hz*(.97+.46*np.exp(-t/max(.011,d*.070)))
        strike=self.air(t, .58*hz, 3.2*hz)
        folds=self.air(t,1.8*hz,5.8*hz)
        cavity=bend(strike,f,2.1)
        p=phase(f*(1+.057*self.drift(t,46)))
        slack=.48*np.sin(p+self.rand(-.32,.22))+.29*np.sin(p*1.58+.4)
        body=(.57*strike+.27*cavity+.47*slack+.26*folds)*np.exp(-t/decay)
        # Fast skin displacement follows the wet attack. A high-frequency
        # leading edge adds weight on devices that cannot reproduce the root.
        ribs=(.52*folds+.37*self.air(t,3.2*hz,9.1*hz))
        ribs*=np.exp(-t/(.071*d))
        thwack=(.65*self.air(t,274,1187)+.22*self.air(t,660,4730))*np.exp(-t/(.009+d*.013))
        front=(ribs+thwack)*bite
        y=front+body*(.36+.64*ramp(t/.0053))
        y=1.61*np.tanh(.85*y)+.18*y
        self.lay(at, y*edge(t,min(.00063,.014*d),.008),amp)

    def plates(self, at, d, amp, hz, mineral=False, force=1.):
        """A finite splintering contact driving heavily damped structures.

        A large shell transmits two asymmetric waves. The intact portion
        flexes, pitching down, while the broken edge scatters a faster hiss.
        No undriven, high-Q sinusoids continue ringing after the strike.
        """
        t=clock(d)
        root=91+.82*hz/(1+hz/680)
        bright=min(2500,root*(2.9 if mineral else 2.27)+hz*.22)
        ticks=norm(self.air(t,138,2300)+.36*self.air(t,900,9500))
        # A few thousand microscopic failures a second driven by the same
        # compressive force, smoothed and clustered along a diminishing crack.
        decay=min(.041,d*(.19 if mineral else .124))
        energy=np.exp(-t/decay)*np.clip(.85+.38*self.drift(t,380),.11,1.65)
        pressure=ticks*energy
        mass=np.zeros_like(t)
        for n,k in enumerate([1.,1.52,2.17,3.97] if mineral else [1.,1.41,1.78,2.06]):
            f=root*k*self.rand(.92,1.11)
            res=mode(pressure,f,self.rand(2.1,5.4) if mineral else self.rand(1.4,3.1))
            mass+=res*rms(pressure)/(rms(res)+1e-10) * [1,.61,.33,.20][n]
        # The short hiss moves faster than the body.
        dust=self.air(t,.54*bright,min(11100,3.28*bright+630))*np.exp(-t/min(.0075,d*.044))
        grit=self.air(t,root*.71,bright)*energy
        heel=self.air(t,root*.39,root*1.2)*np.exp(-t/(.214*d))
        y=.66*mass+.44*heel+.51*grit+.48*dust*force
        self.lay(at, (1.4*np.tanh(.95*y)+.23*y)*edge(t,min(.00055,d*.024),d*.12),amp)

    def grains(self,t,density,width,lowpass=.65):
        """Contact pressure activates a correlated bed of microfractures.
        Signed sparse excitation avoids the identifiable patter of tiny notes.
        """
        strike=np.zeros(len(t))
        n=max(8,round(t[-1]*density))
        where=self.rng.integers(0,len(t),n)
        np.add.at(strike,where,self.rng.standard_normal(n)*self.rand(.38,1.42,n))
        x=np.arange(min(round(SR*width),len(t)))/SR
        a=np.sin(TAU*x*self.rand(229,442))*.4+self.rng.normal(size=len(x))
        a*=np.exp(-5*x/width)*ramp(x/.00034)
        material=signal.oaconvolve(strike,a)[:len(t)]
        return norm(material)*(1-lowpass)+self.air(t,195,2508)*lowpass

    def snaps(self, at, span, amp, count, hz, mineral=False, stretch=1):
        """A single branching break. A noisy edge joins a continuous, settling grit tail."""
        d=span+min(.17,.08*stretch)*(.98 if mineral else .6)
        t=clock(d)
        x=self.grains(t,1100+42*count,.011 if mineral else .019,.26)
        f=226+hz*.36/(1+hz/2700)
        curl=np.clip(1+.27*self.drift(t,61),.51,1.45)
        cloud=.75*bend(x,f*shape(t,[1.46,.94,1.1,.67]),1.87)
        cloud+=.38*norm(air_filter(x,146,min(4550,4.1*f+250)))+.16*self.air(t,1150,7700)
        shoulder=self.air(t,.42*f,1.6*f)
        swell=np.exp(-t/(d*.35))*(.42+.58*np.exp(-t/(.021*d+.007)))
        pressure=np.clip(.72+.48*self.drift(t,103)+.25*self.drift(t,353),.11,1.6)
        y=cloud*curl*pressure*swell+.38*shoulder*np.exp(-t/(.21*d))
        self.lay(at,(1.25*np.tanh(y)+.25*y)*edge(t,.00072,d*.16),amp*(1.52 if mineral else 1.26))

    def seep(self, at, span, amp, count, pitch=1):
        """Suction and gas passing through a changing aperture, with fine splatter."""
        d=span+.034
        t=clock(d)
        foam=self.grains(t,960+27*count,.013,.20)
        aperture=shape(t,[294,526,381,572,839,630])*pitch*(1+.114*self.drift(t,103))
        wet=bend(foam,aperture,2.3)+.42*bend(foam,aperture*2.65,1.93)
        spray=self.air(t,1171,6151)
        turbulence=np.clip(.51+.36*self.drift(t,167)+.28*self.drift(t,44),.12,1.26)
        y=wet*turbulence+.15*spray*turbulence+.29*self.air(t,89,364)*np.exp(-7*t/d)
        self.lay(at,1.55*np.tanh(.95*y)*edge(t,.00182,d*.19)*shape(t,[.95,.67,.59,.43,.17,.08]),amp)

    def pulp(self, at, amp, pitch=1, tear=0):
        """Wet entry wound, pressure dispersal and a contracting cavity."""
        self.body(at,.243/pitch,amp*1.07,97*pitch)
        self.gust(at,.050/pitch,amp*.61,(406*pitch,3621*pitch),[1,.39,.14,0,0],131)
        self.gust(at+.008,.162/pitch,amp*.45,(136*pitch,601*pitch),[.58,.85,.33,0],74)
        self.seep(at+.002,.094/pitch,amp*.75,12,pitch)
        if tear:
            self.snaps(at+.005,.088/pitch,amp*.47*tear,6,701*pitch)
            self.gust(at+.023,.23/pitch,amp*.56*tear,(290*pitch,1088*pitch),[.62,.77,.16,.09,0],171)
            self.seep(at+.037,.242/pitch,amp*.63*tear,21,pitch*.79)
            self.gust(at+.091,.288/pitch,amp*.23*tear,(945,5751),[.42,.2,.29,.16,0],95)

    def lung(self, at, d, amp, f, env, broken=False):
        """Turbulence in the windpipe and oral cavity, interrupted by partial closure."""
        t=clock(d)
        pressure=shape(t,env)*edge(t,min(.025,d*.08),min(.071,d*.29))
        base=self.air(t,86,7000)
        mouth=.81*shape(t,f)*(1+.044*self.drift(t,21))
        throat=bend(base,mouth,2.23)
        sound=.63*throat+.26*bend(base,mouth*2.06,3.15)+.12*base
        sound+=.44*self.air(t,96,479)+.15*self.air(t,634,3854)
        pressure*=np.clip(1.+.19*self.drift(t,37)+.14*self.drift(t,12),.11,1.56)
        if broken:
            # Unequal contractions. A periodic gate made repeated damage
            # reactions sound like a small motor regardless of speaker.
            valve=.71+.35*self.drift(t,17)+.23*self.drift(t,57)
            pressure*=np.clip(valve,.12,1.)
        self.lay(at,pressure*sound,amp)

    def throat(self, at, d, amp, pitch, env, mouth, size=1., rasp=.43, broken=.1):
        """Unstable fold vibration, a second supraglottal fold, and a lung leak.
        Cycle-variant closure excites the throat as a pressure source. Sibilance
        and nonlinear loss share the jaw trajectory with the pitched component.
        """
        t=clock(d)
        jaw=shape(t,mouth)
        drive=shape(t,env)
        # Map shared timing to different shifts in organ mass. Decouple pitch
        # jitter and roughness from the much slower, authored articulation.
        f=shape(t,pitch)*(.872+.095*jaw)
        jitter=self.drift(t,93)
        f*=np.clip(1+.048*self.drift(t,36)+.051*jitter,.69,1.25)
        p=phase(f)
        chasm=phase(f*np.clip(.53+.039*self.drift(t,22),.403,.68))
        sub=np.sin(chasm)
        closing=np.clip(.63-.12*jaw+.062*jitter+.048*sub,.27,.8)
        u=(p/TAU)%1
        # The narrow return slope of an asymmetric flow pulse carries the
        # higher harmonics. Attack is smooth and the jet closes continuously.
        z=np.minimum(1,u/closing)
        opening=.65+.05*jaw
        flow=np.sin(np.pi*.5*np.minimum(z/opening,1))**2
        flow*=np.cos(np.pi*.5*np.maximum((z-opening)/(1-opening),0))**2
        other=np.maximum(0,np.sin(chasm+.26*np.sin(.69*p)))**2.5
        rough=broken*self.drift(t,23)+.21*self.drift(t,87)
        squeeze=np.clip(.86+.21*sub+.14*rough,.22,1.42)
        fry=norm(air_filter(np.diff((flow+.35*other)*squeeze,prepend=0),41,4800))
        breath=self.air(t,128,6958)
        jet=(flow+.45*other+.16)*breath
        raw=np.tanh(1.31*(fry+rasp*(.91*jet+.23*self.air(t,94,1410))))
        tract_size=size*(.918+.024*self.drift(t,18))
        low=bend(raw,tract_size*(194+545*jaw),3.32,8)
        lip=bend(raw,tract_size*(1610-579*jaw),3.6,7)
        nose=bend(raw,tract_size*(1900+380*jaw),4.21,6)
        chest=.45*norm(air_filter(raw,69,281))+.18*norm(air_filter(fry,96,433))
        leak=.22*self.air(t,219,1155)+.075*breath
        voice=np.tanh(.90*(.74*low+.51*lip+.225*nose+chest+rasp*leak))
        voice+=.24*chest+.105*raw+.061*jet
        power=drive*edge(t,min(.012,d*.127),min(.052,d*.19))
        power*=np.clip(1+.141*self.drift(t,37)+.23*rough,.38,1.54)
        folds=np.clip(.64+.44*self.drift(t,13)+.28*self.drift(t,81),0,1.)
        power*=1.-broken*folds
        # The pressure moves to the soft palate as the jaw closes.
        self.lay(at,(voice+.26*(1-jaw)*leak)*power,amp)

    def rasp(self, at, d, amp, freqs, env, depth=.7):
        """Granular stress of a dragging edge. Structural load lowers the
        centre of the noisy band as material gives way. No ringing carrier."""
        t=clock(d)
        f0=shape(t,freqs)
        f=(124+.79*f0/(1+f0/2450))*(1+.059*self.drift(t,119)+.082*self.drift(t,23))
        friction=self.grains(t,1110, .008,.21)
        bite=np.clip(.84+depth*(.13*self.drift(t,161)+.16*self.drift(t,46)),.14,1.55)
        edge_noise=bend(friction,f*1.33,3.43,7)
        grind=bend(friction,f*.616,2.22,7)
        y=.55*edge_noise+.47*grind+.23*self.air(t,184,3550)
        # Cavity behind the friction keeps the cry audible beneath gunfire.
        y+=.24*self.air(t,124,524)+.11*self.air(t,927,5622)
        self.lay(at,y*bite*edge(t,.0027,d*.14)*shape(t,env),amp)

    def bug(self, at, amp, scale=1, dying=False):
        """One choking chitter, transitioning from compressed air to vocal fry."""
        if dying:
            self.rasp(at,.186/scale,amp*.76,np.array([1510,1340,788,412,294])*scale,
                      [.42,1,.71,.34,0],1.62)
            self.throat(at+.012,.199/scale,amp*.64,np.array([278,229,291,138,85])*scale,
                        [.15,.95,.63,.17,0],[.54,.87,.44,.14],1.17,.96,.52)
            self.pulp(at+.034,amp*.68,scale*1.15,.55)
            return
        self.lung(at,.297/scale,amp*.52,[1108,912,1730,907,422],[.08,.62,.93,.51,0],True)
        self.rasp(at,.289/scale,amp*.73,np.array([552,1363,762,1620,1431,857,462])*scale,
                  [.2,.97,.33,1,.67,.39,0],1.33)
        self.throat(at+.018/scale,.347/scale,amp*.87,np.array([139,227,249,185,276,172,91])*scale,
                    [.38,.91,.43,.35,1,.64,.26,0],[.46,.81,.63,.94,.35,.12],1.19,.83,.37)
        self.plates(at,.073,.32*amp,497*scale,False,1.19)
        self.gust(at+.109/scale,.247/scale,amp*.29,(236,872),[.1,.79,.91,.24,0],96)


    def close_detail(self):
        """Near-field details tied to actions, placed before room and perspective."""
        # Independent excitation means editing a strain event doesn't rewrite
        # the primary gesture. Keep shoulders and skull on their own frames.
        self.rng=np.random.default_rng(int.from_bytes(hashlib.sha256((self.name+'-surface').encode()).digest()[:8], 'big'))
        self.rand=self.rng.uniform
        def tension(at,d,amp,hz,direction,amount=1.):
            # A fold under tension starts rough, draws tight and comes apart.
            # Turbulent double-reed excitation with a shared jaw filter, no
            # steady carrier left when the pressure is released.
            t=clock(d)
            strain=shape(t,direction)
            slope=np.clip(.32+.73*strain,.21,1.1)
            pitch=hz*(.61+.54*strain)*np.clip(.98+.078*self.drift(t,81),.61,1.28)
            a=phase(pitch);b=phase(pitch*(1.39+.11*self.drift(t,21)))
            constrict=np.clip(np.sin(a)+.33*np.sin(b)+.21*self.drift(t,416),-.83,1.1)
            jet=np.diff(np.tanh((1+3*strain)*constrict),prepend=0)
            excitation=norm(air_filter(jet,120,4900))+.42*self.air(t,212,5310)
            cheek=bend(excitation,(459+689*strain)*amount,2.4,7)
            mouth=bend(excitation,(1417+799*strain)*amount,2.71,6)
            y=cheek+.71*mouth+.18*self.air(t,1708,5371)
            y=(np.tanh(y)+.33*y)*slope*(.59+.41*strain)
            self.lay(at,edge(t,.008,.043)*y,amp)
        def surface(at,d,amp,hz=1190,scale=1):
            # Irregular tangential drag, with roughness falling along the stroke.
            t=clock(d)
            x=self.grains(t,2257,.005,.13)
            path=shape(t,[.81,1,.69,.64,.35,.27,.06])
            speed=path*scale
            hiss=bend(x,hz*(.53+speed),1.13,6)
            rub=norm(air_filter(x,413,2532))
            wind=self.air(t,2487,8571)
            pressure=np.clip(.67+.22*self.drift(t,134)+.12*self.drift(t,51),.26,1.19)
            y=(.69*hiss+.33*rub+.25*wind)*pressure*path
            self.lay(at,edge(t,.0016,.012)*y,amp)
        k=self.name
        if k=='orbit.roar':
            tension(.023,.64,.41,113,[.4,1,.82,.14,.63,.39],.91)
            tension(.693,.689,.37,139,[.15,.56,.98,.31,.18],.81)
            self.gust(1.02,.403,.26,(255,1111),[0,.13,.81,.57,.09,0],112)
        elif k=='orbit.bwRage':
            tension(.149,.796,.52,141,[.06,.51,.91,.56,1,.73,.18],1.05)
        elif k=='orbit.bwWindup':
            tension(.238,.67,.27,91,[0,.31,.57,.92,1,.31],.88)
            surface(.946,.149,.48,1321,1.69)
        elif k in ('orbit.bwDeath','orbit.bwDeathR'):
            alt=k.endswith('R')
            tension(.077,.712,.32,138 if alt else 179,[.28,.8,1,.64,.12,.14],.82)
            surface(.857,.46,.44,1391)
            surface(1.62,.39 if alt else .27,.39,921)
            surface(2.236,.55,.43,1247)
            surface(2.907,.37,.54,1421)
            self.gust(2.26,.413,.45,(159,971),[.67,.87,.41,.13,0],51)
        elif k=='orbit.awakening':
            tension(.14,.788,.24,73,[.4,.1,.69,.29,.87,.71,.11],.69)
            surface(.61,.456,.28)
            surface(2.817,.612,.19,912)
        elif k=='orbit.bwSlam':
            # Audible stress spreads across the floor after the low pressure front.
            self.gust(.019,.314,.83,(297,1386),[.83,.69,.47,.26,.21,0],58)
            surface(.017,.614,.76,1748,1.27)
            self.gust(.21,.613,.14,(122,959),[.26,.83,.51,.43,.11,0],34)
        elif k=='orbit.bwHit':
            surface(.001,.083,.51,1642)
        elif k=='orbit.bwCrack':
            surface(.004,.152,.61,2170)
            surface(.161,.404,.33,1370)
        elif k=='orbit.bwOpen':
            tension(.045,.328,.28,131,[.79,1,.26,.41,.12],.81)
            surface(.013,.247,.63,1647,1.15)
        elif k in ('orbit.bwSeed','orbit.bwHatch'):
            surface(.024,.226,.31,1570)
        elif k=='orbit.husk':
            tension(.021,.384,.32,174,[.24,.94,.61,.83,.1],1.25)
            surface(.036,.362,.27,1031)
        elif k.startswith('orbit.skitter') or k=='bank.insect':
            scale=self.rand(.71,1.18)
            surface(.016,.268,.31,1479*scale)
            if k=='orbit.skitter':
                tension(.079,.189,.26,286,[.21,.86,.24,.97,.38],1.08)
            if k=='bank.insect':
                self.gust(.052,.314,.26,(132,602),[0,.38,.96,.56,.37,0],72)
        elif k in ('orbit.hit','orbit.down','bank.pain','bank.death'):
            surface(.003,.183,.27,1769)
            if k=='orbit.down':
                tension(.031,.326,.33,116,[.24,.9,.56,.61,.1],1.03)
            if k=='bank.death':
                tension(.009,.409,.22,102,[.53,.95,.37,.19,.13],.93)
        elif k=='bank.growl':
            tension(.37,.85,.24,70,[.16,.81,.46,.72,1,.12],.8)
        elif k=='bank.shriek':
            tension(.117,.564,.15,211,[.12,.7,1,.61,.38],.94)
        elif k.startswith('orbit.rupture'):
            surface(.008,.259,.71,1924)
            self.gust(.099,.19,.174,(946,5362),[.14,.71,.51,.08,0],127)
        elif k in ('orbit.weak','bank.crack','orbit.flesh','orbit.flesh2','bank.flesh','bank.stomp'):
            surface(.003,.131,.45,1914)


# Endpoints in frames, including the animation's recovery and release windows.
FRAMES = {
    "orbit.skitter": 18410,
    "orbit.husk": 30336,
    "orbit.roar": 72144,
    "orbit.skitterDown": 16017,
    "orbit.skitterDown1": 19210,
    "orbit.skitterDown2": 17340,
    "orbit.awakening": 177888,
    "orbit.bwWindup": 62784,
    "orbit.bwSlam": 44208,
    "orbit.bwHit": 8400,
    "orbit.bwCrack": 29101,
    "orbit.bwOpen": 23760,
    "orbit.bwRage": 51504,
    "orbit.bwSeed": 35952,
    "orbit.bwHatch": 15731,
    "orbit.bwDeath": 178464,
    "orbit.bwDeathR": 179229,
    "orbit.hit": 14880,
    "orbit.crack": 8221,
    "orbit.down": 27954,
    "orbit.weak": 13296,
    "orbit.heal": 38832,
    "orbit.trauma": 111168,
    "orbit.ricochet": 10608,
    "orbit.ricochet1": 12741,
    "orbit.ricochet2": 8800,
    "orbit.flesh": 8904,
    "orbit.flesh1": 7069,
    "orbit.flesh2": 10414,
    "orbit.rupture": 18336,
    "orbit.rupture1": 18336,
    "orbit.rupture2": 19728,
    "bank.insect": 17952,
    "bank.stomp": 20064,
    "bank.breath": 109152,
    "bank.growl": 73824,
    "bank.shriek": 41664,
    "bank.swipe": 17136,
    "bank.flesh": 12025,
    "bank.gore": 29328,
    "bank.crack": 11745,
    "bank.fall": 27696,
    "bank.pain": 25344,
    "bank.death": 72672
}
