// The two Marshal cassettes. LONG selects the nine-shot Quickdraw cylinder.
// The crown, the flute under it and the two cartridge ends share one spoke.
vec2 solid(vec3 p) {
  const bool wide = LONG > .15;
  const float r = wide ? .0245 : .0210;
  const float run = wide ? .0415 : .0365;
  const float pitch = 6.28318530718 / (wide ? 9. : 6.);
  const float orbit = wide ? .016 : .013;
  const float caseWidth = wide ? .0042 : .00515;
  vec3 q = p - vec3(0., -.012, .217);
  float a = floor(atan(q.x, q.y + .000001) / pitch + .5) * pitch;
  vec3 spoke = vec3(turn(-a) * q.xy, q.z);
  vec3 roundEnd = spoke - vec3(0., orbit, 0.);
  float ports = rodz(roundEnd, caseWidth + .001, -run - .004, run + .004);
  float flute = limb(spoke, vec3(0., r + .004, .009 - run), vec3(0., r + .004, run - .009), .0064);
  float drum = rodz(q, r, -run + .001, run - .001);
  vec2 d = part(max(drum, -min(ports, flute)), RUBBER);
  d = near(d, part(max(rodz(q, r + .0007, -run, -run + .0055), -ports), PLATE));
  d = near(d, part(max(rodz(q, r + .0007, run - .006, run), -ports), STEEL));
  // Violet cartridge heads with inset steel primers. The index band runs
  // behind the leading collar. The wide cylinder carries two bands.
  d = near(d, part(rodz(roundEnd, caseWidth, -run - .001, run), COPPER));
  d = near(d, part(rodz(roundEnd, caseWidth * .42, -run - .0016, -run), STEEL));
  d = near(d, part(ringz(q, r, .00065, run - .009, run - .006), COPPER));
  if (wide) d = near(d, part(ringz(q, r, .00065, run - .014, run - .011), COPPER));
  d = near(d, part(rodz(q, .006, -run - .0015, run + .0015), STEEL));
  return near(d, part(hexz(q, .003, -run - .002, -run), RUBBER));
}
