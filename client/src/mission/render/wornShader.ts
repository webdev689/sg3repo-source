// A driven vehicle's wear, laid over its paint where the hull itself is: the mud it has picked up, paint torn to primer
// and bare steel along each side it has been hit on, ends and skirts bent in, and broken panes and lamps. All of it is
// read in the model's own metres, so it stays on the metal as the vehicle rolls.
import type { RoamState } from '../../rules/vehicles.ts';
import type { Wear } from './g.ts';

/** Which vehicle a worn model is of, and which part of it. */
export const WORN = { panther: 0, meerkat: 1, hull: 0, wheel: 1, turret: 2, glass: 4 } as const;
/** The part a lamp's own faces are drawn as. */
const LAMPS = 3;

/** How far gone each side of a vehicle is, front, right, rear and left, and how dirty it is. */
export type WornSides = Pick<RoamState, 'sides' | 'dirt'>;
export const wornAs = (wear: WornSides | undefined, vehicle: number, part: number): Wear | undefined =>
  wear && [...wear.sides, wear.dirt, vehicle, part];

/** Added to the world's shader for a worn model's pipeline alone. `made` is which vehicle, then which part. */
export const WORN_WGSL = /* wgsl */ `
@group(1) @binding(2) var mask: texture_2d<f32>;

/** Presses a hit end in, and buckles a hit flank. */
fn bent(at: vec3f, hits: vec4f, made: vec2f) -> vec3f {
  var p=at;
  if(made.y>.5){return p;}
  let tank=made.x>.5; let deep=abs(p.z); let across=abs(p.x);
  let hit=select(hits.z,hits.x,p.z<0.);
  let flank=select(hits.y,hits.w,p.x<0.);
  if(tank){
    let dent=hit*hit*smoothstep(1.4,1.62,deep);
    let bend=dent*(1.-smoothstep(.3,.62,across));
    p.z-=sign(p.z)*(.06*bend+.022*dent);
    p.y+=bend*(.028-p.x*.05);
    if(across>1.058&&at.y<.96&&deep<1.2){
      p.x-=sign(p.x)*flank*flank*(.03+.03*sin(p.z*7.));
      p.y-=flank*flank*.05*smoothstep(.2,1.1,deep);
    }
  }else{
    let dent=hit*hit*smoothstep(2.27,2.45,deep);
    let bend=dent*(1.-smoothstep(.39,.75,across))*(1.-smoothstep(.84,1.3,p.y));
    p.z-=sign(p.z)*(.071*bend+.027*dent);
    p.y+=bend*(.035-p.x*.062)+dent*.034*p.x;
    if(across>.91&&deep<1.25&&at.y<1.424&&at.y>.79){p.x-=sign(p.x)*flank*flank*.032;}
  }
  return p;
}

/** One texel of the mask near by, and its average once a screen pixel covers more than one. */
fn masked(p: vec2f, span: f32) -> vec4f {
  return textureSampleLevel(mask,blended,fract((floor(p)+.5)/256.),log2(max(1.,span)));
}
fn fracture(q: vec2f, hit: f32, span: f32) -> f32 {
  if(max(abs(q.x),abs(q.y))>.49||hit<.28){return 0.;}
  let t=floor(q*164.);
  return masked(t+128.,span*164.).a*(1.-smoothstep(hit*37.-6.,hit*60.+4.,length(t)));
}
/** A pane's cracks. Those of the front and back glass do not run on into the windows beside them. */
fn cracked(p: vec3f, hits: vec4f, ends: bool, span: f32) -> f32 {
  if(ends&&p.z<0.){
    return max(fracture(vec2f(p.x+.851,(p.y-1.625)*1.41),hits.x,span),
      fracture(vec2f(.83-p.x,(1.746-p.y)*1.41),hits.x-.29,span));
  }
  if(ends){return fracture(vec2f(p.x-.758,(p.y-1.693)*1.21),hits.z,span);}
  let q=select(hits.y,hits.w,p.x<0.);
  return max(fracture(vec2f(p.z+.273,1.64-p.y),q-.07,span),fracture(vec2f(.896-p.z,p.y-1.82),q-.21,span));
}

/** A lamp at \`p\`: each breaks at its own hit, and a broken one shows its dead socket. */
fn lampAt(rgb: vec3f, p: vec3f, hits: vec4f, made: vec2f, span: f32) -> vec3f {
  let nose=p.z<0.; let hit=select(hits.z,hits.x,nose); let across=abs(p.x);
  if(made.x>.5){return rgb*(1.-.86*smoothstep(.55,.75,hit));}
  if(abs(p.z)<2.2||across>1.4){return rgb;}
  let right=p.x>0.; let outer=across>.89;
  var breaks=select(select(.7,.28,outer),select(.91,.52,outer),right);
  if(nose){breaks=select(select(.96,.58,outer),select(.78,.34,outer),right);}
  if(across>1.08){breaks=.82;}
  let lost=select(.69,.97,outer||nose==right)*smoothstep(breaks-.06,breaks+.04,hit);
  let grain=masked(p.xy*148.,span*148.);
  let shattered=step(.86,grain.g+.33*grain.r)*step(.15,hit);
  return mix(rgb,vec3f(.117,.137,.148)*(.48+grain.g*.83),max(lost,shattered*hit*.52));
}

/** The colour of the paint \`rgb\` at \`p\`, whose face looks \`way\` in the model. \`bake\` is the light it was baked in. */
fn weathered(rgb: vec3f, bake: f32, p: vec3f, way: vec3f, uv: vec2f, hits: vec4f, dirt: f32, made: vec2f, lit: f32, span: f32) -> vec3f {
  let tank=made.x>.5; let wheel=made.y>.5&&made.y<1.5; let turret=made.y>1.5;
  if(turret&&!tank){return rgb;}
  let across=abs(p.x); let deep=abs(p.z); let facing=abs(way);
  let top=facing.y>.72; let side=!top&&facing.x>facing.z;
  let end=select(hits.z,hits.x,p.z<0.);
  let flank=select(hits.w,hits.y,p.x>0.);
  // Only glass was packed with no place on the paint sheet.
  if(!tank&&!wheel&&max(uv.x,uv.y)<.000001){
    return mix(rgb,vec3f(.674,.723,.733),cracked(p,hits,!side,span));
  }
  var hit=select(end,flank,side);
  if(top){hit*=select(smoothstep(1.98,2.37,deep),smoothstep(.9,1.5,deep),tank);}
  if(wheel||turret){hit=0.;}
  if(max(hit,dirt)<.001){return rgb;}
  let back=select(2.45,1.6,tank);
  var on=select(vec2f(p.x,p.y+.2*(deep-back)),vec2f(p.z+.41*across,p.y),side);
  if(top){on=p.xz;}
  if(side&&p.x>0.){on+=vec2f(1.113,.373);}
  let grain=masked(on*88.,span*88.);
  let patina=masked(on*23.+51.,span*23.).g;
  var col=rgb;
  if(dirt>.002){
    let stain=.5*patina+.36*grain.g+.14*grain.r;
    var mud=0.;
    if(tank){
      let splash=smoothstep(.06,.95,1.24-p.y+.18*smoothstep(1.,1.6,deep));
      mud=dirt*(.1+.8*splash+.15*(1.-smoothstep(.55,.95,p.y)));
      if(wheel){mud=dirt*.92;}
    }else{
      let arch=1.-smoothstep(.25,1.18,abs(deep-1.7));
      let splash=smoothstep(.09,1.1,1.49-p.y+.26*arch);
      mud=dirt*(.13+.74*splash+.17*(1.-smoothstep(.78,1.12,p.y)));
      if(wheel){mud=dirt*mix(.52,1.05,smoothstep(.37,.62,length(vec2f(p.y-.635,deep-1.7))));}
    }
    let wet=step(.92-.52*mud,stain);
    let grit=step(.966-.105*mud,grain.r)*step(.58,grain.g);
    let silt=vec3f(.441,.334,.245)*(.44+.36*lit+.38*grain.g);
    col=mix(col,silt,min(select(.81,.38,wheel),mud*(.26+.15*patina+.63*wet+.51*grit)));
  }
  if(hit<.01||p.y>select(1.491,1.31,tank)){return col;}
  // Torn paint runs along the way of a glancing hit, dark primer round bare metal. Each hit there opens it further.
  let u=select(p.x,p.z,side);
  var height=select(.956+.047*u,.999+.054*u*sign(p.x),side);
  if(tank){height=select(.74+.047*u,.76+.054*u*sign(p.x),side);}
  let run=select(p.x-.31-.18*(p.z+2.),p.x-.21-.18*(p.z+1.4),tank);
  if(top){height=select(1.375+.15*(p.z+2.),1.1,tank);}
  let off=select(abs(p.y-height),abs(run),top);
  let reach=select(abs(u+.17),abs(u-.15),side);
  let field=1.-smoothstep(.016,.31,off+.12*(.5-patina));
  var rub=field*(1.-smoothstep(.24,1.5+hit*.74,reach));
  if(top){rub*=select(smoothstep(1.54,2.34,deep),smoothstep(.9,1.5,deep),tank)*.86;}
  let cross=select(p.y-height,p.x,top);
  var scuff=vec2f(select(u,deep,top),cross);
  if((p.z>0.&&!side)||(side&&p.x<0.)){scuff+=vec2f(.86,1.44);}
  let slash=masked(scuff*vec2f(66.,104.),span*85.).b;
  let distress=grain.g+.24*(grain.r-.5)+.23*patina+.58*slash;
  let steel=vec3f(.529,.562,.585)*(.53+.34*lit+.22*grain.r);
  let groove=abs(cross-.007*(grain.g-.5)-.011*(patina-.5));
  let score=step(groove,.012*hit+.006)+.85*step(abs(groove-.037),.007*hit);
  let bare=max(distress+hit*(.27+.41*rub)-1.35,rub*score+.23*grain.g+.31*hit-.87);
  let torn=mix(vec3f(.061,.054,.05),steel*clamp(.6+.47*bake,.4,1.),smoothstep(-.01,.095,bare));
  return mix(col,torn,smoothstep(-.14,-.06,bare)*min(1.,hit*3.)*min(1.,.27+1.06*field));
}

/** Smoked glass with the sky in it, cracked where it was hit: its colour, and how much it hides of what is behind it. */
fn paned(ray: vec3f, toEye: vec3f, p: vec3f, plate: vec3f, hits: vec4f, span: f32) -> vec4f {
  let rim=1.-abs(dot(ray,toEye)); let facing=abs(plate);
  let ends=facing.y>.72*length(plate)||facing.x<=facing.z;
  let cut=cracked(p,hits,ends,span);
  let sky=mix(vec3f(.042,.076,.105),vec3f(.183,.274,.348),smoothstep(-.1,.94,reflect(ray,toEye).y));
  // The upper edge picks up the local sky. The cracks retain the uncoated glass colour.
  let air=mix(frame.haze,frame.zenith,saturate(reflect(ray,toEye).y));
  let pane=mix(sky,air,select(0.,.11+.19*rim*rim,frame.front>=0.));
  return vec4f(mix(pane,vec3f(.674,.723,.733),cut),max(.665+.24*rim*rim,cut));
}

fn made_lamp(color: vec3f) -> bool { return all(abs(color-vec3f(1.08))<vec3f(.0005)); }

@vertex fn worn_vertex(
  @location(0) pos: vec3f, @location(1) color: vec3f, @location(2) st: vec2f,
  @location(3) x: vec3f, @location(4) y: vec3f, @location(5) z: vec3f,
  @location(6) origin: vec3f, @location(7) tint: vec3f, @location(8) hits: vec4f, @location(9) wear: vec3f,
) -> Varyings {
  var placed=project_world(origin+mat3x3f(x,y,z)*bent(pos,hits,wear.yz),color*tint,st);
  placed.rest=pos; placed.hits=hits; placed.wear=wear;
  // No other vertex has a lamp's own light.
  if(made_lamp(color)&&wear.z<.5){placed.wear.z=${LAMPS}.;}
  return placed;
}
`;

/** How the model turns from pixel to pixel: read before any pixel leaves early, or WebGPU refuses the whole shader. */
export const WORN_STEP = 'let sideways=dpdx(at.rest);let down=dpdy(at.rest);';

/** What the world's pixel does for a worn model, once its paint is read into \`col\`. */
export const WORN_PIXEL = /* wgsl */ `
  let plate=cross(sideways,down); let reach=max(length(sideways),length(down));
  let sunny=abs(dot(face/max(.0000000001,length(face)),fieldSun()));
  if(at.wear.z>${WORN.glass}.-.5){
    let pane=paned((world-eye)/max(.001,dist),toEye,at.rest,plate,at.hits,reach);
    col=pane.rgb; opacity=pane.a;
  }else if(at.wear.z>${LAMPS}.-.5){col=lampAt(col,at.rest,at.hits,at.wear.yz,reach);}
  else{
    col=weathered(col,pigment.g,at.rest,plate/max(.0000000001,length(plate)),uv,at.hits,at.wear.x,at.wear.yz,sunny,reach);
    // Painted shoulders of the Panther catch skylight grazing the metal. Leave rubber, the tank,
    // damaged lamps and the window mask alone. Dirt dulls both the sky and the reflected flash.
    if(at.wear.y<.5 && (at.wear.z<.5 || at.wear.z>1.5)){
      let eyeRay=(eye-world)/max(.001,dist);
      let rim=saturate(1.-dot(eyeRay,toEye));
      let coat=(1.-.74*saturate(at.wear.x))*(.18+.82*rim*rim);
      let open=saturate(.36+.64*toEye.y);
      if(frame.front>=0.){col+=mix(zenith,haze,rim)*(.15*coat*open);}
      if(flashRange>0.){
        col+=localLight(world,vec4f(toEye*2.,.12))*coat*.32;
      }
    }
  }
`;
