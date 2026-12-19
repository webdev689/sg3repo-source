"""Original 48 kHz wrist, ship, radio & Sol Court design.
All sound,
including reverberation, is constructed here. No old audio is an input.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
from hashlib import sha256
import zlib
import numpy as np
from scipy import signal as sig
from scipy.io import wavfile

from studio_paths import ROOT
R=96_000
SR=R//2
TAU=np.pi*2
# Retain all original event windows, down to the sample, including the emergency
# alarm and Venn radio. No movement or marker in the game depends on a pitch.
WINDOWS={
  'orbit': dict(lock=.649, clear=.731, click=.087, buzz=.526, comm=.157, alarm=.684,
                tag1=1.129, tag2=1.129, tag3=1.129),
  'bank': dict(hitmarker=.122, shield=.438, damage=.447, click=.087, alert=.444,
               confirm=.341, radio=.331, alarm=1.14, heal=1.387, shimmer=.812, ident=3.19),
  'orbit.court':dict(Open=.68,Close=.59,Select=.22,Wave=.92,Choice=.32,Dialogue=.39,
                     Pledge=2.56,Recruit=2.06,Ping=.82,Errand=1.79,Complete=2.82)
}
LENGTH={pre+('' if pre.endswith('court') else '.')+name:seconds for pre,items in WINDOWS.items()
        for name,seconds in items.items()}
def rms(x):return np.sqrt(np.mean(x*x)+1e-16)
def norm(x):return x/max(rms(x),1e-11)
def db(x):return float(20*np.log10(1e-11+abs(x)))
def smooth(x):
    u=np.clip(x,0,1)
    return u*u*(3-2*u)
def filt(x,lo,hi,order=2,sr=R):
    return sig.sosfilt(sig.butter(order,[lo,hi],fs=sr,btype='band',output='sos'),x)
def time(duration):return np.arange(round(duration*R))/R
def integrate(f):return TAU/R*np.cumsum(f)
def env(t,attack,fall,flat=0):
    return smooth(t/attack)*np.exp(-np.maximum(t-attack-flat,0)/fall)
def ease(t,at,peak,release,end):
    return smooth((t-at)/(peak-at))*smooth((end-t)/(end-release))

class Mix:
    """A dry central tap and several independently damped textures.
    All levels are relative to the pressure layer, before a single output trim.
    """
    def __init__(self,key):
        self.key=key
        self.rng=np.random.default_rng(zlib.crc32(('room15/'+key).encode()))
        self.y=np.zeros(round(LENGTH[key]*R))
        self.room=.15
        self.trail=.13

    def lay(self,at,x,level=1):
        i=round(at*R)
        a=min(len(x),len(self.y)-i)
        if a<=2:return
        n=min(a//6,round(.012*R))
        z=x[:a]*level
        z[-n:]*=smooth(np.linspace(1,0,n))
        self.y[i:i+a]+=z

    def turbulence(self,t,hz):
        # low rate spline used as velocity variation on a pitch or air jet
        n=max(3,int(len(t)/R*hz)+2)
        points=self.rng.uniform(-1,1,n)
        pos=np.arange(len(t))*(n-1)/len(t)
        a=pos.astype(int)
        return points[a]+(points[a+1]-points[a])*smooth(pos-a)

    def air(self,t,low,high,order=2):
        x=self.rng.standard_normal(len(t)+2100)
        return norm(filt(x,low,high,order)[2100:])

    def press(self,at,hz,level,decay,depth=.7,soft=.0021):
        # The air pocket under a flexible pressure pad compresses, rebounds
        # and loses tuning as it equalizes. Body and rim flex out of phase.
        t=time(decay*6+soft)
        f=hz*(.865+depth*np.exp(-t/(decay*.41))+.104*self.turbulence(t,43))
        a=integrate(f)
        b=integrate(f*(1.85+.11*self.turbulence(t,58)))
        x=np.sin(a)+.33*np.sin(b+.4)*np.exp(-t/(decay*.81))
        x+=.25*self.air(t,hz*.75,hz*3.28)
        self.lay(at,np.tanh(1.38*x)*env(t,soft,decay),level)

    def touch(self,at,hz,level,hard=.55,scale=1):
        # An excited composite shell. Each band has a finite life and an
        # independent exciter. The first 3 ms give the material its edge.
        t=time(.18*scale)
        vib=np.zeros_like(t)
        rnd=self.rng
        for j,(ratio,w,life) in enumerate([(1,.64,.024),(1.59,.52,.016),(2.36,.31,.010),
                                           (3.19,.2,.007),(4.72,.15,.004),(6.07,.073,.003)]):
            f=hz*ratio*rnd.uniform(.947,1.062)
            damping=life*scale*rnd.uniform(.85,1.12)
            if j>1:w*=hard
            # Flat frequency drift on metal or polymer, stronger near contact.
            phase=integrate(f*(1+.109*np.exp(-t/.0036)+.029*self.turbulence(t,350)))
            x=.64*np.sin(phase+rnd.normal(0,.28))+.43*self.air(t,max(80,f*.72),f*1.32)
            vib+=w*x*env(t,.00048+.00091*(1-hard),damping)
        # The fingertip smothers the edge. No repeated impact samples.
        skin=.16*self.air(t,310,920)*env(t,.0019,.013*scale)
        film=.075*hard*self.air(t,1800,7400)*env(t,.0005,.0056*scale)
        self.lay(at,np.tanh(1.16*(vib+skin+film)),level)

    def brush(self,at,duration,level,bright=1,grain=1,opening=True):
        # A single continuous shear. Independent layers move over a woven cuff
        # and a smoother backing. The crest follows the velocity of the stroke.
        t=time(duration)
        p=t/duration if opening else 1-t/duration
        slow=self.turbulence(t,24)
        speed=.15+.85*np.sin(np.pi*p**.71)**1.1
        grain_noise=np.abs(self.air(t,51,142))
        surface=1+.24*slow+.16*grain*(grain_noise-.84)+.13*self.turbulence(t,123)
        cloth=self.air(t,195,595)*.515+self.air(t,520,1590)*.421
        ridge=self.air(t,1250,3290)*.197+self.air(t,3080,6850)*.087
        g=ease(p,0,.18,.41,1)*speed
        self.lay(at,(cloth*(1-.41*p)+ridge*bright*(1.4-p))*surface*g,level)

    def vent(self,at,duration,level,turn=1,high=1,crest=.16):
        # Turbulent air first in an enclosed duct then through its mouth.
        # Changing the opening moves a broad emphasis, never a sine glide.
        t=time(duration)
        u=t/duration
        p=smooth(u*1.61+.084*self.turbulence(t,17))
        if turn<0:p=1-p
        core=self.air(t,91,218)*.72
        throat=self.air(t,246,601)*.57
        wind=self.air(t,562,1532)*.35
        edge=self.air(t,1370,4100)*.18+self.air(t,3134,7300)*.055
        tone=core*(1-p)+throat*(.48+1.56*p*(1-p))+wind*(.34+.7*p)+high*edge*(.36+.68*p)
        swell=ease(u,0,crest,min(.975,crest+.052),1)**1.4
        self.lay(at,tone*swell*(1+.15*self.turbulence(t,46)+.26*self.turbulence(t,9)),level)

    def field(self,at,duration,level,path,crest=.31,rough=.34,hold=.04):
        # Nonstationary current in two displaced laminations. All of the
        # harmonics are coupled to the same pressure curve below 250 Hz.
        t=time(duration)
        u=t/duration
        path=np.array(path)
        f=np.interp(u,path[:,0],path[:,1])
        f*=1+rough*(.088*self.turbulence(t,21)+.029*self.turbulence(t,84))
        a=integrate(f); b=integrate(f*(1.014+rough*.04*self.turbulence(t,12)))
        fluid=.79*np.sin(a)+.34*np.sin(b+.17)+.33*np.sin(a*1.99-.45)
        fluid+=.175*np.sin(a*2.97+.39)+.041*np.sin(b*3.36+.39)
        flex=self.air(t,128,370)*.76+self.air(t,371,879)*.45
        fluid=np.tanh(fluid*1.24+rough*flex*.51)+rough*.26*flex
        gel=(1+.272*rough*self.turbulence(t,64))
        shape=ease(u,0,crest,min(.969,crest+hold),1)**1.32
        self.lay(at,fluid*gel*shape,level)

    def rf(self,at,duration,level,dry=False):
        # The carrier opens through a rubberized push-to-talk switch. A
        # fluctuating squelch consists of shaped noise, not a pitched chirp.
        t=time(duration)
        p=t/duration
        gate=(.53+.21*self.turbulence(t,43)+.27*self.turbulence(t,115))
        gate*=.57+.43*smooth((self.turbulence(t,35)+.54)/.4)
        low=self.air(t,235,598,3)*.64
        carrier=self.air(t,567,1620,3)*.51
        hiss=self.air(t,1620,3940,4)*.207
        voice=low+.69*carrier+hiss*(1-.46*p)
        env1=env(t,.0023,duration*.19,duration*.047)
        if dry:env1*=.7+.3*smooth((.31-p)/.22)
        env2=.25*ease(p,.065,.214,.35,.99)
        self.lay(at,filt(np.tanh(voice*gate*1.92),198,3630,3)*(env1+env2),level)

    def duct(self,at,duration,level,pitch):
        # Air horn in the distance, slightly nonlinear reed/horn coupling,
        # frayed cutoff and irregular wind pressure. Different from the console.
        t=time(duration)
        p=t/duration
        supply=ease(p,.0,.198,.507,.965)
        plume=self.turbulence(t,22)
        speed=pitch*(.68+.34*supply+.025*plume+.016*self.turbulence(t,54)-.05*p)
        a=integrate(speed)
        b=integrate(speed*(1.32-.058*p+.035*self.turbulence(t,17)))
        mech=.48*np.sin(a)+.29*np.sin(b)+.14*np.sin(a*2)+.14*np.sin(b*2.01)
        reed=np.tanh(1.83*mech+.17*self.air(t,169,636))
        bloom=norm(filt(reed,339,624))*.153+norm(filt(reed,634,950))*.078
        room=self.air(t,190,562)*.214+self.air(t,678,1510)*.077
        self.lay(at,(reed+bloom+room)*supply*(.95+.12*plume),level)

    def roomtone(self,x):
        # A single damped non-periodic reflection cloud. Decorrelation is
        # continuous to avoid flutter echoes on fast menu interactions.
        t=time(self.trail)
        impulse=self.air(t,110,1370)*.84+self.air(t,1010,3610)*.34
        impulse*=np.exp(-t/(.174*self.trail))*smooth((t-.0056)/.012)
        tail=sig.oaconvolve(impulse,x)[:len(x)]
        return x+tail*self.room*rms(x)/rms(tail)

    def finish(self):
        x=self.roomtone(self.y)
        x=filt(x,43,7100,3)
        # Remove low maskers and keep the center of the force on a phone.
        x+=.31*filt(x,215,995,1)
        # Large chambers lose body when the listener has no low octave.
        # Bring the vibration of the sleeve and frame forward in parallel.
        # The original impulses remain intact and the output gain comes later.
        spill={
            'orbit.lock':.50, 'orbit.clear':.39, 'bank.damage':.67,
            'bank.ident':.68, 'orbit.courtClose':.48,
            'orbit.courtPledge':.56, 'orbit.courtComplete':.46,
            'orbit.courtPing':.33, 'orbit.courtOpen':.22
        }.get(self.key,0.)
        if spill:
            upper=sig.sosfiltfilt(sig.butter(2,[247,1770],fs=R,btype='band',output='sos'),x)
            x+=spill*upper
        x=sig.resample_poly(x,1,2)
        assert np.isfinite(x).all() and len(x)==round(SR*LENGTH[self.key])
        # Slight rounded saturation, preserving crest while avoiding
        # single-sample impulses that dominate mobile speaker limiters.
        top=np.max(np.abs(x))
        level=min(.20/rms(x),1.55/top)
        x=np.tanh(x*level)
        x=filt(x,42,8550,2,SR)
        ns=min(439,len(x)//6)
        x[:19]*=smooth(np.linspace(0,1,19))
        x[-ns:]*=smooth(np.linspace(1,0,ns))
        b=x[:len(x)//480*480].reshape(-1,480)
        e=np.mean(b*b,axis=1)
        active=e[e>.005*np.max(e)].mean()**.5
        x*=min(.124/active,.64/abs(sig.resample_poly(x,4,1)).max())
        return np.rint(x*32767).astype('<i2')

def controls(m,what):
    spot=m.touch
    hit=m.press
    pad=m.brush
    lift=m.field
    air=m.vent
    if what=='lock':
        # Magnetic pin commits against a sealed relay. It must still cut
        # through a larger bulkhead on stations where the events coincide.
        spot(0,258,.63,.76,1.01)
        hit(.0011,141,.79,.036,.71)
        air(.012,.222,.24,1,.56,.117)
        lift(.014,.236,.35,[(0,83),(.31,149),(.79,179),(1,102)],.34,.57)
        spot(.171,178,.75,.68,1.54)
        hit(.174,94,1.09,.068,1.22,.0016)
        air(.185,.385,.18,-1,.71,.09)
        m.room=.23
        m.trail=.29
    elif what=='clear':
        # A magnetic release audibly opens the space. Leave the register
        # above the field to the incoming deployment cue and Venn.
        spot(.0004,285,.49,.56,.91)
        hit(.001,129,.62,.034,.48)
        air(.005,.425,.27,1,.73,.32)
        lift(.011,.551,.46,[(0,86),(.31,118),(.65,161),(1,177)],.345,.48)
        pad(.142,.222,.091,.74,.53,False)
        air(.132,.562,.107,-1,.53,.389)
        m.trail=.21
    elif what=='click':
        # Low-displacement recessed key. One physical event.
        pad(0,.058,.19,1.12,.78)
        spot(.0004,316,.79,.69,.75)
        hit(.0015,171,.68,.014,.84,.00135)
        m.room=.059
        m.trail=.052
    elif what=='buzz':
        # Sleeve vibrating against the wrist, one low pulse.
        hit(.001,118,.56,.024,.52)
        spot(.002,267,.59,.43,1.17)
        pad(.006,.312,.24,.67,1.22)
        lift(.005,.389,.46,[(0,129),(.13,157),(.58,132),(.82,105),(1,72)],.15,.71,.162)
        air(.026,.393,.092,-1,.78,.12)
    elif what=='comm':
        # Venn shares this 157 ms onset with voiced radio syllables.
        hit(.0007,207,.44,.012,.254,.0012)
        spot(.0012,367,.49,.26,.66)
        m.rf(.005,.146,.73,True)
        pad(.016,.079,.076,.41,.33)
        m.room=.034
        m.trail=.047
    elif what=='alarm':
        m.duct(.004,.548,.66,156)
        air(.014,.573,.192,-1,.62,.12)
        lift(.012,.487,.22,[(0,121),(.19,139),(.74,115),(1,81)],.32,.82,.21)
        m.room=.31
        m.trail=.24
    elif what.startswith('tag'):
        # Distinct recordings use different signal path failures and room
        # memories. The recordings remain sympathetic, without warning pitches.
        n=int(what[-1])-1
        m.trail=[.34,.29,.45][n]
        m.room=[.114,.157,.086][n]
        hit(.001,[167,112,189][n],.56,[.016,.029,.019][n],.47)
        spot(.004,[301,261,366][n],.57,.48,[.94,1.22,.86][n])
        m.rf(.008,[.253,.362,.194][n],.59)
        if n==0:
            # Iles, a remote signal across an exposed deck.
            air(.044,.949,.092,1,.94,.154)
            pad(.048,.198,.12,.64,.32,False)
            lift(.061,.529,.11,[(0,68),(.15,141),(.65,106),(1,63)],.24,.65)
        elif n==1:
            # Okafor, caught in the machine room's pressure wash.
            lift(.022,.779,.143,[(0,147),(.37,95),(1,67)],.15,.93)
            air(.065,.887,.097,-1,.48,.25)
            pad(.099,.364,.092,1.27,.57)
        else:
            # Reyes, a rubbed sleeve and a short loss of carrier.
            pad(.023,.312,.167,.77,.88)
            m.rf(.19,.39,.084,True)
            air(.047,.99,.08,-1,1.2,.088)
            lift(.026,.727,.112,[(0,81),(.48,128),(1,93)],.25,.79)
    else:raise KeyError(what)

def interfaces(m,what):
    spot=m.touch
    hit=m.press
    pad=m.brush
    lift=m.field
    air=m.vent
    if what=='hitmarker':
        # Short compressive wet snap. A sustained rifle burst must retain
        # its own pitch and muzzle edge even with consecutive hit markers.
        hit(.0008,174,.74,.024,1.01,.0013)
        spot(.0003,439,.61,.91,.62)
        pad(.002,.074,.33,1.15,1.12)
        air(.002,.063,.187,-1,1.53,.052)
        m.room=.04
        m.trail=.064
    elif what=='shield':
        # Failure of a loaded film under tension followed by an implosion.
        spot(.0005,277,.74,.96,.73)
        pad(.002,.145,.41,1.54,.87,False)
        air(.003,.262,.37,-1,1.73,.181)
        lift(.003,.249,.51,[(0,226),(.19,183),(.53,108),(.91,59),(1,47)],.14,.82)
        hit(.051,101,.72,.077,.92,.0022)
        air(.112,.238,.128,-1,.92,.22)
        m.trail=.208
    elif what=='damage':
        # Two paths, bone conduction and the impact on outer fabric. No
        # second hit to confuse a new damage event.
        hit(0,88,1.2,.077,1.06,.0028)
        spot(.001,211,.57,.58,1.47)
        pad(.004,.142,.38,.93,1.39)
        air(.021,.304,.178,-1,.24,.09)
        lift(.007,.426,.25,[(0,133),(.23,81),(.7,62),(1,51)],.27,.78)
        m.room=.079
    elif what=='click':
        spot(.0005,276,.62,.57,.94)
        pad(.001,.069,.206,.71,.54)
        hit(.002,152,.68,.016,.498,.0013)
        m.room=.066
        m.trail=.053
    elif what=='alert':
        # Short, dark pressure ridge through the wrist casing.
        spot(.0007,236,.52,.42,1.32)
        hit(.002,135,.54,.031,.81)
        lift(.002,.371,.47,[(0,125),(.22,181),(.56,153),(1,87)],.164,.77,.129)
        pad(.017,.196,.183,.84,1.67)
        air(.012,.388,.113,-1,.92,.228)
    elif what=='confirm':
        # The subtle outward stroke in the mission clear, compressed for UI.
        spot(.0003,336,.68,.46,.87)
        hit(.001,156,.71,.025,.69)
        air(.009,.253,.216,1,.85,.278)
        lift(.01,.262,.318,[(0,94),(.26,128),(.76,187),(1,194)],.32,.46)
        m.room=.096
    elif what=='radio':
        spot(0,312,.48,.71,.74)
        hit(.0013,163,.49,.018,.42,.0018)
        m.rf(.005,.28,.78)
        air(.006,.289,.097,-1,.56,.131)
        m.room=.067
    elif what=='alarm':
        # A wind-driven emergency horn in a larger space.
        air(.001,.864,.179,1,.62,.091)
        m.duct(.012,.839,.64,137)
        lift(.023,.884,.29,[(0,117),(.25,103),(.48,98),(1,57)],.19,.78,.35)
        air(.313,.707,.094,-1,1.13,.26)
        m.room=.356
        m.trail=.43
    elif what=='heal':
        # Autoinjector into flesh followed by a long antiphonal inhalation.
        hit(.002,139,.77,.027,.74)
        spot(.003,259,.68,.7,.85)
        pad(.006,.242,.235,.56,.95,False)
        air(.034,.502,.283,1,1.45,.168)
        lift(.056,.874,.227,[(0,73),(.22,98),(.7,141),(1,132)],.212,.71)
        air(.326,.937,.183,-1,.57,.27)
        pad(.51,.512,.073,.62,.48,False)
        m.trail=.221
    elif what=='shimmer':
        # Light across a sorptive optic. Motion, opening and texture take
        # over the glint formerly given by a five-note high bell cascade.
        air(.001,.56,.28,1,1.32,.357)
        pad(.053,.361,.112,1.69,.41,False)
        lift(.014,.655,.211,[(0,82),(.28,135),(.52,193),(.76,164),(1,128)],.318,.57)
        air(.153,.582,.143,-1,1.15,.262)
        m.trail=.209
    elif what=='ident':
        # Deep Reach pressure swell, hull weight, vapor over the grille.
        air(.002,.996,.203,1,.97,.734)
        lift(.004,1.29,.336,[(0,67),(.42,95),(.61,125),(.85,114),(1,91)],.517,.67)
        pad(.294,.477,.087,1.23,.39,False)
        hit(.754,77,1.13,.248,1.25,.0051)
        spot(.757,171,.65,.91,2.72)
        air(.761,1.67,.24,-1,1.01,.109)
        lift(.761,2.18,.33,[(0,141),(.127,109),(.56,94),(1,68)],.166,.46)
        lift(.794,1.804,.163,[(0,147),(.31,168),(.75,153),(1,121)],.21,.59)
        air(1.233,1.731,.136,1,.98,.301)
        m.room=.219
        m.trail=.76
    else:raise KeyError(what)

def court(m,what):
    # The Sol Court device is a wipeable membrane on a padded, steel-backed desk.
    spot=m.touch
    hit=m.press
    pad=m.brush
    lift=m.field
    air=m.vent
    m.room=.113
    m.trail=.179
    if what=='Open':
        spot(.001,236,.67,.487,1.09)
        hit(.002,141,.69,.031,.71)
        air(.004,.442,.20,1,.63,.28)
        pad(.038,.223,.17,.74,.78,False)
        lift(.017,.49,.306,[(0,77),(.39,117),(.73,146),(1,137)],.31,.51)
        air(.115,.508,.112,1,.82,.06)
    elif what=='Close':
        pad(.001,.171,.173,.68,.53)
        lift(.003,.335,.318,[(0,152),(.15,137),(.86,79),(1,56)],.171,.51)
        air(.008,.309,.208,-1,.82,.131)
        hit(.204,111,.706,.051,.59)
        spot(.207,191,.69,.47,1.16)
        air(.231,.244,.083,-1,.51,.2)
    elif what=='Select':
        spot(.0005,287,.54,.46,.85)
        hit(.0027,151,.524,.019,.61,.00284)
        pad(.001,.086,.181,.89,1.07)
        air(.012,.164,.077,1,.42,.123)
        m.room=.065
        m.trail=.074
    elif what=='Wave':
        # An arm rising near the microphone. Fabric travels over the cuff.
        pad(.002,.44,.271,.86,1.13,False)
        air(.006,.638,.162,1,.89,.256)
        lift(.031,.677,.194,[(0,83),(.35,141),(.66,153),(1,117)],.33,.72)
        pad(.311,.409,.113,.6,.73)
    elif what=='Choice':
        spot(.001,297,.52,.55,.95)
        hit(.0017,131,.53,.029,.51)
        pad(.003,.112,.177,.91,.72,False)
        lift(.012,.212,.216,[(0,106),(.28,152),(.66,175),(1,161)],.308,.56)
        m.room=.077
    elif what=='Dialogue':
        hit(.001,167,.59,.021,.53)
        pad(.002,.147,.243,.52,.45)
        m.rf(.011,.171,.217,True)
        air(.035,.22,.066,1,.74,.188)
        m.room=.058
    elif what=='Ping':
        # The name survives for save compatibility. A cloth-covered alert
        # rather than a metallic ring.
        pad(.002,.303,.16,.62,1.65)
        spot(.0011,207,.542,.405,1.11)
        hit(.001,109,.658,.038,.66)
        lift(.003,.54,.367,[(0,107),(.29,152),(.43,138),(1,83)],.164,.64,.064)
        air(.012,.603,.115,-1,.87,.134)
    elif what=='Pledge':
        # A heavy seal on a pressure mat, then the desk powers down.
        pad(.003,.341,.178,.879,.57,False)
        hit(.002,126,.594,.056,.63)
        air(.03,.785,.201,1,.84,.42)
        lift(.009,.858,.316,[(0,72),(.32,101),(.65,156),(1,121)],.44,.57)
        hit(.533,77,1.025,.186,.89,.003)
        spot(.535,198,.73,.74,1.89)
        pad(.539,.249,.221,.94,.83)
        air(.561,1.27,.201,-1,.86,.116)
        lift(.567,1.7,.293,[(0,108),(.176,87),(.67,72),(1,52)],.15,.56)
        air(.78,1.64,.104,1,.48,.326)
        m.room=.239
        m.trail=.615
    elif what=='Recruit':
        # A sleeve across the contract, followed by a solid palm contact.
        spot(.002,239,.484,.38,1.43)
        hit(.004,142,.589,.045,.5)
        pad(.006,.591,.224,.85,1.19)
        lift(.024,.759,.193,[(0,81),(.43,104),(.84,147),(1,112)],.29,.64)
        hit(.406,90,.892,.112,1.02,.0028)
        spot(.411,214,.634,.553,1.37)
        air(.45,.88,.203,1,.64,.197)
        lift(.418,1.3,.242,[(0,99),(.21,119),(.58,147),(1,135)],.261,.563)
        air(.662,1.266,.141,-1,.81,.131)
        m.trail=.411
        m.room=.182
    elif what=='Errand':
        hit(.0011,143,.783,.055,.74)
        spot(.0022,266,.711,.49,.94)
        pad(.012,.285,.19,.68,.71)
        air(.021,.861,.16,1,.8,.233)
        lift(.046,.957,.336,[(0,68),(.39,121),(.78,148),(1,154)],.271,.57)
        pad(.273,.395,.147,.97,.72,False)
        air(.353,1.184,.129,-1,1.13,.274)
        m.trail=.33
        m.room=.18
    elif what=='Complete':
        # One decisive release. The field opens into the air of the square.
        spot(.0007,219,.734,.65,1.71)
        hit(.001,83,1.032,.153,1.07)
        pad(.004,.322,.25,.86,.41)
        air(.012,1.215,.206,1,.89,.151)
        lift(.023,1.464,.34,[(0,77),(.19,101),(.52,139),(.77,151),(1,145)],.247,.495)
        lift(.204,1.695,.192,[(0,122),(.39,173),(.69,162),(1,128)],.31,.53)
        air(.461,2.181,.153,-1,.88,.229)
        pad(.568,.743,.098,1.02,.38,False)
        m.room=.222
        m.trail=.65
    else:raise KeyError(what)

def render(key):
    m=Mix(key)
    if key.startswith('orbit.court'):court(m,key[11:])
    elif key.startswith('orbit.'):controls(m,key[6:])
    else:interfaces(m,key[5:])
    return m.finish()

def analyze(key,a):
    x=a.astype(float)/32768
    peak=db(np.max(abs(sig.resample_poly(x,4,1))))
    assert peak<=-3 and -26<db(rms(x))<-15 and x[0]==0 and x[-1]==0 and abs(np.mean(x))<.0015,(key,np.mean(x))
    freqs,p=sig.welch(x,SR,nperseg=3072)
    p/=np.sum(p)
    upper=p[freqs>=2600].sum()
    line=np.max(p[freqs>=800])
    phone=filt(x,190,7800,3,SR)
    return (key,peak,db(rms(x)),db(rms(phone)/rms(x)),100*upper,100*line,float(freqs@p))

def export():
    out=ROOT/'masters';out.mkdir(exist_ok=True)
    rows=[];digests=set()
    for key in LENGTH:
        a=render(key)
        rows.append(analyze(key,a))
        h=sha256(a).digest()
        digests.add(h)
        wavfile.write(out/(key+'.wav'),SR,a)
    assert len(digests)==len(rows)==31
    # Reject DC, excessive upper tones, silent or clipped segments, and
    # low-end-only designs. The original sample lengths are checked in finish().
    assert min(r[3] for r in rows)>-3.9
    assert max(r[4] for r in rows)<4.0
    assert max(r[5] for r in rows)<2.1
    lines=['# Sol Court, wrist and ship signals','','These 31 masters replace the v14 desk bells, keyed radio transients, tag motifs, positive and negative UI tones and atmosphere warnings. Rebuild with `python3 tools/stargrim/studio/render.py ../signals --only signals15`. The script generates all sound from code, with no recording inputs.','','Each action retains its original sample count. A 96 kHz renderer couples a flexible pressure chamber and a damped shell with separate friction, cloth, air, radio and low induction layers. Longer events have a single continuous movement. Venn’s short 157 ms radio intake leaves almost the entire wordless line clear. Tag recordings use different damaged carriers and room textures. Sleeve and membrane noises replace keyed notes at the recruitment desk. Only the alarm family uses an air horn.','','## Measurements','','All figures are for the dry 48 kHz mono master. Peak is a 4× interpolated estimate in dBTP. RMS is in dBFS across the entire file. Phone shows change in RMS after a 190 Hz to 7.8 kHz bandpass as a rough check of usable midrange. High gives the percentage of energy from 2.6 kHz up. Line gives the largest single spectral bin above 800 Hz as a percentage of total power, using Welch spectra with 15.625 Hz bins. These measurements do not substitute for listening on the target hardware.','','| ID | Peak | RMS | Phone | High | Line | Centroid Hz |','|---|---:|---:|---:|---:|---:|---:|']
    for key,peak,rmsdb,pdelta,upper,line,c in rows:
        line=f'| {key} | {peak:.2f} | {rmsdb:.2f} | {pdelta:.2f} | {upper:.3f}% | {line:.3f}% | {c:.0f} |'
        print(line)
        lines.append(line)
    (ROOT/'qa').mkdir(exist_ok=True)
    (ROOT/'qa'/'signals15.md').write_text('\n'.join(lines)+'\n')
if __name__=='__main__':
    export()
