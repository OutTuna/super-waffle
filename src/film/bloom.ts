import { compile, target } from './gl'
import { vertex } from './shader'

// Bright light spreads in the lens: the picture is halved six times, then the
// halves are blurred back up into each other, wide and soft.
const down = `#version 300 es
precision highp float; in vec2 uv; out vec4 result; uniform sampler2D from; uniform vec2 pixel; uniform float first;
vec4 at(float x, float y){ vec4 c = min(texture(from, uv + vec2(x, y) * pixel), 60.); return c; }
vec4 box(vec4 a, vec4 b, vec4 c, vec4 d){ vec4 m = (a + b + c + d) * .25; float l = max(m.r, max(m.g, m.b)); return first > .5 ? m * l / (l + .5) / (1. + l * .12) : m; } // only what is truly bright, and no single sparks
void main(){
  vec4 a = at(-2., 2.), b = at(0., 2.), c = at(2., 2.), d = at(-2., 0.), e = at(0., 0.), f = at(2., 0.), g = at(-2., -2.), h = at(0., -2.), i = at(2., -2.);
  result = box(at(-1., 1.), at(1., 1.), at(-1., -1.), at(1., -1.)) * .5 + (box(a, b, d, e) + box(b, c, e, f) + box(d, e, g, h) + box(e, f, h, i)) * .125;
}`
const up = `#version 300 es
precision highp float; in vec2 uv; out vec4 result; uniform sampler2D from; uniform vec2 pixel; uniform float amount;
void main(){ vec4 s = vec4(0.);
  for(int x = -1; x < 2; x++) for(int y = -1; y < 2; y++) s += texture(from, uv + vec2(x, y) * pixel) * float((2 - abs(x)) * (2 - abs(y)));
  result = s / 16. * amount; }`

export function createBloom(gl: WebGL2RenderingContext, triangle: () => void) {
  const shrink = compile(gl, vertex, down)
  const grow = compile(gl, vertex, up)
  const levels = Array.from({ length: 6 }, () => target(gl))
  return {
    result: levels[0].texture,
    resize(width: number, height: number) {
      levels.forEach((level, i) => level.resize(width / 2 ** (i + 1), height / 2 ** (i + 1)))
    },
    run(source: { texture: WebGLTexture | null; width: number; height: number }) {
      gl.activeTexture(gl.TEXTURE0)
      shrink.use()
      shrink.int('from', 0)
      let from = source
      levels.forEach((level, i) => {
        level.bind()
        gl.bindTexture(gl.TEXTURE_2D, from.texture)
        shrink.set('pixel', 1 / from.width, 1 / from.height)
        shrink.set('first', i === 0 ? 1 : 0)
        triangle()
        from = level
      })
      grow.use()
      grow.int('from', 0)
      grow.set('amount', 1)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      for (let i = levels.length - 1; i > 0; i--) {
        levels[i - 1].bind()
        gl.bindTexture(gl.TEXTURE_2D, levels[i].texture)
        grow.set('pixel', 1 / levels[i].width, 1 / levels[i].height)
        triangle()
      }
      gl.disable(gl.BLEND)
    },
  }
}
