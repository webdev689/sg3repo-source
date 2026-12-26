// Claret's transverse cell. Both faces are built from the same radial section.
// The upper arc nests inside the receiver, so the socket holds the drum throughout venting.
vec2 core(vec3 p){
  vec2 u=abs(vec2(p.z-.108,p.y+.080));
  float r=length(u), x=abs(p.x);
  float bound=max(r-.054,x-.045);
  if(bound>.002)return part(bound,RUBBER);

  // Sixteen broad tread blocks. Fold a quadrant twice to share the tread and band cuts.
  vec2 oct=vec2(max(u.x,u.y),min(u.x,u.y));
  if(oct.y>.41421356*oct.x)oct=vec2(oct.x+oct.y,oct.x-oct.y)*.70710678;
  float seam=min(oct.y,.38268343*oct.x-.92387953*oct.y);
  vec2 d=part(max(r-.050,x-.033),RUBBER);
  float block=max(max(r-.054,x-.022),.0018-seam);
  d=near(d,part(max(block,(r+x-.074)*.7071),PLATE));
  float band=max(max(r-.053,abs(x-.030)-.005),.0011-seam);
  d=near(d,part(max(band,(r+x-.0855)*.7071),STEEL));

  // A turned faceplate and a raised outer shoulder. Four countersunk dark hex bolts.
  d=near(d,part(max(r-.049,x-.036),STEEL));
  d=near(d,part(max(abs(r-.041)-.0065,abs(x-.037)-.002),PLATE));
  d=near(d,part(max(abs(r-.033)-.0015,abs(x-.038)-.0025),STEEL));
  vec3 bolt=vec3(u-vec2(.029),x);
  d=near(d,part(rodz(bolt,.0047,.038,.040),RUBBER));
  d=near(d,part(hexz(bolt,.0032,.039,.041),PLATE));

  // Six red apertures around a steel lens seat. The centre glass rises above its seal.
  d=near(d,part(max(r-.032,x-.0375),RUBBER));
  float spoke=min(u.x,abs(.5*u.x-.8660254*u.y));
  float aperture=max(abs(r-.026)-.0038,abs(x-.038)-.0015);
  d=near(d,part(max(aperture,.0022-spoke),COPPER));
  d=near(d,part(max(r-.020,x-.041),STEEL));
  d=near(d,part(max(r-.017,x-.042),RUBBER));
  d=near(d,part(max(r-.014,x-.043),BEAD));
  return near(d,part(max(r-.010,x-.044),HOT));
}
// As slim as the gun it sits in.
const float SLIM=.68;
vec2 solid(vec3 p){vec2 d=core(vec3(p.x/SLIM,p.yz));return vec2(d.x*SLIM,d.y);}
