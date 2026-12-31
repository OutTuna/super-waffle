/** The few WebGL 2 pieces the film is built from. */
export function compile(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
  feedback?: string[],
) {
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  if (feedback)
    gl.transformFeedbackVaryings(program, feedback, gl.INTERLEAVED_ATTRIBS)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(
      gl.getAttachedShaders(program)!.map((s) => gl.getShaderInfoLog(s)).join('\n') +
        gl.getProgramInfoLog(program),
    )
  const places = new Map<string, WebGLUniformLocation | null>()
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name))
    return places.get(name)!
  }
  return {
    program,
    use: () => gl.useProgram(program),
    int: (name: string, x: number) => gl.uniform1i(at(name), x),
    set: (name: string, ...v: number[]) => {
      if (v.length === 1) gl.uniform1f(at(name), v[0])
      else if (v.length === 2) gl.uniform2f(at(name), v[0], v[1])
      else if (v.length === 3) gl.uniform3f(at(name), v[0], v[1], v[2])
      else gl.uniform4f(at(name), v[0], v[1], v[2], v[3])
    },
  }
}
export type Program = ReturnType<typeof compile>

/** A half-float picture to draw into: light has no upper limit in it. */
export function target(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture()
  const buffer = gl.createFramebuffer()
  const self = {
    texture,
    width: 0,
    height: 0,
    resize(width: number, height: number) {
      self.width = Math.max(1, Math.round(width))
      self.height = Math.max(1, Math.round(height))
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, self.width, self.height, 0, gl.RGBA, gl.HALF_FLOAT, null)
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR)
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    },
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
      gl.viewport(0, 0, self.width, self.height)
    },
  }
  return self
}
