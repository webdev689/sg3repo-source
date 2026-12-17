// What a crew face does over time: the mouth shapes of the officer's two lines at the transmat, the second line's
// branch on the recovered tags, and the blinks, glances and brows of every face.

/** A face's expression at one moment: the mouth shape (0 seal, 1 narrow, 2 open, 3 rounded, 4 teeth), whether
 *  the eyes are shut, the glance (-1 left, 0 ahead, 1 right), whether the eyes look down, and the brow (-1 knit,
 *  0 rest, 1 raised, 2 one raised, 3 raised high). */
export interface Expression {
  mouth: number;
  blink: boolean;
  gaze: number;
  down: boolean;
  brow: number;
}

/** A spoken beat: its start and end, seconds, and the mouth shapes it steps through, evenly. */
type Beat = readonly [number, number, string];

// Mouth slots: seal, narrow, open, rounded, teeth. The two on-deck lines
// share subtitle times with the mission script. Each beat ends in silence.
// prettier-ignore
const lines:readonly Beat[]=[
 [.40,1.03,'1421410'],                   // Easy.
 [1.38,1.87,'121041'], [1.90,2.37,'1211'],  // Let me get a
 [2.40,2.77,'1331'], [2.79,3.32,'241330'],  // look at you.
 [4.38,4.66,'21'], [4.71,5.13,'41141'],     // I sent
 [5.17,5.66,'12331'], [5.69,6.05,'1411'],   // a whole search
 [6.09,6.46,'4210'], [6.50,6.90,'1231'],    // team down
 [6.94,7.32,'4210'],                        // there.
 [7.86,8.22,'321'], [8.26,8.49,'11'],       // Where are
 [8.53,8.77,'41'], [8.82,9.53,'32421410']   // the others?
];
// The field receiver presents the recovered identities in squad order. Keep
// the first line identical across every route. Only the second line branches.
/** How many of the three tags `mask` holds. */
// prettier-ignore
export function countTags(mask:number){return (mask&1)+((mask>>1)&1)+((mask>>2)&1)};
// prettier-ignore
const responses:readonly (readonly Beat[])[]=[
 lines.slice(5),
 [ // That's [name]'s tag. Tell me what happened down there.
  [4.39,4.78,'4210'],[4.86,5.58,'1241131'],[5.62,6.04,'4210'],
  [6.93,7.27,'421'],[7.33,7.62,'041'],[7.70,8.08,'321'],
  [8.13,8.60,'240214'],[8.70,9.06,'231'],[9.12,9.56,'4210']
 ],
 [ // Two tags. There were four of you. Who are we missing?
  [4.39,4.73,'1330'],[4.82,5.12,'4210'],[5.69,6.10,'241'],
  [6.13,6.38,'31'],[6.40,6.82,'4331'],[6.84,7.09,'14'],
  [7.10,7.44,'310'],[7.94,8.31,'133'],[8.34,8.60,'21'],
  [8.64,8.87,'341'],[8.90,9.52,'0414140']
 ],
 [ // Iles. Okafor. Reyes. I'll tell their families myself.
  [4.39,4.77,'2140'],[5.07,5.74,'33121431'],[6.05,6.65,'1421410'],
  [7.18,7.48,'211'],[7.48,7.83,'421'],[7.84,8.09,'411'],
  [8.11,8.84,'42041410'],[8.92,9.61,'02121410']
 ]
];
/** The officer's mouth shape `t` seconds into the meeting, with the tags `mask` recovered. */
// prettier-ignore
export function delivery(t:number,mask=0){
 const beats=t<4.3?lines:responses[countTags(mask)]!
 for(const [start,end,frames] of beats)if(t>=start&&t<end){
  if(mask===1&&t>=4.86&&t<5.58)return t<5.34?Number('21410'[Math.floor((t-4.86)*5/.48)]):0
  if(mask===2&&t>=4.86&&t<5.58)return Number('33121431'[Math.floor((t-4.86)*8/.72)])
  return Number(frames[Math.floor((t-start)*frames.length/(end-start))])
 }
 return 0
};
// prettier-ignore
function performance(t:number,mask:number):Expression{
 const count=countTags(mask)
 const at=(a:number,b:number)=>t>=a&&t<b
 if(count&&t>=3.56){
  const all=count===3,two=count===2
  return {
   mouth:delivery(t,mask),
   blink:at(3.61,3.76)||at(5.88,6.00)||at(6.82,all?7.13:6.96)||all&&at(9.7,10.08),
   gaze:at(3.78,5.12)?-1:at(5.36,5.88)&&all?1:two&&at(5.18,6.8)?1:count===1&&at(6.14,6.78)?-1:0,
   down:at(3.92,all?7.14:two?5.40:6.38)||all&&at(9.62,10.3),
   brow:at(4.18,5.3)?-1:at(5.32,all?6.99:6.33)?2:at(6.39,7.20)?-1:two&&at(7.89,8.48)?3:all?-1:at(7.72,8.81)?1:-1
  }
 }
 return {
  mouth:delivery(t),
  blink:at(1.06,1.19)||at(3.55,3.69)||at(5.31,5.43)||at(7.62,7.78),
  gaze:at(.25,.69)?-1:at(2.06,3.45)?1:at(4.85,5.36)?-1:at(6.53,7.69)?-1:0,
  down:at(2.48,3.52)||at(5.08,5.44),
  brow:at(.27,.92)?1:at(1.64,2.32)?2:at(4.39,5.24)?-1:at(5.48,6.30)?2:at(6.60,7.67)?-1:at(7.86,8.84)?3:at(8.84,10.1)?1:0
 }
}
/** A face's expression `t` seconds in: in the meeting (`act` `'meet'`, with the tags `mask`), waking (`'wake'`), or
 *  else idle, or talking where `talk` is set. */
// prettier-ignore
export function expression(t:number,talk:boolean,act?:string,mask=0):Expression{
 const at=(a:number,b:number)=>t>=a&&t<b
 if(act==='meet')return performance(t,mask)

 if(act==='wake')return {
  mouth:at(.72,1.19)||at(1.65,1.95)||at(4.22,4.46)?1:0,
  blink:t<.42||at(.58,.71)||at(1.41,1.63)||at(2.38,2.49)||at(4.46,4.60),
  gaze:t<.89?-1:at(1.92,2.84)||at(3.45,4.37)?1:t>4.56?1:0,
  down:t<1.6||at(2.12,2.79)||at(3.23,4.42),
  brow:t<1.73||at(3.47,4.4)?-1:at(1.82,2.2)?1:0
 }
 const key=t%5
 return {
  mouth:talk?Number('012104003221041100102314'[Math.floor(t*12)%24]):0,
  blink:(t+.2)%3.96>3.83||t%8.92>8.81,
  gaze:talk?(t%6.3<.74?1:t%6.3>5.3?-1:0):(key<.66||key>4.57?1:key>3.21&&key<3.77?-1:0),
  down:talk&&key>2.24&&key<2.56,
  brow:talk?(key>.6&&key<1.1?2:key>2.18&&key<3?-1:key>3.5&&key<4.4?1:0):0
 }
};
