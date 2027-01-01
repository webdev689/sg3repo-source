// Commander v5's character renderer. Preserve art-space units, bone projection, pixel-depth ownership
// and palette math so each native frame can be checked against its original 96×80 cell.
import type { Sigil } from '../../../../shared/union/types.ts';
import { garmentOf } from './attire.ts';
import { nativeHead, pivot, type Clip, type Limb, type Pose, type Rig, type Uniform, type Vec } from './native.ts';
type Paint = (u: number, k: number, edge: number, along: number, x: number, y: number) => number;
const { sin, cos, hypot, round, abs, floor, max, min, sqrt, PI } = Math;
const clamp = (x: number, l = 0, h = 1) => max(l, min(h, x)),
  mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pack = (r: number, g: number, b: number) => (r | (g << 8) | (b << 16) | (255 << 24)) >>> 0;
const rgb = (h: string) => {
  const n = parseInt(h.replace('#', ''), 16);
  return pack(n >> 16, (n >> 8) & 255, n & 255);
};
const palette = (...sw: string[]) => sw.map(rgb),
  colors = (h: string) => palette(...h.split(' '));
const pick = (a: readonly number[], n: number) => a[clamp(round(n), 0, a.length - 1)]!;
const brass = colors('352317 634323 96612C B99459 D1A564 E7C280 FFF0B9');
const wool = colors('362f29 574B40 776352 A28B73 BCA78A D6C0A0 E8D4AD FFF4D2');
const suede = colors('180f0f 291a17 39231b 4b2e21 60402e 744e37 926344 ac7753 c99268');
const trim = colors('08151c 102028 16313a 214753 33616b 498189 81a3a0');
const pantsBrown = colors('0d0d10 17161a 252327 302d30 3e3a3b 514b47 655d56 756b60');
const dark = colors('080910 101119 1b1c25 252833 303544 424a5a 525d72 728095');

function light(c: number, a: number) {
  return pack(
    clamp(round((c & 255) * a), 0, 255),
    clamp(round(((c >> 8) & 255) * a), 0, 255),
    clamp(round(((c >> 16) & 255) * a), 0, 255),
  );
}
function lerp(a: Vec, b: Vec, k: number): Vec {
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
}

/** When equipped, the depth-tested atlas supplies the hands and head.
 * Traversal also supplies its camera tilt and moving boot contacts. */
export interface Fitting {
  travel?: { yaw: number; pitch: number; drop: number };
  torsoOnly?: boolean;
}

export function fabrics(data: Rig, outfit: number, mark?: Sigil) {
  const graphite = palette(...data.ramps.graphiteCloth);
  const rubber = palette(...data.ramps.rubber);
  const worn = garmentOf(outfit, mark);
  if (worn) return { graphite, rubber, suit: worn.suit, trousers: worn.legs, shoe: worn.boots ?? rubber };
  const suit = [graphite, suede, wool][outfit]!;
  const trousers = outfit === 2 ? dark : outfit === 0 ? graphite : pantsBrown;
  return { graphite, rubber, suit, trousers, shoe: outfit === 1 ? suede : rubber };
}

/** One Commander. Combat and the wake sequence can supply poses on the same joints. */
// prettier-ignore
export function character(data:Rig,opt:Uniform,mark?:Sigil) {
 const {bones,ramps,timing,boots,crew}=data
 const {graphite,rubber,suit,trousers:plainTrouser,shoe}=fabrics(data,opt.outfit,mark)
 const leather=palette(...ramps.leather)
 const o=opt.outfit,A=o===0,B=o===1,I=o===2,M=garmentOf(o,mark),skin=data.skin[opt.tone]!.map(row=>pack(...row))
 const long=I||!!M?.lining,padded=B||M?.padded
 const heads = new Map<number, Uint32Array>()
 return function draw(id:Clip='idle',f=0,d=0,custom?:Pose,voice?:boolean,fit?:Fitting){
 if(!Number.isInteger(d)||d<0||d>7||!Number.isInteger(f)||f<0||f>=timing[id].frames) throw RangeError('Unknown Commander pose')
 if(id!=='walk'&&id!=='sprint'&&(f===0||f===timing[id].frames-1)){id='idle';f=0}
 const wave=id==='wave',chat=id==='talk',salute=id==='salute',moving=id==='walk'||id==='sprint',fast=id==='sprint'
 const pose=custom??bones[id][f]![d]!,{hip,sh,neck,hp}=pose
 const angle=fit?.travel?.yaw??d*PI/4
 const c=cos(angle),s=sin(angle),sideView=abs(s)>.99
 const frame=new Uint32Array(96*80),depth=new Float32Array(96*80).fill(-1000),owner=new Uint8Array(96*80)
 const project=([x,y,z]:Vec):Vec=>[48+c*x+s*z,y+(fit?.travel?.pitch??.175)*(c*z-s*x)-(fit?.travel?.drop??0),c*z-s*x]
 function put(x:number,y:number,z:number,col:number,part:number){
   const k=y*96+x
   if(z+.0001>=depth[k]!&&col&&x>=0&&x<96&&y>=0&&y<80){
    frame[k]=col;depth[k]=z;owner[k]=part
   }
 }
 // Articulated tapered sections. The edge shade is evaluated across the actual
 // width on screen. Overlaps use per-pixel depth even on short projections.
 function bone(p:Vec,q:Vec,r0:number,r1:number,paint:Paint,part:number,bias=0,top=.66,bot=.66){
   const [x0,y0,z0]=project(p),[x1,y1,z1]=project(q)
   const r=max(r0,r1)+1,dx=x1-x0,dy=y1-y0,len=max(.01,hypot(dx,dy)),sp=dx/len,cp=dy/len
   for(let y=floor(min(y0,y1)-r);y<=max(y0,y1)+r;y++)for(let x=floor(min(x0,x1)-r);x<=max(x0,x1)+r;x++){
    const u=(x-x0)*sp+(y-y0)*cp,k=clamp(u/len),w=mix(r0,r1,k)
    const v=dy<0?-1:1,j=(x-x0)*cp-(y-y0)*sp
    const nx=j/w,ny=(u-k*len)/(w*(u<0?top:bot))
    const a=1-nx*nx-ny*ny
    if(a<0)continue
    const zz=mix(z0,z1,k)+sqrt(a)*w+bias
    put(x,y,zz,paint(nx*v,k,1-sqrt(a),u,x,y),part)
   }
 }
 const P=project(hip),N=project(neck)
 // One leather ramp for the standing reference and the articulated boots.
 // The lower edge and tread stay rubber even on the flight boots.
 const upper=(v:number,gain:number)=>light(pick(shoe,B?v*1.16+.36:v),gain)
 function leg(l:Limb){
   const {side,foot}=l
   const root:Vec=moving||custom?l.A:[3.6*side,43,0]
   const knee:Vec=l.K||[side*4.75,55.2,.32],ankle:Vec=l.B||[side*5.4,67.25,0]
   const near=-side*s
   const shade=1+min(0,near)*.21
   // Follow the actual exposed side of the thigh. Screen-left and
   // screen-right exchange places when the wearer turns around.
   const pant=(u:number,k:number,t:number,low=false)=>{
     const j=round(k*12),edge=abs(u),out=side*(u*c-s*(1-t)),front=c*(1-t)+s*u
     const seam=out>.85&&abs(front)<.18
     let a=4.85-t*5.1-u*1.24+(abs(u+.28)<.25?.34:0)
     if(edge>.83)a-=.72
     if(low){
       // The raised front of the knee catches light. On the back
       // the same flex produces a compressed fold under the joint.
       const fold=j+round(u*side*.86)
       if(j<3)a+=front>.25?.27:front<-.25?-1.18:-.3
       if(fold===3&&edge<.75)a-=1.37
       if(fold===4&&u<.19)a+=.43
       if(fold===5&&u<.24||j===6&&u>-.12)a-=1.18
       if(j===7)a-=.48
       if(seam&&j<6)a-=1.11
     }else{
       const fold=j+round(u*side*1.11)
       if(k<.24)a-=k<.14?1.88:.92
       if(fold===4&&u<-.14||fold===9&&edge<.72||fold===11&&u>.14)a-=1.25
       if(fold===8&&u<.12||fold===10&&u>.18)a+=.48
       if(front<-.6&&j<5)a-=.78
       if(k>.84)a-=.63
       if(seam)a-=1.27
       // The flight jacket has a bellows pocket on the outside of
       // each trouser leg. The flap remains attached in profile.
       if(B&&out>.42&&j>=3&&j<=8){
         if(j===3||j===8||out<.64)a-=1.9
         else if(j===4)a+=.83
         else if(j===5)a-=1.68
         else if(seam)a-=.57
       }
       if(A&&front>.88&&j>2&&j<10)a-=.73
     }
     if(M)return light(M.trousers(side,j,u,out,front,low,a),shade)
     return light(pick(plainTrouser,a),shade)
   }
   bone(root,knee,padded?4.1:3.82,padded?3.68:3.29,(u,k,t)=>pant(u,k,t),1,-.1,.88,.63)
   // A single outer surface runs from the knee to the ankle. The cloth
   // ends at the cuff, so it cannot flicker through the boot shaft.
   const cuff=.648
   bone(knee,ankle,3.56,2.42,(u,k,t)=>{
     if(!foot||k<cuff)return pant(u,k,t,true)
     const j=round((k-cuff)*12)
     const edge=abs(u),toe=c*(1-t)+s*u
     let v=3.2-3.9*t-1.05*u
     if(j===0)v=3.73-t*4.2-u
     else if(j===1)v=1.18-t
     else if(j===4)v-=.72
     else if(u<-.08&&u>-.48)v+=.51
     if(j>=2&&toe<-.92)v-=.63
     if(edge>.83)v-=.65
     return upper(v,shade)
   },1,-.06,.68,.5)
   if(!foot)return
   // Reuse all nine Crimson stations from heel to toe, including the
   // hinge at the ball of the foot. Each section has its own leather welt.
   const rings=foot.map(([a,b],i)=>{
     const w=[1.55,2.48,2.75,2.68,2.4,2.45,2.58,1.98,1.12][i]!
     const h=[3.55,4.48,4.72,4.5,3.53,3.1,3.08,2.58,1.87][i]!
     const l=!i||i===8?.48:0
     return [[-.76*w,l],[.76*w,l],[w,l+.35],[w,l+1.09],[w*.89,h-.57],[w*.54,h],[-w*.54,h],[-w*.89,h-.57],[-w,l+1.09],[-w,l+.35]].map(([x=0,y=0])=>{
      const p=lerp(a,b,y);p[0]+=x;return project(p)
     })
   })
   function surface(a:Vec,b:Vec,c:Vec,ink:number){
     const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,ex=c[0]-x,ey=c[1]-y,den=dx*ey-dy*ex
     if(abs(den)<.0001)return
     for(let py=Math.ceil(min(y,b[1],c[1]));py<=max(y,b[1],c[1]);py++)
      for(let px=Math.ceil(min(x,b[0],c[0]));px<=max(x,b[0],c[0]);px++){
       const i=((px-x)*ey-(py-y)*ex)/den,j=(dx*(py-y)-dy*(px-x))/den
       if(min(i,j,1-i-j)<-1e-6)continue
       put(px,py,z+(b[2]-z)*i+(c[2]-z)*j+.07,ink,2)
      }
   }
   const sole=(v:number)=>light(rubber[v]!,shade)
   function paint(i:number,j:number){
     if(j===0)return sole([0,0,2,1,0,2,1,2,0][i]!)
     if(j===1||j===9)return sole(0)
     if(j===2||j===8)return sole(i===4?0:1)
     if(j===3||j===7)return upper([1,1,2,2,2,1,3,2,1][i]!,shade)
     if(j===5)return upper([3,3,2,3,4,2,5,4,3][i]!,shade)
     return upper([2,2,3,4,3,2,4,3,2][i]!+(j===4?-.35:.25)*c,shade)
   }
   for(let i=0;i<9;i++){
     const curr=rings[i]!,prev=rings[i-1]!
     for(let j=0;j<10;j++){
      const k=(j+1)%10
      if(!i||i===8){
        const edge=j<3||j>=8,v=[0,0,1,2,3,4,3,2,1,0][j]!
        surface(curr[0]!,curr[j]!,curr[k]!,edge?sole(v):upper(i?v:min(3,v),shade))
      }
      if(!i)continue
      const ink=paint(i,j)
      surface(prev[j]!,curr[j]!,curr[k]!,ink)
      surface(prev[j]!,curr[k]!,prev[k]!,ink)
     }
   }
 }
 if(!fit?.torsoOnly)for(const l of pose.limbs)leg(l)
 if(!moving&&!fit?.travel&&!fit?.torsoOnly){
   // Keep the exact standing sole masks, directional toe highlights
   // and planted heel position through every social gesture.
   const row=boots[d]!
   for(let y=63;y<75;y++)for(let x=35;x<62;x++){
     const i=96*y+x,b=row[(y-63)*27+x-35]
     // A seated shin meets the ankle at an angle outside the standing boot stencil.
     if(!b&&custom&&y<66&&owner[i]===1)continue
     if(!b){frame[i]=owner[i]=0;depth[i]=-1000;continue}
     const level=((b&255)*2+(b>>8&255)*4+(b>>16&255))/7
     const under=y>=69&&level<31||level<16
     const ink=under?rubber[level<17?0:1]!:upper(level/15-.52,level>74?1.05:1)
     put(x,y,55,ink,2)
   }
 }
 // Bind the collar to the top of the spine and the belts and skirt to the
 // pelvis. Take up the two rows of sprint compression in the soft fabric
 // under the collar and above the belt, away from insignia and fastenings.
 function body(){
   const top=round(N[1]),belt=round(P[1])-5
   let tail=M?.hem??(I?53:B?44:46)
   if(long&&fit?.travel){
     // Fold the long skirts over bent knees and the deck during a slide.
     const [left,right]=pose.limbs
     const hang=clamp(((left.K![1]+right.K![1])*.5-hip[1])/12)
     tail=min(tail,48+round(5*hang),38+pivot[1]-belt)
   }
   const squash=15-(belt-top)
   const phase=(f/timing[id].frames)*2*PI
   const stride=moving?sin(phase+.24):0
   const rearFold=moving?sin(phase-.83):0
   const armZ=(pose.limbs[1].shoulder[2]-pose.limbs[0].shoulder[2])/17
   const lean=moving?clamp(armZ,-.24,.24):0
   for(let y=top+1;y<=belt+tail-38;y++){
    const n=y-top
    const h=y>=belt?38+y-belt:fit?.travel?23+round(15*n/(belt-top)):23+n+(n>=6&&squash>=2?1:0)
    const v=clamp((n-1)/(belt+4-top))
    const kick=long?clamp((h-42)/11):0
    const swing=moving?kick*(fast?1.45:.76):0
    const pull=swing*(1.73+.27*abs(stride))
    const center=lerp(N,P,v)
    const x0=round(center[0]-s*pull+c*rearFold*swing*.50)
    const z0=center[2]-c*pull-s*rearFold*swing*.50
    let w=h===24?3.8:h===25?5.6:h===26?8.2:h<31?9.05:h<35?8.65:h<38?7.7:h<41?7.05:7.42
    if(h>=41)w+=long?.15*(h-41):A?.09*(h-41):.2
    if(padded&&h>27&&h<40)w+=.7
    if(M?.mantle&&h<32)w+=min(1.8,(h-23)*.55)
    const thick=h<26?3.75:h<32?5.85:h<37?5.15:h<=40?4.76:5.75+.09*(h-41)+swing*2.1
    const turn=angle-lean*(1-v)
    const cs=cos(turn),sn=sin(turn),hw=hypot(w*cs,thick*sn)
    for(let u=-floor(hw);u<=floor(hw);u++){
     const hN=u/hw,r=sqrt(max(0,1-hN*hN)),x=x0+u
     const X=w*(cs*w/hw*hN-sn*thick/hw*r),Z=thick*(sn*thick/hw*hN+cs*w/hw*r)
     const a=round(X),m=abs(a),front=Z>0
     const sideBias=(X<0?1:-1)
     const hemLift=long&&h>=46?round(max(0,front?stride*sideBias:-rearFold*sideBias)*swing*(front?1.85:1.14)):0
     const hem=tail-hemLift
     if(h>hem)continue
     const q=abs(hN),edge=hw-abs(u)
     const darken=edge<1?2.25:q>.79?1.45:q>.60?.64:0
     const lightSide=u<0?.24:-.12
     const tone=(I?5.25:B?4.94:4.37)-darken-u*.088+lightSide-(h>41?.55:0)+(h<30?.48:0)
     const cloth=(k:number)=>pick(suit,tone+k)
     const metallic=(k:number)=>pick(brass,k-darken*.8-u*.074)
     let z=z0+Z*cs-X*sn+.55
     if(h>=42)z+=1.9
     // A tapered dart on each side and small folds radiating from the
     // armhole. Work in local cloth coordinates so they survive rotation.
     const dart=h<32?6:h<37?5:4
     let shade=0
     if(h>=29&&h<=37){
       if(m===dart)shade-=1.25
       if(m===dart-1)shade+=.52
       if(h===34+floor((7-m)*.54)&&m>=3)shade-=1.06
       if(h===33+floor((7-m)*.54)&&m>=4)shade+=.56
       if(h===37&&m!==3)shade-=.93
     }
     if(m>=7&&h>=28)shade-=.65
     if(h>41){
       if(m===4)shade-=1.04
       if(m===3&&a<0)shade+=.68
       if(h===42)shade-=.75
       if(h===hem)shade-=1.4
     }
     let col=cloth(shade)
     if(!front){
       const yoke=29+round(max(0,6-m)*.34)
       if(h<=28&&m<=5)col=cloth(h===28?-1.45:-.52)
       if(h===yoke-1)col=cloth(.85)
       if(h===yoke)col=cloth(-1.55)
       if(h>yoke&&h<=37&&a===0)col=cloth(-1.05)
       if(h>yoke&&h<36&&a===-1)col=cloth(.6)
       if(h>=42&&a===0)col=cloth(-1.62)
     }
     // Share the Envoy's split and stride with every lined coat.
     const opening=long&&front&&h>41?abs(X-kick*stride*.32)-(.32+kick*1.93+swing*.82):Infinity
     if(opening<0)continue
     if(M){
       col=M.jacket(a,h,front,tone,shade)
       if(M.lining&&h>41&&(opening<1.04||h===hem-1))col=pick(M.lining,tone-1.35)
     }else if(A){
       // Fleet dress tunic, stand collar, turned lapel, paired buttons,
       // enamel ribbon bar and a folded split skirt below the belt.
       if(front){
         const seam=h<34?-3:-2
         if(a===seam)col=cloth(-1.88)
         if(a===seam+1)col=cloth(.7)
         if(h>=28&&h<=31&&m===6)col=cloth(-1.38)
         if(h<=28&&m<=4&&m<=floor((h-22)/2))col=cloth(-2.25)
         if(h<=28&&m===floor((h-22)/2))col=metallic(h===28?2:5)
         if(h===29&&a>=3&&a<=5)col=a===4?trim[4]!:metallic(a===3?5:3)
         if(h===30&&a>=3&&a<=5)col=graphite[1]!
         if(h>=29&&h<=36&&m===2){
           if(h%3===2)col=metallic(5.4)
           if(h%3===0)col=brass[1]!
         }
         if(h>=42&&a===0)col=cloth(-1.65)
         if(h>=42&&m>=4&&h===43+floor((m-4)*.62))col=graphite[1]!
       }else{
         if(h===26&&m<5)col=graphite[2]!
         if(h===27&&m<=4)col=metallic(m===4?4.1:2.85)
         if(h===28&&m===0)col=brass[4]!
         if(h===29&&m<=1)col=graphite[2]!
         if(h===31&&m===0)col=metallic(3.22)
         if(h>41&&m===3)col=cloth(-1.26)
         if(h===42&&m===3)col=metallic(3.32)
       }
       if(h===26&&m>=4)col=metallic(5.18)
       if(h===27&&m>=5)col=metallic(2.35)
       if(h===38||h===41)col=graphite[0]!
       if(h===39||h===40){
         col=pick(rubber,tone-(h===39?1.4:2.64))
         if(front&&m<=1)col=metallic(h===39?(a<1?5.9:3.5):m?3:1.4)
         if(m===4)col=cloth(h===39?.6:-.85)
         if(!front&&m<2)col=pick(leather,h===39?4:1)
       }
       if(h===45&&m>2)col=cloth(-.1)
     }else if(B){
       // Distinct leather panels, rolled fleece, zipper, ticket pocket and
       // a stitched shoulder yoke. Low-contrast wear stays on raised ridges.
       if(front){
         const zip=2+(h<30?1:0)
         if(m<zip)col=pick(pantsBrown,2.7-(h===38||h===41?1.9:0)+.45*a)
         if(m===zip)col=pick(suede,(a<0?6.88:5.22)-(h%3===1?.84:0))
         if(m===zip+1)col=suede[1]!
         if(h===31&&a===-2)col=brass[5]!
         if(h===32&&a===-2)col=brass[2]!
         if(h>26&&h<31&&m===6)col=cloth(-1)
         if(m>=4&&m<=7&&h===31+m)col=cloth(1.8)
         if(m>=4&&m<=7&&h===32+m)col=cloth(-2.25)
         if(m===2&&h===42)col=brass[4]!
         if(h>=31&&h<=33&&a>=3&&a<7){
           col=h===31?suede[3]!:h===32?metallic(a===4?5.9:4.5):a===4?brass[3]!:suede[1]!
         }
         if(a<=-4&&a>=-6&&h>=31&&h<=33)col=h===31?cloth(1):h===32?cloth(-2.15):cloth(-.35)
         if(h<=30&&m>=1&&m<6&&m>=max(1,h-27)&&h<31-.3*m){
           col=pick(wool,6.35-m*.38+(h===28?.76:0)-(h>28?1:0)-(m===2&&h===27?.75:0))
         }
       }else{
         if(h<29&&m<6)col=pick(wool,5.12-darken+(h===27?.5:0)-(h===28?1.5:0)-u*.09)
         if(h===29&&m<=5)col=cloth(-1.92)
         if(h>=30&&h<=38&&m===5+(h===30?1:0))col=cloth(-1.52)
         if(h>=32&&h<=36&&m===6)col=cloth(.62)
         if(m<4&&h>=31&&h<=34){
           // Paired, worn wing stitching around the back seam.
           const band=32+(m<2?1:0)
           if(h===band)col=cloth(m===0?2.42:1.27)
           if(h===band+1)col=cloth(-1.44)
         }
       }
       if(h===39&&(!front||m>=3))col=cloth(-1.48)
       if(h>=40&&h<44&&(!front||m>2))col=pick(pantsBrown,2.34+((a+8)%2)-darken-(h===43?.75:0))
       if(h===40&&front&&m<2)col=pick(leather,4.07-.5*a)
       if(h===44)col=leather[0]!
     }else{
       // Envoy coat. The braid is inlaid into a wrapped front. Two weighted
       // skirts move independently, with a dark lining at the centre vent.
       if(front){
         const diagonal=h<=29?2-(h-26)*2:-4+round((h-29)*.15)
         if(h>=26&&h<=30&&m<6&&abs(a-diagonal)<1.5)col=metallic(a%2===0?5.9:3.65)
         if(h>=28&&h<=30&&a===diagonal+2)col=cloth(-1.05)
         if(a===diagonal&&h>=30&&h<39)col=trim[2]!
         if(a===diagonal+1&&h>30&&h<39)col=cloth(1.42)
         if(m===6&&h<36)col=pick(trim,tone-1.67)
         if(a>=1&&a<=4&&h===31)col=cloth(-1.32)
         if(a===3&&h===30)col=metallic(4.66)
       }else{
         if(h>=27&&h<32&&m<=6&&h===31-round(m*.52))col=pick(trim,4.78-darken)
         if(h===28&&m===0||h===30&&m===1)col=metallic(4.25)
         if(h===29&&m<=1)col=m?trim[2]!:metallic(5.28)
         if(h>=32&&h<=36&&a===0)col=cloth(-1.52)
       }
       if(h===26&&m>=4)col=pick(trim,4.67-darken)
       if(front&&h===28&&a===1||front&&h===29&&a===-1)col=brass[2]!
       if(h>=38&&h<=41){
         col=pick(trim,[1.36,4.3,3.08,1.29][h-38]!-.08*u-darken)
         if(front&&h>=39&&h<=40&&a>=3&&a<=5)col=metallic(h===39?5:3)
         if(!front&&m===4)col=pick(trim,h===39?5:2)
       }
       if(h>41){
         const fold=round(4+kick*(1.15+sideBias*rearFold*.5))
         if(m===fold)col=cloth(-1.16)
         if(m===fold+1)col=cloth(.66)
         if(m>=7)col=cloth(-.91)
         if(h===hem-1)col=pick(trim,3.94-darken*.64)
         if(h===hem)col=cloth(-1.82)
         if(front){
           if(opening<1.04)col=pick(trim,2.42-darken*.55)
           if(a>=4&&a<=6&&h<=49+.55*(a-4)){
             col=pick(trim,a===4?4.07:a===6?1.24:3.18)
             if(h===49)col=metallic(4.42)
           }
         }else{
           if(h>=49&&m<1)col=trim[1]!
           if(h>=44&&m===1)col=cloth(-1.05)
           if(h===43&&m<2)col=cloth(.73)
         }
       }
     }
     // Prevent the knees from punching isolated holes in a long coat.
     if(long&&h>41&&owner[y*96+x]===1&&depth[y*96+x]!-z<2.65)z=max(z,depth[y*96+x]!+.04)
     if(h<26&&m<3&&front)col=pick(skin,3.2-.5*a)
     if(h<=27&&m<=5)col=light(col,.78)
     if(edge<1)col=light(col,.78)
     put(x,y,z,col,3)
    }
   }
 }
 body()
 // Shoulder ridges and sleeve cuffs use local coordinates on the arm.
 function arm(l:Limb){
   const {side,shoulder,palm}=l
   let {E,P:wrist,hand}=l
   const near=-s*side
   if(salute&&side===-1&&f>=4&&f<=11){
     // The crew salute reaches the edge of a helmet. Bring the entire hand
     // back to the exposed temple on views that see the gap in projection.
     const inset=d===3||d===7?2.9:d===6?1.45:0
     const reach=f===4||f===11?.36:1
     const held=bones.salute[5]![d]!.hp
     const dx=f>=5&&f<=10?hp[0]-held[0]:0,dy=f>=5&&f<=10?hp[1]-held[1]:0
     const follow=([x,y,z]:Vec):Vec=>[x+dx*c,y+dy,z+dx*s-inset*reach]
     wrist=follow(wrist);hand=follow(hand)
     if(d===6)wrist[2]+=1.45*reach
   }
   if(wave&&side===-1){
     // Ease from the closer relaxed hand to the wave's wide sweep and back.
     const start=bones.idle[0]![d]!.limbs[0]
     const blend=f===1?.72:f===2?.93:f===28?.66:f===27?.94:1
     if(blend<1){
       const relaxed:Vec=[...start.hand];relaxed[0]+=.50
       hand=lerp(relaxed,hand,blend);wrist=lerp(start.P,wrist,blend)
       E=lerp(start.E,E,blend)
     }
   }
   const sleeve:Paint=(u,k,t)=>{
     const j=round(k*8),far=near<-.1
     const lateral=round(2.78*(u-.46*c*side)),m=abs(lateral)
     let a=4.46-t*5.0-u*1.32+near*.27
     a+=k<.25?.81:k>.76?-.82:0
     if(j===5&&u>.14||j===7&&u<.28)a-=1.08
     if(j===6&&u>.14)a+=.8
     if(j===2&&u<-.17)a+=.57
     if(j===3&&u>.34)a-=.78
     if(j===8)a-=1.06
     if(M)return light(M.sleeve(side,j,u,a,skin),far?.77:1)
     if(A&&k<.13)return pick(brass,a-.12)
     if(I&&k<.14)return pick(trim,a-.73)
     // Wrap the outer-sleeve appliqué around either shoulder. The front
     // and rear show the narrow edge, while profile shows the stitchwork.
     if(near>.4&&j>=2&&j<=6&&m<=1){
       if(A){
         if(j===2||j===6)return pick(graphite,a-1.16)
         if(j===4+(m===0?1:0))return pick(brass,a-.92)
         return pick(graphite,a-1.81)
       }
       if(B){
         if(j===2)return pick(suede,a+1.42)
         if(j===3)return lateral===-side?brass[3]!:leather[1]!
         if(j===6)return suede[1]!
         return pick(suede,a+(m===0?.36:-1.24))
       }
       if(I){
         if(j===2)return pick(trim,a-.89)
         if(j===3)return pick(trim,a-1.72)
         if(j===4&&m===0)return brass[4]!
       }
     }
     if(B&&j===2&&m<=1)a+=.87
     if(B&&j===3&&m<=1)a-=.82
     return light(pick(suit,a),far?.77:1)
   }
   const fore:Paint=(u,k,t)=>{
     const j=round(10*k)
     const a=4.48-5.31*t-u*1.23+near*.39+(j===3&&u>-.4?.91:0)-(j===1&&u<.34?1.22:0)-(j===4&&u<.05?.96:0)
     if(M)return M.forearm(side,j,u,a,skin)
     if(k>.965)return pick(A?dark:B?pantsBrown:wool,a-2.95)
     if(B&&k>.79)return pick(pantsBrown,a-(j===8?.81:2.18))
     if(A&&j>=6)return j===6||j===9?pick(brass,a+.73):pick(graphite,a-2.05)
     if(I&&j===7)return pick(trim,a-.55)
     if(I&&j===8)return pick(brass,a-.22)
     return pick(suit,a+(B?.66:I?.74:.12))
   }
   const frontDepth=near>.6?1.2:.1
   bone(shoulder,E,M?.mantle?4.1:padded?3.29:2.95,padded?2.91:2.46,sleeve,4,frontDepth,.65,.56)
   // A shoulder board stays seated even when the sleeve lifts for a salute.
   const boards=A||M?.boards===true?brass:M?.boards
   if(boards&&abs(c)>.58){
    const t=lerp(sh,shoulder,.61),q:Vec=[...shoulder]
    t[1]-=1.26;q[1]-=1.45
    bone(t,q,.94,.91,(_u,k,g)=>pick(boards,5.58-g*4.8-k*.84-(k>.4&&k<.56?1.46:0)),4,4.31,.6,.71)
   }
   bone(E,wrist,padded?2.9:2.52,M?.cuffs?2.7:padded?2.16:1.97,fore,5,frontDepth+.22,.61,.20)
   if(fit)return
   const relaxed=!moving&&(id==='idle'||(wave||salute)&&side===1)
   if(relaxed){hand=[...hand];hand[0]-=side*.5}
   const flat=palm&&side===-1&&(wave||salute)
   const active=chat||flat||fast,open=flat||chat&&palm
   const r=salute&&flat?1.58:wave&&flat?1.98:fast?2.18:2.11,shade=near<-.1?1:0
   const offset=flat?1.2:sideView?1.34:1.28
   const handbias=frontDepth+.52+(active?.38:0)
   bone(wrist,hand,r*.84,r*(fast?.84:open?.69:.81),(u,k,t)=>{
    // Grouped fingers, a light knuckle row and a dark return on the palm.
    let value=8.72-3.14*u-6.7*t-shade
    if(k<.14)value-=1.64
    if(k>.18&&k<.61)value+=.97
    if(k>.7)value-=.93
    if(k>.83)value-=1.43
    if(k>.53&&u>.06&&u<.48)value-=2.14
    if(k>.60&&u<-.28)value+=.83
    if(fast&&k>.45&&k<.74)value+=.91
    if(open&&k>.85)value+=1.25
    return pick(skin,value)
   },6,handbias,.29,open?.48:.63)
   if(!flat){
     // Fold the thumb toward the index when sprinting. A talking palm
     // rotates up to expose the pad as the forearm comes forward.
     const pad=lerp(wrist,hand,.32),tip=lerp(wrist,hand,fast?.72:.62)
     pad[0]-=side*.77;pad[2]+=.92
     tip[0]-=side*(fast?.65:offset);tip[2]+=chat&&palm?1.57:1.28
     bone(pad,tip,1.03,.90,(u,k,t)=>pick(skin,11.03-u*1.56-k*1.64-4.2*t-shade),6,handbias+.64,.84,.92)
   }else if(wave){
     const pad=lerp(wrist,hand,.27),tip=lerp(wrist,hand,.55)
     pad[0]+=1.28;tip[0]+=2.12;tip[2]+=.67
     bone(pad,tip,.92,.68,(u,k,t)=>pick(skin,9.34-u-k*1.45-4.1*t-shade),6,handbias+.40)
   }
 }
 if(!fit?.torsoOnly)for(const l of pose.limbs)arm(l)
 // Use the same lower-face shadow and frame timing as the open crew helmets.
 const hx=hp[0]-48,hy=hp[1]-18
 const neckEnd:Vec=[hp[0],hp[1]+5,N[2]]
 for(let y=min(round(N[1]),neckEnd[1])-1;y<=max(round(N[1])+3,neckEnd[1]+1);y++){
  const x0=round(mix(N[0],neckEnd[0],clamp((N[1]+3-y)/4)))
  for(let j=-3;j<=3;j++)put(x0+j,y,N[2]+2,pick(skin,4-abs(j)*.76),7)
 }
 if(!fit){
 let h=heads.get(d)
 if(!h){h=nativeHead(data,opt,d);heads.set(d,h)}
 const speech=c>=-.01&&(voice??(id==='talk'&&crew.talkFrames.includes(f)))
 const mouthX=48+round(s*5)
 for(let y=7;y<=29;y++)for(let x=34;x<=62;x++){
   let v=h[x+y*96];if(!v)continue
   if(speech&&y===22&&abs(x-mouthX)<=1)v=light(v,crew.talkShade)
   const i=x+hx+(y+hy)*96
   if(owner[i]===6&&depth[i]!>N[2]+4.45)continue
   // The collar and raised shoulders sit behind the jaw. A foreground
   // forearm or hand may still pass in front during gestures.
   const behind=owner[i]===3||owner[i]===4
   put(x+hx,y+hy,max(N[2]+6.2,behind?depth[i]!+.2:-100),v,8)
 }
 }
 // One-pixel seam shadows on cloth only. Keep the head, brass and skin ramps.
 const result=frame.slice()
 for(let k=96;k<frame.length-96;k++){
    if(!frame[k]){
     // Close a pinhole only when completely surrounded on all eight sides.
     if(frame[k-1]&&frame[k+1]&&frame[k-96]&&frame[k+96]&&frame[k-97]&&frame[k+97]&&frame[k-95]&&frame[k+95])result[k]=light(frame[k+96]!,.68)
     continue
    }
    const t=owner[k],north=owner[k-96],left=owner[k-1]!,right=owner[k+1]!
    if(t===3||t===1){
      if(north===8||north===6||north===5||north===3&&t===1)result[k]=light(frame[k]!,.68)
      else if(left>=4&&left!==8||right>=4&&right!==8)result[k]=light(frame[k]!,.80)
    }
 }
 return result
 }
};
