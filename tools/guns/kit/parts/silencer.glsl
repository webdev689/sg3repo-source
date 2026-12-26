// Each muzzle part goes on the bore, closed over the plain muzzle. The ready view looks almost straight down the
// barrel, where a pixel of length is seven centimetres, so each is longer and thicker than life: its bands, fins and
// taper then show. From the side (SIDE), in the inventory, it is its own size. Silencer: a long can behind a violet
// band.
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
#ifdef SIDE
  return near(part(rodz(p, .0168, .7360, .8640), RUBBER), part(rodz(p, .0174, .7430, .7560), COPPER));
#endif
  d = near(d, part(rodz(p, .0190, .6740, .7000), STEEL));
  d = near(d, part(rodz(p, .0270, .6980, .7900), COPPER));
  d = near(d, part(rodz(p, .0262, .7000, 1.2600), RUBBER));
  return d;
}
