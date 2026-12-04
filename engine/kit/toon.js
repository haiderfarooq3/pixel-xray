// pixel-xray materials: a posterized toon ramp (4 bands, ordered dithering on the pixel grid), a hard toon
// specular, a fake chrome band for metals, a rim light, and an x-ray mode that turns any part into tinted
// glass with a bright rim (optionally with a scan line that sweeps across the part).
// Colours are plain sRGB numbers: ColorManagement is switched off by the runtime.
import * as THREE from 'three';
import { clamp } from './core.js';

// uniforms every toon material shares (the runtime sets them per frame)
export const SHARED = {
  uSS: { value: 4 },                                  // hi-res pixels per pixel-grid pixel
  uKey: { value: new THREE.Vector3(-0.45, 0.75, 0.55).normalize() }, // key light, view space
  uFogCol: { value: new THREE.Color('#141833') },
  uFog: { value: new THREE.Vector2(40, 80) },          // near, far (view distance)
  uDither: { value: 0.45 },
  uKeyPos: { value: new THREE.Vector3(-3.5, 4.5, 2.5) },     // a point light (view space) so flat faces get a gradient
  uPoint: { value: 0.55 },
};

const VERT = /* glsl */`
varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec2 vUv;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * wp;
  vN = normalize(normalMatrix * normal); vV = -mv.xyz; vW = wp.xyz; vUv = uv;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; uniform vec3 cSpec; uniform vec3 cRim;
uniform float uSpec; uniform float uMetal; uniform float uRim; uniform float uFlat;
uniform float uSS; uniform vec3 uKey; uniform vec3 uKeyPos; uniform float uPoint; uniform vec3 uFogCol; uniform vec2 uFog; uniform float uDither;
uniform sampler2D uMap; uniform float uUseMap;
uniform vec3 uEmisCol; uniform float uEmit; uniform float uFlash;
uniform float uXray; uniform vec3 uGlass; uniform float uGlassA; uniform float uRimA;
uniform float uScan; uniform vec3 uScanAxis; uniform vec2 uScanRange; uniform vec3 uScanCol;
uniform float uOpacity;
varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec2 vUv;
float bayer4(vec2 p){
  vec2 q = mod(p, 4.0); int x = int(q.x), y = int(q.y);
  int M[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return (float(M[y*4+x]) + 0.5) / 16.0;
}
void main(){
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(vV); vec3 L = normalize(mix(normalize(uKey), normalize(uKeyPos + vV), uPoint));
  vec2 g = floor(gl_FragCoord.xy / uSS);
  float th = bayer4(g) - 0.5;
  float lam = dot(N, L) * 0.5 + 0.5;
  float v = mix(lam, 0.66, uFlat);
  if (uMetal > 0.0) { // chrome: a bright band up top, a dark band across the middle, a mid band below
    float e = N.y * 0.5 + 0.5 + N.x * 0.12;
    float m = e > 0.66 ? 0.95 : e > 0.47 ? 0.22 : 0.58;
    v = mix(v, m * 0.7 + lam * 0.3, uMetal);
  }
  float q = clamp(v * 4.0 + th * uDither, 0.0, 3.999);
  int band = int(floor(q));
  vec3 col = band == 0 ? c0 : band == 1 ? c1 : band == 2 ? c2 : c3;
  if (uUseMap > 0.5) { vec4 tx = texture2D(uMap, vUv); float k = band == 0 ? 0.52 : band == 1 ? 0.74 : band == 2 ? 1.0 : 1.12; col = mix(col, tx.rgb * k, tx.a); }
  if (uSpec > 0.0) { float sp = pow(max(dot(reflect(-L, N), V), 0.0), 18.0); if (sp + th * 0.25 > 1.0 - uSpec * 0.5) col = cSpec; }
  float fr = 1.0 - max(dot(N, V), 0.0);
  if (uRim > 0.0 && fr + th * 0.12 > 0.78 && N.y > -0.2) col = mix(col, cRim, uRim);
  col = mix(col, uEmisCol, uEmit);
  col = mix(col, vec3(1.0), uFlash);
  float a = uOpacity;
  float xr = uXray; bool line = false;
  if (uScan > 0.0) {
    float s = (dot(vW, uScanAxis) - uScanRange.x) / max(1e-4, uScanRange.y - uScanRange.x);
    float edge = s - (uScan * 1.08 - 0.04);
    xr = edge < 0.0 ? 1.0 : 0.0;
    if (abs(edge) < 0.022) line = true;
  }
  if (xr > 0.0) {
    float f2 = pow(fr, 2.2);
    vec3 gc = uGlass * (0.78 + 0.32 * lam) + vec3(0.45) * f2;
    float ga = uGlassA + f2 * uRimA;
    if (fr + th * 0.08 > 0.86) { gc = mix(gc, vec3(0.93, 0.96, 1.0), 0.8); ga = max(ga, 0.85); }
    col = mix(col, gc, xr); a = mix(a, ga, xr);
  }
  if (line) { col = uScanCol; a = 1.0; }
  float fd = clamp((length(vV) - uFog.x) / max(1e-3, uFog.y - uFog.x), 0.0, 1.0);
  col = mix(col, uFogCol, fd);
  gl_FragColor = vec4(col, a);
}`;

const NAVY = new THREE.Color('#252447'), DEEP = new THREE.Color('#16132c'), WARM = new THREE.Color('#fff4dc');
const mixc = (a, b, k) => a.clone().lerp(b, k);

// toon(colour, opts): opts = { shade, deep, light, spec 0..1, specColor, metal 0..1, rim 0..1, rimColor, map, flat 0..1,
//   glass (xray tint), glassA, rimA, opacity, side, emissive }
export function toon(color = '#cccccc', o = {}) {
  const base = new THREE.Color(color);
  const c2 = base, c1 = o.shade ? new THREE.Color(o.shade) : mixc(base, NAVY, 0.38), c0 = o.deep ? new THREE.Color(o.deep) : mixc(base, DEEP, 0.62), c3 = o.light ? new THREE.Color(o.light) : mixc(base, WARM, 0.36);
  const u = {
    c0: { value: c0 }, c1: { value: c1 }, c2: { value: c2 }, c3: { value: c3 },
    cSpec: { value: new THREE.Color(o.specColor || '#ffffff') }, cRim: { value: new THREE.Color(o.rimColor || mixc(base, WARM, 0.6)) },
    uSpec: { value: o.spec ?? 0 }, uMetal: { value: o.metal ?? 0 }, uRim: { value: o.rim ?? 0.35 }, uFlat: { value: o.flat ?? 0 },
    uMap: { value: o.map || null }, uUseMap: { value: o.map ? 1 : 0 },
    uEmisCol: { value: new THREE.Color(o.emissive || '#fff3b0') }, uEmit: { value: 0 }, uFlash: { value: 0 },
    uXray: { value: 0 }, uGlass: { value: new THREE.Color(o.glass || '#93a8e0') }, uGlassA: { value: o.glassA ?? 0.16 }, uRimA: { value: o.rimA ?? 0.7 },
    uScan: { value: 0 }, uScanAxis: { value: new THREE.Vector3(0, 1, 0) }, uScanRange: { value: new THREE.Vector2(-1, 1) }, uScanCol: { value: new THREE.Color(o.scanColor || '#bff4ff') },
    uOpacity: { value: o.opacity ?? 1 },
    uSS: SHARED.uSS, uKey: SHARED.uKey, uKeyPos: SHARED.uKeyPos, uPoint: SHARED.uPoint, uFogCol: SHARED.uFogCol, uFog: SHARED.uFog, uDither: SHARED.uDither,
  };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: o.side || THREE.FrontSide, transparent: (o.opacity ?? 1) < 1 });
  m.userData.toon = true; m.userData.baseOpacity = o.opacity ?? 1; m.userData.xray0 = o.xray ?? 0;
  return m;
}
// flat unlit colour (glows, LEDs, screens); still fogged and pixel-composited
export function flat(color = '#ffffff', o = {}) { return toon(color, { flat: 1, shade: color, deep: color, light: color, rim: 0, ...o }); }

// id material for the outline pass: (id low, id high, class) with class 1 = "never outline around me"
const ID_VERT = /* glsl */`void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ID_FRAG = /* glsl */`uniform vec3 uId; void main(){ gl_FragColor = vec4(uId, 1.0); }`;
export function idMaterial(id, cls = 0, side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({ uniforms: { uId: { value: new THREE.Vector3((id % 256) / 255, Math.floor(id / 256) / 255, cls) } }, vertexShader: ID_VERT, fragmentShader: ID_FRAG, side });
}
export { clamp };


