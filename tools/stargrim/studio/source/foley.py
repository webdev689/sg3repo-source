"""Weapon and fire support choreography and timing checks."""
import json
from math import pi
import numpy as np
from scipy.io import wavfile

from titles import ITEMS
from weapon_materials import FS, N, RATE, T, Take, contour, db, fade, out, qa, report, rms, truepeak


def fire():
    # Dorset. Pressure flash, barrel choke, abrupt ejection and padded rear stop.
    for name,k in [('orbit.auto',1),('bank.ballistic',.892),('bank.heavy',1.352)]:
        s=Take(name,.92*k)
        s.report(0,1,k)
        s.contact(.002,'tray',.81,1.07/k)
        s.air(.005,.226*k,158/k,427/k,.69,.0017,.168,54)
        s.jet(.009,.197*k,.59,k)
        s.body(.02,.851*k,.34*k)
        s.slide(.027,.061*k,'well',.24,1/k)
        s.contact(.084*k,'lock',.43,1/k)
        if k>1.2:
            s.air(.051,.49,45,165,.38,.011,.211,39)
            s.jet(.12,.43,.199,.86)
        s.print()
    # Gatling. The onset carries the mechanism. Avoid a second repeating
    # train of casing or gear impacts between the closely spaced discharges.
    for name,k in [('orbit.gatling',.89),('bank.rotary',.96),('orbit.breech0',.851),('orbit.breech1',.899),('orbit.breech2',.838)]:
        s=Take(name,.398)
        s.report(0,1,k*.817)
        s.air(.001,.123,154*k,580*k,.67,.001,.204,65)
        s.air(.003,.114,75,195,.73,.005,.26,55)
        s.contact(.008,'tray',.57,k)
        s.slide(.009,.061,'tray',.354,k)
        s.jet(.022,.137,.261,.85)
        s.body(.044,.32,.164,k)
        s.print()
    # Jovian. A high-pressure carrier over a buckling membrane, a turbulent
    # fluid jet and a staggered release from the secondary chamber.
    for name,k in [('orbit.gun',1.),('bank.laser',1.213)]:
        s=Take(name,.91)
        s.report(0,.74,.74*k)
        t=T(.227);u=t/.227
        f=(136+435*np.exp(-t/.022))*(1+.136*np.tanh(s.rand(t,9,197)))*k
        phase=np.cumsum(f)*2*pi/FS
        membrane=np.tanh(1.4*np.sin(phase+.68*s.rand(t,25,447))+.35*s.rand(t,55,360))
        flow=.81+.61*s.rand(t,240,1040)
        s.add(.001,membrane*flow*(1-np.exp(-t/.002))*np.exp(-t/.071),.91)
        s.jet(.007,.251,.851,1.132)
        s.air(.018,.226,521,1030,.386,.004,.227,100)
        s.piston(.045,.6,99,1.14)
        s.air(.032,.396,82,316,.412,.007,.21,41)
        s.body(.078,.81,.212)
        s.print()
    # Crimson. A breaking arc, delayed crown of heated air and low expansion.
    for name,k in [('orbit.plasma',1),('bank.plasma',.91)]:
        s=Take(name,.924)
        s.report(0,.94,1.16*k)
        t=T(.236);u=t/.236
        corona=s.rand(t,770,8600);arc=s.rand(t,73,640)
        gate=np.maximum(0,.93*s.rand(t,47,604)+.34)
        corona*=np.tanh(gate**1.8)*np.exp(-t/.062)
        s.add(.002,corona,.732)
        s.add(.011,np.tanh(arc*1.41)*(1+.284*s.rand(t,217,1261))*np.exp(-t/.098),.852)
        s.air(.019,.29,380,1420,.46,.007,.207,96)
        s.piston(.04,1.03,84*k,1.58)
        s.air(.038,.521,39,195,.62,.008,.219,49)
        s.body(.056,.821,.271)
        s.print()
    # Saturnian. The arc is suspended for 257 ms then pinches down. Its
    # irregular low-formant pulse does not continue into the next discharge.
    for name,k in [('orbit.beam',1.),('bank.cannon',.87)]:
        s=Take(name,.78)
        s.report(0,.82,1.31/k)
        t=T(.257);u=t/.257
        v=contour(u,[(0,0),(.06,1),(.29,.81),(.62,.53),(.89,.365),(1,0)])
        motor=(99+101*np.exp(-t/.012)-18*u)*k
        p=np.cumsum(motor*(1+.072*s.rand(t,22,42)))*2*pi/FS
        buzz=np.sin(p+.32*s.rand(t,16,121))+.21*np.sin(2.071*p)
        y=.456*buzz+.46*s.rand(t,76,524)+.232*buzz*s.rand(t,362,1520)
        y+=.113*s.rand(t,1083,7380)
        s.add(0,np.tanh(y*1.21)*v,.836)
        s.air(.006,.249,146,400,.231,flutter=87,level=[(0,0),(.14,1),(.82,.68),(1,0)])
        s.jet(.174,.28,.198,.95)
        s.body(.114,.626,.158)
        s.print()
def open_well(s,t,g,k=1):
    s.contact(t,'lock',g*.58,k*1.04)
    s.contact(t+.008,'well',g*.8,k)
    s.slide(t+.012,.144,'well',.91*g,k,True)
    s.air(t+.043,.207,94,568,g*.42,.005,.247,54)
    s.fabric(t+.071,.27,.419*g,True)

def seat(s,t,g,k=1):
    # One weighty impact and a single very close spring catch. At time zero
    # for the standalone seat. The game can withhold it on a cancelled reload.
    s.contact(t,'well',g,k)
    s.piston(t,g*.81,151*k,.78)
    s.contact(t+.009,'lock',g*.657,k*1.067)
    s.air(t+.001,.171,113,777,g*.457,.001,.193,51)
    s.air(t+.004,.06,1474,7493,g*.222,.001,.141,173)

def bolt(s,t,g,k=1,span=.139):
    s.contact(t,'well',g*.47,k)
    s.slide(t+.003,span*.55,'lock',g*.84,k)
    s.slide(t+span*.538,span*.48,'well',g*.61,k,True)
    s.contact(t+span,'lock',g,k)
    s.piston(t+span,g*.66,145*k,.622)
    s.air(t+span,.117,119,592,g*.44,.001,.19,67)
    s.air(t+span+.005,.078,622,2296,g*.233,.001,.15,142)

timings={'Dorset':(1.064,1.56),'Gatling':(2.12,2.72),'Jovian':(.93,1.41),
         'Saturnian':(1.006,1.312),'Crimson':(1.12,1.52),'':(.953,1.56)}
splits=['Jovian','Gatling','Dorset']
def handling():
    for faction,(c,d) in timings.items():
        s=Take('orbit.reload'+faction,d)
        k={'Jovian':1.063,'Dorset':1.,'Saturnian':.907,'Crimson':.987,'Gatling':.772,'':1.09}[faction]
        # A single hand moves continuously across each action. Distinct
        # preparation motions leave room between ejection and insertion.
        s.fabric(0,.247,.363)
        s.contact(.001,'grip',.418,k)
        if faction=='Gatling':
            # Large hinged tray. Soft canvas drags up through the region once
            # occupied by fourteen regular metal link impacts.
            s.contact(.079,'lock',.671,.882)
            s.slide(.086,.327,'tray',.825,k)
            s.jet(.123,.364,.283,.772)
            s.contact(.398,'tray',.741,k)
            s.piston(.399,1.03,98,1.14)
            s.fabric(.442,.501,.301,True)
            s.slide(.623,.45,'grip',.53,k)
            s.contact(1.038,'grip',.44,k)
            s.fabric(1.174,.507,.274)
            s.slide(1.29,.482,'tray',.548,k,True)
            s.contact(1.732,'well',.56,k)
            s.air(1.35,.469,190,986,.192,.042,.349,38)
        elif faction=='Crimson':
            s.contact(.059,'well',.511,k)
            s.jet(.065,.517,.669,1.069)
            s.air(.09,.443,76,356,.399,.014,.259,75)
            s.slide(.186,.281,'glass',.59,k,True)
            s.surge(.543,.452,.439,k)
        elif faction=='Saturnian':
            s.slide(.051,.172,'tray',.762,k)
            s.contact(.211,'lock',.63,k)
            s.jet(.22,.387,.58,.81)
            s.surge(.492,.471,.631,.768)
        elif faction=='Jovian':
            open_well(s,.063,.782,k)
            s.jet(.076,.321,.446,k)
            s.air(.12,.411,144,566,.26,.006,.231,120)
            s.piston(.237,.458,145,.68)
        else:
            open_well(s,.092,.884,k)
            s.air(.273,.382,89,530,.241,.019,.283,42)
            s.slide(.352,.293,'grip',.329,k)
        s.fabric(c-.584,.457,.3,True)
        if faction!='Gatling':s.contact(c-.402,'grip',.357,k)
        s.fabric(c-.233,.207,.213)
        s.slide(c-.149,.148,'tray' if faction=='Gatling' else 'well',.718,k)
        seat(s,c,1.08,k)
        if faction=='Crimson':
            s.jet(c+.042,.29,.331,.947)
            s.surge(c+.071,.232,.329,.949)
        elif faction=='Jovian':
            s.jet(c+.019,.217,.361,1.08)
            s.slide(c+.146,.114,'grip',.374,k)
            s.contact(c+.255,'well',.43,k)
        elif faction=='Saturnian':
            s.air(c+.006,.267,136,772,.31,.009,.244,101)
            s.jet(c+.016,.247,.246,.82)
        elif faction=='Gatling':
            s.slide(c+.071,.312,'tray',.705,k,True)
            s.contact(c+.374,'tray',.97,k)
            s.piston(c+.375,.843,103,1.04)
            s.jet(c+.385,.202,.27,.86)
        else:
            bolt(s,c+.149,.751,k,.161)
        s.fabric(d-.222,.219,.259,True)
        s.print(c if faction in splits else None)
    for name,d in [('orbit.equip',.404),('bank.swap',.49)]:
        s=Take(name,d)
        s.fabric(0,d*.87,.668)
        s.contact(.001,'grip',.57)
        s.slide(.034,d*.414,'well',.491,1,True)
        s.contact(d*.477,'tray',.84)
        s.piston(d*.478,.51,143,.88)
        s.fabric(d*.51,d*.49,.379,True)
        s.print()
    for kind,d in [('cycle',.268),('magout',.428),('magin',.30),('rack',.389),('vent',.84),('charge',.92)]:
        s=Take('bank.'+kind,d)
        if kind=='cycle':bolt(s,0,.932,1.13,.068)
        elif kind=='magout':open_well(s,0,1,.984)
        elif kind=='magin':seat(s,0,.926,1.154)
        elif kind=='rack':bolt(s,0,.92,1,.191)
        elif kind=='vent':
            s.contact(0,'tray',.629,.826)
            s.jet(.006,.799,.793,.937)
            s.air(.022,.384,129,454,.326,.003,.236,59)
        else:
            s.contact(0,'well',.337,.886)
            s.surge(0,.716,.776,.937)
            s.jet(.346,.386,.326,1.27)
            s.contact(.713,'grip',.571)
            s.piston(.713,.722,123,1.114)
        s.fabric(.009,d*.77,.232)
        s.print()

def slipstream(s,at,d,v,k=1):
    # Supersonic shear heard off-axis. Sound sweeps through a changing spatial
    # bandwidth rather than following a pitched whistle.
    t=T(d);u=t/d
    p=(u-.217)*6.66
    speed=1/(1+.58*p/np.sqrt(1+p*p))
    gain=(1+p*p)**(-.86)*np.minimum(1,t/.009)
    rough=s.rand(t,438*k,3560*k)+.723*s.rand(t,163*k,547*k)
    phase=np.cumsum(speed)/FS
    y=np.interp(phase,t,rough,period=d)
    s.add(at,fade(y*gain,N(.035)),.52*v)
    s.air(at,d,210,620,.38*v,.004,.254,124)

def detonate(name,k,frag=False):
    s=Take(name,2.04*k)
    s.report(0,1.205 if frag else .89,k)
    s.contact(.001,'well',.74,k)
    s.piston(.006,1.35,114/k,1.44)
    # The core gives way to a lower roll. Large masses surround one shock
    # instead of firing a regular train of repeated attack sounds.
    s.air(.003,.433*k,71,231,.91,.001,.185,22)
    s.air(.005,.613*k,242,1840,.693,.003,.209,72)
    s.air(.006,.417*k,1056,7430,.367,.002,.217,158)
    s.air(.017,1.057*k,39,134,.884,.007,.214,22)
    s.air(.026,1.392*k,107,479,.701,.018,.204,31)
    s.air(.043,1.174*k,359,2031,.357,.021,.176,62)
    s.air(.088,1.754*k,47,289,.48,.063,.221,16)
    s.air(.123,1.636*k,213,1574,.195,.04,.185,65)
    s.air(.291,1.451*k,1091,5472,.125,.071,.163,147)
    s.piston(.049*k,.827,77/k,1.87)
    s.body(.07,1.231*k,.361)
    if frag:
        s.jet(.011,.289,.527)
        slipstream(s,.073,.242,.34)
        slipstream(s,.182,.283,.241,.711)
        s.air(.087,.842,1260,7900,.144,.004,.228,155)
    else:
        s.air(.066,1.061*k,55,142,.576,.024,.241,21)
        s.air(.27,1.345*k,143,835,.236,.012,.226,42)
    # Small, diffuse airborne particles have independent random collisions.
    # Debris is pressure through grit, never a sustained bell.
    for i in range(83):
        u=s.r.beta(1.4,3.12)
        pos=(.066+1.667*u)*k
        s.air(pos,s.u(.012,.073),630,7040,s.u(.04,.199)*(1-u),.00035,.24,95)
    for u in [.244,.347,.573,.838,1.224]:
        p=(u+s.u(-.048,.049))*k
        s.contact(p,'deck',.233*(1.29-u*.79),s.u(.77,1.18))
        s.air(p,.201,312,1472,.084*(1.31-u),.002,.214,45)
    s.print()

def airstrike():
    s=Take('orbit.strafe',6.30)
    t=T(s.d)
    p=(t-3.483)/.63
    pitch=1/(1+.36*p/np.sqrt(1+p*p))
    distance=(1+p*p)**(-.55)
    distance*=np.minimum(1,t/.54)*np.minimum(1,(s.d-t)/.95)**1.49
    rotor=np.cumsum((73.5+1.01*s.rand(t,3,21))*pitch)*2*pi/FS
    # Jet exhaust motion and a diffuse compressor wash pass in succession.
    turbine=.256*np.sin(rotor+.36*s.rand(t,8,68))+.121*np.sin(rotor*2.079)
    turbine+=.126*np.sin(rotor*3.2+.49*s.rand(t,14,96))+.069*np.sin(rotor*5.59+.33*s.rand(t,8,83))
    s.add(0,turbine*distance)
    for a,b,v in [(33,123,.451),(115,331,.368),(206,877,.268),(641,2531,.182),(1850,6490,.067)]:
        pressure=distance*(1+.27*np.tanh(s.rand(t,9,57)))
        s.add(0,s.rand(t,a,b)*pressure,v)
    s.body(3.237,2.75,.66)
    s.air(3.61,2.63,53,276,.548,.193,.237,19)
    s.air(3.271,2.517,186,1533,.315,.266,.249,37)
    s.air(3.433,1.927,920,6230,.176,.106,.222,83)
    # Overlapping travelling salvos. Body and ground detonations dominate
    # the leading edge as the pass nears the listener.
    for begin,n in [(1.33,13),(2.25,14),(3.31,16)]:
        s.air(begin,1.037,76,854,.43,.125,.312,36)
        for i in range(n):
            pos=begin+.058*i+s.u(-.004,.004)
            k=.85+.078*(pos-1.33)
            v=s.u(.36,.751)*min(1,i*.17+.462)*k
            s.air(pos,.101,280,2450,.671*v,.0004,.149,96)
            s.air(pos+.002,.139,110,418,v,.0014,.157,45)
            s.air(pos,.076,1061,7704,.291*v,.0004,.117,114)
    for i in range(15):
        pos=1.55+(4.37-1.55)*(i+s.u(-.25,.25))/14
        if i in (0,14):pos=[1.55,4.37][int(bool(i))]
        g=s.u(.66,1.067)*(.621+.4*i/14)
        s.piston(pos,g,89,1.54)
        s.air(pos+.003,.554,59,407,g*.661,.003,.197,47)
        s.air(pos+.012,.344,221,2160,g*.378,.004,.173,76)
        if i in (4,11):slipstream(s,pos+.065,.315,.232,.686)
    s.air(4.37,1.81,48,361,.385,.015,.223,36)
    s.print()

def ordnance():
    s=Take('orbit.fragDraw',.619)
    s.contact(0,'grip',.639,.97)
    s.fabric(0,.296,.696)
    s.slide(.036,.129,'well',.582,1.18,True)
    s.contact(.14,'well',.619,1.036)
    s.slide(.22,.146,'glass',.536,1.17)
    s.contact(.353,'lock',.83,1.076)
    s.fabric(.329,.284,.561,True)
    s.print()
    for name,k in [('orbit.fragRelease',.97),('orbit.throw',1.092),('bank.throw',.82)]:
        s=Take(name,.589)
        s.contact(0,'grip',.45,k)
        s.air(.002,.271,69,417,.747,.014,.233,47)
        s.air(.005,.293,248,1260,.466,.027,.226,56)
        s.fabric(.008,.242,.629)
        s.fabric(.139,.363,.277,True)
        slipstream(s,.001,.217,.176,k)
        if name=='orbit.fragRelease':
            s.contact(.006,'lock',.965,1.141)
            s.slide(.007,.039,'well',.401,1.112)
        s.print()
    for i,k in enumerate((1.,.879,1.122)):
        s=Take('orbit.fragHit'+('' if not i else str(i)),.382)
        s.contact(0,'glass',.787,k)
        s.contact(.00057,'deck',.78,k)
        s.piston(.001,.691,208*k,.718)
        s.air(.001,.108,1760,6430,.351,.0002,.132,151)
        s.slide(.006,[.054,.081,.032][i],'well',.264,k)
        s.body(.012,.347,.114)
        s.print()
    detonate('orbit.fragBurst',.92,True)
    detonate('orbit.blast',1.26)
    detonate('bank.blast',1.084)
    s=Take('bank.ricochet',.613)
    s.report(0,.486,.54)
    s.contact(.002,'deck',.731,1.16)
    slipstream(s,.003,.233,.641,.98)
    s.jet(.032,.34,.242,.812)
    s.body(.066,.546,.116)
    s.print()
    # The support event clocks are absolute. The beacon lock leads the
    # drop by one second. Its swelling pressure resolves on the next event.
    s=Take('orbit.beaconDraw',.65)
    s.fabric(0,.28,.416)
    open_well(s,.002,.644,1.071)
    s.contact(.221,'grip',.619)
    s.surge(.227,.313,.551)
    s.contact(.531,'well',.73,.847)
    s.print()
    s=Take('orbit.beaconLock',1)
    seat(s,0,.769,.921)
    s.piston(.003,.53,119,.991)
    s.surge(.002,.187,.317,1.036)
    s.jet(.037,.269,.227)
    lift=[(0,0),(.126,.086),(.48,.278),(.81,.578),(.946,.931),(.992,1),(1,0)]
    s.air(.114,.886,74,418,.456,flutter=36,level=lift)
    s.air(.12,.88,201,1268,.249,flutter=62,level=lift)
    s.air(.143,.857,702,5327,.183,flutter=81,level=lift)
    s.air(.149,.851,1830,6910,.085,flutter=93,level=lift)
    t=T(.862);u=t/.862
    f=239-143*u+11*s.rand(t,13,51)
    p=np.cumsum(f)*2*pi/FS
    s.add(.138,contour(u,lift)*np.sin(p+.51*s.rand(t,16,125)),.188)
    s.print()
    s=Take('orbit.beaconDrop',1.686)
    s.report(0,.887,1.337)
    s.piston(.021,1.059,75,2.32)
    s.contact(.006,'deck',.971,.845)
    s.air(.009,.993,41,244,.728,.008,.201,36)
    s.air(.008,.61,116,1468,.389,.005,.211,87)
    s.body(.031,1.561,.317)
    s.contact(.166,'tray',.62,.86)
    s.piston(.166,.63,107,1.064)
    s.slide(.179,.396,'tray',.34,.934,True)
    s.jet(.204,.891,.517,.869)
    s.contact(.563,'lock',.496,.822)
    s.air(.568,.863,111,688,.214,.023,.233,52)
    s.print()
    s=Take('orbit.supply',.638)
    s.fabric(0,.352,.511)
    s.contact(0,'grip',.61)
    s.slide(.022,.201,'tray',.891,.991)
    s.jet(.126,.24,.274,.837)
    seat(s,.302,.919,.88)
    s.fabric(.332,.273,.366,True)
    s.print()
    s=Take('orbit.deploy',1.86)
    s.contact(0,'tray',.793,.74)
    s.piston(0,.856,106,1.147)
    s.slide(.05,.426,'tray',.382,.89)
    s.air(.002,.73,111,674,.398,.005,.238,43)
    s.surge(.012,.464,.663,.84)
    s.contact(.476,'deck',.663,.937)
    s.jet(.473,.79,.366,.81)
    s.piston(.479,1.103,89,1.68)
    s.air(.477,1.292,113,474,.297,.021,.237,29)
    s.body(.48,1.354,.225)
    s.print()
    airstrike()

def verify():
    ids={x['id'] for x in ITEMS if x['cat'] in ('Weapons','Grenades & orbitals','Shared · Weapons')}
    pieces={'orbit.'+action+k for k in splits for action in ('seat','magout')}
    assert ids|pieces==set(report),(ids|pieces)^set(report)
    assert len(report)==51==len({v['sha256'] for v in report.values()})
    def read(name):return wavfile.read(out/('orbit.'+name+'.wav'))[1]
    for gun,(commit,length) in timings.items():
        x=read('reload'+gun);a=round(RATE*commit)
        assert len(x)==round(RATE*length)
        assert max(abs(x[a:a+96]))>1100,gun
        if gun in splits:
            assert np.array_equal(x[:a],read('magout'+gun))
            assert np.array_equal(x[a:],read('seat'+gun))
    fixed={'strafe':6.3,'beaconLock':1.,'fragDraw':.619,'beaconDraw':.65}
    for key,length in fixed.items():assert len(read(key))==round(RATE*length)
    runs={}
    for gun,period,shots in [('auto',.32,24),('gun',.32,24),('plasma',.32,24),('beam',.27,24),('breech',.12,72)]:
        names=[gun+str(i) for i in range(3)] if gun=='breech' else [gun]
        x=[read(k)/32768. for k in names]
        mix=np.zeros(round(RATE*period*(shots-1))+len(x[0]))
        for j in range(shots):
            y=x[[0,2,1,2,0,1][j%6]] if len(x)>1 else x[0]
            p=round(RATE*period*j)
            mix[p:p+len(y)]+=y
        peak=db(truepeak(mix))
        assert peak<=-3.,(gun,peak)
        runs[gun]={'interval':period,'shots':shots,'peak4xDB':peak,'rmsDB':db(rms(mix[:round(RATE*shots*period)]))}
    result=dict(description='Dry mono 48 kHz PCM16. True peaks via 4x resampling. Windowed 1–10 kHz narrow-band concentration in percent. Phone proxy is 190–8000 Hz.',rateHz=RATE,masterCount=len(report),catalogCount=len(ids),reloadCommitAndLength=timings,exactSplitReassembly=splits,fixedDurationSeconds=fixed,unityDryMagazineTests=runs,masters=report)
    (qa/'foley.json').write_text(json.dumps(result,indent=2)+'\n')
    print('Verified',len(report),'unique masters, PCM, reload joins and fixed durations')
    print(runs)

if __name__=='__main__':
    fire()
    handling()
    ordnance()
    verify()
