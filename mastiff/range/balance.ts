import {ordnance, ordnanceIcon, RANK_ALLOY} from '../../client/src/platform/ordnance.ts';
import {painter} from '../../client/src/platform/portrait/painter.ts';
import previous from './previous.json';
const order=['mastiff','panther','pantherSupply','meerkatAuto','meerkatCannon','meerkatLauncher','gatling','flamethrower','lobber','pack','boost','supply','artillery','strafe','beam','barrage','walking','railcannon'];
const impact={
  mastiff:'1.35 → 1.50 per body hit. First heat lock at 47 rounds. 171 shots in 30 s.',
  panther:'First lock at 15 shots, up from 11. 98 rounds in 30 s. Cooling now clears enough heat for another burst.',
  pantherSupply:'The covered ring cuts hull damage from rider hits from 60% to 52% of the blow.',
  meerkatAuto:'First lock at 71 shots. 143 rounds in 30 s. Short bursts keep the barrel cool.',
  meerkatCannon:'72 → 90 hull per shell. 15 hits deal 1,350 hull damage in 30 s.',
  meerkatLauncher:'80 → 28 hull per grenade. 44 hits deal 1,232 hull damage in 30 s. Body hit stays at 7.',
  gatling:'1.50 → 1.75 per body hit. Three hits down a standard Husk, previously four.',
  flamethrower:'0.075 → 0.10 per direct drop. Residual spray uses fuel even after release.',
  lobber:'7 → 8 at the center of the blast. Three direct hits destroy a 24 HP nest. Hull damage drops from 80 to 40.',
  pack:'Each charge adds up to two spares. An empty gun with a full belt reloads from the belt without spending a charge.',
  boost:'Top rank costs 12 stamina per boost and charges in 2.25 s. Jump height and distance are unchanged.',
  supply:'Each soldier can take one share of primary reserves, frags and 40 base health. No heavy ammo.',
  artillery:'30 → 36 at the center. 2 → 2.5 at the rim. A central hit can kill a miniboss Husk.',
  strafe:'5 → 5.5 on direct hits. Fragment damage falls from 2.2 to 1.9 across the 156-round pass.',
  beam:'26 → 23 per second at the center, 6 → 7 at the edge. Tracks targets for 8 seconds.',
  barrage:'30 → 24 at the center. 2 → 2.5 at the rim. Wide coverage with a 36 m base spread.',
  walking:'30 → 27 at the center. 2 → 1.5 at the rim. Align each salvo with the advancing front.',
  railcannon:'400 → 80 on a direct creature hit. Still lethal to a 48 HP miniboss. Hull hit remains 900.'
};
const $=id=>document.getElementById(id);
function icon(item){
 const dots=[];
 const ink={rect:(x,y,w,h,c)=>dots.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>'),icon(){}};
 ordnanceIcon(painter(ink,{glyphs:{}}),item.id,0,0,item.tint);
 return '<svg viewBox="0 0 16 14" shape-rendering="crispEdges" aria-hidden="true">'+dots.join('')+'</svg>'
}
const badges=new Map(ordnance.map(i=>[i.id,icon(i)]));
const fmt=s=>Number(s.toFixed(2))+' s';
const choice=k=>Number($(k).value);
const roman=['I','II','III','IV'];
function info(p, idx, mod, end, old){
 const hold=(mod&1) ? .9 : 1, bonus=mod>>1;
 const r=p.ranks[idx];
 const interval=(r.wait??15)*hold;
 const stock=(r.passes??r.calls??Infinity)+bonus;
 const service=r.rearm*hold;
 let n=0,t=0,a='',b='';
 if(p.id==='boost'){
  const [,gap,cost]=r.more.match(/in ([0-9.]+) s, (\d+)/);
  a=gap+' s recharge';b=cost+' stamina';
  n=Math.ceil(end/Number(gap));
 }else{
  while(t<end-1e-7 && (r.passes||n<stock)){
   n++;
   t+=r.passes&&n%stock===0?service:interval;
  }
  if(r.passes){
   a=stock+(stock>1?' passes':' pass');
   b=(stock>1?fmt(interval)+' apart · ':'')+fmt(service)+' rearm';
  }else {
   a=fmt(interval)+' wait';
   b=[r.calls?stock+' calls':'',r.more].filter(Boolean).join(' · ');
   if(p.id==='pack'){
    const spare=Number(ordnance.find(i=>i.id==='gatling').ranks[idx].more.split(' ')[0]);
    b+=' · '+(1+spare+parseInt(r.more)*(old?spare:2))+' loads with same-rank gun';
   }
   if(p.id==='supply')b='1 share per soldier';
  }
 }
 return {n,body:'<b>'+a+'</b>'+b};
}
export function bindBalance(pause,exit,pilot,canPlay){
 const dialog=$('balance'),buttons=[...$('ranks').children];
 let rank=0;
 function draw(){
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===rank)));
  const group=$('group').value, mod=choice('mod'), minutes=choice('length');
  const cap=rank>=2?360:240;
  const vehicle=group==='vehicles'||group==='all';
  const categories={equipment:['Equipment','One pack charge replaces up to two spare magazines.'],supply:['Field supplies','Each crate grants one share per soldier.'],airstrikes:['Fletcher','Only racks that fired affect the shared rearm.'],orbital:['Vessel fire','The Tactical Beam has its own timer and mission cap.']};
  $('rankCap').textContent='Mastiff  /  Rank '+roman[rank]+'  ·  '+cap+' rounds  ·  '+(rank?575:460)+' hull';
  const cost=RANK_ALLOY.slice(0,rank+1).reduce((a,b)=>a+b,0);
  $('explain').textContent=cost+' Alloy total before modules. '+['Standard field limits.','Frost shortens waits 10%.','Storm adds one use per limited pool.','Frost and Storm bonuses applied.'][mod];
  $('tryRank').textContent='Pilot rank '+roman[rank];
  if(!vehicle){
   $('rankCap').textContent=categories[group][0]+'  /  Rank '+roman[rank];
   $('explain').textContent=categories[group][1];
  }
  $('tryRank').hidden=!vehicle||!canPlay();
  const title='<div class="cols"><div>Ordnance</div><div>Before · R3</div><div>Now · R4</div><div>In '+minutes+' min</div><div>Field effect</div></div>';
  const view=order.map(k=>ordnance.find(o=>o.id===k)).filter(p=>group==='all'||p.kind===group);
  $('rows').innerHTML=title+view.map(p=>{
   const prev=info(previous.find(x=>x.id===p.id),rank,mod,minutes*60,true),next=info(p,rank,mod,minutes*60,false);
   const label=p.id==='boost'?'boosts':p.id==='strafe'||p.id==='artillery'?'passes':'calls';
   return '<div class="entry" id="piece-'+p.id+'"><div class="title">'+badges.get(p.id)+'<div>'+p.name+'<span>'+(p.issued?'Issued':'40 Alloy')+'</span></div></div>'+
   '<div class="before"><span class="rl">Before · R3</span>'+prev.body+'</div><div class="after"><span class="rl">Now · R4</span>'+next.body+'</div>'+
   '<div class="metrics">'+prev.n+' → <strong>'+next.n+'</strong><em>'+label+' / '+minutes+'m</em></div><div class="impact">'+impact[p.id]+'</div></div>';
  }).join('');
 }
 buttons.forEach((b,i)=>b.onclick=()=>{rank=i;draw()});
 for(const id of ['length','mod','group'])$(id).onchange=()=>{draw();$('balanceScroll').scrollTop=0};
 $('book').onclick=()=>{pause();draw();dialog.showModal();$('balanceScroll').scrollTop=0};
 $('done').onclick=()=>dialog.close();
 $('tryRank').onclick=()=>{dialog.close();pilot(rank+1)};
 dialog.addEventListener('close',exit);
 return draw;
}
