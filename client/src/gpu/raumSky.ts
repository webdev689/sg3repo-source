import { LUNAR_SKY } from './celestial.ts';

// The room and the flight share a single atlas. The upper quarter is the court sky with cloud transmission,
// the next is a belt of stars. The lower half holds terrain height, fine noise and storm density.
// The linear sampler wraps in X. Explicit level zero keeps the bands apart at the horizon.
export const RAUM_SKY = /* wgsl */ `
${LUNAR_SKY}
fn skNoise(p: vec2f) -> vec3f {
  return textureSampleLevel(skyMap, skySampler, vec2f(p.x, .50025 + .4995 * fract(p.y)), 0.).rgb;
}

fn skBand(p: vec2f, offset: f32) -> vec4f {
  return textureSampleLevel(skyMap, skySampler,
    vec2f(p.x, offset + clamp(p.y * .25, .00025, .24975)), 0.);
}

fn skLongitude(ray: vec3f) -> f32 {
  return .5 + atan2(ray.x, -ray.z) * .159154943;
}

// Shear on the fold travels out from the vessel. Short blue threads trail the shock front.
// A single soft pulse replaces flickering contributions in the central eye of the fold.
fn skWake(uv: vec2f, t: f32) -> vec3f {
  if (t < .55 || t > 5.) { return vec3f(0.); }
  let p = (uv - vec2f(.5, .5)) * vec2f(u.right.w, 1.);
  let r = length(p);
  let a = atan2(p.y, p.x);
  let dt = t - 2.5;
  let onset = smoothstep(.55, 2.42, t);
  let recoil = max(dt, 0.);
  let peak = onset * exp(-recoil * 3.6);
  let radii = vec2f(a * .477465, r * .4 - t * .27);
  let n = skNoise(radii + vec2f(.5, .4)).gb;
  let radius = .075 * onset + .62 * recoil;
  let shock = abs(r * (1. + .18 * (n.x - .45)) - radius);
  let corona = exp(-shock * 33.) * (.1 + .6 * n.x + .3 * n.y) +
    .85 * exp(-shock * 227.) * n.x;
  let streak = exp(-abs(p.y) * 245. - abs(p.x) * 3.3);
  let rays = max(n.y - .45, 0.) * exp(-abs(r - radius) * 6.);
  let core = exp(-r * 9.) + .46 * streak;
  let trail = (onset * exp(-recoil * 1.95)) * (corona + 2.2 * rays);
  let flux = pow(max(0.,skNoise(vec2f(a * 2.387, floor(a * 20.)*.061)).y), 6.);
  let lance = flux * smoothstep(.11,.25,r) * exp(-abs(r - radius * 1.28) * 6.);
  let arc = exp(-abs(shock-.038)*160.)*rays*.46;
  return (vec3f(.61,.46,1.) * (lance + arc) * peak * 1.42) + vec3f(.22,.7,1.) * trail + vec3f(.8,.98,1.1) * (peak * (core + .18));
}

// Globe intersection in units of planet radii. An expanding angular radius changes the
// horizon continuously as the camera moves from orbit toward the upper atmosphere.
fn skHighOrbit(ray: vec3f, uv: vec2f, t: f32) -> vec3f {
  let scale = clamp(u.up.w * min(1., u.right.w * .5625), .30, .72);
  let aboard = u.wards.w < -1.;
  let angle = select(atan(scale * (.562 + .089 * t / 12.)),.505,aboard);
  let zen = select(-.076,-.36,aboard);
  let az = select(2.958,.09,aboard);
  let axis = vec3f(sin(az) * cos(zen), sin(zen), -cos(az) * cos(zen));
  let center = axis / sin(angle);
  let distanceAlong = dot(center, ray);
  let limb = length(cross(center, ray)) - 1.;
  let sun = normalize(vec3f(.86,.47,select(-.22,.22,aboard)));
  let grazing = clamp(.22 + .88 * dot(normalize(ray - center), sun), 0., 1.);
  let air = mix(vec3f(.12,.16,.43), vec3f(.39,.8,.99), grazing);
  let stars = skBand(vec2f(skLongitude(ray), .5 - asin(clamp(ray.y,-1.,1.)) * .72), .25);
  var out = lunarSky(ray,stars.rgb,vec3f(0.),1.);
  if (distanceAlong > 0.) {
    let rim = exp(-abs(limb) * 74.) + .26 * exp(-abs(limb) * 14.);
    if (limb < 0.) {
      let depth = distanceAlong - sqrt(max(0., -limb * (2. + limb)));
      let n = normalize(ray * depth - center);
      let loc = vec2f(.5 + atan2(-n.x,-n.z) * .15915494 + t * .0013,
        .5 - asin(clamp(n.y,-1.,1.)) * .3183099);
      let h = skNoise(loc);
      let mountain = skNoise(loc + vec2f(-.0011,-.0019)).x;
      let slope = clamp((h.x - mountain) * 5.5, -.27, .45);
      let shelf = smoothstep(.47,.49,h.x);
      let snow = smoothstep(.65, .8, abs(n.y) * .65 + .52 * h.x + .16 * h.y);
      let ocean = mix(vec3f(.028,.102,.209),vec3f(.08,.36,.38),smoothstep(.30,.50,h.x));
      let land = mix(vec3f(.31,.36,.24), vec3f(.38,.19,.17), smoothstep(.51,.62,h.x));
      let albedo = mix(ocean, land * (1. + slope), shelf);
      let cloudUV = loc + vec2f(.0019 * t, .015);
      let clouds = skNoise(cloudUV);
      let occluder = skNoise(cloudUV + vec2f(-.0021,-.0037));
      let cover = smoothstep(.46, .76, clouds.z + .1 * (clouds.y - .5));
      let shade = smoothstep(.47,.73,occluder.z);
      let dayside = dot(n, sun);
      let daylight = smoothstep(-.17,.51,dayside);
      let incidence = clamp(.37 + .65 * dayside, 0.,1.);
      let sunColor = mix(vec3f(1.2,.54,.3), vec3f(1.02,.99,.94), smoothstep(-.02,.38,dayside));
      let fill = vec3f(.026,.06,.11) + daylight * vec3f(.09,.18,.3);
      let high = mix(albedo, vec3f(.81,.85,.89), snow);
      let key = sunColor * (daylight * incidence);
      let sparkle = pow(max(dot(reflect(ray,n),sun),0.),27.) * (1. - shelf);
      var body = high * (fill + key * (1. - .61 * shade));
      body += vec3f(.95,.76,.52) * sparkle * (.44 + .32 * h.y);
      // The Axis appears as dim red fractures running into the night side.
      let faults = smoothstep(.54,.67,h.x) * (1. - smoothstep(0.,.042,abs(h.y - .51)));
      let embers = smoothstep(.74,.83,h.y) * smoothstep(.46,.51,h.x) * (1. - smoothstep(.48,.57,h.x));
      body += (1. - .74 * daylight) * (vec3f(.59,.058,.045) * faults + vec3f(1.,.65,.27) * embers);
      let storm = vec3f(.016,.031,.062) + (.87 + (cover - shade) * .39) * (key + .48 * fill);
      body = mix(body, storm, cover * .94);
      let graze = 1. - clamp(dot(n,-ray),0.,1.);
      let scatter = pow(graze,2.4) * (.13 + .65 * daylight);
      out = mix(body, air, scatter);
      out += vec3f(.013,.025,.052) * (1. + 1.2 * graze);
    }
    out += air * (rim * (.25 + .51 * grazing));
  }
  if(aboard && distanceAlong>0.) { return out*mix(vec3f(1.),u.wards.rgb,1.-smoothstep(.0,.18,limb)); }
  return out + skWake(uv,t) * mix(1., .17, u.fx.x);
}

// At low altitude the equatorial map would pinch at the pole. Work in the local
// tangent patch instead, retaining the curvature and the blue limb at the terminator.
fn skLowOrbit(ray: vec3f, t: f32) -> vec3f {
  let settle = smoothstep(12., 24., t);
  let angle = 1.04 + .28 * settle;
  let pitch = -angle - .146 + .12 * settle;
  let az = .12 - settle * .076;
  let axis = vec3f(sin(az) * cos(pitch), sin(pitch), -cos(az) * cos(pitch));
  let center = axis / sin(angle);
  let dist = dot(center,ray);
  let delta = dot(ray,axis) - cos(angle);
  let stars = skBand(vec2f(skLongitude(ray), .5 - asin(clamp(ray.y,-1.,1.)) * .72), .25);
  let warm = pow(clamp(dot(ray,normalize(vec3f(-.49,.026,-.875))),0.,1.),5.);
  let scatter = mix(vec3f(.22,.44,.74),vec3f(.76,.87,1.),warm);
  let horizon = mix(vec3f(.49,.68,.88),vec3f(1.,.84,.69),warm);
  let veil = scatter * (.69 * exp(-abs(delta)*42.) + .19 * exp(-abs(delta)*9.));
  let halo = vec3f(.35,.6,.91) * exp(-abs(delta) * 263.);
  if (delta < 0.) { return lunarSky(ray,stars.rgb,vec3f(0.),1.) + veil + halo; }
  let depth = dist - sqrt(max(0., 1. - dot(center,center) + dist * dist));
  let normal = normalize(ray * depth - center);
  let path = vec2f(.561 - t * .0007, .37 - .020 * (t - 12.));
  let p = normal.xz * vec2f(.49,.98) + path;
  let climate = skNoise(p);
  let fine = skNoise(p * 3.5 + vec2f(.139,.317));
  let mass = .64 * climate.b + .21 * fine.g + .15 * climate.g;
  let shadow = skNoise(p + vec2f(-.006,-.013)).b;
  let cover = smoothstep(.37,.65,mass);
  let uplight = clamp(.57 + (mass - shadow) * 1.7,0.,1.);
  let eddy = skNoise(p * .447 + vec2f(.72,.33));
  let mountains = smoothstep(.44,.47,climate.r);
  let land = mix(vec3f(.24,.22,.24),vec3f(.43,.29,.25),eddy.r);
  let sea = mix(vec3f(.044,.12,.21),vec3f(.069,.25,.31),smoothstep(.22,.45,climate.r));
  let dry = mix(sea,land,mountains);
  let fissure = smoothstep(.57,.68,climate.r) * (1. - smoothstep(0.,.037,abs(eddy.g - .41)));
  let base = dry * (1. - .71 * shadow) + vec3f(.72,.09,.03) * fissure;
  let silver = mix(vec3f(.26,.34,.47),vec3f(.86,.86,.86),uplight) + vec3f(.15,.034,.0) * warm;
  var ground = mix(base, silver, .91 * cover);
  ground = mix(ground, vec3f(.65,.74,.83), .42 * smoothstep(.48,.83,fine.b));
  ground += (1. - mountains) * warm * vec3f(.17,.15,.11) * (1. - cover);
  let haze = .15 + .85 * exp(-delta * 6.);
  return mix(ground,horizon,haze) + .24 * veil + halo;
}

// Entry begins on a tangent to the cloud shell. Only the tangent patch is compressed,
// so the ice, the undercast and the sea retain separate horizons and angular speeds.
const skSun = vec3f(-.478,.141,-.867);
fn skEntry(ray: vec3f, t: f32) -> vec3f {
  let altitude=max(100.,u.eye.y-1350.);
  let curvature=altitude/224000.;
  let depression=sqrt(curvature*(2.+curvature))/(1.+curvature);
  let edge=ray.y+depression;
  let face=clamp(dot(ray,skSun),0.,1.);
  let sunrise=pow(face,7.);
  let descent=smoothstep(21.,27.5,t);
  let hot=vec3f(1.,.56,.26);
  let coral=vec3f(1.,.708,.526);
  let glow=mix(vec3f(.365,.702,.95),coral,sunrise);
  let horizon=mix(glow,coral,.78*descent);
  let limb=exp(-abs(edge)*103.)+.12*exp(-abs(edge)*490.);
  let outer=exp(-abs(edge-.035)*13.);
  let air=outer*vec3f(.06,.27,.60)+glow*(.76*limb+.28*exp(-abs(edge)*36.));
  let haze=smoothstep(-.04,.15,edge);
  let blue=mix(vec3f(.21,.40,.64),vec3f(.045,.108,.241),haze);
  let star=skBand(vec2f(skLongitude(ray),.5-asin(clamp(ray.y,-1.,1.))*.72),.25);
  var color=lunarSky(ray,mix(star.rgb,blue,.08+.88*descent),blue,.97-.32*descent);
  color+=air*(1.-.52*descent);
  color+=sunrise*mix(hot,coral,descent)*(.16+.5*exp(-abs(edge)*7.))+
    vec3f(1.,.79,.49)*(.33*pow(face,108.)+1.25*pow(face,1730.));
  if(edge<0.){
    // Solve the shorter root without subtracting nearly equal orbital radii.
    let arc=sqrt(max(0.,ray.y*ray.y-depression*depression));
    let travel=altitude*(2.+curvature)/((1.+curvature)*(arc-ray.y));
    let horizonFade=smoothstep(0.,.10,-edge);
    let p=(u.eye.xz+travel*ray.xz)*vec2f(.000019,.000038)+vec2f(.63,.125);
    let q=(u.eye.xz+ray.xz*(travel+1300./max(.12,arc)))*vec2f(.000009,.000018)+vec2f(.657,.289);
    let basin=skNoise(q);
    let terrain=smoothstep(.45,.48,basin.r);
    let sea=mix(vec3f(.035,.107,.217),vec3f(.095,.34,.40),smoothstep(.27,.46,basin.r));
    let shore=mix(sea,vec3f(.36,.212,.177)*(.74+.46*basin.g),terrain);
    let fault=1.-smoothstep(.0,.032,abs(basin.g-.46));
    let lava=vec3f(1.,.158,.045)*fault*smoothstep(.55,.66,basin.r);
    let storm=skNoise(p);
    let ripple=skNoise(p*3.15+vec2f(.37,.231));
    let swirl=skNoise(p*6.1+vec2f(.15,.514));
    let billow=dot(storm.gb,vec2f(.20,.45))+.21*ripple.g+.14*swirl.g;
    let shade=skNoise(p-vec2f(.0028,.0099));
    let contour=skNoise(p*3.15+vec2f(.366,.218)).g;
    let sampleLight=dot(shade.gb,vec2f(.20,.45))+.21*contour+.14*swirl.g;
    let cover=smoothstep(.385,.627,billow+.076*descent);
    let lighting=clamp(.45+(billow-sampleLight)*3.7+.38*(billow-.44),0.,1.);
    let shadow=mix(vec3f(.145,.223,.365),vec3f(.305,.264,.365),descent);
    let lit=mix(vec3f(.87,.908,.99),vec3f(1.05,.818,.635),.27+.65*descent);
    let deck=mix(shadow,lit,lighting);
    var landform=mix(shore+lava,deck,cover);
    landform+=vec3f(.934,.574,.344)*sunrise*(.39+.15*storm.g);
    let scatter=clamp(.17+.63*exp(edge*9.)+.09*(1.-descent),0.,1.);
    landform=mix(landform,horizon,scatter);
    color=mix(color,landform,horizonFade);
  }
  return color;
}

// A thin forward-scattering veil of drifting ice above the main cloud towers.
// Parallax comes from the same eye as the aircraft, including on the broadside shot.
fn skCirrus(ray: vec3f, limit: f32, t: f32) -> f32 {
  let plane=2050.-u.eye.y;
  let along=plane*ray.y/(ray.y*ray.y+.00064);
  let near=max(0.,min(1350.,limit));
  let span=1.-smoothstep(near*.57,near+.01,along);
  let cover=smoothstep(0.,340.,limit)*(1.-smoothstep(32.,490.,abs(plane-along*ray.y)));
  let airParcel=u.eye.xz+ray.xz*max(0.,along)-vec2f(32.,-6.)*(t-24.);
  let n=skNoise(airParcel*vec2f(.000024,.000257)+vec2f(.58,.14));
  let w=skNoise(airParcel*vec2f(.000072,.00068)+.011*n.b);
  return smoothstep(.348,.75,.56*n.b+.44*w.g)*cover*span;
}

// Front-to-back Beer absorption through one bank. Two sheared, differently scaled
// noise projections vary in all three axes. The sunward tap supplies self-shadow.
fn skBank(ray: vec3f, limit: f32, floorY: f32, depth: f32, density: f32,
          phase: f32, jitter: f32, t: f32) -> vec4f {
  let inv=1./select(min(-.0001,ray.y),max(.0001,ray.y),ray.y>=0.);
  let a=(floorY-u.eye.y)*inv;
  let b=(floorY+depth-u.eye.y)*inv;
  let lo=max(0.,min(a,b));
  let hi=min(min(1850.,limit),max(a,b));
  if(hi<=lo){return vec4f(0.,0.,0.,1.);}
  let span=hi-lo;
  let drift=vec2f(17.,-4.)*(t-25.);
  let tint=mix(vec3f(.148,.209,.344),vec3f(.425,.312,.383),phase);
  // Shear the small billows along the dive. Crossing the bank produces parallax
  // even at the camera, without stepping through a new random field each frame.
  let tilt=select(vec2f(.28,-.589),vec2f(.062,-.394),floorY>1000.);
  let eddyWind=vec2f(6.1,-4.4)*(t-26.);
  var transmission=1.;
  var scatter=vec3f(0.);
  for(var i=0;i<5;i++){
    let u0=f32(i)*.2;
    let u1=u0+.2;
    let point=mix(u0,u1,jitter);
    let travel=lo+span*point*(.59+.41*point);
    let pos=u.eye.xyz+ray*travel;
    let h=(pos.y-floorY)/depth;
    let margin=smoothstep(.0,.29,h)*(1.-smoothstep(.63,1.,h));
    let broad=(pos.xz-drift+vec2f(.33,-.64)*pos.y)*vec2f(.000063,.000126)+vec2f(.52,.163);
    let billow=skNoise(broad);
    let edge=skNoise((pos.zx+vec2f(-.71,.37)*pos.y-drift.yx)*vec2f(.000147,.000294)+vec2f(.132,.781));
    let air=pos.xy+tilt*pos.z-eddyWind;
    let eddy=skNoise(air*vec2f(.00112,.00224)+.0085*edge.g);
    let nearby=.54+.46*smoothstep(6.,67.,travel);
    let churn=(.71*eddy.g+.29*eddy.b-.495)*nearby*(1.-smoothstep(155.,759.,travel));
    let mass=.49*billow.g+.24*billow.b+.27*edge.g+.34*churn;
    let hull=clamp(.2+margin*.805+.65*(mass-.5),0.,1.);
    let weight=(.085+.915*smoothstep(.285,.654,mass))*hull*margin;
    let stride=span*.2*(.59+.41*(u0+u1));
    let depthFade=1.-smoothstep(1235.,1850.,travel);
    let alpha=1.-exp(-weight*stride*depthFade*density);
    let shade=skNoise(broad-vec2f(.0048,.0168));
    let column=.65*(billow.g-shade.g)+.35*(billow.b-shade.b);
    let direct=clamp(.105+.53*h+column*1.78+.29*phase+.31*(edge.g-.48)+churn*1.59,0.,1.);
    let rim=(1.-hull)*(.24+.51*phase);
    let light=mix(tint,vec3f(1.,.844,.709),direct)+vec3f(1.,.69,.42)*rim;
    scatter+=transmission*alpha*light;
    transmission*=1.-alpha;
  }
  return vec4f(scatter,transmission);
}

fn skPassage(base: vec3f, ray: vec3f, limit: f32, t: f32, pixel: vec2f) -> vec3f {
  let phase=pow(clamp(dot(ray,skSun),0.,1.),5.);
  var col=base;
  if(t<27.75){
    let slip=smoothstep(23.5,24.9,t)*(1.-smoothstep(26.2,27.75,t));
    let ice=skCirrus(ray,limit,t);
    col=mix(col,vec3f(.97,.857,.826),ice*slip*.41);
  }
  if(t<=24.6){return col;}
  // Beneath the top bank the far coast is hidden until the flight breaks through.
  let depth=smoothstep(118.,441.,limit);
  let blanket=depth*smoothstep(26.5,29.8,t)*(1.-smoothstep(31.23,33.45,t));
  let mist=mix(vec3f(.514,.486,.584),vec3f(1.,.757,.54),phase);
  col=mix(col,mist,blanket);
  let jitter=.5+.23*(fract(52.982*fract(dot(pixel,vec2f(.06711,.00584))))-.5);
  let upper=skBank(ray,limit,1145.,484.,.023,phase,jitter,t);
  let lower=skBank(ray,limit,590.,323.,.039,phase,jitter,t);
  let first=select(upper,lower,ray.y>0.);
  let second=select(lower,upper,ray.y>0.);
  let glow=smoothstep(.58,.95,base.b)*smoothstep(.34,.83,base.g)*(1.-smoothstep(75.,100.,limit));
  let scatter=vec3f(.049,.195,.273)*(1.-first.a*second.a)*glow;
  let combined=first.rgb+first.a*(second.rgb+second.a*col)+scatter;
  let fog=smoothstep(24.6,27.4,t)*(1.-smoothstep(33.3,37.,t));
  col=mix(col,combined,fog);
  // Warm shafts in the last suspended spray. Project the occluding lower bank
  // along the sun through two depths in the valley, not against screen UVs.
  if(t>31.5){
    let fall=smoothstep(31.5,32.68,t)*(1.-smoothstep(33.38,37.,t));
    let eye=u.eye.xyz;
    let light=skSun.xz/skSun.y;
    let start=eye.xz+light*(699.-eye.y);
    let slope=ray.xz-ray.y*light;
    let p=skNoise((start+slope*270.)*vec2f(.000058,.000116));
    let q=skNoise((start+slope*490.)*vec2f(.000058,.000116));
    let shafts=smoothstep(.30,.69,.6*p.g+.4*q.g);
    col+=vec3f(1.,.72,.39)*fall*depth*(.036+.168*phase)*(.32+.76*shafts);
  }
  return col;
}

// Fold three mountain ridges over one another. Each profile is a closed curve in
// azimuth. From high over the sound we can see over the nearest ridge.
fn skRidges(ray: vec3f, x: f32, backdrop: vec3f, night: f32) -> vec3f {
  let coast = skNoise(vec2f(x, .381));
  let scree = skNoise(vec2f(x * 3., .795));
  let high = (.14 * coast.x + .077 * coast.z + .022 * scree.y) - .039;
  let medium = (.091 * coast.y + .046 * scree.x) - .026;
  let near = (.071 * coast.z + .038 * scree.z) - .033;
  let eye = clamp(u.eye.y, 0., 2600.);
  let altitude = ray.y + eye * .000034;
  let slope = smoothstep(.19,.74,coast.y + altitude * 2.1);
  let tint = mix(vec3f(.89,.57,.47),vec3f(.78,.49,.49),slope);
  let farTint = mix(tint,vec3f(.12,.18,.32),night);
  var color = mix(backdrop, farTint, .66 * smoothstep(-.001,.001,high - altitude));
  let midTint = mix(vec3f(.60,.39,.44),vec3f(.07,.12,.23),night);
  color = mix(color,midTint,.65 * smoothstep(-.001,.001,medium - altitude - eye * .000021));
  let nearTint = mix(vec3f(.42,.32,.4),vec3f(.045,.086,.165),night);
  return mix(color,nearTint,.76 * smoothstep(-.001,.001,near - altitude - eye * .000044));
}

fn skDusk(ray: vec3f, t: f32) -> vec3f {
  let x = skLongitude(ray);
  let y = asin(clamp(ray.y,-1.,1.));
  let night = u.front.w;
  // The airborne camera is above the coast. Drop the apparent horizon below
  // horizontal in this shot, leaving the illumination of the street view unchanged.
  let dip = select(.083, 0., t >= 52.5) * (1. - smoothstep(.65, 1.54, y));
  let backdropSky = skBand(vec2f(x, 1. - (y + dip) * .63661977), 0.);
  let original = backdropSky.rgb;
  let hot = smoothstep(.83, .99, min(original.r, original.g));
  let blue = smoothstep(.13, .67, y);
  let zenith = mix(original, original * vec3f(.62,1.04,1.06), blue);
  let sunset = mix(zenith,vec3f(1.,.96,.76),hot);
  // The upper band stores straight alpha, from 128 for dense cloud to 255 for clear sky.
  let open = clamp((backdropSky.a * 255. - 128.) / 127.,0.,1.);
  // Fade the baked sun and its halo behind the same clouds at night. Otherwise
  // blue toning turns the disc into a second moon.
  let glow = vec3f(.185,.177,.267) * (.47 + .53*open) * (1. - .78*blue);
  let dusk = original * original * vec3f(.17,.4,.71) + original * vec3f(.056,.08,.10);
  let dark = mix(glow,dusk,smoothstep(.07,.86,length(ray-moonSun)));
  let stars = skBand(vec2f(x, 1. - y * .63661977), .25);
  let fold = y - .59 - .082 * sin(18. * x + t * .026) - .032 * cos(x * 123. - t * .036);
  let curtain = smoothstep(-.018,.022,fold) * exp(-max(0.,fold) * 9.);
  let aura = vec3f(.16,.42,.39) * curtain * skNoise(vec2f(x * 2., .68)).g;
  let nightSky = dark + blue * stars.rgb * .72;
  let air = mix(sunset,dark,night);
  let disc = lunarSky(ray,mix(sunset,nightSky,night),air,open * (.68 + .24 * night));
  var skyColor = disc + aura * night;
  if (t>=52.5) {
    let flow=t*(1.-u.fx.x)*(.0009+.0032*u.weather.z);
    let curl=ray.xz/(.48+abs(ray.y));
    let coarse=skNoise(curl*.136-flow*vec2f(.8,.6));
    let wisps=skNoise(curl*.275-vec2f(1.4,1.05)*flow+coarse.rg*.12);
    let cloud=smoothstep(.22,.91,.67*coarse.b+.33*wisps.r);
    let low=1.-smoothstep(.03,.32,ray.y);
    let ceiling=.20*u.weather.y+.68*u.weather.x;
    let bank=mix(vec3f(.48,.56,.65),vec3f(.08,.12,.21),night);
    skyColor=mix(skyColor,bank*(.74+.54*cloud),saturate(ceiling*(.6+.5*cloud)+low*u.weather.y*.41));
    let fracture=pow(max(0.,dot(ray,normalize(vec3f(-.18,.16,-1.)))),12.);
    skyColor+=u.weather.w*fracture*(.41+cloud)*vec3f(.28,.041,.081);
  }
  if (ray.y >= .215) { return skyColor; }
  let ridge = skRidges(ray,x,skyColor,night);
  let waterDepth = (-19.5 - u.eye.y) / min(-.0001,ray.y);
  if (waterDepth > 25000.) { return ridge; }
  let hit = u.eye.xz + ray.xz * waterDepth;
  let wave = skNoise(hit * vec2f(.0001,.00036) + t * .00016).g;
  let gleam = exp(-abs(ray.x + .48 + .055 * (wave - .5)) * 16.);
  let deep = mix(vec3f(.26,.28,.34),vec3f(.046,.09,.15),night);
  let water = deep + (1. - night) * (vec3f(.099,.076,.084) + vec3f(.49,.33,.21) * gleam) * wave;
  return mix(water,ridge,smoothstep(3400.,22500.,waterDepth));
}

fn sky(ray: vec3f, uv: vec2f) -> vec3f {
  let t = u.eye.w;
  // No Court weather in space. The final ward lane carries a negative
  // destination code, the other three the palette of its charted terrain.
  if (u.wards.w < -1.) { return skHighOrbit(ray,uv,8.-u.wards.w*37.+select(t,0.,u.fx.x>.5)); }
  if (t < 12.) { return skHighOrbit(ray,uv,t); }
  if (t < 21.) { return skLowOrbit(ray,t); }
  if (t < 26.) { return skEntry(ray,t); }
  if (t < 28.5) { return mix(skEntry(ray,t), skDusk(ray,t), smoothstep(26.,28.5,t)); }
  return skDusk(ray,t);
}
`;
