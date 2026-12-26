// Claret reflex. Two chamfered uprights grow out of a low, wide emitter housing.
// Local to the receiver, with a clear path between both moving vent banks.
float rubyFrame(vec2 p,float w,float h,float chamfer){
  float x=abs(p.x),y=p.y;
  float edge=max(x-w,abs(y)-h);
  edge=max(edge,(x-w+y-h+chamfer)*.7071068);
  return max(edge,(x-w-y-h+.003)*.7071068);
}
vec2 solid(vec3 p){
  vec3 q=p-vec3(0.,.064,.046);
  float x=abs(q.x),z=q.z;
  float outd=rubyFrame(q.xy,.022,.0198,.008);
  float aperture=rubyFrame(q.xy,.018,.0155,.006);
  float band=max(outd,-aperture);
  float dz=abs(z)-.009;
  float hood=max(max(band,dz),(band+dz+.00095)*.7071);
  vec2 d=part(hood,STEEL);
  // Recessed red gasket, silver rim, separate graphite guard across the crown.
  d=near(d,part(max(max(outd+.00075,-aperture-.0006),abs(z+.009)-.00075),PLATE));
  d=near(d,part(max(max(outd+.00125,-aperture-.00165),abs(z+.0098)-.00035),COPPER));
  d=near(d,part(slab(p,-.0115,.0115,.0825,.085,.035,.057,.001),PLATE));
  d=near(d,part(slab(p,-.006,.006,.0848,.0853,.043,.051,.0002),STEEL));
  // The lens itself is a plane through the hollow frame, including in the gallery.
  d=near(d,part(max(aperture-.00045,abs(z)-.00075),GLASS));
  // Sail-shaped braces and the slotted clamp share the top rail.
  vec3 b=vec3(x,p.y,p.z);
  float strut=slab(b,.016,.022,.037,.061,.020,.071,.001);
  strut=max(strut,(p.y-.041-1.25*(p.z-.021))*.62);
  strut=max(strut,(p.y-.041+1.25*(p.z-.071))*.62);
  d=near(d,part(strut,PLATE));
  d=near(d,part(slab(p,-.020,.020,.032,.046,.018,.077,.0007),PLATE));
  d=near(d,part(slab(p,-.017,.017,.029,.036,.016,.080,.0015),STEEL));
  d=near(d,part(slab(p,-.0175,.0175,.035,.0372,.015,.079,.0006),COPPER));
  d=near(d,part(slab(p,-.010,.010,.039,.044,.017,.019,.00055),RUBBER));
  d=near(d,part(slab(p,-.004,.004,.041,.0425,.0165,.019,.0003),HOT));
  d=near(d,part(slab(p,-.005,.005,.045,.047,.024,.037,.0005),RUBBER));
  vec3 stud=vec3(x-.014,p.y-.041,p.z);
  d=near(d,part(rodz(stud,.0029,.0165,.0195),RUBBER));
  d=near(d,part(max(hexz(stud,.002,.016,.018),.00045-abs(stud.x+stud.y)),STEEL));
  d=near(d,part(rodx(b-vec3(0.,.036,.028),.0055,.017,.023),RUBBER));
  d=near(d,part(rodx(b-vec3(0.,.036,.028),.0035,.022,.0236),STEEL));
  return d;
}
