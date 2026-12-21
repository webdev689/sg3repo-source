// A transfer can wait at total cover until the destination and its spawn are ready.
import type { Screen } from '../platform/missionStage.ts';
export const TRANSFER = { cover: 1.5, end: 3.5 } as const;

/** Map the existing room clocks onto the shared scan without adding a tick or changing mission audio.
 * Extraction takes 2.35 s. Venn's captions start immediately and the bridge resolves in 1.2 s. */
export function missionTransfer(screen: Screen | null, age: number, courtArrival = false) {
  if (screen === 'hub' && courtArrival) return -1;
  if (screen === 'transit') return Math.min(TRANSFER.cover, Math.max(0, (age * TRANSFER.cover) / 2.35));
  if (screen !== 'debrief' && screen !== 'hub') return -1;
  const duration = screen === 'debrief' ? 1.2 : 0.9;
  return age >= duration ? -1 : TRANSFER.cover + (TRANSFER.end - TRANSFER.cover) * (age / duration);
}

export class Passage {
  private start = -Infinity;
  private moved = false;
  private held = 0;
  private swap: (() => void) | undefined;
  begin(now: number, swap: () => void): boolean {
    if (this.active(now)) return false;
    this.start = now;
    this.held = 0;
    this.moved = false;
    this.swap = swap;
    return true;
  }
  active(now: number): boolean {
    return !!this.swap || now - this.start - this.held < TRANSFER.end;
  }
  sample(now: number, ready = true): number {
    const age = now - this.start - this.held;
    if (age >= TRANSFER.cover && !this.moved && this.swap) {
      if (!ready) {
        this.held += age - TRANSFER.cover;
        return TRANSFER.cover;
      }
      this.moved = true;
      const change = this.swap;
      this.swap = undefined;
      change();
    }
    return age >= 0 && age < TRANSFER.end ? age : -1;
  }
}

/** Scan the old view into light and assemble the new one below the moving front. */
export const TRANSMIT = /* wgsl */ `
fn signalCell(p:vec2f)->f32 {
  var v=fract(vec3f(p.xyx)*vec3f(.107,.113,.097));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
fn transmit(view:vec3f,st:vec2f,age:f32,steady:f32,aspect:f32)->vec3f {
  if(age<0. || age>=3.5){return view;}
  let outwards=age<1.5;
  let f=select((3.5-age)/2.,age/1.5,outwards);
  let uv=vec2f(st.x,select(st.y,1.-st.y,outwards));
  let strength=smoothstep(.0,.997,f);
  let tone=vec3f(.43,.94,1.);
  if(steady>.5){return mix(view,vec3f(.06,.14,.19),smoothstep(.15,.93,f));}
  let grid=uv*vec2f(152.*aspect,152.);
  let jitter=signalCell(floor(grid*vec2f(.24,.5)));
  let ray=signalCell(vec2f(floor(grid.x),1.));
  let drift=vec2f(grid.x,grid.y+age*(28.+ray*112.));
  let pixel=signalCell(floor(drift*vec2f(1.,.48)));
  let d=1.48*strength-.25+(ray-.5)*.086+(jitter-.5)*.14-uv.y;
  let edge=exp(-abs(d)*20.);
  let shaft=pow(ray,12.)*exp(-abs(d)*4.);
  let line=step(.51,fract(grid.y*1.5));
  let fleck=step(.93,pixel)*exp(-abs(d)*3.5);
  let wash=mix(vec3f(.013,.045,.079),tone*.28,.16*line+.35*jitter);
  let details=(edge*(.72+.28*line)+shaft*.78+fleck)*tone+vec3f(.8,.98,1.)*exp(-abs(d)*140.);
  let body=mix(view,wash,smoothstep(-.035,.032,d)) + details*smoothstep(0.,.13,f);
  let core=mix(body,vec3f(.81,.99,1.),smoothstep(.85,.96,f));
  return mix(view,core,smoothstep(.0,.12,f));
}`;
