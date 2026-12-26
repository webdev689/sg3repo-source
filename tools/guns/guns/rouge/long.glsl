// Rouge's grip shares its contact surface and forward rake with longGrip
// in the hand solver. The thumb latch sits above the knuckles.
vec2 solid(vec3 p){
  vec3 q=p-vec3(0.,-.030,.365);
  float t=-q.y;
  q.z-=t*.10;
  vec3 side=vec3(abs(p.x),p.yz);
  vec2 d=part(slab(p,-.015,.015,-.0345,-.025,.335,.397,.0016),PLATE);
  // Forked steel jaws close over the underside of the underbarrel rail.
  d=near(d,part(slab(side,.011,.017,-.036,-.020,.340,.390,.002),STEEL));
  d=near(d,part(slab(side,.015,.018,-.034,-.023,.344,.387,.001),PLATE));
  vec3 bolt=side-vec3(0.,-.029,.350);
  d=near(d,part(rodx(bolt,.0059,.017,.0186),RUBBER));
  d=near(d,part(hexz(bolt.zyx,.0042,.018,.019),STEEL));
  d=near(d,part(slab(side,.017,.0186,-.031,-.026,.363,.386,.001),COPPER));
  float r=length(q.xz/vec2(1.,1.15));
  float radius=.0148+.002*smoothstep(.095,.116,t);
  // Raised rubber ribs are flush with the outer grasp radius.
  float gripBody=max((r-radius)*.9,abs(t-.060)-.058);
  float seam=abs(cell(t-.014,.014));
  float ribbed=max(.0045-seam,max(.017-t,t-.106));
  float relief=clamp(-ribbed,0.,.00085);
  d=near(d,vec2(gripBody+relief,float(RUBBER)+(ribbed<0.?DARK:0.)));
  d=near(d,part(max((r-.0154)*.9,abs(t-.0085)-.0025),STEEL));
  // A steel heel and recessed service cap finish the longer grip.
  d=near(d,part(max((r-.0170)*.9,abs(t-.1145)-.002),RUBBER));
  d=near(d,part(max((r-.0187)*.9,abs(t-.120)-.0045),STEEL));
  return near(d,part(max((r-.012)*.9,abs(t-.124)-.002),RUBBER));
}
