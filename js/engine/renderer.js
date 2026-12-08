// Small WebGL2 renderer: vertex-colored meshes, sun + hemisphere light, PCF shadows,
// distance haze, sky gradient, rain/snow particles. No dependencies.

const MAIN_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol; layout(location=3) in float aEmi;
uniform mat4 uVP; uniform mat4 uModel; uniform mat4 uLightVP;
out vec3 vN; out vec3 vCol; out vec3 vW; out vec4 vLS; out float vEmi;
void main(){
  vec4 w = uModel * vec4(aPos,1.0);
  vW = w.xyz; vN = mat3(uModel) * aNrm; vCol = aCol; vEmi = aEmi;
  vLS = uLightVP * w;
  gl_Position = uVP * w;
}`;

const MAIN_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vCol; in vec3 vW; in vec4 vLS; in float vEmi;
uniform sampler2DShadow uShadow;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyAmb; uniform vec3 uGndAmb;
uniform vec3 uFogCol; uniform vec2 uFog; uniform vec3 uFocus; uniform float uNight; uniform float uShadowOn;
uniform float uSnow; uniform vec4 uSeason; uniform float uFall; uniform float uFrost; uniform vec3 uTint; uniform vec4 uOver; uniform float uWetness; uniform float uDusk;
uniform vec4 uLamp[2]; uniform vec2 uLampK;
uniform float uLights; uniform float uBlanket; uniform float uSnowK;
out vec4 outCol;
float hash2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float shadowAt(){
  vec3 p = vLS.xyz / vLS.w * 0.5 + 0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z>1.0) return 1.0;
  vec2 ts = 1.0/vec2(textureSize(uShadow,0));
  float s = 0.0; float bias = 0.0015;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) s += texture(uShadow, vec3(p.xy + vec2(x,y)*ts*1.2, p.z - bias));
  return s/9.0;
}
void main(){
  vec3 n = normalize(vN);
  float emi = max(vEmi, 0.0);
  bool noSnow = vEmi < -0.5;
  vec3 base = vCol * uTint;
  // update 13: seasons. Anything green (grass, crops, tree leaves) takes the season's colour; fall goes gold with rusty patches, winter goes pale and frosty
  if(!noSnow && uSeason.a > 0.0){
    float gr = clamp((vCol.g - max(vCol.r, vCol.b)) * 7.0, 0.0, 1.0);
    if(gr > 0.0){
      float lum = dot(base, vec3(0.30, 0.59, 0.11));
      vec3 sc = uSeason.rgb;
      vec2 q = vW.xz / 24.0; vec2 qi = floor(q), qf = fract(q); qf = qf * qf * (3.0 - 2.0 * qf);
      float h = mix(mix(fract(sin(dot(qi, vec2(12.9898, 78.233))) * 43758.5453), fract(sin(dot(qi + vec2(1.0, 0.0), vec2(12.9898, 78.233))) * 43758.5453), qf.x),
                    mix(fract(sin(dot(qi + vec2(0.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453), fract(sin(dot(qi + vec2(1.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453), qf.x), qf.y);
      sc = mix(sc, sc * vec3(0.9, 0.66, 0.74), uFall * smoothstep(0.5, 0.8, h) * 0.75);   // soft rusty drifts in the gold
      base = mix(base, sc * (lum / 0.5), gr * uSeason.a);
      base = mix(base, vec3(0.93, 0.95, 1.0), uFrost * gr * smoothstep(0.4, 0.85, n.y));
    }
  }
  if(!noSnow && uSnow > 0.0){ float up = smoothstep(0.55, 0.9, n.y); base = mix(base, vec3(0.93,0.95,1.0), uSnow*up); }
  // update 29: Winter's light snow blanket on the ground, trees and roofs (patchy, thinner where the grass shows through)
  if(!noSnow && uBlanket > 0.0 && uSnowK > 0.5){
    float up = smoothstep(0.62, 0.93, n.y);
    vec2 q = vW.xz / 7.0; vec2 qi = floor(q), qf = fract(q); qf = qf * qf * (3.0 - 2.0 * qf);
    float h = mix(mix(hash2(qi), hash2(qi + vec2(1.0, 0.0)), qf.x), mix(hash2(qi + vec2(0.0, 1.0)), hash2(qi + vec2(1.0, 1.0)), qf.x), qf.y);
    base = mix(base, vec3(0.93, 0.95, 1.0), uBlanket * up * (0.5 + 0.5 * h));
  }
  if(uWetness > 0.0 && n.y > 0.8){ base *= 1.0 - 0.18*uWetness; }
  float ndl = max(dot(n, uSunDir), 0.0);
  float sh = uShadowOn > 0.5 ? shadowAt() : 1.0;
  vec3 amb = mix(uGndAmb, uSkyAmb, n.y*0.5+0.5);
  vec3 lit = base * (amb + uSunCol * ndl * sh);
  lit *= mix(vec3(1.0), vec3(1.3, 0.92, 0.66), uDusk * 0.85);   // update 15: warm golden grade at dawn and dusk (one multiply, same on Low)
  // update 6: night flashlights, a soft warm pool on the ground around and just ahead of each player
  for(int i=0;i<2;i++){
    float k = uLampK[i];
    if(k > 0.0){
      vec2 c = uLamp[i].xy + uLamp[i].zw;
      float a = 1.0 - smoothstep(0.5, 14.0, length(vW.xz - c));   // update 15: bigger pool
      a = a * a * clamp(1.0 - (vW.y - 2.5) / 9.0, 0.2, 1.0);
      lit += (base * vec3(1.0, 0.93, 0.8) + vec3(0.025, 0.022, 0.018)) * a * k;
    }
  }
  // update 15: blue-ish glass with a little glow (windows of the tower, terminal, cabins, houses) turns warm yellow when it is dark
  // update 29: uLights = night, or the murk of a storm / snow / fog: windows and lamps glow and are not swallowed by the fog
  float LT = max(uNight, uLights);
  float win = step(0.28, emi) * step(emi, 0.75) * step(vCol.r + 0.06, vCol.b);
  vec3 glowCol = mix(vCol, vec3(0.98, 0.74, 0.36), win * LT);
  lit += glowCol * emi * (0.25 + LT * 1.6) * (1.0 + win * LT * 0.4);
  lit = mix(lit, uOver.rgb, uOver.a);
  float d = length(vW.xz - uFocus.xz);
  float lk = smoothstep(0.2, 0.6, emi) * (0.4 + 0.6 * LT);
  float f = smoothstep(uFog.x, uFog.y, d) * (1.0 - max(min(emi, 1.0) * 0.75, lk));
  outCol = vec4(mix(lit, uFogCol, f), 1.0);
}`;

// textured, self-lit quads for airfield signs (lit from inside at night like real signs)
const TEX_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUV; layout(location=2) in vec3 aNrm;
uniform mat4 uVP; out vec2 vUV; out vec3 vW; out vec3 vN;
void main(){ vUV = aUV; vW = aPos; vN = aNrm; gl_Position = uVP * vec4(aPos,1.0); }`;
const TEX_FS = `#version 300 es
precision mediump float; in vec2 vUV; in vec3 vW; in vec3 vN; uniform sampler2D uTex;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyAmb; uniform float uNight; uniform vec3 uFogCol; uniform vec2 uFog; uniform vec3 uFocus; out vec4 o;
void main(){ vec3 c = texture(uTex, vUV).rgb; vec3 n = normalize(vN);
  vec3 lit = c * (uSkyAmb + uSunCol * max(dot(n, uSunDir), 0.0) * 0.8) + c * uNight * 0.9;
  float f = smoothstep(uFog.x, uFog.y, length(vW.xz - uFocus.xz)) * (1.0 - uNight * 0.6);
  o = vec4(mix(lit, uFogCol, f), 1.0); }`;

const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uLightVP; uniform mat4 uModel;
void main(){ gl_Position = uLightVP * uModel * vec4(aPos,1.0); }`;
const DEPTH_FS = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;

const SKY_VS = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.,-1.), vec2(3.,-1.), vec2(-1.,3.));
out float vY; void main(){ vec2 p = P[gl_VertexID]; vY = p.y*0.5+0.5; gl_Position = vec4(p,0.999,1.); }`;
const SKY_FS = `#version 300 es
precision mediump float; in float vY; uniform vec3 uTop; uniform vec3 uBot; out vec4 o;
void main(){ float t = smoothstep(0.0, 1.0, vY); o = vec4(mix(uBot, uTop, t), 1.0); }`;

const PART_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; uniform float uSize;
void main(){ gl_Position = uVP * vec4(aPos,1.0); gl_PointSize = uSize; }`;
const PART_FS = `#version 300 es
precision mediump float; uniform vec4 uCol; uniform float uRound; out vec4 o;
void main(){
  float r = length(gl_PointCoord-0.5);
  if(uRound>1.5){ if(r>0.5) discard; float a = 1.0 - r*2.0; o = vec4(uCol.rgb, uCol.a * a * a); return; }
  if(uRound>0.5 && r>0.5) discard; o = uCol; }`;

// a logarithmic-depth copy of a program: the vertex shader passes 1 + w, the fragment shader writes its log as depth
function logify(vs, fs) {
  const head = (src, decl) => src.replace('#version 300 es\n', '#version 300 es\n' + decl + '\n');
  const v = head(vs, 'out highp float vLogW;'), k = v.lastIndexOf('}');
  const V = v.slice(0, k) + ' vLogW = 1.0 + gl_Position.w; ' + v.slice(k);
  const F = head(fs, 'in highp float vLogW; uniform highp float uLogC;').replace('void main(){', 'void main(){ gl_FragDepth = log2(vLogW) * uLogC; ');
  return [V, F];
}
function compile(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, stencil: false, desynchronized: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not available on this browser.');
    this.gl = gl;
    this.main = compile(gl, MAIN_VS, MAIN_FS);
    this.depth = compile(gl, DEPTH_VS, DEPTH_FS);
    this.sky = compile(gl, SKY_VS, SKY_FS);
    this.part = compile(gl, PART_VS, PART_FS);
    this.texp = compile(gl, TEX_VS, TEX_FS);
    // build 3c: logarithmic-depth variants, used only by the opening cutscene (F.logDepth). Depth precision is then
    // about the same relative to distance from 0.05 to 6000 units, so nothing in the shot z-fights. The game keeps
    // the plain programs (and their early depth test).
    this.mainL = compile(gl, ...logify(MAIN_VS, MAIN_FS));
    this.partL = compile(gl, ...logify(PART_VS, PART_FS));
    this.texpL = compile(gl, ...logify(TEX_VS, TEX_FS));
    this.texVao = gl.createVertexArray(); this.texBufs = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()]; this.texCount = 0;
    this.tex = gl.createTexture();
    this.skyVao = gl.createVertexArray();
    this.partVao = gl.createVertexArray();
    this.partBuf = gl.createBuffer();
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.setShadowSize(2048);
    this.shadowsEnabled = true;
    this.stats = { draws: 0 };
  }
  setShadowSize(size) {
    const gl = this.gl;
    if (this.shadowTex) { gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo); }
    this.shadowSize = size;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  mesh(mb) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const bufs = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
    const m = { vao, bufs, count: 0 };
    this.updateMesh(m, mb);
    return m;
  }
  updateMesh(m, mb) {
    const gl = this.gl;
    gl.bindVertexArray(m.vao);
    const data = [[mb.p, 3], [mb.n, 3], [mb.c, 3], [mb.e, 1]];
    data.forEach(([arr, size], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.bufs[i]);
      gl.bufferData(gl.ARRAY_BUFFER, arr instanceof Float32Array ? arr : new Float32Array(arr), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    });
    gl.bindVertexArray(null);
    m.count = mb.p.length / 3;
    return m;
  }
  // signs: positions/uvs/normals arrays + a canvas atlas
  setSigns(pos, uv, nrm, canvas) {
    const gl = this.gl;
    gl.bindVertexArray(this.texVao);
    [[pos, 3], [uv, 2], [nrm, 3]].forEach(([arr, n], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.texBufs[i]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0);
    });
    gl.bindVertexArray(null);
    this.texCount = pos.length / 3;
    if (canvas) {
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
  }
  freeMesh(m) {
    if (!m) return;
    const gl = this.gl;
    m.bufs.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(m.vao);
  }
  resize(w, h, dpr) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.dpr = dpr;
  }
  render(F) {
    const gl = this.gl;
    this.stats.draws = 0;
    gl.disable(gl.CULL_FACE);
    const LOG = !!F.logDepth, logC = LOG ? 1 / Math.log2((F.logFar || 6000) + 1) : 0;
    const MAINP = LOG ? this.mainL : this.main, PARTP = LOG ? this.partL : this.part, TEXP = LOG ? this.texpL : this.texp;
    // --- shadow pass
    const useShadow = this.shadowsEnabled && F.shadowOn;
    if (useShadow) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p);
      gl.uniformMatrix4fv(this.depth.u.uLightVP, false, F.lightVP);
      if (F.shadowSlope) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(F.shadowSlope, F.shadowSlope * 2); }   // cutscene: slope-scaled bias, no acne on grazing dusk light
      for (const it of F.items) {
        if (it.shadow === false || it.xray || !it.mesh || !it.mesh.count) continue;
        gl.uniformMatrix4fv(this.depth.u.uModel, false, it.m);
        gl.bindVertexArray(it.mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count);
        this.stats.draws++;
      }
      if (F.shadowSlope) gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // --- main pass
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(F.skyBot[0], F.skyBot[1], F.skyBot[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.sky.p);
    gl.uniform3fv(this.sky.u.uTop, F.skyTop); gl.uniform3fv(this.sky.u.uBot, F.skyBot);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    const P = MAINP;
    gl.useProgram(P.p);
    if (LOG) gl.uniform1f(P.u.uLogC, logC);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(P.u.uShadow, 0);
    gl.uniformMatrix4fv(P.u.uVP, false, F.vp);
    gl.uniformMatrix4fv(P.u.uLightVP, false, F.lightVP);
    gl.uniform3fv(P.u.uSunDir, F.sunDir); gl.uniform3fv(P.u.uSunCol, F.sunCol);
    gl.uniform3fv(P.u.uSkyAmb, F.skyAmb); gl.uniform3fv(P.u.uGndAmb, F.gndAmb);
    gl.uniform3fv(P.u.uFogCol, F.fogCol); gl.uniform2f(P.u.uFog, F.fogNear, F.fogFar);
    gl.uniform3fv(P.u.uFocus, F.focus); gl.uniform1f(P.u.uNight, F.night);
    gl.uniform1f(P.u.uShadowOn, useShadow ? 1 : 0); gl.uniform1f(P.u.uSnow, F.snow || 0);
    gl.uniform1f(P.u.uWetness, F.wet || 0); gl.uniform1f(P.u.uDusk, F.dusk || 0);
    gl.uniform4fv(P.u.uSeason, F.season || [0, 0, 0, 0]); gl.uniform1f(P.u.uFall, F.fall || 0); gl.uniform1f(P.u.uFrost, F.frost || 0);
    if (P.u.uLights) gl.uniform1f(P.u.uLights, F.lights || 0);   // update 29
    if (P.u.uBlanket) gl.uniform1f(P.u.uBlanket, F.blanket || 0);
    const LK = F.lampK || [0, 0];
    if (P.u['uLamp[0]']) gl.uniform4fv(P.u['uLamp[0]'], F.lamps || new Float32Array(8));
    if (P.u.uLampK) gl.uniform2f(P.u.uLampK, LK[0], LK[1]);
    const one = [1, 1, 1], none = [0, 0, 0, 0];
    for (const it of F.items) {
      if (!it.mesh || !it.mesh.count || it.xray || it.ghost) continue;
      gl.uniformMatrix4fv(P.u.uModel, false, it.m);
      gl.uniform3fv(P.u.uTint, it.tint || one);
      gl.uniform4fv(P.u.uOver, it.over || none);
      if (P.u.uSnowK) gl.uniform1f(P.u.uSnowK, it.blanket ? 1 : 0);   // update 29: only the ground, trees and buildings take the winter blanket
      gl.bindVertexArray(it.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count);
      this.stats.draws++;
    }
    // update 28: x-ray pass: things flagged `xray` ([r,g,b]) are redrawn on top of everything as a soft see-through silhouette
    let xr = 0; for (const it of F.items) if (it.xray && it.mesh && it.mesh.count) xr++;
    if (xr) {
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND);
      gl.blendColor(0, 0, 0, 0.42); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      for (const it of F.items) {
        if (!it.xray || !it.mesh || !it.mesh.count) continue;
        gl.uniformMatrix4fv(P.u.uModel, false, it.m);
        gl.uniform3fv(P.u.uTint, one);
        gl.uniform4f(P.u.uOver, it.xray[0], it.xray[1], it.xray[2], 0.85);
        gl.bindVertexArray(it.mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count);
        this.stats.draws++;
      }
      gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    }
    // Meadowfield Zombies: `ghost` ([r,g,b]) items (players, zombies). First, against the scenery's depth only, a soft
    // silhouette wherever scenery hides them (depth GREATER); then they are drawn normally on top, so the silhouette is
    // only left where a hangar or a terminal wall is really in the way.
    let gh = 0; for (const it of F.items) if (it.ghost && it.mesh && it.mesh.count) gh++;
    if (gh) {
      gl.depthMask(false); gl.depthFunc(gl.GREATER); gl.enable(gl.BLEND);
      gl.blendColor(0, 0, 0, 0.5); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      for (const it of F.items) {
        if (!it.ghost || !it.mesh || !it.mesh.count) continue;
        gl.uniformMatrix4fv(P.u.uModel, false, it.m);
        gl.uniform3fv(P.u.uTint, one);
        gl.uniform4f(P.u.uOver, it.ghost[0], it.ghost[1], it.ghost[2], 0.9);
        gl.bindVertexArray(it.mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count);
        this.stats.draws++;
      }
      gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.depthMask(true);
      for (const it of F.items) {
        if (!it.ghost || !it.mesh || !it.mesh.count) continue;
        gl.uniformMatrix4fv(P.u.uModel, false, it.m);
        gl.uniform3fv(P.u.uTint, it.tint || one);
        gl.uniform4fv(P.u.uOver, it.over || none);
        if (P.u.uSnowK) gl.uniform1f(P.u.uSnowK, 0);
        gl.bindVertexArray(it.mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count);
        this.stats.draws++;
      }
    }
    // signs
    if (this.texCount) {
      const T = TEXP;
      gl.useProgram(T.p);
      if (LOG) gl.uniform1f(T.u.uLogC, logC);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(T.u.uTex, 1);
      gl.uniformMatrix4fv(T.u.uVP, false, F.vp);
      gl.uniform3fv(T.u.uSunDir, F.sunDir); gl.uniform3fv(T.u.uSunCol, F.sunCol); gl.uniform3fv(T.u.uSkyAmb, F.skyAmb);
      gl.uniform1f(T.u.uNight, F.night); gl.uniform3fv(T.u.uFogCol, F.fogCol); gl.uniform2f(T.u.uFog, F.fogNear, F.fogFar); gl.uniform3fv(T.u.uFocus, F.focus);
      gl.bindVertexArray(this.texVao);
      gl.drawArrays(gl.TRIANGLES, 0, this.texCount);
      gl.activeTexture(gl.TEXTURE0);
    }
    // particles
    if (F.particles) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      const PT = PARTP;
      gl.useProgram(PT.p);
      if (LOG) gl.uniform1f(PT.u.uLogC, logC);
      gl.uniformMatrix4fv(PT.u.uVP, false, F.vp);
      gl.bindVertexArray(this.partVao);
      for (const pt of F.particles) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
        gl.bufferData(gl.ARRAY_BUFFER, pt.data, gl.DYNAMIC_DRAW);
        gl.uniform4fv(PT.u.uCol, pt.color);
        gl.uniform1f(PT.u.uSize, (pt.size || 2) * (this.dpr || 1));
        gl.uniform1f(PT.u.uRound, pt.mode === 'glow' ? 2 : pt.mode === 'points' ? 1 : 0);
        if (pt.mode === 'glow') gl.blendFunc(gl.SRC_ALPHA, gl.ONE); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(pt.mode === 'lines' ? gl.LINES : gl.POINTS, 0, pt.data.length / 3);
      }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }
}
