// Open buckle. The hooks turn in over the sight picture and finish in
// shallow bevels. The front fence is a second, lower pair on the emitter.
vec2 collectiveIron(vec3 p, float station) {
  vec3 s = vec3(abs(p.x), p.y, p.z);
  float x=s.x, y=s.y, z=s.z;
  float shoe = slab(p,-.0180,.0180,.036,.049,-.017,.040,.002);
  shoe = max(shoe,(x+y-.061)*.7071);
  shoe = max(shoe,-slab(p,-.011,.011,.039,.044,-.021,-.012,.001));
  vec2 d = part(shoe, PLATE);
  d = near(d,part(slab(p,-.009,.009,.040,.043,-.013,-.011,.0006),RUBBER));
  d = near(d,part(slab(p,-.005,.005,.0405,.0425,-.014,-.012,.0004),COPPER));
  d = near(d,part(rodx(s-vec3(0.,.0415,.004),.005,.014,.021),STEEL));
  d = near(d,part(hexz((s-vec3(0.,.0415,.004)).zyx,.0025,.020,.022),RUBBER));
  float base = slab(p,-.0135,.0135,.047,.052,-.009,.012,.001);
  base = max(base,(x+y-.0615)*.7071);
  d = near(d,part(base,STEEL));
  float hook = slab(s,.0113,.0158,.047,.081,-.005,.007,.0008);
  hook = max(hook, (x+y-.090)*.7071);
  // The horizontal cut, unlike a ring, leaves a wide vertical gate.
  float lip = slab(s,.0054,.0155,.073,.081,-.005,.008,.0007);
  lip = max(lip,max((x+y-.090)*.7071, (.0864-y-x)*.7071));
  lip = max(lip, (.082-y-.86*x)*.754);
  float root = slab(s,.006,.015,.048,.058,-.005,.008,.0006);
  root = max(root, (y-x-.041)*.7071);
  d = near(d,part(min(min(hook,lip),root),STEEL));
  d = near(d,part(slab(s,.012,.0152,.057,.071,-.0062,-.004,.0005),RUBBER));
  // Horizontal jade marks show level without meeting the front bead.
  d = near(d,part(slab(s,.0116,.0148,.063,.0653,-.0069,-.005,.0004),COPPER));
  vec3 q=s-vec3(0.,0.,station);
  d = near(d,part(slab(q,-.017,.017,.012,.034,-.019,.021,.002),PLATE));
  float mast = slab(q,-.012,.012,.029,.050,-.009,.013,.0016);
  mast = max(mast, (q.x+q.y-.057)*.7071);
  d = near(d,part(mast,STEEL));
  d = near(d,part(slab(q,-.018,.018,.046,.050,-.006,.006,.001),PLATE));
  float ear = slab(q,.013,.0185,.047,.071,-.004,.008,.001);
  ear = max(ear, (q.x+q.y-.085)*.7071);
  d = near(d,part(ear,STEEL));
  float post = slab(q,-.007,.007,.047,.063,-.006,.006,.0005);
  post=max(post,(q.x+.28*(y-.064)-.0045)*.96);
  d = near(d,part(post,RUBBER));
  return near(d,part(slab(q,-.0036,.0036,.059,.064,-.007,.003,.0007),BEAD));
}
