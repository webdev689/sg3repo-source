// Barrage's magazines, in the well's own axes, in the middle of its belly: a drum; the long one a deep box, wider under
// its neck; the light one a slim box. LONG and OPEN are the kit's: the long one is over .15, the light one is open.
// Each has Dorset's violet where its rounds show, and at its foot.
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float ax = abs(p.x), z = p.z - .1060;
#if OPEN == 1
  // Slim: straight and narrow, one long groove down each side, a steel foot.
  float t = -.0560 - p.y;
  d = part(max(box(vec3(p.x, t - .0650, z), vec3(.0112, .0650, .0290), .0030),
               -box(vec3(ax - .0112, t - .0700, z), vec3(.0030, .0430, .0110), .0008)),
           RUBBER);
  d = near(d, part(box(vec3(p.x, t - .0700, z), vec3(.0092, .0420, .0100), .0008), COPPER));
  d = near(d, part(box(vec3(p.x, t - .1320, z), vec3(.0132, .0050, .0320), .0016), STEEL));
#else
  if (LONG > .15) {
    // The long box: a neck, shoulders, a deep body with four broad ribs across its back and front, and its rounds in a
    // window down each side.
    float t = -.0560 - p.y, w = mix(.0115, .0215, smoothstep(.0240, .0400, t)),
          b = max(box(vec3(p.x, t - .0860, z), vec3(w, .0860, .0350), .0030),
                  -box(vec3(ax - w, t - .1020, z), vec3(.0040, .0520, .0120), .0010));
    d = part(b, PLATE);
    d = near(d, part(max(box(vec3(p.x, t - .1040, z), vec3(.0228, .0600, .0372), .0022),
                         max(abs(cell(t - .0560, .0300)) - .0075, .0190 - abs(z))),
                     PLATE));
    d = near(d, part(box(vec3(p.x, t - .1020, z), vec3(.0188, .0510, .0112), .0008), COPPER));
    d = near(d, part(box(vec3(p.x, t - .1750, z), vec3(.0240, .0055, .0390), .0018), STEEL));
  } else {
    // The drum: a neck, and a round body across the bore, its rim proud of a sunk face; three broad spokes, a steel
    // hub, and a window along the rim's left where its rounds show.
    d = part(box(vec3(p.x, p.y + .0750, z), vec3(.0120, .0200, .0320), .0026), PLATE);
    vec3 q = vec3(p.x, p.y + .1360, z);
    float r = length(q.xy), a = atan(q.x, q.y);
    float body = max(rodz(q, .0540, -.0360, .0360), -max(r - .0430, q.z + .0290));
    body = max(body, -max(.0525 - r, abs(abs(q.z) - .0230) - .0020));
    d = near(d, part(body, PLATE));
    float sp = max(max(abs(cell(a + 1.0472, 2.0944)) * r - .0070, r - .0440), abs(q.z) - .0335);
    d = near(d, part(sp, PLATE));
    d = near(d, part(rodz(q, .0140, -.0375, .0375), STEEL));
    // Its rim: a groove inside each edge, and a window down each side.
    d = near(d, part(max(rodz(q, .0546, -.0110, .0110), abs(q.y) - .0230), COPPER));
    d = near(d, part(max(max(abs(r - .0310) - .0070, abs(a + 1.0472) - .5200), abs(q.z) - .0315), COPPER));
#ifdef INSPECT
    // Edge-on, the caps hide the spokes. Show their rolled steel edges,
    // the rebates inside them and the two lips of the cartridge window.
    vec3 cap = vec3(q.xy, abs(z));
    float band = length(vec2(r - .0530, cap.z - .0320)) - .0056;
    d = near(d, vec2(band, float(STEEL) + (q.y < -.0230 ? LIGHT : 0.)));
    d = near(d, part(rodz(cap, .0545, .0170, .0265), RUBBER));
    vec3 lip = vec3(ax, abs(q.y), z);
    d = near(d, part(slab(lip, .0440, .0540, .0200, .0280, -.0170, .0170, .0020), STEEL));
    d = near(d, part(slab(lip, .0520, .0550, .0000, .0040, -.0140, .0140, .0010), RUBBER));
    // The lower bridge catches light between the rims.
    d = near(d, vec2(slab(vec3(ax, q.y, z), .0150, .0400, -.0490, -.0370, -.0290, .0290, .0030),
                     float(STEEL) + LIGHT * .45));
#endif
  }
#endif
  return near(d, lips(p));
}
