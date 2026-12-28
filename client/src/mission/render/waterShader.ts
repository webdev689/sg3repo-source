// Pixel shading shared by elevated channels, shorelines and lava. Only lava needs the fault noise.
export const WATER_PIXEL = /* wgsl */ `
       let ribbon=world.xz*vec2f(.19,.78)+vec2f(skyTime*.32,skyTime*.11);
       // Attenuate each octave at its own projected footprint, including on
       // the narrow lava ribbons. Distant highlights must not flash pixel by pixel.
       let f=max(fw.x*.19,fw.z*.78);
       let ripple=mix(cloud(ribbon),.5,smoothstep(.33,.98,f))*.5+
          mix(cloud(ribbon*2.5),.5,smoothstep(.33,.98,2.5*f))*.3+
          mix(cloud(ribbon*6.),.5,smoothstep(.33,.98,6.*f))*.2;
       let grazing=1.-abs(normalize(eye-world).y);
       let water=frame.water;
       let warm=water.r>.75;
       let reflected=mix(water,haze,.42*grazing*grazing);
       let crest=smoothstep(.66,.74,ripple)*(1.-smoothstep(.32,1.9,span));
       let bands=cloud(world.xz*.038-frame.wave.xy*skyTime*.096);
       let shore=saturate(pigment.r); let ragged=cloud(world.xz*.61+vec2f(0.,skyTime*.04))-.5;
       if(stream){
         // Broad reflections fade into exposed sediment at the lip. Anchor bank erosion to the
         // ground so a gust moves the highlights without shifting the shoreline.
         let bank=(-uv.y-.5)/.35 + .27*(grit-.5) + .13*(stain-.5);
         let shallows=smoothstep(.47,1.04,bank);
         let pool=reflected*(.71+.39*ripple+.09*bands)+crest*.088;
         let silt=col*(.81+.19*grit);
         col=mix(pool,silt,shallows);
         col+=vec3f(.073,.092,.08)*shallows*(1.-shallows);
       }else if(warm){
         // Lava skins over where it meets cold rock. The skin splits, and the splits still burn.
         let fault=cloud(world.xz*.043-vec2f(skyTime*.018,skyTime*.046));
         let curl=cloud(world.xz*.127+vec2f(fault*2.,-skyTime*.13));
         let seam=abs(curl-.48);
         let crust=smoothstep(.35,.69,fault*.48+ripple*.39+curl*.21);
         let vein=(1.-smoothstep(.015,.093+min(.04,.018*span),seam))*(1.-smoothstep(2.5,8.,span));
         let lava=mix(vec3f(.31,.068,.034),water*1.09,crust)+vec3f(.31,.52,.12)*(smoothstep(.39,.67,ripple+.24*(fault-.43))+.83*vein);
         let skin=smoothstep(.5,.86,shore+.42*ragged);
         let split=(1.-smoothstep(.02,.07+.03*span,abs(cloud(world.xz*.83+vec2f(9.,3.))-.5)))*(1.-smoothstep(.7,2.4,span));
         col=mix(lava,vec3f(.105,.062,.055)*(.8+.5*ripple)+vec3f(1.05,.31,.05)*split*(1.-.6*shore),skin);
       }else{
         // The bed shows through the shallows. Surf runs up them, thins, and draws back.
         let shoal=shore*shore;
         let open=reflected*(.69+.37*ripple+.13*bands)+crest*.116;
         let run=fract(shore*2.6-skyTime*.11+.55*ragged+.7*cloud(world.xz*.045));
         let surf=smoothstep(.62,.93,run)*(1.-smoothstep(.93,1.,run))*smoothstep(.35,.8,shore);
         let foam=max(surf*.75,smoothstep(.88,.97,shore+.09*ragged+.03*sin(skyTime*.8+world.x*.11)));
         let lace=mix(smoothstep(.3,.62,cloud(world.xz*2.7+vec2f(skyTime*.13,0.))),.6,smoothstep(.1,.5,span));
         col=mix(open,open*1.2+vec3f(.1,.125,.09),.85*shoal);
         col=mix(col,mix(haze,vec3f(.93),.55)*.94,foam*lace*.8);
       }
`;
