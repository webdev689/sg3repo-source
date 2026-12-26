// At inventory scale the raked grip's fine grooves alias into a checkerboard.
// Keep the palm, tang and cap of the kit grip. Cover the panel with three
// broader moulded ribs, each with a rolled lip facing the light.
vec2 profileGrip(vec3 p) {
  vec2 d = grip(p);
  vec2 g = p.zy - vec2(-.0250, -.0790);
  g = vec2(g.x * .917 - g.y * .400, g.y * .917 + g.x * .400);
  float side = poly(g, GRIP);
  float back = max(side + .0010, abs(g.y + .0100) - .0330);
  d = near(d, part(max(back, abs(p.x) - .0160), RUBBER));
  float row = cell(p.y + .1200, .0220);
  float rib = max(side + .0030, abs(g.y + .0100) - .0320);
  float lip = box(vec3(abs(p.x) - .0175, row, 0.), vec3(.0045, .0070, .0120), .0035);
  return near(d, vec2(max(rib, lip), float(RUBBER) + (row > .0010 ? LIGHT : 0.)));
}
