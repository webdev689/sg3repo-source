// Each muzzle part goes on the bore, closed over the plain muzzle. The ready view looks almost straight down the
// barrel, where a pixel of length is seven centimetres, so each is longer and thicker than life: its bands, fins and
// taper then show. From the side (SIDE), in the inventory, it is its own size. Muzzle brake: three squared plates on a
// round core, open between them from side to side.
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
#ifdef SIDE
  d = near(part(rodz(p, .0100, .7300, .8200), STEEL), part(rodz(p, .0135, .7300, .7400), COPPER));
  for (int i = 0; i < 3; i++) {
    float a = .7460 + float(i) * .0250;
    d = near(d, part(slab(p, -.0170, .0170, -.0160, .0160, a, a + .0140, .0010), PLATE));
  }
  return d;
#endif
  d = near(d, part(rodz(p, .0150, .7000, 1.0600), STEEL));
  d = near(d, part(rodz(p, .0195, .6760, .7000), COPPER));
  for (int i = 0; i < 3; i++) {
    float a = .6980 + float(i) * .1450;
    d = near(d, part(slab(p, -.0285, .0285, -.0235, .0235, a, a + .0720, .0030), PLATE));
  }
  return d;
}
