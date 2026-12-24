// The light ChatGPT's wreck and Raum bring to the world's shader, in WGSL: `Wreck.lighting` (wreck/wreck.js),
// `Raum.lighting` and `Raum.sky` (field/field.in.js), adapted from their GLSL, each spliced where
// `src/render.js` splices it. They read the shader's own names: `world`, `toEye`, `col`, `mode`, `eye`, `uv`, `dist`,
// `fog`, `skyTime`, `ray`, `c`, `sun`, and its `hash`, `cloud` and `floor_mod` (GLSL's `mod`, which floors).

/** The wreck's world-locked light bake, on every inside surface but sprites. */
export const WRECK_LIGHTING = /* wgsl */ `
 // The original rooms retain their local light coordinates on the longer keel.
 // The conduits have their own work lamps on a twelve metre pitch.
 // A wall between two rooms stands on the line that parts their light, and takes the light of the one it is seen from.
 let drZ=world.z+toEye.z*.01;
 let drPass=(drZ> -48. && drZ<62.) || (drZ>77. && drZ<189.) ||
            (drZ>204. && drZ<284.) || (drZ>302. && drZ<426.);
 if (drPass && mode!=2) {
    let amber=drZ>204. && drZ<284.;
    let lower=drZ<62.;
    let iso=drZ>77. && drZ<189.;
    let poolTint=select(select(vec3f(.42,.76,.79),vec3f(.97,.53,.22),amber),
                        select(vec3f(.32,.64,.93),vec3f(.94,.28,.19),lower),iso||lower);
    let pool=abs(floor_mod(drZ,12.)-6.);
    let direct=1.-smoothstep(.06,4.2,pool);
    let spill=1.-smoothstep(.1,1.9,6.-pool);
    let flash=sin(skyTime*1.53+floor(drZ/12.)*2.);
    let rays=drZ+world.x*.38-world.y*.27;
    let band=1.-smoothstep(.023,.111,abs(fract(rays*2.)-.5));
    let rake=smoothstep(.2,1.,spill)*(1.-band);
    let shafts=vec3f(.18,.22,.24)*rake;
    let shadow=1.-.42*(1.-smoothstep(.01,.26,abs(floor_mod(drZ,4.)-2.)));
    let ambient=select(vec3f(.36,.49,.61),vec3f(.38,.34,.46),lower);
    let nearshade=mix(.05,.22,smoothstep(1.,4.,dist));
    let light=ambient+poolTint*direct*(.93+.045*flash)+shafts+vec3f(.17,.21,.24)*spill;
    let emission=smoothstep(.43,.79,max(max(col.r,col.g),col.b));
    col=col*mix(light*shadow,vec3f(1.08),emission)+poolTint*nearshade*.13*direct;
    // The grilles leave a shallow wedge of particulate backscatter.
    col+=vec3f(.011,.018,.02)*rake*smoothstep(1.,6.,dist);
 } else if(mode!=2 && drZ<436.2 && drZ> -86.1) {
    let shift=select(select(0.,110.,drZ>=62.),select(220.,select(300.,430.,drZ>=426.),drZ>=284.),drZ>=189.);
    let d=shift-drZ; let ax=abs(world.x);
    let nave=d>51.995&&d<80.005;
    let archive=d>33. && d<48.;
    let wing=archive || (d>16. && d<31.);
    let wall=select(select(select(4.0,2.5,d>=80.0),9.0,nave),30.,wing);
    let roof=select(select(select(4.83,4.0,d>=80.0),9.9,nave),8.,wing);
    let gap=wall-ax;
    let corner=max(0.,min(gap+max(0.,world.y),gap+max(0.,roof-world.y)));
    let reveal=.48+.52*smoothstep(.4,1.9,corner);
    let strip=min(abs(d-7.4),min(abs(d-21.),min(abs(d-41.),abs(d-51.54))));
    let pools=1.-smoothstep(.05,4.67,strip);
    let center=1.-smoothstep(.0,4.,ax);
    let darkedge=smoothstep(.35,1.9,world.y);
    let bulb=1./(1.+dot(vec2f(strip,world.y-3.18),vec2f(strip,world.y-3.18))*2.+abs(ax-3.28)*.87);
    let split=1.-smoothstep(0.,3.8,abs(floor_mod(d+4.34,9.87)-4.935));
    var wash=vec3f(.4,.45,.53)+vec3f(.47,.66,.69)*pools*(.76+.24*center)+vec3f(.6,.51,.38)*split*(.86-.57*darkedge);
    wash+=vec3f(.48,.36,.28)*(1.-smoothstep(0.,3.,abs(d+5.35)));
    var leftside=min(abs(d-4.82),min(abs(d-32.6),abs(d-46.7)));
    var rightside=min(abs(d-4.3),min(abs(d-23.7),abs(d-42.53)));
    if(wing) {
      // The passage's four-metre falloff used to swallow the entire wing.
      // Pick out the three overhead drums and cast light down the crown.
      let axial=abs(d-select(24.,40.,archive));
      let lateral=min(abs(ax-8.5),min(abs(ax-18.5),abs(ax-26.)));
      let skirt=1.-smoothstep(0.,5.,axial);
      let drumLight=skirt*(1.-smoothstep(.2,3.8,lateral));
      let crest=1.-smoothstep(.4,5.,abs(ax-14.9));
      let spill=select(vec3f(.84,.51,.26),vec3f(.22,.53,.72),archive);
      let cove=vec3f(.41,.48,.58)+spill*(.24*crest+.58*drumLight);
      wash=mix(wash,cove+vec3f(.12,.16,.19)*split,smoothstep(3.2,6.,ax));
      // Only the growth rooted in this room casts a stain on this wall.
      leftside=select(50.,abs(d-46.7),archive);
      rightside=abs(d-select(23.7,42.53,archive));
    }
    if(nave) {
      let navePool=1.-smoothstep(0.,5.,abs(length(vec2f(world.x,d-68.))-4.));
      let edgeLight=1.-smoothstep(0.,3.,abs(floor_mod(d-1.,6.)-3.));
      wash=vec3f(.4,.48,.59)+vec3f(.47,.39,.23)*navePool+vec3f(.14,.22,.22)*edgeLight;
      let altar=min(abs(d-62.),min(abs(d-71.5),abs(d-76.8)));
      let lamps=(1.-smoothstep(0.,3.47,altar))*smoothstep(4.21,7.39,ax);
      let dome=1.-smoothstep(0.,3.2,abs(length(vec2f(world.x,d-67.))-4.));
      wash+=vec3f(.97,.62,.34)*lamps+vec3f(.34,.51,.56)*smoothstep(3.8,7.6,world.y)*dome;
      wash+=vec3f(.44,.39,.27)*smoothstep(74.,80.,d);
      leftside=min(abs(d-56.6),abs(d-74.5));
      rightside=min(abs(d-59.),abs(d-69.8));
    }
    if(d>=80.005){wash=vec3f(.62,.72,.81)+vec3f(1.03,.71,.48)*smoothstep(80.,86.,d);}
    let infection=select(rightside,leftside,world.x<0.);
    let stain=vec3f(gap-.7,world.y-1.2,infection);
    let red=1./(1.+dot(stain,stain)*.42);
    let emission=smoothstep(.46,.77,max(max(col.r,col.g),col.b));
    var shade=wash*reveal+vec3f(.41,.71,.77)*bulb+vec3f(.83,.094,.06)*red;
    if(nave){
      // Gilded ring at the end of the nave and recessed blue gallery.
      let drum=abs(length(vec2f(world.x,world.y-3.29))-5.56);
      let rim=(1.-smoothstep(.01,1.52,drum))*smoothstep(76.,79.5,d);
      let naveDeck=1.-smoothstep(.01,.12,abs(world.y));
      let radial=length(vec2f(world.x,world.z+68.));
      let ringlight=1.-smoothstep(.04,.41,abs(floor_mod(radial-.16,1.79)-.9));
      shade+=vec3f(.41,.33,.21)*rim;
      shade*=1.-.33*smoothstep(6.,8.1,ax)*(1.-smoothstep(1.7,4.3,world.y));
      shade+=vec3f(.19,.33,.41)*ringlight*naveDeck*(1.-smoothstep(5.5,7.,radial));
    }else if(d<80.){
      // Spill from a malfunctioning amber bulkhead. Plate relief is in
      // world space so the shadow stays attached as the camera pans.
      let amber=1.-smoothstep(.0,5.3,abs(d-29.));
      let corridor=smoothstep(14.,20.,d)*(1.-smoothstep(40.,50.,d));
      let bar=1.-smoothstep(.08,.39,abs(floor_mod(d+world.x*.31,1.158)-.579));
      shade*=1.-.32*bar*smoothstep(42.,44.,d)*(1.-smoothstep(49.,51.,d));
      shade+=vec3f(.31,.13,.09)*amber;
      shade*=mix(vec3f(1.),vec3f(.99,.84,.79),corridor);
      let wallBase=1.-smoothstep(.21,1.26,world.y);
      shade*=1.-.26*smoothstep(2.27,3.46,ax)*wallBase;
      let frameShadow=1.-smoothstep(.38,1.,strip);
      shade*=1.-.34*frameShadow*wallBase;
      let glaze=max(0.,(col.r-col.b)*1.91);
      let pulse=sin(skyTime*1.74+d*2.36-world.y*2.05);
      col.r+=glaze*(.03+.029*pulse);
    }
    if(d>10. && d<16.) {
      // Rust-red reflection below the two alarm housings. Live impacts
      // on the shutter supply the stronger, transient point light.
      let bars=vec2f((ax-.83)*1.64,(d-15.39)*.36);
      let pool=max(0.,1.-dot(bars,bars));
      shade+=vec3f(.48,.071,.027)*pool*pool*(1.-smoothstep(.02,.58,world.y));
    }
    col*=mix(shade,vec3f(1.06),emission);
    col+=vec3f(.27,.034,.018)*red+vec3f(.18,.29,.3)*bulb;
    // A narrow shaft between the split shutters. Work in the projection
    // of the angled shaft axis. The closest point is clamped at the first
    // solid fragment, keeping the light behind a wall from leaking through.
    let drRay=world-eye;
    let drLow=min(eye.z,world.z)-4.1;
    let drHigh=max(eye.z,world.z)+4.1;
    for(var dr=0;dr<7;dr++){
      var vent=vec4f(1.,-72.14,5.42,9.32);
      if(dr==0){vent=vec4f(1.,-2.51,2.31,4.51);}else if(dr==1){vent=vec4f(-1.,-5.36,2.36,4.5);}
      else if(dr==2){vent=vec4f(1.,-27.09,2.35,4.51);}else if(dr==3){vent=vec4f(-1.,-37.85,2.34,4.51);}
      else if(dr==4){vent=vec4f(1.,-48.29,2.36,4.51);}else if(dr==5){vent=vec4f(-1.,-58.67,5.42,9.32);}
      vent.y+=shift;
      if(vent.y<drLow||vent.y>drHigh||abs(eye.z-vent.y)>23.){continue;}
      let scaleW=select(1.,1.64,dr>4);
      let top=vent.w-.21*scaleW;
      let origin=vec2f(vent.x*eye.x-vent.z+.731*(top-eye.y),eye.z-vent.y+.115*(top-eye.y))/scaleW;
      let delta=vec2f(vent.x*drRay.x-.731*drRay.y,drRay.z-.115*drRay.y)/scaleW;
      let lengthSq=max(.0001,dot(delta,delta));
      let closest=clamp(-dot(origin,delta)/lengthSq,0.,1.);
      let radial=origin+closest*delta;
      let fall=(top-(eye.y+closest*drRay.y))/top;
      if(fall< -.03||fall>1.1){continue;}
      let taper=.73+.69*clamp(fall,0.,1.);
      let r=length(radial)/taper;
      if(r>1.31){continue;}
      let shade=1.-smoothstep(.11,.94,r);
      let slit=.37+.63*smoothstep(.23,.91,abs(fract(3.43*(radial.x+.17*radial.y))-.5)*2.);
      let power=(.985+.015*sin(skyTime*9.+vent.y))*(1.-.65*fall)*smoothstep(-.03,.06,fall);
      let thickness=smoothstep(-.87,.9,-dot(origin,delta)/sqrt(lengthSq))*smoothstep(-.77,.78,dot(origin+delta,delta)/sqrt(lengthSq));
      let hue=select(select(vec3f(.64,.85,1.),vec3f(.47,.79,.91),dr>4),vec3f(.97,.75,.55),dr==2||dr==4);
      col+=hue*power*thickness*shade*(.053+slit*.11)*(1.-smoothstep(19.,23.,abs(eye.z-vent.y)));
      // Reflected deck and wall light from the same aperture.
      let foot=origin+delta;
      let mask=(1.-smoothstep(.3,1.71,length(foot)))*(1.-smoothstep(19.,23.,abs(eye.z-vent.y)));
      let slats=smoothstep(.33,.92,abs(fract(3.43*(foot.y+.25*foot.x))-.5)*2.);
      col+=hue*mask*(.029+slats*.14)*(.47+col*.88);
    }

 }
`;

/** Raum's light: blowing mist, pitted rock, oxide runnels and the long shadows of its growth. */
export const RAUM_LIGHTING = /* wgsl */ `
 let w=world;
 // The dense, blue spore layer lies below the sunlit crowns. It is
 // evaluated by distance so a lower rail gets a deeper horizon.
 let lowAir = 1.-smoothstep(14.,120.,eye.y);
 let district=smoothstep(60.,260.,dist)*(1.-smoothstep(16.,69.,w.y));
 // A long downward sightline crosses the spore inversion only near its feet.
 // Dissolve both ships and terrain to the horizon before the 750 m clip plane.
 let horizon=smoothstep(470.,670.,dist);
 fog=mix(fog*(.39+.61*lowAir),1.,horizon);
 let air=cloud(w.xz*.023-vec2f(.019*skyTime,.0));
 col=mix(col,vec3f(.32,.34,.4),district*.31);
 col*=1.-.21*district*(1.-smoothstep(4.,21.,w.y));
 fog=min(1.,fog+district*(.027+air*.091)*(.46+.54*lowAir));
 // Project a smaller shifting layer of shade across the launch approach.
 let turf=smoothstep(-.18,.04,-w.y+.1)*smoothstep(-86.,-72.,-w.z);
 col*=1.-.18*turf*smoothstep(.48,.89,air);
 // Ribbon of heat rising up the inner side of the ruptured hatch.
 let bore=(w-vec3f(11.,6.4,-46.3))*vec3f(.14,.19,.17);
 let interior=clamp(1.-dot(bore,bore),0.,1.);
 col+=vec3f(.21,.042,.023)*interior*(.85+.15*sin(skyTime*12.));


 let p=floor(w.xz*16.)*.0625;
 let dHull=max(abs(p.x-.044*(p.y+86.))-13.,max(-86.-p.y,p.y-23.));
 let eyeMist=smoothstep(22.,138.,dist)*(1.-smoothstep(0.,32.,w.y));
 fog=clamp(fog*(.72+.28*smoothstep(115.,224.,dist))+eyeMist*(.045+.09*lowAir),0.,1.);
 // Scorched peat where the mission has physically excavated the ground.
 if(w.y<-.002 && abs(w.x)<46. && w.z< -85. && w.z> -143.){
   let burn=smoothstep(.001,.15,-w.y);
   col=mix(col,col*vec3f(.36,.28,.26)+vec3f(.069,.032,.026)*air,burn);
 }
 let light=smoothstep(.31,1.06,max(col.r,max(col.g,col.b)));
 if(mode==6){
  // The atlas already carries the armour's wear and crevice shadows.
  // Keep air, horizon and contact shade, but don't project the ground's
  // stationary flecks, reed shadows and soil bands onto a moving vehicle.
  let contact=mix(vec3f(.74,.78,.82),vec3f(.94,.98,1.03),smoothstep(-.04,1.8,w.y));
  col*=mix(contact,vec3f(1.05,1.03,1.),light);
 }else if(mode!=2){
  // A grit cell under a pixel's span (span, from the world shader) fades to its mean, as the floor's grain does.
  let fine=smoothstep(.5,1.,span*6.);
  let grit=mix(hash(floor(w.xz*6.)+floor(w.y*6.)*vec2f(3.1,7.2)),.5,fine);
  let lith=cloud(p*.43+floor(w.y*8.)*.071);
  let mottled=cloud(p*.117+floor(w.y*4.)*.019);
  let red=step(col.g*1.54,col.r)*step(col.b*1.12,col.r);
  var weather=.83+.28*lith+.115*(grit-.5);
  // Vertical runnels of oxide in the shadow of the hull and the breach.
  if(dHull<11. && w.y>0.){
   let runoff=mix(hash(floor(w.xz*6.)),.5,fine)*cloud(w.xz*vec2f(.94,1.43));
   weather*=.95+.24*smoothstep(5.,18.,w.y);
   weather*=1.-.31*smoothstep(.23,.81,runoff+.2*(mottled-.5)-w.y*.014);
   let aperture=length((w.yz-vec2f(8.,-46.))*vec2f(.93,1.18));
   let soot=(1.-smoothstep(3.6,10.,aperture+lith*2.))*step(5.,w.x);
   weather*=1.-.53*soot;
   col+=vec3f(.14,.03,.006)*soot*(.39+.61*mottled);
   let bow=vec2f(abs(w.x)-6.,w.y-2.);
   col+=vec3f(.079,.027,.002)*(1.-smoothstep(.2,4.5,length(bow)))*step(w.z,-85.);
  }
  // Cool occlusion at the toe of the trench, raking light up the facets.
  let under=(1.-smoothstep(0.,6.,w.y))*(1.-smoothstep(-1.,13.,dHull+2.*mottled));
  let low=1.-smoothstep(.1,4.5,w.y);
  let soil=(1.-smoothstep(0.,1.15,abs(w.y)))*step(1.,dHull);
  let blade=step(.34,col.r-col.g)*step(.21,w.y);
  var shade=(1.-.58*under)*(1.-.21*low);
  let rock=step(.67,lith+grit*.08)*.13-.13*step(lith+.05*grit,.29);
  if(soil>.0){
   let bands=cloud(vec2f(p.x*.065-p.y*.13,p.y*.42+p.x*.19));
   let spine=abs(p.x+.044*(-86.-p.y))-16.;
   let trail=(1.-smoothstep(-.4,7.,abs(spine)+bands))*smoothstep(-96.,-84.,p.y);
   var brine=.69+.47*mottled+.18*bands+rock-.37*trail;
   // Long cast penumbrae from the western growth, the standing reeds
   // and the overturned crystal at the convoy's near shoulder.
   let dl=vec2f(-.53,-1.);
   var c=p-vec2f(-55.,-96.);
   var fern=length(c+dl*clamp(-dot(c,dl)*.79,0.,17.));
   c=p-vec2f(-15.,-146.);
   fern=min(fern,2.34*length(c+dl*clamp(-dot(c,dl)*.79,0.,4.)));
   c=p-vec2f(19.,-147.);
   fern=min(fern,1.8*length(c+dl*clamp(-dot(c,dl)*.79,0.,6.)));
   c=p-vec2f(57.,-116.);
   fern=min(fern,length(c+dl*clamp(-dot(c,dl)*.79,0.,14.)));
   brine*=.57+.43*smoothstep(1.6,4.7,fern+bands*.81);
   col*=mix(vec3f(1.),vec3f(brine*1.13,brine*1.14,.13+brine),soil);
   col+=vec3f(.07,.026,.009)*step(.77,mottled+bands*.2)*soil;
  }
  if(red>.5 && mode==0){
    let stria=mix(step(.83,hash(floor(vec2f(w.y*8.,5.))))*.09+step(.79,grit)*.057,.0273,fine);
    col+=vec3f(.79,.09,.019)*blade*(stria+.11*smoothstep(.43,.76,lith));
    shade*=.62+.68*smoothstep(.01,9.,w.y);
  }
  col*=mix(vec3f(.93,.98,1.045)*shade*weather,vec3f(1.05,1.03,1.),light);
  col+=vec3f(.012,.018,.031)*(1.-shade);
 }else{
  col*=mix(vec3f(.6,.71,.78),vec3f(1.,1.,1.05),smoothstep(.03,.71,1.-uv.y));
 }
`;

/** Raum's sky past the host's clouds and sun: a distant body's phase, ash banks and a beam. */
export const RAUM_SKY = /* wgsl */ `
 c=lunarSky(ray,c,c,.63*smoothstep(.01,.31,ray.y));
 // Rolling, oblique ash banks. A thin upper layer blows to the east while
 // the low deck carries a torn shadow across the belly of the cloud.
 let wr=ray.xz/max(.17,ray.y+.14);
 let wi=vec2f(skyTime*.008,-skyTime*.0012);
 let ci=vec2f(wr.x+wr.y*.47,wr.y*1.73-wr.x*.31);
 let deck=cloud(ci*1.4-wi);
 let tur=cloud(ci*4.-wi*2.2);
 let streak=cloud(ci*vec2f(5.,21.)-wi*5.);
 let billow=.56*deck+.26*tur+.18*streak;
 let veil=smoothstep(.31,.76,billow)*smoothstep(-.02,.33,ray.y);
 let silver=1.-smoothstep(.43,.56,billow);
 c=mix(c,mix(vec3f(.273,.28,.32),vec3f(.81,.68,.52),silver*.75+tur*.23),veil*.71*(1.-exp(-sun*6.7)));
 let evening=vec3f(.38,.267,.157);
 c+=evening*(.8-smoothstep(.24,.71,ray.y))*.16;
 let axis=vec2f(ray.x+.475,ray.y-.272);
 let beam=cloud(normalize(axis+.0001)*14.-wi*3.);
 c+=vec3f(.139,.099,.065)*smoothstep(.42,.82,beam)*exp(-sun*2.78)*(1.-smoothstep(.26,.61,ray.y));
 c+=vec3f(.12,.066,.04)*exp(-abs(ray.y-.075)*8.);
 // Match the last ridge to the haze below the cloud layer during the high survey.
 c=mix(c,haze,smoothstep(.04,.21,-ray.y)*smoothstep(29.,121.,eye.y));
`;
