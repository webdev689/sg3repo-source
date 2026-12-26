import {audioSet,listen} from '../range/sound.ts'
import fs from 'node:fs'
const ctx={createBuffer(numberOfChannels,length,sampleRate){
 const v=new Float32Array(length)
 return {numberOfChannels,length,sampleRate,getChannelData:()=>v}
}}
const bytes=fs.readFileSync('cues.bin')
const {pick,bank}=audioSet(ctx,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
const data=JSON.parse(fs.readFileSync('run.json'))
const hits=[],loops=[],seen=new Set()
function record(voice){
 const take=pick(voice);if(!take)return
 const {id,buffer,scale}=take
 if(!seen.has(id))fs.writeFileSync('audio/'+id+'.pcm',new Uint8Array(buffer.getChannelData(0).buffer))
 seen.add(id);return {id,scale}
}
let start=0
for(const [a,b,f] of [[2,101,54],[101,230,61],[320,550,97],[760,850,40]]){
 const sec=f/(b-a)/25
 for(let i=a;i<b;i++){
  const t=start+(i-a)*sec
  listen(data[i],data[i-1],[],(voice,gain,rate,pan,after)=>{
   const snd=record(voice);if(snd)hits.push({...snd,t:t+after,gain,rate,pan})
  },beds=>{
    for(const bed of beds){const snd=record(bed.voice);if(snd)loops.push({...snd,t,gain:bed.gain,rate:bed.rate})}
  })
 }
 start+=f/25
}
console.log(hits.length,'hits',loops.length,'automations',hits.filter(h=>!h.id.includes('shot')).map(h=>[h.id,h.t.toFixed(2)]))
fs.writeFileSync('audio/score.json',JSON.stringify({hits,loops}))
