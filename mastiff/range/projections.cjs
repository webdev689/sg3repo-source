const build=require('../../node_modules/esbuild'),fs=require('fs'),assert=require('node:assert/strict');
const code=fs.readFileSync('balance.ts','utf8')+'\nexport {info,ordnance,previous};';
const bundled=build.buildSync({stdin:{contents:code,loader:'ts',resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',write:false});
const data={};new Function('module',bundled.outputFiles[0].text)(data);
const {info,ordnance,previous}=data.exports;
let pairs=0;
for(const options of [ordnance,previous])for(const p of options)for(const end of [360,720,1200,1800])for(let mod=0;mod<4;mod++){
 let last=0;
 for(let i=0;i<4;i++){
 const {n,body}=info(p,i,mod,end,options===previous),r=p.ranks[i];
 const interval=(mod%2===1?9:10),extra=mod>>1;
 let expected;
 if(r.passes){
  const passes=r.passes+extra;
  const gap=(r.wait||15)*interval;
  const cycle=(passes-1)*gap+r.rearm*interval;
  const full=Math.floor(end*10/cycle), rem=end*10%cycle;
  expected=full*passes+Math.min(passes,Math.ceil(rem/gap));
 }else if(r.calls||r.wait){
  expected=Math.min((r.calls??Infinity)+extra,Math.ceil(end*10/(r.wait*interval)));
 }else{
  expected=Math.ceil(end/Number(r.more.split(' ')[2]));
 }
 assert.equal(n,expected,p.id);assert(n>=last,p.id);last=n;
 assert(!/undefined|NaN|Infinity/.test(body));pairs++;
 }
}
console.log(pairs,'projections and non-regression across ranks passed');
