import numpy as np,json
from scipy.io import wavfile
from scipy import signal
bank=json.load(open('audio/score.json'))
rate=48000
T=10.08
N=round(T*rate)
t=np.arange(N)/rate
def gain(x):return 10**(x/20)
def sample(key):return np.fromfile('audio/'+key+'.pcm',dtype='<f4')
out=np.zeros((N,2))
def pan(x):
 return np.array([np.cos((x+1)*np.pi/4),np.sin((x+1)*np.pi/4)])
def smooth(arr,d):
 k=round(d*rate)
 return signal.fftconvolve(arr,np.hanning(k)*2/(k-1),mode='same')
for key in sorted(set(z['id'] for z in bank['loops'])):
 items=[z for z in bank['loops'] if z['id']==key]
 times=np.array([z['t'] for z in items])
 level=np.interp(t,times,[z['gain']*z['scale'] for z in items])
 if key!='mastiff.drive':
  ids=np.searchsorted(times,t,side='left')
  level[t-np.take(times,np.clip(ids-1,0,len(times)-1))>.036]=0
  level[:int(rate*times[0])]=0
 level=smooth(level,.042)
 speeds=smooth(np.interp(t,times,[z['rate'] for z in items]),.097)
 source=sample(key)
 def playback(pace):return np.interp(np.cumsum(speeds*pace)/2%len(source),np.arange(len(source)),source)
 if key=='mastiff.drive':
  main=playback(1)*level
  out+=main[:,None]*pan(0)*1.18
  for channel in range(2):
   out[:,channel]+=playback([1.009,.992][channel])*level*.26
 else:out+=(playback(1)*level)[:,None]*pan(-.12)
for h in bank['hits']:
 key=h['id'];start=round(h['t']*rate)
 x=sample(key)
 y=np.interp(np.arange(0,len(x),h['rate']*.5),np.arange(len(x)),x)*h['gain']*h['scale']
 side=h['pan']
 if 'shot' in key:side=-.14+.055*np.sin(h['t']*13)
 z=y[:,None]*pan(side)
 for delay,f in [(.052,.102),(.089,.077),(.137,.054)]:
  shift=round(rate*delay)
  if shift<len(y):z[shift:]+=y[:-shift,None]*pan(-.76 if f==.102 else .76)*f
 length=min(len(y),N-start)
 if length>0:out[start:start+length]+=z[:length]
# Allow a short decay across the loop without a hard cut at a firing transient.
out*=np.clip(t/.056,0,1)[:,None]*np.clip((T-t)/.124,0,1)[:,None]
print('rms',np.mean(out**2)**.5,'peak',np.max(abs(out)))
out=np.tanh(2.18*out)*.87
wavfile.write('soundtrack.wav',rate,np.round(out*32767).astype(np.int16))
