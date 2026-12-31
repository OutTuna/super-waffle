import { compile, type Program } from './gl'
import { noise, stand } from './shader'

// Rain, exhaust and dust. The graphics card moves every particle itself
// (transform feedback) in the same space the scene was built in, metres and
// all, so drops pass behind the pillars, burst on the car's roof and light up
// in its headlights.
export type World = {
  eye: number[]
  axes: number[][]
  pipe: number[]
  head: number[]
  tail: number[]
  ahead: number[]
}
export type Kind = 'rain' | 'smoke' | 'dust'
const kinds: Record<Kind, number> = { rain: 0, smoke: 1, dust: 2 }

const move = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; layout(location = 1) in vec4 b;
out vec4 outA; out vec4 outB;
uniform highp int kind; uniform float time, delta; uniform vec3 eye, pipe, car; uniform vec2 lens;
${noise}
float dice(float n){ return h21(vec2(b.w * 917.3 + n * 3.17, fract(time * .37) * 61.7 + n)); }
vec3 swirl(vec3 p){ return vec3(vn(p.yz * 1.7 + time * .11) - vn(p.zy * 1.9 + 7.), vn(p.xz * 1.6 - time * .09 + 3.) - vn(p.zx * 1.8 + 11.), vn(p.xy * 1.5 + time * .1 + 5.) - vn(p.yx * 1.7 + 17.)); }
void main(){
  vec3 p = a.xyz, v = b.xyz; float w = a.w;
  if(kind == 0){                                       // w: 0 falling, above 0 a splash of that age
    if(w > 0.){ w += delta; v.z -= 9.8 * delta; p += v * delta; }
    else { v = vec3(-.7 + .5 * sin(time * .4) + (b.w - .5) * .5, .25, -7.6 - b.w * 2.2); p += v * delta;
      vec3 r = abs(p - car) - vec3(.86, 2.15, .92);
      if(p.z < 0. || max(r.x, max(r.y, r.z)) < 0.){ p.z = max(p.z, .0) + .02; if(r.x < 0. && r.y < 0. && p.z > .3) p.z = car.z + .95; w = .001; float t = dice(1.) * 6.283; v = vec3(cos(t), sin(t), 0.) * (.25 + dice(2.) * .7); v.z = .7 + dice(3.) * 1.1; } }
    if(w > .22 || a.w < 0.){ float d = 1.1 + 33. * pow(dice(4.), 1.5), top = min(eye.z + d * (lens.y * .5 + .32) + 1., 15.);
      p = vec3(eye.x + (dice(5.) - .5) * (lens.x * d * 1.15 + 1.6) + d * .05, eye.y + d, a.w < 0. ? dice(6.) * top : top - dice(6.) * 1.2); w = 0.; }
  } else if(kind == 1){                                // w: age, 0 to 1
    w += delta / (2.6 + b.w * 2.2); v += (swirl(p * 1.4) * 1.5 + vec3(-.12, -.05, .16) - v * .7) * delta; p += v * delta;
    if(w > 1. || a.w < 0.){ p = pipe + (vec3(dice(1.), dice(2.), dice(3.)) - .5) * .05; v = vec3((dice(4.) - .6) * .3, -.75 - dice(5.) * .5, .08 + dice(6.) * .12); w = a.w < 0. ? dice(7.) : 0.; if(a.w < 0.) p += vec3(-.2, -.5, .4) * w; }
  } else {
    v += (swirl(p * 1.1) * .16 + vec3(0., 0., -.006) - v) * delta * .8; p += v * delta;
    if(a.w < 0.){ p = vec3((dice(1.) - .5) * 2.6, .35 + 11. * pow(dice(2.), 1.4), .05 + dice(3.) * 2.9); w = 0.; }
    p.x = p.x > 1.3 ? -1.3 : p.x < -1.3 ? 1.3 : p.x; p.z = p.z < .03 ? 2.9 : p.z > 2.95 ? .05 : p.z; p.y = p.y < .3 ? 11. : p.y > 11.5 ? .35 : p.y;
  }
  outA = vec4(p, w); outB = vec4(v, b.w);
}`
const nothing = `#version 300 es
precision highp float; void main(){}`

const show = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; layout(location = 1) in vec4 b;
out vec2 at; out vec4 light; flat out float seed; flat out float away; flat out float age;
uniform highp int kind; uniform vec3 eye, ax, ay, az, head, tail, ahead; uniform vec2 lens, size, cover, aim; uniform float time, flash, warm;
uniform sampler2D tData;
${noise}
${stand}
vec2 project(vec3 p, out float d){ vec3 r = p - eye; vec3 c = vec3(dot(r, ax), dot(r, ay), -dot(r, az)); d = length(r); float z = max(c.z, .05);
  vec2 q = .5 + vec2(c.x, -c.y) / (z * lens); q -= hand() * (.35 + 2.6 / (1. + d / 20.)); q.y = 1. - q.y; return (q - .5) / (cover * .965) * 2.; }
vec3 lamps(vec3 p){                                    // the same lights the scene was rendered with
  vec3 h = p - head; float dh = length(h), cone = smoothstep(.84, .97, dot(h / dh, ahead)); vec3 t = p - tail; vec3 l = p - vec3(0., -3.2, 4.3);
  return vec3(.6, .76, 1.) * (.05 + flash * 1.6) + vec3(1., .84, .6) * cone * 9. / (1. + dh * dh * .12) + vec3(1., .04, .02) * .75 / (.35 + dot(t, t)) + vec3(1., .55, .22) * warm * 1.6 / (.4 + dot(l, l) * .5); }
void main(){
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; at = corner; seed = b.w; age = a.w; float d, e; vec2 one = project(a.xyz, d); vec2 px = 2. / size; vec2 place;
  float unit = size.y / (d * lens.y * cover.y * .965);  // pixels in a metre at this distance
  if(kind == 0){
    bool burst = a.w > 0.; vec2 two = burst ? one : project(a.xyz - b.xyz * .02, e); vec2 along = (two - one) / px; float len = length(along); along = len > .01 ? along / len : vec2(0., 1.);
    float real = (burst ? .007 : .0022) * unit, wide = max(real, .75); vec2 side = vec2(-along.y, along.x);
    place = mix(one, two, corner.y * .5 + .5) + (side * corner.x + (burst ? along * corner.y : vec2(0.))) * wide * px;
    float strength = min(real / wide, 1.) * (burst ? 1.1 * (1. - a.w / .22) : .75) * smoothstep(.7, 2.2, d); light = vec4(lamps(a.xyz) * strength, strength * 1.5 / (1. + d * d * .05));
  } else if(kind == 1){
    float r = mix(.05, .55, sqrt(a.w)) * (.8 + b.w * .5) * unit; float t = b.w * 40. + a.w * (b.w - .5) * 3.; place = one + mat2(cos(t), -sin(t), sin(t), cos(t)) * corner * r * px;
    float strength = smoothstep(0., .08, a.w) * pow(1. - a.w, 1.6) * .05; light = vec4(lamps(a.xyz) * vec3(.42, 1., 1.) * strength, strength * .35);
  } else {
    float blur = clamp(1.4 / d - .5, 0., 2.5), r = max((.0013 + b.w * b.w * .002) * unit, 1.1) + blur * size.y * .003; place = one + corner * r * px;
    vec2 l = (one - aim * .75) * vec2(.8, .7); float lamp = exp(-dot(l, l) * 2.2) * .5 / (.4 + d);
    float s = 2.6 / (a.x + 3.95); vec2 through = vec2(2.95, 2.55) + (a.yz - vec2(2.95, 2.55)) * s; vec3 c = normalize(a.xyz - vec3(-3.95, 2.95, 2.55));
    float shaft = step(2.86, through.x) * step(through.x, 3.72) * step(through.y, 2.18) * smoothstep(.945, .965, dot(c, normalize(vec3(4.85, 1.3, -2.2))));
    float strength = (lamp * .22 + shaft * .8) / (1. + blur * 5.) * (.55 + .45 * sin(time * (1. + b.w * 2.) + b.w * 60.)); light = vec4(vec3(strength), strength);
  }
  vec2 q = one * .5 * cover * .965 + .5; q.y = 1. - q.y; float hidden = kind == 1 ? 0. : step(1. / (1. + d / 20.) + .004, textureLod(tData, q + hand(), 0.).r);
  light *= 1. - hidden; away = d; gl_Position = dot(light, vec4(1.)) < .0004 || d < .3 ? vec4(3., 3., 0., 1.) : vec4(place, 0., 1.);
}`
const paint = `#version 300 es
precision highp float;
in vec2 at; in vec4 light; flat in float seed; flat in float away; flat in float age; out vec4 result;
uniform highp int kind; uniform vec2 size, cover, aim; uniform float time; uniform sampler2D tData;
${noise}
${stand}
void main(){
  float k;
  if(kind == 0) k = (1. - abs(at.x)) * (age > 0. ? smoothstep(1., .2, length(at)) : smoothstep(1., -.2, at.y) * smoothstep(-1., -.7, at.y));
  else if(kind == 1){ float r = length(at); k = smoothstep(1., .1, r) * smoothstep(.2, .75, fbm(at * 1.7 + seed * 37. + vec2(0., time * .12)));
    vec2 q = (gl_FragCoord.xy / size - .5) * cover * .965 + .5; q.y = 1. - q.y; float near = texture(tData, q + hand()).r, scene = near < .02 ? 400. : 20. * (1. / near - 1.); k *= clamp((scene - away) * 3. + .2, 0., 1.); }
  else k = smoothstep(1., .35, length(at));
  result = light * k;
}`

export function createParticles(
  gl: WebGL2RenderingContext,
  lens: number[],
  world: World,
  crowd: [Kind, number][],
) {
  const mover = compile(gl, move, nothing, ['outA', 'outB'])
  const painter = compile(gl, show, paint)
  const feedback = gl.createTransformFeedback()
  const systems = crowd.map(([kind, count]) => {
    const start = new Float32Array(count * 8)
    for (let i = 0; i < count; i++) {
      start[i * 8 + 3] = -1 // not born yet
      start[i * 8 + 7] = Math.random()
    }
    const buffers = [0, 1].map(() => {
      const buffer = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, start, gl.DYNAMIC_COPY)
      return buffer
    })
    const reader = (buffer: WebGLBuffer, divisor: number) => {
      const array = gl.createVertexArray()
      gl.bindVertexArray(array)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      for (const slot of [0, 1]) {
        gl.enableVertexAttribArray(slot)
        gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 32, slot * 16)
        gl.vertexAttribDivisor(slot, divisor)
      }
      return array
    }
    return {
      kind: kinds[kind],
      count,
      buffers,
      moving: buffers.map((b) => reader(b, 0)),
      drawing: buffers.map((b) => reader(b, 1)),
      now: 0,
    }
  })
  gl.bindVertexArray(null)
  gl.bindBuffer(gl.ARRAY_BUFFER, null)

  const three = (program: Program, name: string, v: number[]) =>
    program.set(name, v[0], v[1], v[2])
  mover.use()
  three(mover, 'eye', world.eye)
  three(mover, 'pipe', world.pipe)
  three(mover, 'car', [(world.head[0] + world.tail[0]) / 2, (world.head[1] + world.tail[1]) / 2, 0.95])
  mover.set('lens', lens[0], lens[1])
  painter.use()
  for (const name of ['eye', 'head', 'tail', 'ahead'] as const) three(painter, name, world[name])
  ;['ax', 'ay', 'az'].forEach((name, i) => three(painter, name, world.axes[i]))
  painter.set('lens', lens[0], lens[1])

  return {
    painter,
    /** Moves everything on by `delta` seconds. */
    move(time: number, delta: number) {
      mover.use()
      mover.set('time', time)
      mover.set('delta', delta)
      gl.enable(gl.RASTERIZER_DISCARD)
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback)
      for (const system of systems) {
        mover.int('kind', system.kind)
        gl.bindVertexArray(system.moving[system.now])
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, system.buffers[1 - system.now])
        gl.beginTransformFeedback(gl.POINTS)
        gl.drawArrays(gl.POINTS, 0, system.count)
        gl.endTransformFeedback()
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null)
        system.now = 1 - system.now
      }
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
      gl.disable(gl.RASTERIZER_DISCARD)
    },
    /** Adds their light to the picture being drawn. */
    draw() {
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      for (const system of systems) {
        painter.int('kind', system.kind)
        gl.bindVertexArray(system.drawing[system.now])
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, system.count)
      }
      gl.disable(gl.BLEND)
    },
  }
}
