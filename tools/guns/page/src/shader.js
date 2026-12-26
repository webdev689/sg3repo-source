// The hand's surface and its two finishes, skin and steel. One pass marches SS samples a pixel; the next brings them
// down to the art's pixels, darkens the outline and the overlaps, and answers with a place on the sixteen-tone ramp.
const VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;
const HEAD = (o) => `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
#define SS ${o.ss}
#define BYTES ${!!o.bytes}
const ivec2 TILE = ivec2(${o.w}, ${o.h});
const int COLS = ${o.cols};
#define FRAME ${FRAME}
#define PARTS ${PARTS}
#define PIECES ${PIECES}
#define VEINS ${VEINS}
uniform vec2 origin;
uniform float K[32];
uniform float M[23];
`;
const MARCH = (o) =>
  HEAD(o) +
  `
uniform sampler2D rows;
uniform int count;
layout(location = 0) out vec4 A;
int row;
#define S(i) texelFetch(rows, ivec2(i, row), 0)
uvec4 near;
bool on(int i) { return (near[i >> 5] >> uint(i & 31) & 1u) != 0u; }
float melt(float a, float b, float w) {
  float h = clamp(.5 + .5 * (b - a) / w, 0., 1.);
  return b + (a - b) * h - w * h * (1. - h);
}
float cone(vec3 p, int i) {
  vec4 a = S(2 * i), b = S(2 * i + 1);
  vec3 u = p - a.xyz, v = b.xyz - a.xyz;
  float t = clamp(dot(u, v) / (dot(v, v) + 1e-9), 0., 1.);
  return length(u - t * v) - mix(a.w, b.w, t);
}
int piece;
float flesh(vec3 p, bool name, bool all_) {
  float arm = 1e3, palm = 1e3, best = 1e3, d;
  for (int i = 0; i < 7; i++) {
    if (!all_ && !on(i)) continue;
    d = cone(p, i);
    if (name && d < best) {
      best = d;
      piece = i;
    }
    arm = melt(arm, d, 3.);
  }
  for (int i = 29; i < (all_ ? VEINS : PIECES); i++) {
    if (!all_ && !on(i)) continue;
    d = cone(p, i);
    if (name && d < best) {
      best = d;
      piece = i;
    }
    arm = melt(arm, d, i < VEINS ? 4. : .9);
  }
  for (int i = 7; i < 14; i++) {
    if (!all_ && !on(i)) continue;
    d = cone(p, i);
    if (name && d < best) {
      best = d;
      piece = i;
    }
    palm = melt(palm, d, 3.8);
  }
  float base = melt(arm, palm, 3.5), all = base;
  for (int f = 0; f < 5; f++) {
    float g = 1e3;
    for (int k = 0; k < 3; k++) {
      int i = 14 + 3 * f + k;
      if (!all_ && !on(i)) continue;
      d = cone(p, i);
      if (name && d < best) {
        best = d;
        piece = i;
      }
      g = melt(g, d, .7);
    }
    all = min(all, melt(g, base, f == 4 ? K[24] : 2.4));
  }
  return all;
}
int parts;
float rod(vec3 p, int i) {
  vec4 a = S(PARTS + 2 * i), b = S(PARTS + 1 + 2 * i);
  vec3 u = p - a.xyz, v = b.xyz - a.xyz;
  float t = clamp(dot(u, v) / (dot(v, v) + 1e-9), 0., 1.);
  return length(u - t * v) - mix(mod(a.w, 32.), b.w, t);
}
float frame(vec3 p, bool name, bool all_) {
  float best = 1e3;
  for (int i = 0; i < parts; i++) {
    if (!all_ && !on(i)) continue;
    float d = rod(p, i);
    if (d < best) {
      best = d;
      if (name) piece = i;
    }
  }
  return best;
}
bool metal;
float map(vec3 p, bool name, bool all_) { return metal ? frame(p, name, all_) : flesh(p, name, all_); }
float muscle(vec3 p, int a, int b) {
  float d = 1e3;
  for (int i = a; i <= b; i++) d = min(d, cone(p, i));
  return d;
}
float ridge(float x, float w) {
  x /= w;
  return exp(-x * x);
}
float st(float a, float b, float x) { return smoothstep(0., 1., (x - a) / (b - a)); }
vec3 LIGHT, GLINT;
float skin(vec3 p, vec3 n, float open, float closed, int part, int f, vec3 W, vec3 al, vec3 si, vec3 ba, float upArm,
           float across) {
  float lit = clamp(dot(n, LIGHT), 0., 1.), sky = .5 + .5 * dot(n, normalize(vec3(-.25, -.9, .35))), back = dot(n, ba),
        gl = clamp(dot(n, GLINT), 0., 1.);
  float v = K[0] + K[1] * sky * (.45 + .55 * open) + K[2] * pow(lit, 1.15) * (1. - K[3] + K[3] * open);
  if (part == 0) v -= K[4] * lit * lit;
  v += K[5] * clamp(dot(n, normalize(vec3(.62, .68, .3))), 0., 1.);
  v += K[6] * pow(gl, 9.) * open;
  v *= 1. - K[7] * pow(closed, 1.1);
  float D = K[8];
  vec3 q = p - W;
  float a = dot(q, al), b = dot(q, si);
  if (part == 2) { // a finger: its knuckles, the folds over them, the creases inside, and the nail
    int j = 2 * (14 + 3 * f);
    vec3 j0 = S(j).xyz, j1 = S(j + 2).xyz, j2 = S(j + 4).xyz, j3 = S(j + 5).xyz;
    vec4 tipr = S(j + 5);
    vec3 end = normalize(j3 - j2), top = f == 4 ? normalize(ba * .75 + si * .65) : ba;
    top = normalize(top - end * dot(top, end));
    float e = dot(p - j3, end), up = dot(n, top), tu = dot(n, cross(end, top)), outer = st(0., .5, up);
    float b1 = dot(p - j1, normalize(j2 - j0)), b2 = dot(p - j2, normalize(j3 - j1));
    for (int k = 0; k < 2; k++) {
      float bend = k == 0 ? b1 : b2;
      v += D * outer * (1.3 * ridge(bend, .8) - 1.9 * ridge(bend - 1.4, .45) - 1.6 * ridge(bend + 1.4, .45));
      v -= D * 2.6 * st(.2, .6, -up) * ridge(bend, .55);
    }
    v -= D * .9 * ridge(tu - .62, .16) * st(-7., -3., e);
    float r = tipr.w;
    bool plate = e > -2.7 && e < r * .7 && up > .45, rim = !plate && e > -3.6 && e < r && up > .2;
    if (f == 4) {
      v += K[31] * st(-10., -1., e) * st(-.3, .5, dot(n, LIGHT));
      if (plate) v = max(v, 8.) + K[25] - 1.2 * ridge(e + 2.6, .5);
      else if (rim) v *= .9;
    } else if (plate) v = max(v, 8.) + 1.7 * K[9] - 1.5 * ridge(e + 2.6, .5);
    else if (rim) v *= mix(1., .66, K[9]);
  }
  if (part == 2 && f < 4) {
    float next = 1e3;
    for (int g = 0; g < 4; g++)
      if (g != f)
        for (int k = 0; k < 3; k++) next = min(next, cone(p, 14 + 3 * g + k));
    v *= 1. - .68 * (1. - st(.15, 1.5, next));
  } // a seam where two fingers touch
  for (int g = 0; g < 4; g++) {
    vec3 kn = S(2 * (14 + 3 * g)).xyz;
    if (part == 1) {
      vec2 root = vec2(3., float(g == 0 ? 7.26 : g == 1 ? 2.42 : g == 2 ? -2.42 : -6.82) * .4);
      vec3 o = W + al * root.x + si * root.y, line = normalize(kn - o);
      float along = dot(p - o, line), side = dot(p - o - along * line, cross(line, ba));
      v += D * st(2., 9., along) * st(.1, .6, back) * (1.5 * ridge(side, .8) - 1.5 * ridge(side - 2.1, .9));
    }
    if (back > .1) v += D * 1.4 * clamp(exp(-(dot(p - kn, p - kn) - 9.) / 7.), 0., 1.);
  }
  {
    vec3 kn = S(2 * 26 + 1).xyz;
    v += K[26] * exp(-dot(p - kn, p - kn) / 14.) * st(-.2, .5, dot(n, normalize(si + ba)));
  } // the thumb's own knuckle
  if (part == 1) {
    float inner = st(.1, .5, -back);
    v += inner * K[10];
    v += inner * K[11] * (2.6 * ridge(b - 5.2 + .12 * a, 2.2) + 1.8 * ridge(b + 5.5, 2.) + 1.6 * ridge(a - 19.5, 2.2));
    v -= inner * D * 1. *
         (ridge(b - 1.6 - .012 * (a - 8.) * (a - 8.), .6) + ridge(a - 15.2 + .35 * b, .6) +
          ridge(a - 11.6 + .5 * b, .6));
  }
  if (part < 2)
    v -= K[27] * (1. - st(.3, .8, back)) *
         (1.8 * ridge(a + .4 + .12 * b, .7) + 1.2 * ridge(a + 3. + .1 * b, .6) + .7 * ridge(a - 3.4 + .2 * b, .6));
  if (part == 0) {
    float run = st(1., 7., upArm) * (1. - st(22., 46., upArm)) * K[12], o;
    o = across - 2.6 - .10 * upArm;
    v += run * 1.3 * (ridge(o, 1.1) - 1.15 * ridge(o + 1.925, 1.1));
    o = across + .9 - .05 * upArm;
    v += run * 1.5 * (ridge(o, .8) - 1.15 * ridge(o + 1.4, .8));
    o = across + 3.9 - .03 * upArm;
    v += run * 1.2 * (ridge(o, .8) - 1.15 * ridge(o + 1.4, .8));
  }
  if (part == 0) { // where two muscles meet, a furrow; the folds over the elbow's point; a vein's lit back and the
                   // shade beside it
    float m[5] = float[5](min(cone(p, 4), muscle(p, 29, 30)), muscle(p, 31, 32), muscle(p, 33, 34), muscle(p, 36, 37),
                          muscle(p, 38, 39)),
          one = 1e3, two = 1e3;
    int first = 0, next = 0;
    for (int k = 0; k < 5; k++) {
      if (m[k] < one) {
        two = one;
        next = first;
        one = m[k];
        first = k;
      } else if (m[k] < two) {
        two = m[k];
        next = k;
      }
    }
    float meet = two - one, joint = length(p - S(FRAME + 4).xyz) / S(70).w,
          deep = st(8., 24., upArm) * (1. - st(2.2, 4.5, one)) *
                 ((first < 3) != (next < 3) ? .3
                  : first < 3               ? 1.
                                            : st(1.6, 2.8, joint));
    v += deep * K[23] * (1.1 * ridge(meet - 2.3, .8) - 2.5 * ridge(meet, .75));
    vec4 tip = S(2 * 34 + 1);
    float fold = length(p - tip.xyz) / tip.w;
    v += 1.1 * exp(-fold * fold * 1.4) - .9 * ridge(fold - 1.5, .14);
    float vein = muscle(p, VEINS, PIECES - 1);
    v += 1.2 * (1. - st(.0, .6, vein)) * (.4 + .6 * open) - 1.1 * ridge(vein - 1.2, .45);
  }
  if (part < 2) {
    float limb = part == 0 ? -upArm : a, girth = part == 0 ? across : b;
    v += K[13] * sin(girth * 2.3 + 1.2 * sin(limb * .31)) * sin(limb * .52 + girth * .9);
  }
  // What wraps round behind the thing it holds lies in that thing's shade.
  vec4 dark = S(FRAME + 5);
  if (part == 1 || (part == 2 && f < 4)) {
    float s = smoothstep(0., K[29], (a - dark.x) * .7 + W.z - p.z) * dark.y;
    v = v * (1. - s * (1. - K[28])) - s * K[28] * 6.;
    v -= s * K[30] * closed * 4.;
  }
  // The painter's own curve: half tones a step darker, lights a step brighter.
  v = K[14] + (v - 6.4) * K[15];
  v += .62 * max(0., v - 10.9) - .85 * exp(-(v - 8.6) * (v - 8.6) / 5.);
  return clamp(v, 0., 15.);
}
// Polished plate mirrors what is round it: a lit sky, a black horizon, a dim floor. The pads are satin, the joints
// dark.
float steel(vec3 p, vec3 n, float open, float closed, int i, vec3 W, vec3 al, vec3 si, vec3 ba) {
  int kind = int(S(PARTS + 2 * i).w / 32.);
  vec3 r = reflect(vec3(0, 0, -1), n), a = S(PARTS + 2 * i).xyz, b = S(PARTS + 1 + 2 * i).xyz;
  float ra = mod(S(PARTS + 2 * i).w, 32.);
  float s = dot(r, normalize(vec3(M[0], M[1], M[2]))), lit = clamp(dot(n, LIGHT), 0., 1.), v;
  if (i == parts - 2) s += .16;
  {
    float h = M[8], w = M[9]; // three flat facets, dark to light, as a file leaves them
    v = M[6] +
        M[7] * (.4 * st(h, h + w, s) + .28 * st(h + .36, h + .36 + w, s) + .32 * st(h + .72, h + .72 + w, s)) *
            (.8 + .2 * open) +
        M[10] * st(M[11], M[11] + .18, s) * (.6 + .4 * open) + M[12] * st(-.45, -.95, s);
    if (kind == 1) v = v * M[13];
    if (kind == 2) v = v * M[14];
    if (kind == 4) v += M[15] * st(-.1, .6, s);
  }
  if (kind == 0 && i >= parts - 26 && i < parts - 6) {
    vec3 u = normalize(b - a + 1e-6), in_ = cross(u, si);
    float t = dot(p - a, u), pad = st(.15, .5, -dot(n, normalize(in_ + 1e-6))); // ribbed grips inside the fingers
    v = mix(v,
            M[3] + 1. + M[4] * lit - 2.6 * st(.35, .7, abs(fract(t * .4) - .5) * 2.) -
                5. * (1. - st(.2, 1.3, min(t + .6, length(b - a) - t + (i > parts - 11 ? 9. : .6)))),
            pad);
  }
  if (kind == 1 && length(b - a) > 3.) {
    vec3 q = p - W;
    v += M[20] * sign(sin(dot(q, al) * M[21]) * sin((dot(q, si) + dot(q, ba)) * M[21])) * (1. - M[22] * closed);
  } // the dark parts are woven
  v *= 1. - M[16] * closed * (kind == 3 ? .5 : 1.);
  if (kind == 3) {
    vec3 q = p - W;
    v = 3.6 + 4.6 * lit * (.7 + .3 * open) + 1.8 * pow(clamp(dot(n, GLINT), 0., 1.), 8.) -
        3.2 * st(.62, .8, abs(fract((dot(q, al) + .35 * dot(q, si)) * .17) - .5) * 2.);
    v *= 1. - .3 * closed;
  } // rubber, ribbed across the palm
  if (kind == 5 || (kind == 0 && i >= parts - 6)) {
    float l = length(b - a),
          t = dot(p - a, b - a) / (l + 1e-6); // the thumb and the shells at its root: flat facets, a bright edge at
                                              // each plate's near end, a black seam behind it
    v = (3.4 + 2.6 * st(.12, .2, lit) + 2.8 * st(.42, .5, lit) + 3. * st(.72, .8, lit)) * (.75 + .25 * open) +
        3. * pow(clamp(dot(n, GLINT), 0., 1.), 10.);
    v *= 1. - .3 * closed;
    v += 2.4 * ridge(t - l + .5, .6) * st(.1, .5, lit) - 3.5 * ridge(t - l * .45, .42);
  }
  {
    vec4 dark = S(FRAME + 5);
    if (kind < 2 && i < parts - 6)
      v *= 1. - .5 * dark.y * smoothstep(0., K[29], (dot(p - W, al) - dark.x) * .7 + W.z - p.z);
  }                                               // round the far side, in the shade of what is held
  if (i == parts - 2) v += 3. * st(-.12, .25, s); // the thumb's last plate is the brightest
  // A plate's leading edge is turned and catches the light; a groove runs round behind it.
  float l = length(b - a);
  if (kind == 0 && l > 3.) {
    vec3 u = (b - a) / l;
    float t = dot(p - a, u);
    if (i < 4 || (i > 7 && i < 12)) { // the arm's plates overlap like armour, some 15 long: a lit lip over a deep seam,
                                      // in its shade the start of the next, and an inset panel in every other
      float R = mix(ra, mod(S(PARTS + 1 + 2 * i).w, 32.), clamp(t / l, 0., 1.)),
            x = dot(p - a - u * t, normalize(cross(u, vec3(0, 0, 1)))),
            n = i == 1 || i == 3    ? 1.
                : i == 9 || i == 11 ? 3.
                                    : 2.,
            g = 15. * fract(t / l * n), in_ = step(0., t) * step(t, l);
      v += M[17] * ridge(t - .2, .7) * st(-.2, .4, s) +
           in_ * (2.6 * st(11.2, 13., g) * (.35 + .65 * lit) - 7. * ridge(g - 14.2, .8) - 2.4 * (1. - st(.4, 4., g)));
      if (mod(floor(t / l * n), 2.) > .5) {
        vec2 q = abs(vec2(g - 7.2, x)) - vec2(3.6, R * .36);
        float edge = max(q.x, q.y);
        v += (edge < 0. ? -1.6 : 0.) - 3. * ridge(edge, .55) +
             2. * ridge(edge - 1.1, .5) * step(0., -x + (7.2 - g) * .4) * lit;
      }
    } else {
      v += M[17] * .5 * ridge(t - l + .6, .6) * st(0., .5, s);
      if (i >= parts - 26) v *= mix(.3, 1., st(-.9, .5, t));
    }
  }
  return clamp(v, 0., 15.5);
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), tile = px / (TILE * SS);
  row = tile.x + tile.y * COLS;
  A = vec4(0, 0, -999, 0);
  if (row >= count) return;
  vec2 at = (vec2(px - tile * TILE * SS) + .5) / float(SS) - .5 + origin;
  metal = S(FRAME).w > .5;
  parts = int(S(FRAME + 5).z);
  near = uvec4(0u);
  int count_ = metal ? parts : PIECES, base = metal ? PARTS : 0;
  LIGHT = normalize(vec3(K[16], K[17], K[18]));
  GLINT = normalize(LIGHT + vec3(0, 0, 1));
  float high = -1e3, low = 1e3;
  bool may = false;
  for (int i = 0; i < count_; i++) {
    vec4 a = S(base + 2 * i), b = S(base + 2 * i + 1);
    if (metal) a.w = mod(a.w, 32.);
    float r = max(a.w, b.w) + 1.;
    vec2 u = at - a.xy, v = b.xy - a.xy;
    float t = clamp(dot(u, v) / (dot(v, v) + 1e-9), 0., 1.);
    float q = length(u - t * v);
    if (q < r + 3.) {
      near[i >> 5] |= 1u << uint(i & 31);
      high = max(high, max(a.z + a.w, b.z + b.w) + 1.);
      low = min(low, min(a.z - a.w, b.z - b.w) - 1.);
    }
    if (q < r + 1.5) may = true;
  }
  if (!may) return;
  vec3 p = vec3(at, high);
  bool hit = false;
  for (int i = 0; i < 72; i++) {
    float d = map(p, false, false);
    if (d < .05) {
      hit = true;
      break;
    }
    p.z -= max(d * .92, .02);
    if (p.z < low) break;
  }
  if (!hit) return;
  vec2 e = vec2(.1, -.1);
  vec3 n = normalize(e.xyy * map(p + e.xyy, false, false) + e.yyx * map(p + e.yyx, false, false) +
                     e.yxy * map(p + e.yxy, false, false) + e.xxx * map(p + e.xxx, false, false) + 1e-9);
  map(p, true, false);
  int part = piece < 7 || piece > 28 ? 0 : piece < 14 ? 1 : 2, f = part == 2 ? (piece - 14) / 3 : 0;
  float closed = .5 * clamp((1.2 - map(p + n * 1.2, false, true)) / 1.2, 0., 1.) +
                 .32 * clamp((2.6 - map(p + n * 2.6, false, true)) / 2.6, 0., 1.) +
                 .18 * clamp((5. - map(p + n * 5., false, true)) / 5., 0., 1.);
  float open = 1.;
  vec3 o = p + n * .5;
  float far = 1.4;
  for (int i = 0; i < 5; i++) {
    far = i == 0 ? 1.4 : i == 1 ? 2.4 : i == 2 ? 3.8 : i == 3 ? 5.6 : 8.;
    open = min(open, clamp(.5 + map(o + LIGHT * far, false, true) / (far * .34), 0., 1.));
  }
  vec4 w = S(FRAME);
  vec3 W = w.xyz, al = S(FRAME + 1).xyz, si = S(FRAME + 2).xyz, ba = S(FRAME + 3).xyz,
       arm = normalize(S(FRAME + 4).xyz - W), ac = normalize(cross(arm, vec3(0, 0, 1)));
  if (ac.y > 0.) ac = -ac;
  float x = dot(p - W, arm), y = dot(p - W, ac);
  float v =
      metal ? steel(p, n, open, closed, piece, W, al, si, ba) : skin(p, n, open, closed, part, f, W, al, si, ba, x, y);
  A = vec4(v, 1., p.z,
           metal ? (int(S(PARTS + 2 * piece).w / 32.) == 3   ? 200.
                    : int(S(PARTS + 2 * piece).w / 32.) == 5 ? 201. + float(piece)
                                                             : float(piece))
                 : float(part) + float(f) * .1);
}`;
const DOWN = (o) =>
  HEAD(o) +
  `
uniform sampler2D fine;
uniform float metal;
layout(location = 0) out vec4 B;
vec4 get(ivec2 q, ivec2 t0) {
  if (any(lessThan(q, t0)) || any(greaterThanEqual(q, t0 + TILE * SS))) return vec4(0, 0, -999, 0);
  return texelFetch(fine, q, 0);
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), tile = px / TILE, t0 = tile * TILE * SS, b = px * SS;
  float n = 0., sum = 0., z = 0., part = 0.;
  for (int j = 0; j < SS; j++)
    for (int i = 0; i < SS; i++) {
      ivec2 q = b + ivec2(i, j);
      vec4 c = texelFetch(fine, q, 0);
      if (c.y < .5) continue;
      float edge = 1.;
      bool behind = false, under = false, fold = false;
      for (int k = 0; k < 8; k++) {
        int far = k < 4 ? SS : max(SS / 2, 1);
        ivec2 d = (k & 3) == 0   ? ivec2(0, -far)
                  : (k & 3) == 1 ? ivec2(0, far)
                  : (k & 3) == 2 ? ivec2(-far, 0)
                                 : ivec2(far, 0);
        vec4 g = get(q + d, t0);
        if (g.y > .5 && g.z - c.z > (metal > .5 ? 1.1 : K[21]) && (metal < .5 || abs(g.w - c.w) > .5)) {
          if (metal > .5 && min(g.w, c.w) > 198.) fold = true;
          else behind = true;
        } // a part never outlines itself, and the pads count as one
        if ((k == 1 || k == 3) && g.y < .5) under = true;
        if (k < 4 && (g.y < .5 || metal > .5 && c.z - g.z > 3.)) edge = min(edge, (k & 1) == 0 ? K[19] : K[20]);
      }
      if (metal > .5) edge = behind ? M[19] : fold ? .5 : under ? .4 : 1.;
      else if (behind) edge = K[22];
      n += 1.;
      sum += c.x * edge;
      z += c.z;
      part = c.w;
    }
  float all = float(SS * SS);
  if (n / all <= .45) {
    B = BYTES ? vec4(0) : vec4(-1, 0, -999, 0);
    return;
  }
  B = BYTES ? vec4((sum / n + 1.) / 17., n / all, clamp(z / n / 200. + .5, 0., 1.), 1.)
            : vec4(sum / n, n / all, z / n, part);
}`;
// ambient, sky, lit, shade by others, arm, bounce, glint, closed, detail, nail, palm, pads, cords, grain, mid,
// contrast, light xyz, rim up/left, rim down/right, overlap depth, overlap, furrows between muscles
const LOOK = [
  1.5, 3.1, 6.3, 0.7, 1.3, 2.5, 2.1, 0.62, 1, 1, 0.9, 1, 1, 0.7, 7, 1.28, -0.5, -0.62, 0.6, 0.74, 0.58, 1.7, 0.5, 1, 2,
  3, 1.5, 1, 0.5, 9, 1, 1.8,
];
// mirror's up xyz; pad: base, lit, glint; plate: base, sky, where it starts, how fast, flare, where it starts, floor;
// joints, cables, cuff, closed, edge, ribs, overlap
const METAL = [
  -0.5, -0.74, 0.45, 6, 2.8, 2.2, 0.7, 12, -0.1, 0.13, 5, 0.86, 4, 0.38, 1.05, 2.8, 0.24, 3.4, 1.8, 0.36, 3.2, 1.7, 0.4,
];
// The box the one hand in a row can reach, in the art's pixels, without the parts of the arm that are off the
// picture, `w` by `h`.
function reach(d, metal, [ox, oy], w, h) {
  let a = 1e3,
    b = 1e3,
    c = -1e3,
    e = -1e3;
  const from = metal ? PARTS : 0,
    to = metal ? PARTS + 2 * d[(PARTS - 1) * 4 + 2] : FRAME;
  for (let i = from; i < to; i += 2) {
    const [p, q] = [i, i + 1].map((k) => {
        const x = d[k * 4] - ox,
          y = d[k * 4 + 1] - oy,
          r = (d[k * 4 + 3] % 32) + 3;
        return [x - r, y - r, x + r, y + r];
      }),
      m = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])];
    if (m[0] > w || m[1] > h || m[2] < 0 || m[3] < 0) continue;
    a = Math.min(a, m[0]);
    b = Math.min(b, m[1]);
    c = Math.max(c, m[2]);
    e = Math.max(e, m[3]);
  }
  return [Math.floor(a), Math.floor(b), Math.ceil(c), Math.ceil(e)];
}
function handRenderer(gl, o) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
    throw Error('no float targets');
  const prog = (fs) => {
    const p = gl.createProgram();
    for (const [ty, s] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const h = gl.createShader(ty);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name;
      u[n.replace('[0]', '')] = gl.getUniformLocation(p, n);
    }
    return { p, u };
  };
  const march = prog(MARCH(o)),
    down = prog(DOWN(o)),
    W = o.w * o.cols,
    H = o.h * o.lines;
  const tex = (w, h, kind = gl.RGBA32F) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, kind, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    return t;
  };
  const buf = (t) => {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('frame');
    return f;
  };
  const max = o.cols * o.lines,
    rows = tex(ROW, max),
    fine = tex(W * o.ss, H * o.ss, o.bytes ? gl.RGBA16F : gl.RGBA32F),
    fineB = buf(fine),
    coarse = tex(W, H, o.bytes ? gl.RGBA8 : gl.RGBA32F),
    coarseB = buf(coarse),
    out = new Float32Array(W * H * 4),
    raw = o.bytes && new Uint8Array(W * H * 4);
  return {
    W,
    H,
    render(data, count, origin, look = LOOK, metal = 0, iron = METAL) {
      gl.disable(gl.BLEND);
      const K = new Float32Array(32),
        M = new Float32Array(iron);
      K.set(LOOK);
      K.set(look);
      const h = Math.ceil(count / o.cols) * o.h;
      gl.bindTexture(gl.TEXTURE_2D, rows);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW, count, gl.RGBA, gl.FLOAT, data);
      gl.useProgram(march.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fineB);
      gl.viewport(0, 0, W * o.ss, h * o.ss);
      gl.uniform1fv(march.u.K, K);
      gl.uniform1fv(march.u.M, M);
      gl.uniform2fv(march.u.origin, origin);
      gl.uniform1i(march.u.count, count);
      gl.uniform1i(march.u.rows, 0);
      if (count === 1) {
        const b = reach(data, metal, origin, o.w, o.h),
          q = [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(o.w, b[2]), Math.min(o.h, b[3])].map((v) => v * o.ss);
        gl.clearColor(0, 0, -999, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(q[0], q[1], Math.max(0, q[2] - q[0]), Math.max(0, q[3] - q[1]));
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      gl.useProgram(down.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, coarseB);
      gl.viewport(0, 0, W, h);
      gl.uniform1fv(down.u.K, K);
      gl.uniform1fv(down.u.M, M);
      gl.uniform1i(down.u.fine, 0);
      gl.uniform1f(down.u.metal, metal);
      gl.bindTexture(gl.TEXTURE_2D, fine);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!raw) gl.readPixels(0, 0, W, h, gl.RGBA, gl.FLOAT, out);
      else {
        gl.readPixels(0, 0, W, h, gl.RGBA, gl.UNSIGNED_BYTE, raw);
        for (let i = 0; i < W * h * 4; i += 4) {
          out[i] = raw[i + 3] ? raw[i] / 15 - 1 : -1;
          out[i + 1] = raw[i + 1] / 255;
          out[i + 2] = (raw[i + 2] / 255) * 200 - 100;
        }
      }
      return out;
    },
  };
}
if (typeof module !== 'undefined') module.exports = { LOOK, METAL, handRenderer };
