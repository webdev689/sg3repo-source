import numpy as np,json,struct,hashlib,pathlib
from scipy.io import wavfile
from scipy import signal
R=24000
N=lambda t:round(t*R)
def fade(x,a=.002,b=.012):
 x=x.copy();j,k=min(len(x),N(a)),min(len(x),N(b))
 if j:x[:j]*=np.sin(np.linspace(0,np.pi/2,j))**2
 if k:x[-k:]*=np.cos(np.linspace(0,np.pi/2,k))**2
 return x
def filt(x,lo=35,hi=10200):
 return signal.sosfilt(signal.butter(2,[lo,hi],btype='bandpass',fs=R,output='sos'),x)
def norm(x):return x/max(.00001,np.max(abs(x)))
def sample(file):
 r,x=wavfile.read(file+'.wav');assert r==48000
 return signal.resample_poly(x.mean(1)/32768.,1,2)
sources={k:sample(k) for k in ['gun','jet','drive','servo','step']}
def cut(name,a,b,pace=1,lo=35,hi=10200,fadein=.001,out=.022):
 x=sources[name][N(a):N(b)]
 y=signal.resample(fade(x,fadein,min(out,len(x)/R/3)),round(len(x)/pace))
 return norm(filt(y,lo,hi))
def mix(*layers):
 x=np.zeros(max(N(t)+len(y) for t,y,g in layers))
 for t,y,g in layers:x[N(t):N(t)+len(y)]+=g*y
 return x
def room(x,wet=.15,tail=.3):
 random=np.random.default_rng(19246);h=fade(filt(random.standard_normal(N(tail)),260,6500),.003,.03)*np.exp(-np.arange(N(tail))/(.085*R))
 return mix((0,x,1),(.031,signal.fftconvolve(x,h/np.linalg.norm(h)),wet),(.092,filt(x,110,2350),wet*.47))
def bass(a,b,seconds):
 t=np.arange(N(seconds))/R
 phase=2*np.pi*(a*t+(b-a)*seconds*(1-np.exp(-t*16))/(seconds*16))
 return fade(np.sin(phase)*np.exp(-t*4.4/seconds),.002,.04)
def loop(x,overlap=.29):
 n=N(overlap);u=np.linspace(0,np.pi/2,n)
 return np.r_[x[n:-n],x[-n:]*np.cos(u)+x[:n]*np.sin(u)]
sound={}
def add(name,x,looped=False):
 if not looped:x=fade(x,.00045,.012)
 sound['mastiff.'+name]=norm(np.tanh(1.18*norm(x)))*.79
# The power unit is continuous. Crossfade the end back into the opening, leaving the sample before the join.
add('drive',loop(cut('drive',.18,5.34,.965,42,5650),.37),True)
click=cut('servo',1.233,1.46,1.08,480,9200)
catch=cut('jet',.635,.786,1,245,9900)
ram=cut('jet',.801,1.42,1.09,65,1380,.001,.16)
hiss=cut('servo',.536,1.048,1,420,8900,.05,.18)
air=cut('jet',1.27,2.29,1.18,700,8000,.069,.24)
press=cut('servo',1.008,1.24,.82,250,7700,.015,.033)
# Reduced tails prevent a 12 rps burst smearing across the next attack. Share the indoor steel reflections.
for i,t in enumerate([.204,.377,.547,.803]):
 shot=cut('gun',t,t+.084,1,40,10600,.0007,.009)
 tail=cut('gun',1.306,1.83,1,120,7800,.01,.15)
 snap=cut('servo',1.248,1.372,1.11+i*.062,740,10000)
 body=cut('jet',.801,.975,.86+i*.025,54,540,.003,.082)
 x=mix((0,shot,1),(.003,body,.42),(.002,bass(58+i,171,.151),.49),(.056,snap,.19),(.072,tail,.052),(.14,click,.036))
 add('shot'+('' if i==0 else '.'+str(i+1)),room(x,.14,.228))
for i,t in enumerate([.109,1.745,3.452]):
 sole=cut('step',t,t+.49,.89+.056*i)
 shoe=cut('servo',1.239,1.398,.65+.048*i,340,8800)
 rise=cut('servo',.566,.997,1.63+.05*i,350,6700,.035,.09)
 x=mix((0,sole,1),(.014,bass(51+2*i,103,.275),.75),(.016,catch,.37),(.059,shoe,.4),(.132,rise,.127),(.029,ram,.21))
 add('step'+('' if i==0 else '.'+str(i+1)),room(x,.17))
add('preload',mix((0,catch,.72),(0,cut('servo',.76,1.235,2.39,120,8600,.004),.8),(.019,bass(92,155,.153),.48)))
add('jet',room(mix((0,cut('jet',.793,2.39,1.26,35,9600,.003,.22),1),(.023,bass(43,126,.41),.54),(.013,air,.27),(.016,cut('jet',.81,1.95,.86,65,520,.002,.36),.44)),.13))
add('brake',mix((0,cut('jet',1.36,1.855,1.43,64,7900,.025,.12),1),(.036,hiss,.26),(.03,ram,.43)))
add('touch',room(mix((0,cut('step',.109,.62,.78),1),(.021,cut('step',1.745,2.23,1.13),.66),(0,bass(37,116,.41),.96),(.012,cut('jet',.795,1.73,.8,48,6300,.002,.22),.66),(.05,catch,.42),(.19,click,.23)),.25,.54))
add('lock',room(mix((0,catch,.8),(.01,cut('servo',1.228,1.45,.79,200),.93),(.038,bass(74,119,.13),.36)),.115,.17))
add('vent',mix((0,press,.96),(.024,air,.32),(.1,hiss,.25)))
add('ready',mix((0,click,.75),(.04,cut('servo',3.17,3.382,1.2,260),.66),(.027,bass(145,218,.16),.32)))
add('low',mix((0,catch,.78),(.009,click,.53),(.088,catch,.74),(.11,click,.5),(.024,bass(225,378,.13),.31),(.122,bass(161,315,.16),.32)))
add('empty',room(mix((0,cut('servo',1.227,1.41,.66,250),.83),(.057,click,.42),(.151,cut('servo',3.16,3.396,.62,196),.58),(.005,bass(77,155,.16),.41)),.1))
# Same counted PCM format as the staged voice sheets. All takes are mono and centred before in-game panning.
index={};pcm=b''
for k,v in sound.items():
 index[k]=[len(pcm)//2,len(v)];pcm+=np.rint(v*32767).astype('<i2').tobytes()
table=json.dumps(dict(rate=R,takes=index),separators=(',',':')).encode()
asset=struct.pack('<I',len(table))+table+pcm
pathlib.Path('cues.bin').write_bytes(asset)
print(hashlib.sha256(asset).hexdigest(),len(asset),len(index))
