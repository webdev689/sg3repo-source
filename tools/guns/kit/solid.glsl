// What every gun and part is built from. Metres, in the gun's own axes: +z to the muzzle, +y up, +x right, z 0 at the
// rear sight, the bore on the axis. A solid answers how far off it is and its stuff.
const int STEEL = 0, PLATE = 1, COPPER = 2, AMBER = 3, RUBBER = 4, GLASS = 5, HOT = 6, DIAL = 7, BRASS = 8, CYAN = 9,
          GAUGE = 10;
vec2 near(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec2 part(float d, int k) { return vec2(d, float(k)); }
// Paint: the fraction of the material's number. Above it a dark line, below it a bright one.
const float DARK = .3, LIGHT = -.3;
float poly(vec2 p, vec2 v[8]) {
  float d = dot(p - v[0], p - v[0]), s = 1.;
  for (int i = 0, j = 7; i < 8; j = i, i++) {
    vec2 e = v[j] - v[i], w = p - v[i], b = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= v[i].y, p.y<v[j].y, e.x * w.y> e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
float prism(vec3 p, vec2 v[8], float a, float b) {
  vec2 d = vec2(poly(p.xy, v), abs(p.z - (a + b) * .5) - (b - a) * .5);
  return min(max(d.x, d.y), 0.) + length(max(d, 0.));
}
// A hexagon nut along z.
float hexz(vec3 p, float r, float a, float b) {
  vec2 q = abs(p.xy);
  float h = max(q.x * .866 + q.y * .5, q.y) - r;
  return max(h, abs(p.z - (a + b) * .5) - (b - a) * .5);
}
float box(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r;
}
float rodz(vec3 p, float r, float a, float b) {
  vec2 d = vec2(length(p.xy) - r, abs(p.z - (a + b) * .5) - (b - a) * .5);
  return min(max(d.x, d.y), 0.) + length(max(d, 0.));
}
float ringz(vec3 p, float r, float w, float a, float b) {
  vec2 d = vec2(abs(length(p.xy) - r) - w, abs(p.z - (a + b) * .5) - (b - a) * .5);
  return min(max(d.x, d.y), 0.) + length(max(d, 0.));
}
float conez(vec3 p, float r0, float r1, float a, float b) {
  float t = clamp((p.z - a) / (b - a), 0., 1.);
  vec2 d = vec2((length(p.xy) - mix(r0, r1, t)) * .92, abs(p.z - (a + b) * .5) - (b - a) * .5);
  return min(max(d.x, d.y), 0.) + length(max(d, 0.));
}
float limb(vec3 p, vec3 a, vec3 b, float r) {
  vec3 u = p - a, v = b - a;
  return length(u - v * clamp(dot(u, v) / dot(v, v), 0., 1.)) - r;
}
mat2 turn(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

const int ACCENT = AMBER, BEAD = CYAN;
float slab(vec3 p, float x0, float x1, float y0, float y1, float z0, float z1, float r) {
  return box(p - vec3(x0 + x1, y0 + y1, z0 + z1) * .5, vec3(x1 - x0, y1 - y0, z1 - z0) * .5, r);
}
float rodx(vec3 p, float r, float a, float b) { return rodz(p.zyx, r, a, b); }
float rody(vec3 p, float r, float a, float b) { return rodz(p.xzy, r, a, b); }
float bar(vec3 p, vec2 a, vec2 b, float t, float w) {
  vec2 u = p.zy - a, v = b - a;
  float l = length(v);
  v /= l;
  vec2 q = vec2(dot(u, v) - l * .5, dot(u, vec2(-v.y, v.x)));
  return box(vec3(p.x, q.y, q.x), vec3(w, t, l * .5), .0008);
}
float cell(float x, float w) { return x - (floor(x / w) + .5) * w; }
// A handgun's attachment rail: square slots between two unbroken ribs, its top where every sight's clamp takes a rail.
float slotted(vec3 p, float y0, float z0, float z1) {
  float d = slab(p, -.0112, .0112, y0, .0292, z0, z1, .0008);
  return max(d, -max(max(.0250 - p.y, abs(p.x) - .0078), abs(cell(p.z - z0, .0189)) - .0040));
}
float cyl(vec2 u, float r, float h, float w) {
  vec2 d = vec2(length(u) - r, abs(h) - w);
  return min(max(d.x, d.y), 0.) + length(max(d, 0.));
}
// A magazine's top round, in the well's own axes, and the lips that hold it.
vec2 lips(vec3 p) {
  return near(
      part(box(vec3(p.x, p.y + .0530, p.z - .1060), vec3(.0100, .0050, .0300), .0010), STEEL),
      part(limb(vec3(abs(p.x) - .0028, p.yz), vec3(0., -.0480, .0780), vec3(0., -.0480, .1260), .0042), COPPER));
}
// The grip behind the trigger, which the right hand holds, on every gun: from the side, on its own raked axes (forward,
// up), a tang over the web of the hand, a palm swell, a toe that flares. Broad ribs cross a panel sunk in each side; a
// steel collar and a cap bolt it on.
const vec2 GRIP[8] = vec2[8](vec2(-.0330, .0420), vec2(-.0205, .0230), vec2(-.0225, -.0080), vec2(-.0190, -.0470),
                             vec2(.0225, -.0470), vec2(.0175, -.0230), vec2(.0205, .0040), vec2(.0190, .0420));
vec2 grip(vec3 p) {
  float ax = abs(p.x);
  vec2 g = p.zy - vec2(-.0250, -.0790);
  g = vec2(g.x * .917 - g.y * .400, g.y * .917 + g.x * .400);
  float side = poly(g, GRIP), rib = abs(cell(g.y + .0100, .0130));
  vec2 w = vec2(side, ax - .0146) + .0080;
  float d = min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .0080;
  d = max(d, -max(max(side + .0062, abs(g.y + .0100) - .0265), max(.0128 - ax, .0044 - rib)));
  vec2 o =
      vec2(d, float(RUBBER) + (side < -.0062 && abs(g.y + .0100) < .0265 && ax > .0100 && rib > .0044 ? DARK : 0.));
  o = near(o, part(max(max(side - .0010, abs(g.y - .0330) - .0050), ax - .0150), PLATE));
  return near(o, part(max(max(side - .0012, abs(g.y + .0480) - .0030), ax - .0150), STEEL));
}
// Crimson's own iron sight, about the line of sight and its rear face: a cradle of eight sides, open at the top, on a
// waisted stem. An ember line burns along the floor of it, and a lit pip on either side stands level with the front
// bead. `r` is half the opening, `floor` how far below the line the stem reaches, `open` half the gap at the top.
float eight(vec2 u) { u = abs(u); return max(max(u.x, u.y), (u.x + u.y) * .70710678); }
vec2 cradle(vec3 p, float r, float floor_, float open) {
  float o = eight(p.xy), x = abs(p.x), horn = clamp(p.y / r, 0., 1.);
  // The wall thins toward the two points, and the points are cut on the slant.
  float wall = .0036 - .0014 * horn, gap = open + .45 * max(0., p.y - r) - x;
  float ring = max(max(o - r - wall, r - o), p.y > 0. ? gap : -1.);
  float lean = p.z - .0050 * horn;
  vec2 d = part(max(ring, abs(lean - .0045) - .0045 + .0012 * horn), PLATE);
  // A bright inner lip, set back, which the light runs round.
  d = near(d, part(max(max(max(o - r - .0008, r - .0007 - o), p.y > 0. ? gap + .0004 : -1.), abs(lean - .0052) - .0030), STEEL));
  float ember = max(max(o - r - .0023, r + .0011 - o), p.y + r * .52);
  d = near(d, part(max(ember, abs(p.z) - .0004), COPPER));
  d = near(d, part(slab(vec3(x, p.yz), r + .0009, r + .0026, -.0010, .0010, -.0005, .0010, .0003), HOT));
  // The stem, and the foot it is pinned to.
  float drop = -p.y - r, waist = .0052 + .55 * max(0., drop - .0085);
  d = near(d, part(max(max(x - waist, abs(p.y + (floor_ + r) * .5) - (floor_ - r) * .5), abs(p.z - .0048) - .0040), STEEL));
  return near(d, part(slab(p, -.0125, .0125, -floor_ - .001, -floor_ + .0035, -.004, .018, .001), PLATE));
}
// Its front sight: a blade that tapers to a lit tip, between two short leaning wings.
vec2 spur(vec3 p, float floor_, float wide) {
  float x = abs(p.x), down = -p.y / floor_;
  vec2 d = part(max(max(x - .0024 - .0052 * down * down, abs(p.y + floor_ * .5) - floor_ * .5), abs(p.z) - .004), STEEL);
  d = near(d, part(slab(p, -.0019, .0019, -.0050, .0002, -.0052, -.0035, .0004), BEAD));
  float wing = x - wide - .22 * max(0., p.y + floor_ * .55);
  d = near(d, part(max(abs(wing) - .0030, max(abs(p.z) - .006, max(p.y + .0010, -floor_ - p.y))), PLATE));
  return near(d, part(slab(p, -wide - .003, wide + .003, -floor_ - .001, -floor_ * .72, -.012, .012, .0012), PLATE));
}
