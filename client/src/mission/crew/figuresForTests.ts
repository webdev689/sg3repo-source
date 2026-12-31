// The crew with no art, for the tests of what draws them. Every pose is one dot, a texel along for each way it faces,
// and the mouth of its gun is as many texels past `mouth`, so a test can read off a picture which side of a soldier it
// shows and off a flash which side it was fired from.
import type { Camera } from '../render/g.ts';
import { sent } from '../render/repainted.ts';

/** The texel of the gun's mouth on the side that faces the eye. */
export const mouth = [40, 30] as const;

const cells = `const socket=(_key,_clip,dir)=>[${mouth[0]}+dir,${mouth[1]}],cell=(_key,_clip,dir)=>
  ({pixels:new Uint32Array(96*80).fill(0xff0000ff,dir,dir+1),muzzle:socket(_key,_clip,dir)});`;
const stands: Record<string, string> = {
  './atlas.ts': `export const rig={bones:{idle:[[{}]]},skin:[[[1,2,3]]],ramps:{rubber:["#08090A"]}},skins=Array(6).fill([]),load=()=>Promise.resolve()`,
  './uniform.ts': 'export const character=()=>()=>[]',
  './outfit.ts': 'export const dressing=()=>()=>[]',
  './bladeOutfit.ts': 'export const bladeOutfit=()=>()=>new Uint8Array(96*80)',
  './recovery.ts': 'export const recovery=()=>undefined',
  './travelPose.ts': 'export const travelPose=()=>undefined',
  './actorPose.ts': `${cells}export const actorPose=(f,run)=>
    run.gun==='Gatling'?undefined:{atlas:{cell,socket},clip:'Ready',dir:f.dir,step:-1,index:0}`,
  './heavySoldier.ts': 'export const holdSample=()=>undefined,heavyPose=holdSample',
  './combat.ts': `${cells}export const travel={},sightSample=()=>undefined,frameAt=()=>0,combat={cell,socket},
    combatPose=(_atlas,f,run)=>({gun:run.gun,clip:'Ready',dir:f.dir,step:-1,index:0})`,
  '../../platform/portrait/fieldHead.ts':
    'export const width=96,height=80,nativeHead=(_,kit)=>[0xff000001+kit.look.hair+16*kit.look.outfit],wardrobe=(look)=>({look,tone:0,outfit:look.outfit})',
  // Of whoever carries another, and whoever lies.
  '../fetch.ts': `const sheet=new Uint8ClampedArray(4*768*2800);
    for(let cell=0;cell<280;cell++)sheet[4*((cell>>3)*80*768+(cell%8)*97)+3]=255;
    export const inflated=async()=>{
      const count=136*2+2, data=new ArrayBuffer(139*4+count*6);
      const starts=new Uint32Array(data,0,139), dots=new Uint8Array(data,139*4);
      let at=0;
      for(let i=0;i<138;i++){
        starts[i]=at;
        if(i<136)dots[at++]=i%8;
        dots[at]=i<136?24-i%8:0;
        dots[count*4+at++]=128;
      }
      starts[138]=at;
      return data;
    };
    export const artPicture=(name)=>Promise.resolve({close(){},
      ...(name.endsWith('carry')?{width:768,height:2800,sheet}:{width:2304,height:1440})})`,
};

/** What a module hook answers where `parent` asks for a module of the crew's art: nothing for any other. */
export function standIn(specifier: string, parent = '') {
  const own = specifier.replace('../crew/', './'),
    source = (own !== specifier || parent.includes('/crew/')) && stands[own];
  return source ? { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true } : undefined;
}

/** Every way somebody can stand in the view of `eye`: at its middle and out to its edges, turned to the eye and then
 *  round by eighths. `side` is the one of their eight that the eye sees, 0 their front. */
export function* stances(eye: Pick<Camera, 'x' | 'z' | 'yaw'>) {
  for (const off of [-45, -25, 0, 25, 45])
    for (let side = 0; side < 8; side++) {
      const bearing = eye.yaw + (off * Math.PI) / 180;
      yield {
        x: eye.x + 8 * Math.sin(bearing),
        z: eye.z - 8 * Math.cos(bearing),
        yaw: bearing + Math.PI - (side * Math.PI) / 4,
        side,
        what: `${off} degrees off the middle, turned ${side} eighths`,
      };
    }
}

let readBack = 0;
/** A canvas that keeps the pixels it is given, and counts when they are read back from it. */
export class Paper {
  shown = new Uint8ClampedArray();
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  private readonly pen = {
    createImageData: (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(4 * width * height),
    }),
    putImageData: ({ data }: ImageData) => void (this.shown = data.slice()),
    getImageData: () => (readBack++, { data: this.shown.slice() }),
    drawImage: ({ sheet = this.shown }) => void (this.shown = sheet),
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fillRect() {},
  };
  readonly getContext = () => this.pen;
}

/** The texels `picture`'s texture is sent, and whether the canvas was read back for them. */
export function shown(picture: unknown) {
  readBack = 0;
  let texels = new Uint32Array();
  const writeTexture = ({ mipLevel }: { mipLevel: number }, level: Uint32Array) => {
    if (!mipLevel) texels = level.slice();
  };
  sent({ writeTexture } as unknown as GPUQueue, picture as OffscreenCanvas, {} as GPUTexture);
  return { texels, readBack };
}
/** Which texel of `picture` its texture is sent a dot at, and whether the canvas was read back for it. */
export function dot(picture: unknown) {
  const { texels, readBack } = shown(picture);
  return { at: texels.findIndex((texel) => texel > 0), readBack };
}
