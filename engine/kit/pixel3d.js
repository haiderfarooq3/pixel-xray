// pixel-xray renderer: the 3D scene is drawn at SS x the pixel grid with the toon materials, an id pass marks
// every part, and one composite pass box-averages each SS x SS block down to a single grid pixel and draws a
// 1-pixel outline wherever a nearer part (or a big depth jump) sits next to it. Averaging the block keeps
// edges stable while the camera moves (less pixel shimmer than rendering straight at the grid size).
import * as THREE from 'three';
import { SHARED, idMaterial } from './toon.js';

const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const QUAD_VERT = /* glsl */`void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BG_FRAG = /* glsl */`
uniform vec3 uTop; uniform vec3 uBot; uniform vec2 uGrid; uniform float uSS; uniform float uBands; uniform vec3 uGlow; uniform vec2 uGlowAt; uniform float uGlowR;
float bayer4(vec2 p){ vec2 q = mod(p, 4.0); int x = int(q.x), y = int(q.y); int M[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(M[y*4+x]) + 0.5) / 16.0; }
void main(){
  vec2 g = floor(gl_FragCoord.xy / uSS);
  float k = g.y / uGrid.y;
  float d = length((g - uGlowAt * uGrid) / uGrid.y) / max(1e-3, uGlowR);
  float glow = clamp(1.0 - d, 0.0, 1.0);
  float v = clamp(k + glow * 0.0, 0.0, 1.0) * (uBands - 1.0) + (bayer4(g) - 0.5) * 0.9;
  float b = clamp(floor(v + 0.5), 0.0, uBands - 1.0) / (uBands - 1.0);
  vec3 col = mix(uBot, uTop, b);
  float gb = floor(glow * glow * 3.0 + (bayer4(g + 1.0) - 0.5) * 0.9 + 0.5) / 3.0;
  col = mix(col, uGlow, clamp(gb, 0.0, 1.0) * 0.55);
  gl_FragColor = vec4(col, 1.0);
}`;

const COMP_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tCol; uniform sampler2D tId; uniform sampler2D tDepth;
uniform vec2 uHi; uniform float uNear; uniform float uFar; uniform vec3 uOutCol; uniform float uOutK; uniform float uCrease;
float lin(float d){ float z = d * 2.0 - 1.0; return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear)); }
void main(){
  vec2 base = floor(gl_FragCoord.xy) * float(SS);
  vec3 acc = vec3(0.0); float edge = 0.0;
  for (int j = 0; j < SS; j++) for (int i = 0; i < SS; i++) {
    vec2 p = base + vec2(float(i) + 0.5, float(j) + 0.5);
    ivec2 ip = ivec2(p);
    acc += texelFetch(tCol, ip, 0).rgb;
    vec4 id = texelFetch(tId, ip, 0);
    float d = lin(texelFetch(tDepth, ip, 0).r);
    float e = 0.0;
    for (int k = 0; k < 4; k++) {
      vec2 o = k == 0 ? vec2(float(SS), 0.0) : k == 1 ? vec2(-float(SS), 0.0) : k == 2 ? vec2(0.0, float(SS)) : vec2(0.0, -float(SS));
      ivec2 iq = clamp(ivec2(p + o), ivec2(0), ivec2(uHi) - 1);
      vec4 idn = texelFetch(tId, iq, 0);
      float dn = lin(texelFetch(tDepth, iq, 0).r);
      bool other = abs(idn.r - id.r) > 0.002 || abs(idn.g - id.g) > 0.002 || abs(idn.a - id.a) > 0.5;
      if (other) { if (idn.a > 0.5 && idn.b < 0.5 && dn < d * 0.997) e = 1.0; }
      else if (id.a > 0.5 && dn < d * (1.0 - uCrease)) e = max(e, 0.7);
    }
    edge += e;
  }
  float n = float(SS * SS);
  acc /= n; edge /= n;
  gl_FragColor = vec4(mix(acc, uOutCol, clamp(edge * uOutK, 0.0, 1.0)), 1.0);
}`;

export function makePixelRenderer({ canvas, gridW, gridH, ss = 4 }) {
  THREE.ColorManagement.enabled = false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(gridW, gridH, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false; renderer.sortObjects = true;
  const HW = gridW * ss, HH = gridH * ss;
  SHARED.uSS.value = ss;
  const opts = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
  const rtCol = new THREE.WebGLRenderTarget(HW, HH, { ...opts, depthBuffer: true });
  const depthTex = new THREE.DepthTexture(HW, HH); depthTex.type = THREE.UnsignedIntType; depthTex.minFilter = depthTex.magFilter = THREE.NearestFilter;
  const rtId = new THREE.WebGLRenderTarget(HW, HH, { ...opts, depthBuffer: true, depthTexture: depthTex });
  const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bgU = { uTop: { value: new THREE.Color('#2a3160') }, uBot: { value: new THREE.Color('#0f1229') }, uGrid: { value: new THREE.Vector2(gridW, gridH) }, uSS: SHARED.uSS, uBands: { value: 6 }, uGlow: { value: new THREE.Color('#3a4486') }, uGlowAt: { value: new THREE.Vector2(0.5, 0.55) }, uGlowR: { value: 0.0 } };
  const bgScene = new THREE.Scene(); bgScene.add(new THREE.Mesh(TRI, new THREE.ShaderMaterial({ uniforms: bgU, vertexShader: QUAD_VERT, fragmentShader: BG_FRAG, depthTest: false, depthWrite: false })));
  const compU = { tCol: { value: rtCol.texture }, tId: { value: rtId.texture }, tDepth: { value: depthTex }, uHi: { value: new THREE.Vector2(HW, HH) }, uNear: { value: 0.05 }, uFar: { value: 100 }, uOutCol: { value: new THREE.Color('#0b0c1d') }, uOutK: { value: 1.0 }, uCrease: { value: 0.035 } };
  const compScene = new THREE.Scene(); compScene.add(new THREE.Mesh(TRI, new THREE.ShaderMaterial({ uniforms: compU, vertexShader: QUAD_VERT, fragmentShader: COMP_FRAG, defines: { SS: ss }, depthTest: false, depthWrite: false })));
  let nextId = 1;
  const meshes = [];
  // give every mesh under `root` an id; meshes of one part share it, so they never outline each other
  function register(root, { cls = 0, shareId = true } = {}) {
    const pid = nextId++;
    root.traverse((m) => {
      if (!m.isMesh) return;
      const id = shareId ? pid : nextId++;
      m.userData.idMat = idMaterial(id, cls, m.material.side);
      meshes.push(m);
    });
  }
  function render(scene, camera, look = {}) {
    if (look.bgTop) bgU.uTop.value.set(look.bgTop); if (look.bgBot) bgU.uBot.value.set(look.bgBot);
    if (look.glow) { bgU.uGlow.value.set(look.glow.color || '#3a4486'); bgU.uGlowAt.value.set(look.glow.x ?? 0.5, 1 - (look.glow.y ?? 0.45)); bgU.uGlowR.value = look.glow.r ?? 0.5; } else bgU.uGlowR.value = 0;
    compU.uNear.value = camera.near; compU.uFar.value = camera.far; compU.uOutCol.value.set(look.outline || '#0b0c1d'); compU.uOutK.value = look.outlineK ?? 1;
    // pass 1: colour
    renderer.setRenderTarget(rtCol); renderer.clear(true, true, true);
    renderer.render(bgScene, cam2); renderer.clearDepth(); renderer.render(scene, camera);
    // pass 2: ids of the solid parts (see-through parts are left out, so the parts inside keep their outlines)
    const saved = [];
    for (const m of meshes) {
      const mat = m.material, u = mat.uniforms;
      const solid = m.visible && !m.userData.noId && (!u || (u.uXray.value < 0.5 && u.uScan.value === 0 && u.uOpacity.value > 0.98));
      saved.push([m, mat, m.visible]);
      if (solid) m.material = m.userData.idMat; else m.visible = false;
    }
    const bg = scene.background; scene.background = null; scene.overrideMaterial = null;
    renderer.setRenderTarget(rtId); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, true); renderer.render(scene, camera);
    for (const [m, mat, vis] of saved) { m.material = mat; m.visible = vis; }
    scene.background = bg;
    // pass 3: box-average + outline, straight onto the grid-sized canvas
    renderer.setRenderTarget(null); renderer.clear(true, true, true); renderer.render(compScene, cam2);
  }
  return { renderer, render, register, gridW, gridH, ss };
}

