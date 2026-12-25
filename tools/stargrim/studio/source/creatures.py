"""Lattice, Bulwark, damage, and shared voice events."""
import hashlib
import json
import os
import subprocess

import numpy as np
from scipy import signal
from scipy.io import wavfile

from anatomy import BOSS_CONTACTS, FRAMES, SR, Take, air_filter, bend, clock, db, edge, ramp, rms, shape
from studio_paths import REPO, ROOT
from titles import ITEMS

CATS = ("Lattice", "The Bulwark", "Damage", "Shared · Creatures", "Speech")
METRICS = ROOT / "qa" / "creatures.json"


def collapse(s, right):
    # The two death animations share a 20 Hz impact clock, not a shared recording.
    vent, brace, shoulder, skull = BOSS_CONTACTS
    m=.87 if right else 1.
    s.plates(0,.55,.81,358*m,True,1.56)
    s.snaps(.002,.23,.51,13,1180*m,True)
    s.body(.001,.56,.68,81*m)
    s.seep(.022,.418,.49,19,.62)
    p=[89,120,103,128,96,54,46] if right else [117,132,97,106,72,65,37]
    s.throat(.036,.887,1.04,p,[.27,.91,.87,.63,.27,.06],[.42,.98,.6,.89,.19],.72,.76,.24)
    s.rasp(.11,.665,.54,[571*m,915*m,790*m,671*m,311*m],[0,.9,.74,.45,0],1.4)
    s.lung(.531,.311,.49,[270,618,873],[0,.78,1,.72,0],True)
    s.snaps(.6,.21,.33,7,426*m)
    # Organ discharge.
    s.body(vent,.798,1.61,49*m)
    s.gust(vent,.709,1.09,(39,284),[.86,1,.64,.3,.04,0],86)
    s.pulp(vent,.88,.79,1.27)
    s.snaps(vent+.011,.49,.56,18,818*m,True,1.43)
    s.throat(vent+.08,.59,.62,[74,62,51,32],[.16,.82,.49,.12,0],[.64,.47,.27],.68,.91,.62)
    # Bracing wrist. The right-first collapse holds longer on the off hand.
    s.body(brace,.37,1.05,101*m)
    s.plates(brace,.31,.74,244*m)
    s.snaps(brace,.108,.61,8,947*m)
    s.gust(brace+.006,.277,.59,(153,841),[1,.71,.44,.11,0],47)
    s.rasp(brace+.037,.491 if right else .324,.51,
           [216*m,494*m,233*m,171*m],[0,.81,.56,.83,.17,0],2.)
    s.gust(shoulder-.26,.26,.47,(108,672),[0,.18,.51,1],22)
    # Full body and metal deck, then the head and a quiet trickle of shards.
    s.body(shoulder,.807,1.8,47*m)
    s.body(shoulder+.019,.57,1.03,116*m)
    s.plates(shoulder,.83,.78,133*m,True,.64)
    s.snaps(shoulder+.005,.482,.52,16,728*m,True)
    s.gust(shoulder,.53,.86,(76,2103),[1,.72,.23,.07,0],83)
    s.lung(shoulder+.041,.581,.59,[379,735,532,211],[.12,1,.83,.29,0],True)
    s.pulp(skull,.87,.83,.84)
    s.body(skull,.607,1.39,63*m)
    s.plates(skull,.29,.83,279*m)
    s.snaps(skull+.023,.53,.37,11,1160*m,True)
    s.seep(skull+.012,.389,.31,13,.8)
    s.gust(skull+.163,.655,.22,(211,1099),[.41,.79,.21,.33,.24,0],42)
    s.rasp(skull+.112,.617,.25,[439*m,318*m,151*m],[.29,.91,.32,.18,0],1.45)


def boss(s, name):
    if name=='awakening':
        # Camera owns 4.1 s. Lift the plates first. Leave the vocal range to roar at 1.12 s.
        s.body(.0,.95,.72,47)
        s.gust(0,1.11,.56,(52,259),[.29,.71,.48,.91,.32,0])
        s.plates(.046,.76,.72,168,True)
        s.rasp(.053,.77,.58,[108,256,242,386,199],[.05,.8,1,.33,0],1.9)
        s.snaps(.1,.84,.43,13,781,True,1.28)
        s.lung(.19,.83,.8,[279,1031,793,562],[.05,.43,.96,.87,0],True)
        s.body(.533,.61,.83,72)
        s.gust(.78,.399,.49,(187,1728),[.25,.75,.31,0])
        s.snaps(1.271,.853,.106,10,1550,True)
        s.gust(1.136,2.45,.158,(57,141),[0,.22,.39,.74,.5,.21,0])
        s.body(2.813,.85,.54,58)
        s.plates(2.846,.721,.24,170,True)
        s.snaps(2.879,.477,.18,11,697)
        s.lung(2.916,.79,.27,[320,731,201],[0,.74,.25,0],True)
    elif name=='roar':
        s.body(0,.442,.48,62)
        s.plates(.014,.334,.43,214)
        s.snaps(.007,.27,.32,8,669)
        s.lung(.0,1.489,.49,[531,862,567,321,210],[.14,.74,.31,.78,.93,.23,0],True)
        s.throat(.0,1.503,1.19,[56,94,124,96,87,71,91,68,47,36],
                 [.63,1,.89,.69,.27,.89,.73,.39,.17,.04],
                 [.28,.96,.83,.59,.48,.81,.72,.18],.68,.73,.22)
        s.throat(.085,1.141,.59,[116,182,159,136,174,126,63],
                 [0,.78,.47,.15,.82,.21,0],[.52,.93,.47,.84,.23],.94,.61,.33)
        s.rasp(.146,1.016,.36,[471,948,764,639,701,311],[.04,.8,.54,.13,.78,.42,0],1.83)
        s.gust(.198,1.1,.29,(49,172),[0,.97,.27,.91,.19,0])
        s.seep(1.176,.24,.21,13,.68)
    elif name=='bwWindup':
        # The lock is readable immediately, with a 'draw' at the 0.96 s release.
        # By 1.33 s leave a pocket of silence for the independently scheduled slam.
        s.plates(0,.49,.54,596,True)
        s.snaps(.008,.084,.35,4,679,True)
        s.body(.018,.42,.59,101)
        s.throat(.02,.92,.66,[38,55,71,84,132],[.19,.53,.41,.8,1,.41],
                 [.12,.27,.31,.67,.93],.77,.53,.09)
        s.lung(.05,.897,.72,[356,539,1313],[.08,.32,.64,1,0],True)
        s.rasp(.081,.823,.72,[423,478,552,711,911],[.22,.48,.59,.83,1,.94,.1],.68)
        # A single tension rise pulls mass forward. Release still coincides
        # with the animation rather than following a synthetic ticking count.
        t=clock(.773)
        bent=bend(s.grains(t,1237,.017,.35),shape(t,[161,182,207,284,295,427]),2.45)
        s.lay(.169,bent*edge(t,.088,.027)*shape(t,[.24,.28,.43,.74,1,.97]),.66)
        s.gust(.327,.61,.32,(152,673),[.02,.28,.61,.86,1,0],42)
        s.gust(.934,.374,.83,(192,1610),[.92,1,.47,.19,.03,0])
        s.body(.957,.341,.59,88)
    elif name=='bwSlam':
        s.body(.0,.921,1.36,47)
        s.pulp(0,.62,.9,.68)
        s.body(.014,.536,.93,91)
        s.plates(.002,.56,.68,177,True)
        s.gust(0,.791,.73,(45,317),[1,.93,.48,.18,.036,0],99)
        s.gust(.005,.47,.83,(351,2780),[1,.71,.16,.09,0],157)
        s.snaps(.011,.467,.52,22,867,True)
        s.snaps(.067,.632,.35,15,347,False)
        s.throat(.018,.482,.49,[92,71,66,41],[.44,.93,.47,0],[.76,.64,.28],.71,.91,.2)
    elif name=='bwHit':
        s.plates(.0,.164,.71,442)
        s.gust(.001,.18,.42,(368,1618),[1,.73,.33,.15,0],118)
        s.pulp(.003,.71,1.51)
        s.snaps(.004,.059,.38,4,1171,True,.39)
        s.seep(.029,.1,.36,9,.72)
    elif name in ('bwCrack','bwOpen'):
        opened = name=='bwOpen'
        s.body(.0,.425,.92,77 if opened else 108)
        s.plates(.0,.317,.94,399 if opened else 526,True,1.45)
        s.gust(.088,.379,.33,(123,799),[.76,1,.29,.38,.12,0],47)
        s.snaps(.006,.263,.71,11,1437,True,1.02)
        s.snaps(.023,.184,.77,8,567)
        s.pulp(.012,.84,.98,1.02)
        if opened:
            # A dropping cavity, liquid breaking free, then the organ
            # contracting. Rage, when available, owns the answering voice.
            s.rasp(.028,.414,.49,[1260,811,425,172],[.1,.8,.67,0],1.71)
            s.seep(.072,.178,.54,16,.68)
            s.body(.121,.36,.65,83,.27)
            s.gust(.122,.355,.28,(265,1570),[0,.84,.52,.36,0],131)
            s.lung(.052,.436,.51,[980,665,275],[0,.65,.88,.1])
        else:
            s.plates(.149,.271,.41,318)
            s.rasp(.17,.427,.36,[241,591,342,149],[.59,.71,.38,.47,.22,.14,0],1.6)
    elif name=='bwRage':
        # Core opens on this same tick. Do not mask its initial fracture.
        s.lung(.041,.956,.43,[411,919,721,410],[0,.86,.47,.31,0],True)
        s.throat(.093,.98,1.14,[71,96,141,129,112,84,63],
                 [.12,.62,.91,1,.81,.29,.02],[.16,.71,1,.73,.47,.23],.76,.82,.31)
        s.throat(.174,.65,.47,[226,291,241,181],[.21,.9,.78,.06],[.79,.63,.28],1.13,.51,.34)
        s.rasp(.19,.58,.41,[810,1190,931,682],[0,1,.47,0],1.47)
        s.snaps(.675,.217,.26,6,634)
    elif name=='bwSeed':
        # The root travels under the deck; the paired lobes seat one after the other.
        s.gust(0,.749,.53,(154,647),[.08,.38,.71,.39,.67,.13,0])
        s.rasp(.05,.556,.6,[176,496,382,774],[.12,.86,.37,.79,0],1.78)
        s.seep(.08,.418,.54,23,.88)
        for x,m in ((.168,1.),(.417,1.33)):
            s.pulp(x,.68,m)
            s.plates(x,.226,.55,779*m,True)
            s.snaps(x+.012,.134,.42,8,917*m)
            s.rasp(x+.042,.174,.41,[697*m,1165*m,824*m],[0,.84,1,.17,0])
    elif name=='bwHatch':
        s.snaps(.0,.129,.64,9,981,True,.53)
        s.body(.005,.244,.64,172)
        s.seep(.037,.207,.31,17,.83)
        s.pulp(.009,.69,1.43,.64)
        s.bug(.037,.87,1.26)
    elif name in ('bwDeath','bwDeathR'):
        collapse(s, name.endswith('R'))
    else:
        raise KeyError(name)


def lattice(s,name):
    if name=='skitter':
        s.bug(.0,.91)
        s.gust(.016,.364,.23,(461,2236),[.44,.97,.41,.61,.24,0],98)
        s.body(.054,.19,.44,227)
    elif name.startswith('skitterDown'):
        take=int(name[-1]) if name[-1].isdigit() else 0
        scale=(1.2,.91,1.06)[take]
        s.bug(.0,.83,scale,True)
        if take==1:
            s.rasp(.037,.13,.44,[1891,1997,1133],[0,.97,0])
        elif take==2:
            s.plates(.009,.114,.54,641,True)
            s.seep(.051,.131,.37,11,1.31)
    elif name=='husk':
        s.throat(.0,.601,.91,[84,145,112,79,67],[.63,1,.91,.45,.17,0],
                 [.28,.86,.69,.25,.17],.93,.98,.41)
        s.lung(.018,.614,.51,[652,1104,539,318],[.39,.83,.53,.71,.14,0],True)
        s.gust(.033,.227,.32,(172,620),[1,.54,.17,.33,0],43)
        s.throat(.167,.449,.37,[64,79,58,46],[0,.81,.71,.21,0],[.61,.64,.35,.17],.78,1.1,.45)
        s.rasp(.076,.314,.27,[481,798,411],[0,.73,.61,0],1.15)
    elif name=='roar':
        boss(s,name)
    else:
        raise KeyError(name)


def damage(s,name):
    take=int(name[-1]) if name[-1].isdigit() else 0
    if name=='hit':
        # Cloth stretching over armour before the force reaches the chest.
        s.gust(0,.037,.67,(567,4683),[1,.56,.31,.11,0],128)
        s.body(.001,.296,1.07,86,.78)
        s.gust(.003,.155,.56,(289,1522),[1,.71,.26,.14,0],54)
        s.plates(.007,.144,.43,314,False,1.14)
        s.throat(.016,.188,.73,[144,152,111,74],[.06,.94,.64,.19,0],[.23,.79,.42,.12],.92,.87,.27)
        s.lung(.104,.191,.34,[374,581,379],[.16,.69,.33,.09,0],True)
        s.gust(.098,.212,.25,(337,1623),[.13,.64,.91,.24,.1,0],153)
    elif name=='crack':
        # A non-penetrating hit, shorter and drier than an exposed wound.
        s.gust(0,.045,.87,(618,5250),[1,.47,.12,0],173)
        s.plates(.0004,.161,.93,874,True,1.69)
        s.body(.0008,.161,.62,149)
        s.snaps(.002,.072,.41,5,1058,False,.77)
        s.gust(.018,.130,.28,(288,1356),[.9,.64,.33,0],97)
    elif name=='down':
        s.throat(0,.481,.93,[149,119,96,51,38],[.54,.97,.64,.24,0],
                 [.87,.61,.29,.1],.9,.77,.39)
        s.lung(.027,.48,.42,[942,587,218],[.38,.73,.93,.31,0],True)
        s.rasp(.032,.316,.29,[218,416,230,153],[0,.86,.38,.03])
        s.pulp(.185,.46,.94,.55)
        s.body(.244,.31,.92,73)
        s.gust(.269,.3,.32,(127,1196),[.57,.91,.43,.22,0],44)
    elif name=='weak':
        # Two materials fail almost simultaneously. No confirmation note.
        s.plates(.0,.192,.86,763,True,1.31)
        s.body(.003,.237,.58,154)
        s.snaps(.002,.106,.51,6,801)
        s.pulp(.011,.65,1.37)
        s.rasp(.026,.221,.39,[1262,828,545,278],[.42,1,.73,.32,0],1.55)
        s.gust(.053,.224,.29,(206,557),[.41,.87,.57,.13,0])
    elif name=='heal':
        # Step.Vault plays this with Venn's first word. A sealed medical
        # cartridge seats, vents through a regulator and leaves an exhale.
        s.plates(.0,.121,.56,431)
        s.body(.006,.144,.48,142,.68)
        s.gust(.016,.121,.33,(641,2382),[.2,.84,.51,.24,0],41)
        s.gust(.049,.437,.27,(1297,5591),[.83,1,.49,.23,.19,0],32)
        t=clock(.512)
        pressure=shape(t,[.61,1,.92,.47,.34,.13,0])
        valve=bend(s.air(t,92,3530),shape(t,[372,793,953,736,452,250]),1.87)
        s.lay(.048,pressure*valve*edge(t,.018,.051),.41)
        s.lung(.15,.659,.56,[309,513,636,357,240],[.02,.38,.93,.66,.32,0])
        s.gust(.26,.433,.24,(105,514),[0,.5,1,.72,.18,0],26)
        s.throat(.371,.337,.19,[68,87,65,46],[0,.81,.31,0],[.28,.47,.14],.99,1.24,.15)
    elif name=='trauma':
        # Injury is heard through the chest wall. Avoid any sustained whine.
        s.gust(.029,2.287,.16,(49,214),[0,.8,.73,.37,.54,.32,0],8)
        for j,x in enumerate((.138,.744,1.46)):
            level=[1,.81,.54][j]
            s.body(x,.339,level*.91,64,.15)
            s.body(x+.151+j*.012,.297,level*.66,71,.11)
            s.gust(x,.288,level*.29,(108,439),[.38,1,.28,0])
        s.lung(.181,.588,.51,[269,486,624,419],[.09,.84,.87,.56,0],True)
        s.lung(.89,1.308,.47,[558,991,702,399],[0,.71,.86,.41,.13,0])
        s.throat(.911,.823,.24,[82,73,89,67,39],[0,.9,.53,.21,0],[.62,.54,.19],.88,1.07,.36)
        s.gust(.77,1.41,.064,(458,1185),[0,.23,.58,1,.22,0],29)
    elif name.startswith('ricochet'):
        # The hit and the departure have different acoustic positions. A
        # broad, descending flutter follows the sheared lip of the strike.
        k=(1.,.83,1.21)[take]
        s.plates(0,.136/k,.69,891*k,True,1.65)
        s.gust(0,.048/k,.51,(1067,6167),[1,.34,.04,0],167)
        s.body(.0006,.153/k,.58,143*k,.77)
        t=clock(.217/k)
        freqs=([2380,1504,827,642,331],[1910,1092,1486,711,352],[2510,1580,830,481,313])[take]
        f=shape(t,freqs)*(1+.053*s.drift(t,38))
        air=s.air(t,169,4810)
        spray=.69*bend(air,f,2.2,10)+.31*bend(air,f*.48,2.41,8)+.19*air
        path=shape(t,[[0,.91,.51,.32,.16,.04],[.16,.84,.38,.47,.12,0],[.11,.77,.64,.29,.14,0]][take])
        flutter=np.clip(.78+.12*s.drift(t,99)+.18*s.drift(t,47),.31,1.15)
        s.lay(.004,spray*path*edge(t,.0016,.033)*flutter,.53)
        s.snaps(.004,.039,.21,5,779*k,True,.71)
    elif name.startswith('flesh'):
        # Meat under cloth, exposed tissue, leathery haunch.
        m=(1.31,1.65,1.12)[take]
        s.pulp(.0,.89,m)
        if take==0:
            s.gust(.002,.167,.44,(149,969),[.59,.83,.16,.11,0],127)
            s.snaps(.003,.047,.26,8,558)
        elif take==1:
            s.seep(.009,.092,.57,11,1.14)
            s.gust(.017,.123,.28,(851,3142),[.65,1,.41,0],223)
        else:
            s.body(.011,.164,.58,177)
            s.plates(.001,.112,.37,513,False,1.31)
            s.seep(.057,.107,.35,6,.73)
    elif name.startswith('rupture'):
        # In the mission this is the S-shaped blast door or a ruptured cell.
        # Use pressure, a buckling panel and thrown gravel, never viscera.
        m=(1.03,1.17,.9)[take]
        s.gust(.0,.054,.68,(796,4863),[1,.44,.17,0],176)
        s.plates(.0006,.194,.77,406*m,True,1.82)
        s.body(.0013,.366,1.11,64*m,1.15)
        s.body(.012,.278,.51,128*m,.52)
        s.gust(.002,.326,.54,(89,701),[1,.78,.32,.21,0],67)
        s.snaps(.003,.153,.48,12+take,869*m,True,.94)
        s.rasp(.026,.268,.44,np.array([375,622,412,213])*m,[.36,.91,.61,.21,0],1.42)
        if take==1:
            s.gust(.058,.321,.45,(355,1231),[.51,1,.32,.21,0])
        elif take==2:
            s.body(.093,.314,.54,81)
            s.gust(.123,.288,.36,(148,1946),[.81,.52,.21,0],38)
        else:
            s.snaps(.061,.237,.43,16,553,True,.88)
    else:
        raise KeyError(name)


def shared(s,name):
    if name=='insect':
        # A low approach across a grille, forelegs loading up, then a single
        # uninterrupted slide into the duct. No evenly spaced foot ticks.
        s.gust(.0,.374,.42,(229,998),[.13,.74,.46,.72,1,.11,0],58)
        s.plates(.004,.071,.27,571,False,1.17)
        s.rasp(.008,.256,.68,[371,888,517,634,913,418],[.41,.87,.33,.81,.32,0],1.7)
        s.seep(.068,.138,.29,12,.68)
        s.body(.151,.183,.39,142,.64)
        s.gust(.109,.261,.17,(1476,4939),[0,.22,.78,.46,.72,0],97)
        s.lung(.148,.226,.38,[436,921,684,297],[0,.67,1,.32,0],True)
    elif name=='stomp':
        s.body(.0,.418,.91,78)
        s.body(.019,.281,.58,134)
        s.gust(0,.215,.53,(103,863),[1,.71,.27,.17,0],82)
        s.snaps(.013,.099,.42,8,538)
        s.plates(.022,.271,.43,308)
        s.seep(.033,.094,.23,7,.84)
        s.gust(.028,.328,.38,(319,1612),[.47,.93,.38,.11,0],134)
    elif name=='breath':
        s.lung(.0,.87,.81,[436,631,846,707],[0,.81,.71,.96,.27,0],True)
        s.lung(.88,1.394,.86,[761,663,411,328,218],[.0,.97,.68,.49,.21,0])
        s.throat(.957,.784,.27,[64,58,49,43],[0,1,.51,0],[.22,.59,.16],.79,1.11,.69)
        s.seep(.815,.094,.127,6,.77)
    elif name=='growl':
        s.throat(0,1.443,.93,[42,51,69,64,73,52,43],
                 [.08,.58,.97,.72,.48,.87,.46,0],[.28,.43,.88,.68,.32,.56,.13],.76,.65,.43)
        s.lung(.041,1.497,.48,[373,714,519,263],[0,.56,.38,.82,.58,.13,0],True)
        s.rasp(.212,.691,.27,[177,253,227,164],[0,1,.47,0],1.52)
    elif name=='shriek':
        s.throat(0,.81,.83,[216,374,463,408,322,192],
                 [.27,.96,.74,.97,.56,0],[.31,.94,.57,.89,.18],1.29,.73,.23)
        s.rasp(.024,.681,.71,[912,1688,1573,1141,727],[.1,1,.68,.87,.22,0],1.24)
        s.lung(.035,.833,.41,[677,1793,644],[.29,.91,.68,.52,0])
        s.snaps(.543,.153,.28,9,1397)
    elif name=='swipe':
        s.gust(0,.357,.61,(121,1326),[.05,.43,.92,1,.41,.16,0],29)
        s.lung(.0,.309,.68,[613,1645,1107,452],[0,.73,1,.41,.15,0])
        s.rasp(.006,.224,.39,[279,772,542,244],[0,.41,.89,.26,0],2.)
        s.body(.086,.219,.36,87,.28)
    elif name=='flesh':
        s.pulp(0,.92,.97)
        s.gust(.012,.208,.38,(126,589),[.71,1,.34,.07,0])
    elif name=='gore':
        s.pulp(0,.81,.81,1.27)
        s.pulp(.081,.57,1.22,.89)
        s.seep(.073,.463,.46,27,.8)
        s.gust(.18,.431,.29,(277,1562),[.12,1,.43,.1,0],97)
    elif name=='crack':
        s.snaps(0,.083,.92,9,767)
        s.plates(.011,.147,.67,467)
        s.plates(.023,.108,.73,337)
        s.gust(.026,.216,.42,(179,1110),[.74,.81,.39,.27,0],56)
        s.gust(0,.088,.67,(317,3571),[1,.46,.24,0],201)
        s.body(.004,.193,.71,148)
    elif name=='fall':
        s.body(0,.462,.83,89)
        s.pulp(.003,.54,1.24)
        s.gust(.0,.287,.59,(147,981),[1,.84,.47,.05,0])
        s.body(.144,.418,1.16,61)
        s.snaps(.136,.26,.39,8,423)
        s.gust(.172,.398,.39,(279,814),[.59,1,.37,.26,.16,0],87)
        s.plates(.217,.278,.42,242)
        s.gust(.158,.419,.39,(421,3721),[.21,1,.43,.17,0])
    elif name=='pain':
        s.throat(0,.491,.91,[146,213,188,122,88],[.41,1,.79,.47,0],[.43,.89,.62,.26],1.01,.73,.17)
        s.lung(0,.528,.46,[583,1173,556],[.21,.84,.42,0])
        s.seep(.063,.176,.27,9,.91)
    elif name=='death':
        s.throat(0,.798,.79,[111,128,91,79,47,39],
                 [.63,.91,.61,.39,.23,0],[.63,.76,.37,.26,.1],.9,.94,.41)
        s.lung(.051,1.446,.68,[524,931,614,372,214],[.17,.76,.34,.81,.31,0],True)
        s.lung(.633,.881,.27,[495,338,214],[0,.83,.38,0])
        s.seep(.227,.489,.177,16,.59)
    else:
        raise KeyError(name)


def windows(y):
    n = round(SR*.025)
    a = np.pad(y, (0, -len(y)%n)).reshape(-1,n)
    return np.mean(a*a,axis=1)


def active(y):
    w=windows(y)
    return np.sqrt(np.mean(w[w > np.max(w)*10**(-21/10)]))


def finish(s):
    s.close_detail()
    y=s.out[:FRAMES[s.name]]
    # Soft tissue and hard impacts require different high-end bandwidth. Keep
    # the source mono. Early diffusion here is the small acoustic enclosure
    # in the struck material, not the room played by the listener's mixer.
    hp=29 if s.name in ('orbit.roar','orbit.bwSlam','orbit.bwDeath','orbit.bwDeathR','orbit.trauma') else 39
    y=signal.sosfilt(signal.butter(3,[hp,12100],fs=SR,btype='bandpass',output='sos'),y)
    t=clock(.036)
    decay=s.rand(.0029,.0068)
    ir=s.rng.normal(size=len(t))*np.exp(-t/decay)*ramp((t-.0011)/.0013)
    ir/=np.linalg.norm(ir)
    body=signal.oaconvolve(y,ir)[:len(y)]
    y+=.19*air_filter(body,126,3200)
    y*=edge(np.arange(len(y))/SR,.00032,.013)
    # Hold body level across variations. Keep an unflattened first edge,
    # then smoothly constrain only the extreme section of the crest.
    target=.135
    for _ in range(2):
        y*=target/active(y)
        a=np.abs(y)
        y=np.where(a<.44,y,np.sign(y)*(.44+.25*np.tanh((a-.44)/.25)))
    y*=min(1.,.677/np.max(np.abs(signal.resample_poly(y,4,1))))
    return y


def measurements(x):
    intersample=np.max(np.abs(signal.resample_poly(x,4,1)))
    w=windows(x)
    return dict(seconds=round(len(x)/SR,5), peak_dBFS=db(np.max(np.abs(x))),
                fourfoldPeak_dBFS=db(intersample), activeRMS_dBFS=db(active(x)), rms_dBFS=db(rms(x)),
                dc=round(float(np.mean(x)),7), strongest_25ms=round(int(np.argmax(w))*.025,3),
                sha256_audio=hashlib.sha256(x.tobytes()).hexdigest())


def render():
    items=[i for i in ITEMS if i['cat'] in CATS]
    voices=[i['voice'] for i in items if i['cat']=='Speech']
    js = """import {blurbSamples} from './client/src/speech/blurbVoice.ts';
    import {readFileSync} from 'node:fs';
    for (const line of JSON.parse(readFileSync(0, 'utf8'))) {
        process.stdout.write(Buffer.from(blurbSamples(line).buffer));
    }"""
    result = subprocess.run(
        ["node", "--input-type=module", "-e", js], cwd=REPO, check=True,
        input=json.dumps(voices).encode(), stdout=subprocess.PIPE,
    )
    speech = np.frombuffer(result.stdout, dtype="<f4")
    data={}
    (ROOT/'masters').mkdir(exist_ok=True)
    (ROOT/'qa').mkdir(exist_ok=True)
    for item in items:
        ident=item['id']
        if item['cat']=='Speech':
            n=round(SR*item['voice']['duration'])
            x,speech=speech[:n],speech[n:]
            assert len(x)==n
        else:
            take=Take(ident)
            design={'Lattice':lattice, 'The Bulwark':boss, 'Damage':damage, 'Shared · Creatures':shared}
            design[item['cat']](take,ident.split('.')[1])
            x=finish(take).astype('<f4')
        m=measurements(x)
        assert np.isfinite(x).all() and 0<np.max(np.abs(x))<.794, ident
        assert x[0]==0 and x[-1]==0, ident
        path=ROOT/'masters'/(ident+'.wav')
        if os.environ.get('CHECK_ONLY') or (ident.startswith('blurb.') and path.exists()):
            rate,y=wavfile.read(path)
            assert rate==SR and np.array_equal(y,x),ident
        else:
            wavfile.write(path,SR,x)
        data[ident]=m
        print(f"{ident:24s} {m['seconds']:7.3f} s   {m['activeRMS_dBFS']:7.2f} dB active   {m['fourfoldPeak_dBFS']:7.2f} dB peak")
    assert not len(speech)
    assert len({m['sha256_audio'] for m in data.values()})==len(data)==len(items)
    if not os.environ.get('CHECK_ONLY'):
        METRICS.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    render()
