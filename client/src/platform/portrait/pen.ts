// The crew's pen: the canvases it paints, the three strokes every layer is drawn with, whole pixels only, and the
// pools that keep each actor's picture apart.

/** A 2D context the crew paints with. */
export type Pen = OffscreenCanvasRenderingContext2D;

/** Fills a `w`×`h` rectangle at `x`,`y`. */
export type Rect = (col: string, x: number, y: number, w?: number, h?: number) => void;

/** Steps a one-pixel line from `x`,`y` to `u`,`v`. */
export type Line = (col: string, x: number, y: number, u: number, v: number) => void;

/** Fills the polygon of the points `x0, y0, x1, y1, …` by pixel rows. */
export type Poly = (col: string, ...xy: number[]) => void;

/** A canvas `w`×`h`. */
export const canvas = (w: number, h: number) => new OffscreenCanvas(w, h);

/** The strokes that paint `g`. */
// prettier-ignore
export function draw(g:Pen):[Rect,Line,Poly]{
 const r=(col:string,x:number,y:number,w=1,h=1)=>{g.fillStyle=col;g.fillRect(x,y,w,h)}
 const l=(col:string,x:number,y:number,u:number,v:number)=>{const n=Math.max(Math.abs(x-u),Math.abs(y-v),1);for(let i=0;i<=n;i++)r(col,Math.round(x+(u-x)*i/n),Math.round(y+(v-y)*i/n))}
 function p(col:string,...xy:number[]){
  const ys=xy.filter((_,i)=>i%2)
  for(let y=Math.min(...ys);y<Math.max(...ys);y++){
   const spans:number[]=[]
   for(let i=0;i<xy.length;i+=2){
    const j=(i+2)%xy.length
    if((y<xy[i+1]!)!==(y<xy[j+1]!))spans.push(Math.round(xy[i]!+(xy[j]!-xy[i]!)*(y+.5-xy[i+1]!)/(xy[j+1]!-xy[i+1]!)))
   }
   spans.sort((a,b)=>a-b)
   for(let i=0;i<spans.length;i+=2)if(spans[i+1]!>spans[i]!)r(col,spans[i]!,y,spans[i+1]!-spans[i]!,1)
  }
 }
 return [r,l,p]
};

/** An actor's picture: its canvas, the context that paints it, and the pose it holds. */
export interface Slot {
  c: OffscreenCanvas;
  draw: Pen;
  pose: number | string | null;
}

// WebKit can defer blits until the enclosing game canvas is flushed. Hold
// separate actor surfaces so a later commander portrait cannot overwrite the player.
/** The picture `pool` keeps for the look `o`, a `w`×`h` canvas: its own, or the oldest of twelve, emptied. */
// prettier-ignore
export function slot(pool:Map<string,Slot>,o:object,w:number,h:number):Slot{
 const id=JSON.stringify(o)
 let v=pool.get(id)
 if(!v){
  if(pool.size>=12){
   const old=pool.keys().next().value!
   v=pool.get(old)!
   pool.delete(old)
   v.pose=null
  }else{
   const c=canvas(w,h)
   // Read back for its big pixels on each new pose (`coarse.ts`).
   v={c,draw:c.getContext('2d',{willReadFrequently:true})!,pose:null}
  }
  pool.set(id,v)
 }
 return v
};
