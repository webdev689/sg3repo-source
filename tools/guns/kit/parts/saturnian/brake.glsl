// Three bevelled vanes on the beam sleeve. Keep the muzzle axis, the
// sightline and both terminal positions used by the kit.
vec2 solid(vec3 p) {
#ifdef SIDE
  const float base = .730, shoulder = .740, tip = .820;
  const float core = .010, band = .0135, w = .017, h = .016;
  const float start = .746, spacing = .025, span = .014;
#else
  const float base = .676, shoulder = .700, tip = 1.060;
  const float core = .015, band = .0195, w = .0285, h = .0235;
  const float start = .698, spacing = .145, span = .072;
#endif
  float latch = mix(base, shoulder, .42);
  vec2 d = part(rodz(p, core, base, tip), STEEL);
  d = near(d, part(rodz(p, band, base, latch), PLATE));
  d = near(d, part(rodz(p, band, latch, shoulder), COPPER));
  vec3 q = vec3(abs(p.x), p.y, p.z);
  float chamfer = (q.x + abs(q.y) - w - .62 * h) * .7071;
  for (int i = 0; i < 3; i++) {
    float a = start + float(i) * spacing;
    float vane = slab(p, -w, w, -h, h, a, a + span, .001);
    d = near(d, part(max(vane, chamfer), PLATE));
    vec3 pin = q - vec3(0., .002, a + .5 * span);
    d = near(d, part(rodx(pin, h * .29, w - .002, w + .0007), STEEL));
    d = near(d, part(rodx(pin, h * .14, w, w + .0011), RUBBER));
  }
  return d;
}
