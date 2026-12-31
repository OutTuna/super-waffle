// Brings a path-traced still to life. The picture arrives as separate layers of
// light, so each lamp can flicker, lightning can strike and night vision can
// have a light of its own. Everything that moves is added here.
export const noise = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for(int i = 0; i < 4; i++){ s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= .5; } return s; }`

// The camera is held by hand, and leans towards what it looks at.
export const stand = `
vec2 hand(){ return (vec2(sin(time * .61) + .6 * sin(time * 1.37 + 1.), sin(time * .73 + 2.) + .5 * sin(time * 1.9)) * .0016 + vec2(aim.x, -aim.y) * .0042) * .9; }`

export const vertex = `#version 300 es
layout(location = 0) in vec2 p; out vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`

/** Puts the layers of light together. Colour: light by day. Alpha: what night vision sees. */
export const scene = `#version 300 es
precision highp float;
in vec2 uv; out vec4 result;
uniform sampler2D tA, tB, tC, tD, tN, tM, tBeam, tData;
uniform vec4 k; uniform vec2 kn, moon; uniform vec3 kb;
uniform vec2 size, cover, aim, lens; uniform vec4 eyes;
uniform float time, flash, strike, someone, warm, inside;
${noise}
${stand}

vec3 light(sampler2D t, vec2 q, float k){ vec3 v = pow(texture(t, q).rgb, vec3(2.2)); return -log(1. - min(v, .992)) / k; }
vec3 glow(sampler2D t, vec2 q, float k, float lod){ vec3 v = pow(textureLod(t, q, lod).rgb, vec3(2.2)); return -log(1. - min(v, .992)) / k; }

// Rings from raindrops, on the ground plane so they shrink with distance.
vec2 rings(vec2 p){ vec2 n = vec2(0.);
  for(int i = 0; i < 3; i++){ vec2 q = p * (1.5 + float(i) * .9) + float(i) * 7.7, id = floor(q);
    float h = h21(id + float(i) * 3.1), age = fract(time * (.6 + h * .5) + h * 9.);
    vec2 v = fract(q) - .5 - (vec2(h21(id + 1.7), h21(id + 9.2)) - .5) * .5;
    float l = length(v) + 1e-4, w = age * .42; n += v / l * sin((l - w) * 55.) * smoothstep(.08, 0., abs(l - w)) * (1. - age); }
  return n; }

float bolt(vec2 q){ float x = strike, w = 0., d;
  for(int i = 0; i < 3; i++){ float f = float(i), top = 1.1 - f * .13; if(q.y > top) continue; float t = top - q.y;
    d = abs(q.x - x - f * .07 - (fbm(vec2(q.y * 5. + strike * 31., f * 9.)) - .47) * .34 - (vn(vec2(q.y * 46. + strike * 77., f)) - .5) * .018 - f * t * (.3 - f * .28));
    w += (.0011 / (d + .0006) + .02 / (d * 9. + .12)) * (f > 0. ? .35 * smoothstep(.34, .0, t) : 1.); }
  return w; }

void main(){
  float aspect = size.x / size.y;
  vec2 base = (uv - .5) * cover * .965 + .5; base.y = 1. - base.y;
  vec2 lean = hand(), q = base + lean;
  for(int i = 0; i < 3; i++) q = base + lean * (.35 + 2.6 * texture(tData, q).r);
  vec4 data = texture(tData, q); float near = data.r, far = near < .02 ? 400. : 20. * (1. / near - 1.);
  vec2 view = (q - .5) * lens; vec2 ground = vec2(view.x * far, far);

  vec2 bump = data.g > .02 ? rings(ground) * data.g : vec2(0.);
  if(inside > .5) bump *= smoothstep(.62, .8, vn(vec2(time * .35, 3.))) * .5;
  vec2 s = q + bump * vec2(.006, .016) * clamp(4. / far, .12, 1.);
  vec3 col, soft;
  if(inside < .5){
    float lit = 1. + 9. * data.b;                       // lamps are far brighter than a file can hold: give that back, for the bloom
    col = light(tA, s, k.x) * vec3(1., 1.02, 1.04) + light(tB, s, k.y) * warm * 2.2 * lit + light(tC, s, k.z) * 1.9 * lit + light(tD, s, k.w) * vec3(.8, .9, 1.15) * flash;
    soft = glow(tA, q, k.x, 6.) * .8 + glow(tB, q, k.y, 5.5) * warm * 2. + glow(tC, q, k.z, 5.) * 1.5 + glow(tD, q, k.w, 6.) * flash * .7;
    float sky = 1. - smoothstep(.02, .06, near);
    vec2 sq = vec2((q.x - .5) * aspect, 1. - q.y);
    col += sky * vec3(.75, .86, 1.2) * flash * (bolt(sq) * 1.6 + .25 * exp(-3. * abs(sq.x - strike)) * fbm(sq * 5. + strike * 9.));
    // mist crawling over the ground, lit by whatever is around it
    float drift = fbm(vec2(ground.x * .11 + time * .11, log(far) * 2.1 - time * .03) + fbm(vec2(view.x * 3. - time * .05, q.y * 6.)));
    float bank = smoothstep(9., 45., far) * smoothstep(.34, .6, q.y) * smoothstep(1., .62, q.y) * (1. - sky);
    col = mix(col, soft * 1.25 + .003, clamp(bank * smoothstep(.36, .72, drift) * .6, 0., 1.));
    // light hanging in the mist: headlights, the porch, the moon through broken cloud
    vec3 beam = -log(1. - min(pow(texture(tBeam, q).rgb, vec3(2.2)), .992)) / kb; vec2 m = (q - moon) * vec2(aspect, 1.); float turn = atan(m.x, m.y);
    float thick = .45 + 1.1 * fbm(vec2(view.x * 7. - time * .16, q.y * 11. + time * .05) + fbm(vec2(view.x * 4. + time * .07, q.y * 5.)));
    float shafts = smoothstep(.2, .85, vn(vec2(turn * 6. + time * .03, time * .05)) * .6 + vn(vec2(turn * 17. - time * .05, 4.)) * .4);
    col += (beam.r * vec3(1., .82, .56) * 1.25 + beam.g * vec3(1., .5, .19) * warm * 3.) * thick + beam.b * vec3(.55, .74, 1.) * (.35 + 2.6 * shafts) * thick;
  } else {
    float him = someone;
    col = mix(light(tN, s, kn.x), light(tM, s, kn.y), him) + light(tA, s, k.x) * warm;
    vec3 lamp = light(tB, s, k.y) + (-log(1. - min(pow(texture(tBeam, q).rgb, vec3(2.2)), .992)) / kb) * 1.8 * (.35 + 1.3 * fbm(vec2(view.x * 5. - time * .1, q.y * 6. + time * .06) + fbm(vec2(view.x * 3., q.y * 4. - time * .08))));
    // the camera's lamp does not reach evenly, and follows the aim
    vec2 l = (uv * 2. - 1. - aim * .75) * vec2(.8, .7); col *= .1 + .95 * exp(-dot(l, l) * 2.6);
    col *= .82; col += lamp * .42;
  }

  float luma = dot(col, vec3(.3, .55, .15)), night = luma;
  if(inside < .5){ night = light(tN, s, kn.x).g * 3. + luma * .7; vec2 e1 = (q - eyes.xy) * vec2(aspect, 1.), e2 = (q - eyes.zw) * vec2(aspect, 1.); float r = .00085;
    night += (smoothstep(r * 1.5, r * .5, length(e1)) + smoothstep(r * 1.5, r * .5, length(e2))) * 22. * step(.05, fract(time * .13)); }
  result = vec4(col, night);
}`

/** The camera itself: lens, bloom, film, colour, night vision, grain. */
export const grade = `#version 300 es
precision highp float;
in vec2 uv; out vec4 result;
uniform sampler2D tScene, tBloom; uniform vec2 size, aim; uniform float time, flash, reveal, inside;
${noise}
// Film: deep but open shadows, highlights that roll off instead of clipping.
vec3 film(vec3 x){ x = max(x, 0.); x = x * x / (x + .035) * 1.12; return x * (1. + x * .12) / (x + .8); }
vec3 colour(vec3 c){
  float l = dot(c, vec3(.3, .59, .11));
  c *= mix(vec3(.86, 1., 1.13), vec3(1.07, 1., .9), smoothstep(.03, .42, l));   // teal in the shadows, amber in the lamps
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.1);
  return mix(c, c * c * (3. - 2. * min(c, 1.)), .36); }
void main(){
  float aspect = size.x / size.y; vec2 c = uv - .5, fringe = c * dot(c, c) * .007;
  vec4 sharp = texture(tScene, uv), wide = texture(tBloom, uv) * .3;
  sharp.r = texture(tScene, uv + fringe).r; sharp.b = texture(tScene, uv - fringe).b;
  vec3 col = sharp.rgb + wide.rgb * vec3(.2, .16, .15); vec3 day = colour(film(col * 1.4)); float dl = dot(day, vec3(.3, .59, .11));
  vec2 a = (uv * 2. - 1. - aim) * vec2(aspect, 1.); float m = max(max(1. - smoothstep(.3, .56, length(a)), reveal), inside);
  if(m > 0.){
    float g = sharp.a + wide.a * (inside > .5 ? .1 : .05); g = inside > .5 ? pow(g * 4.6 / (g * 4.6 + .62), 1.7) * 1.6 : pow(g / (g + .8), 2.1) * 2.1;
    g *= .955 + .045 * step(1., mod(gl_FragCoord.y, 3.)); g *= .97 + .03 * sin(time * 47.);
    day = mix(day, vec3(g * .34 + pow(g, 4.) * .45, g * .95 + .01, g * .43 + pow(g, 4.) * .34), m); }
  day *= 1. - smoothstep(.38, 1.1, length(c * vec2(1.05, 1.))) * mix(.6, .9, inside);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy + floor(time * 24.) * vec2(5.588, 13.7), vec2(.06711056, .00583715))) + h21(gl_FragCoord.xy * .37 + fract(time * 3.1) * 19.)) - .5; day += grain * mix(.018, .06, m) * (.12 + sqrt(max(dl, 0.)));
  result = vec4(pow(max(day, 0.), vec3(1. / 2.2)), 1.);
}`
