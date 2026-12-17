"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/* ============================================================
   RÉGLAGES
   ============================================================ */

const FRONT_COLOR: [number, number, number] = [1.0, 0.1, 0.16];
const BACK_COLOR: [number, number, number] = [0.58, 0.015, 0.28];

const SPEED = 0.18;
const RIBBONS = 6; // le nombre de cordes (6 = une guitare). Minimum 2.
const INTENSITY = 1.0;
const SCROLL_REACTIVE = true;

// Calme des cordes au repos : 0 = parfaitement droites, 1 = ondulent
// comme les anciens rubans.
const CALM = 0.35;

// Feu tout au fond : 0 = aucun, 1 = très discret, 2 = plus visible.
const FIRE = 1;

// Les cordes se font vibrer toutes seules de temps en temps, pour attirer
// l'oeil (une corde, et parfois un accord en arpège).
const AUTO_PLUCK = true;

// Son de guitare quand on gratte une corde (mis à zéro par défaut : un son
// qui part tout seul sur un portfolio surprend). Le son ne démarre qu'après
// un premier clic ou tap de l'utilisateur.
const SOUND = false;

const QUALITY = 0.78;
const MAX_DPR = 1.75;
const MAX_FPS = 120; // 0 = aucun plafond (suit l'ecran)

const PULSE_TIME = 2.0; // duree de l'onde de choc de navigation (secondes)

const MODES = 4; // harmoniques calculées par corde (le shader en lit 4)
const TAU = Math.PI * 2;

/* ============================================================
   SHADERS (ASCII uniquement)
   ============================================================ */

const VERT = `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = `
uniform vec2 u_res;
uniform float u_time;
uniform float u_scroll;
uniform float u_intensity;
uniform vec3 u_front;
uniform vec3 u_back;
uniform vec2 u_mouse;
uniform float u_pT;    // onde de choc : 0 = debut, 1 = terminee
uniform vec2 u_pPos;   // origine de l'onde (0..1)
uniform float u_heat;  // chaleur : les cordes qui vibrent attisent le feu

const int N = ${RIBBONS};
const float CALM = ${CALM.toFixed(3)};
const float FIRE_K = ${FIRE.toFixed(2)};
const float PI = 3.14159265;

// vibration de chaque corde : amplitude des modes 1 a 4 (en hauteur d'ecran)
uniform vec4 u_str[N];
// enveloppe de la vibration (grossit quand on gratte, s'eteint ensuite)
uniform float u_env[N];

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float pow7(float v) {
  float v2 = v * v;
  float v4 = v2 * v2;
  return v4 * v2 * v;
}

float pow8(float v) {
  float v2 = v * v;
  float v4 = v2 * v2;
  return v4 * v4;
}

float particles(
  vec2 uv, float aspect, float time, float shift,
  float cells, float velocity, float radius
) {
  vec2 grid = vec2(uv.x * aspect, uv.y) * cells;
  grid.y -= time * velocity + shift;

  vec2 id = floor(grid);
  vec2 f = fract(grid) - 0.5;

  float r = hash12(id);
  if (r < 0.78) return 0.0;

  float r2 = hash12(id + 17.31);
  vec2 off = (vec2(r2, fract(r2 * 7.13)) - 0.5) * 0.5;
  off.x += sin(time * 0.7 + r * 50.0) * 0.035;

  float dist = length(f - off);
  float glow = exp(-(dist * dist) / (radius * radius));
  float twinkle = 0.65 + 0.35 * sin(time * 1.3 + r * 60.0);

  return glow * twinkle * (0.35 + r2 * 0.65);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return v;
}

// langues de feu : elles montent du bas de l'ecran et ondulent.
// heat (0..1) : le feu monte plus haut quand les cordes vibrent.
float fire(vec2 uv, float aspect, float t, float heat) {
  float h = uv.y;
  vec2 p = vec2(uv.x * aspect * 2.4, h * 2.2);
  float warp = vnoise(vec2(p.x * 1.3, p.y * 0.8 - t * 0.35)) - 0.5;
  p.x += warp * 0.9 * (0.4 + h);
  float n = fbm(vec2(p.x, p.y - t * 0.85));
  float shape = clamp(1.0 - h / (0.52 + heat * 0.16), 0.0, 1.0);
  float f = n * shape * 1.55 - 0.18 * h;
  return smoothstep(0.12, 0.85, f) * shape;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  float time = u_time;

  float px = uv.x * max(aspect, 1.6);

  // ---------- onde de choc de navigation ----------
  float pdist = length((uv - u_pPos) * vec2(aspect, 1.0));
  float pfade = 1.0 - u_pT;
  float pq = (pdist - u_pT * 1.7) * 7.0;
  float ring = exp(-pq * pq) * pfade * pfade;
  float ringWave = cos(pdist * 24.0 - u_pT * 18.0);

  // ---------- fond ----------
  vec3 color = mix(
    vec3(0.036, 0.002, 0.010),
    vec3(0.004, 0.000, 0.002),
    smoothstep(0.0, 1.0, uv.y)
  );

  float ambient = exp(-length((uv - vec2(0.52, 0.48)) * vec2(0.9, 1.5)) * 2.8);
  color += mix(u_back, u_front, 0.45) * ambient * 0.045;

  float md = length((uv - u_mouse) * vec2(aspect, 1.0));
  color += u_front * exp(-md * md * 8.0) * 0.035;

  // ---------- feu tout au fond (presque invisible) ----------
  float ft = time * 5.0;
  if (FIRE_K > 0.0 && uv.y < 0.68) {
    float fl = fire(uv, aspect, ft, u_heat);
    vec3 fcol = mix(
      vec3(0.42, 0.02, 0.0),
      vec3(1.0, 0.30, 0.04),
      smoothstep(0.1, 0.7, fl)
    );
    fcol = mix(fcol, vec3(1.0, 0.72, 0.22), smoothstep(0.65, 1.0, fl));
    color += fcol * fl * FIRE_K * (0.055 + u_heat * 0.11);
  }

  // braises qui montent
  float em = particles(
    uv + vec2(0.13, 0.0), aspect, ft * 0.6, u_scroll * 1.5, 23.0, 0.55, 0.045
  );
  color += vec3(1.0, 0.5, 0.15) * em * (1.0 - smoothstep(0.0, 0.75, uv.y)) * 0.16 * FIRE_K;

  // ---------- cordes ----------
  for (int i = 0; i < N; i++) {
    float fi = float(i);
    float depth = fi / max(float(N - 1), 1.0);   // 0 = grave (en bas), 1 = aigu (en haut)
    float seed = fi * 1.61803398875;
    float strength = mix(0.38, 1.0, depth);
    vec3 rc = mix(u_back, u_front, smoothstep(0.0, 1.0, depth));

    float x = px
      + u_mouse.x * (depth - 0.35) * 0.18
      + u_scroll * (0.25 + depth * 0.5);

    float a1 = x * 2.15 + time * 0.38 + seed;
    float mainWave = sin(a1) * 0.080;
    float slowWave = sin(x * 0.72 + time * 0.11 + seed * 2.7) * 0.050;
    float secondary = sin(x * 4.25 - time * 0.23 + seed * 2.1) * 0.032;

    float organic =
      sin(x * 1.3 + sin(x * 0.9 + time * 0.17 + seed * 4.0) * 2.2 + seed) * 0.022;

    // position de la corde au repos (presque droite)
    float baseCenter = 0.14 + depth * 0.71
      + (slowWave + mainWave + secondary + organic) * CALM
      + (u_mouse.y - 0.5) * 0.025 * depth
      + ring * ringWave * 0.04;

    // vibration : onde stationnaire, fixee aux deux bords de l'ecran,
    // comme une vraie corde (fondamentale + 3 harmoniques)
    float xs = clamp(uv.x, 0.0, 1.0);
    vec4 sc = u_str[i];
    float vib = sc.x * sin(PI * xs)
              + sc.y * sin(2.0 * PI * xs)
              + sc.z * sin(3.0 * PI * xs)
              + sc.w * sin(4.0 * PI * xs);
    float env = u_env[i];
    float center = baseCenter + vib;

    // une corde qui vibre vite se voit comme un fuseau flou
    float eh = max(env * (0.35 + 0.65 * sin(PI * xs)), 0.0005);
    float spindle = (1.0 - smoothstep(eh * 0.3, eh, abs(uv.y - baseCenter)))
                  * smoothstep(0.004, 0.025, env);
    color += rc * spindle * 0.15 * strength;

    // la corde s'illumine quand elle vibre
    float excite = 1.0 + env * 14.0;

    // les cordes graves sont plus epaisses
    float widthWave = sin(x * 1.85 - time * 0.16 + seed);
    float thick = mix(1.35, 0.62, depth);
    float width = max(
      (0.054 + widthWave * 0.018 + depth * 0.010) * thick * (1.0 + env * 2.5),
      0.022
    );

    float d = (uv.y - center) / width;
    float ad = abs(d);

    if (ad > 4.0) continue;

    vec3 hot = mix(rc, vec3(1.0, 0.78, 0.80), 0.52);

    float body = exp(-d * d * 1.45);
    float halo = exp(-d * d * 0.25);

    float es = mix(5.0, 10.0, depth);
    float e1 = (ad - 0.80) * es;
    float edge = exp(-e1 * e1);

    float e2 = (ad - 0.48) * 5.0;
    float innerEdge = exp(-e2 * e2);

    float pxH = width * u_res.y;
    float aa1 = smoothstep(3.5, 7.0, pxH * 0.185);
    float aa2 = smoothstep(3.5, 7.0, pxH * 0.286);

    float f1 = 0.5 + 0.5 * sin(d * 34.0 + sin(x * 3.2 + time * 0.30 + seed) * 3.5);
    float f2 = 0.5 + 0.5 * sin(d * 22.0 - sin(x * 2.3 - time * 0.24 + seed * 1.7) * 4.5);

    float silk = pow7(f1) * 0.62 * aa1 + pow8(f2) * 0.38 * aa2;
    silk *= 1.0 - smoothstep(0.18, 1.08, ad);

    float slope = cos(a1);
    float sheen = 0.65 + 0.70 * slope * slope;
    float topLight = 1.0 + 0.30 * clamp(d, -1.0, 1.0);

    float pinch = 0.5 - 0.5 * widthWave;
    float shimmer = 0.90 + 0.10 * sin(x * 7.0 + time * 1.05 + seed);
    float fg = 1.0 + depth * 0.35;
    float light = 0.75 + pinch * 0.35;

    // fil brillant au coeur de la corde
    float wire = exp(-d * d * 60.0);

    color += rc * body * 0.145 * strength * excite * shimmer * fg;
    color += rc * silk * 0.27 * strength * excite * light * sheen;
    color += hot * edge * 0.34 * strength * excite * sheen * topLight;
    color += hot * innerEdge * 0.055 * strength;
    color += hot * wire * 0.10 * strength * excite;
    color += rc * halo * 0.025 * strength;
  }

  // lueur de l'onde de choc
  color += mix(u_front, vec3(1.0, 0.70, 0.75), 0.4) * ring * 0.10;

  // ---------- particules ----------
  float pn = particles(uv, aspect, time, u_scroll * 3.4, 17.0, 0.70, 0.055);
  float pf = particles(uv + 0.37, aspect, time, u_scroll * 0.7, 7.0, 0.42, 0.105);
  vec3 pc = mix(u_front, vec3(1.0, 0.72, 0.76), 0.58);
  color += pc * (pn * 0.24 + pf * 0.055);

  // ---------- finitions ----------
  color *= u_intensity;
  color = 1.0 - exp(-color * 1.38);

  float vd = length((uv - 0.5) * vec2(1.0, 0.90));
  color *= mix(0.56, 1.0, 1.0 - smoothstep(0.30, 0.88, vd));

  color += (hash12(floor(gl_FragCoord.xy)) - 0.5) * 0.007;

  gl_FragColor = vec4(color, 1.0);
}
`;

/* ============================================================
   OUTILS
   ============================================================ */

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

type Spring = { v: number; vel: number };

// ressort amorti : la vitesse reste continue, meme quand la cible saute
// (bien plus doux qu'une simple interpolation exponentielle)
function spring(s: Spring, target: number, smoothTime: number, dt: number) {
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = s.v - target;
  const temp = (s.vel + omega * change) * dt;
  s.vel = (s.vel - omega * temp) * e;
  s.v = target + (change + temp) * e;
  return s.v;
}

/* ---------- physique des cordes ---------- */

// Notes d'une guitare : mi la ré sol si mi (de la plus grave à la plus aiguë)
const GUITAR_HZ = [82.41, 110, 146.83, 196, 246.94, 329.63];
const noteFreq = (i: number) =>
  RIBBONS === 6
    ? GUITAR_HZ[i]
    : 82.41 * Math.pow(2, (i * 24) / (Math.max(RIBBONS - 1, 1) * 12));

// fréquence de vibration VISIBLE de la fondamentale (Hz) : les cordes
// graves vibrent plus lentement. Les harmoniques sont des multiples.
const stringHz = (i: number) => 1.6 + 3.0 * (i / Math.max(RIBBONS - 1, 1));
const omegaOf = (i: number, k: number) => TAU * stringHz(i) * (k + 1);
// amortissement : les harmoniques s'éteignent plus vite que la fondamentale
const gammaOf = (i: number, k: number) =>
  (0.7 + 0.6 * (i / Math.max(RIBBONS - 1, 1))) * (1 + 0.9 * k);

/* ---------- son : une corde pincée (algorithme de Karplus-Strong) ---------- */

function ksBuffer(ctx: AudioContext, freq: number, seconds = 1.8) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, n, sr);
  const data = buf.getChannelData(0);
  const period = Math.max(2, Math.round(sr / freq));
  const line = new Float32Array(period);

  for (let i = 0; i < period; i++) line[i] = Math.random() * 2 - 1;
  // on adoucit un peu le bruit de départ : le son est plus rond
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < period; i++) line[i] = 0.5 * (line[i] + line[i - 1]);
  }

  let idx = 0;
  for (let i = 0; i < n; i++) {
    const a = line[idx];
    const b = line[(idx + 1) % period];
    line[idx] = 0.5 * (a + b) * 0.996;
    data[i] = a;
    idx = (idx + 1) % period;
  }
  // petit fondu de fin, sans clic
  const fade = Math.floor(sr * 0.06);
  for (let i = 0; i < fade; i++) data[n - 1 - i] *= i / fade;
  return buf;
}

/* ============================================================
   COMPOSANT
   ============================================================ */

export default function Waves() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    /* ---------- renderer ---------- */

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "default",
      });
    } catch {
      return; // WebGL indisponible : le degrade CSS reste visible
    }
    renderer.setPixelRatio(1); // on gere nous-memes DPR * quality

    /* ---------- scene : un plan plein ecran ---------- */

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    let simTime = 12;

    const uniforms = {
      u_res: { value: new THREE.Vector2(1, 1) },
      u_time: { value: simTime },
      u_scroll: { value: 0 },
      u_intensity: { value: INTENSITY },
      u_front: { value: new THREE.Vector3(...FRONT_COLOR) },
      u_back: { value: new THREE.Vector3(...BACK_COLOR) },
      u_mouse: { value: new THREE.Vector2(0.5, 0.5) },
      u_pT: { value: 1 },
      u_pPos: { value: new THREE.Vector2(0.5, 0.5) },
      u_heat: { value: 0 },
      u_str: {
        value: Array.from({ length: RIBBONS }, () => new THREE.Vector4()),
      },
      u_env: { value: new Array<number>(RIBBONS).fill(0) },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });

    const geometry = new THREE.PlaneGeometry(2, 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);

    /* ---------- etat anime ---------- */

    let targetX = 0.5;
    let targetY = 0.5;
    let lastMove = -Infinity;

    const mouseXS: Spring = { v: 0.5, vel: 0 };
    const mouseYS: Spring = { v: 0.5, vel: 0 };
    const scrollS: Spring = {
      v: window.scrollY / (window.innerHeight || 1),
      vel: 0,
    };
    const boostS: Spring = { v: 0, vel: 0 };

    let pulseAge = 99;
    let pulseBoost = 0;

    const frontTarget = new THREE.Vector3(...FRONT_COLOR);
    const backTarget = new THREE.Vector3(...BACK_COLOR);

    let quality = QUALITY;
    let last = 0;
    let dtS = 1 / 60; // duree d'image lissee (supprime le jitter)
    let lastScrollY = window.scrollY;
    let revealed = false;

    /* ======================================================
       LES CORDES
       Chaque corde est un petit ensemble d'oscillateurs amortis,
       un par mode de vibration (fondamentale + harmoniques).
       q = déplacement, qv = vitesse de chaque mode.
       ====================================================== */

    const q: number[][] = Array.from({ length: RIBBONS }, () =>
      new Array<number>(MODES).fill(0)
    );
    const qv: number[][] = Array.from({ length: RIBBONS }, () =>
      new Array<number>(MODES).fill(0)
    );
    const lastPluck = new Array<number>(RIBBONS).fill(-1e9);
    let heatS = 0;

    // valeurs de la dernière image : elles servent à retrouver où la corde
    // se trouve réellement à l'écran (pour savoir si on l'a touchée)
    const cur = { mx: 0.5, my: 0.5, scroll: scrollS.v, t: simTime };

    // position de repos d'une corde : même formule que dans le shader
    const baseY = (i: number, x01: number, asp: number) => {
      const depth = i / Math.max(RIBBONS - 1, 1);
      const seed = i * 1.61803398875;
      const px = x01 * Math.max(asp, 1.6);
      const x =
        px + cur.mx * (depth - 0.35) * 0.18 + cur.scroll * (0.25 + depth * 0.5);
      const t = cur.t;
      const a1 = x * 2.15 + t * 0.38 + seed;
      const mainWave = Math.sin(a1) * 0.08;
      const slowWave = Math.sin(x * 0.72 + t * 0.11 + seed * 2.7) * 0.05;
      const secondary = Math.sin(x * 4.25 - t * 0.23 + seed * 2.1) * 0.032;
      const organic =
        Math.sin(x * 1.3 + Math.sin(x * 0.9 + t * 0.17 + seed * 4.0) * 2.2 + seed) *
        0.022;
      return (
        0.14 +
        depth * 0.71 +
        (slowWave + mainWave + secondary + organic) * CALM +
        (cur.my - 0.5) * 0.025 * depth
      );
    };

    // hauteur réelle de la corde en x (repos + vibration)
    const yAt = (i: number, x01: number, asp: number) => {
      let v = 0;
      for (let k = 0; k < MODES; k++) v += q[i][k] * Math.sin((k + 1) * Math.PI * x01);
      return baseY(i, x01, asp) + v;
    };

    /* ---------- son (facultatif) ---------- */

    let actx: AudioContext | null = null;
    let notes: AudioBuffer[] = [];

    const ensureAudio = () => {
      if (!SOUND || reduce) return;
      if (!actx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AC) return;
        actx = new AC();
        const ctx = actx;
        notes = Array.from({ length: RIBBONS }, (_, i) =>
          ksBuffer(ctx, noteFreq(i))
        );
      }
      if (actx.state === "suspended") void actx.resume();
    };

    const playNote = (i: number, h: number) => {
      if (!SOUND || !actx || actx.state !== "running" || !notes[i]) return;
      const src = actx.createBufferSource();
      src.buffer = notes[i];
      const g = actx.createGain();
      g.gain.value = Math.min(0.5, 0.12 + h * 3.2);
      src.connect(g);
      g.connect(actx.destination);
      src.start();
    };

    /* ---------- gratter une corde ---------- */

    // i : corde, p : endroit pincé (0..1 le long de la corde), h : hauteur
    // du pincement, dir : +1 vers le haut, -1 vers le bas.
    // Les amplitudes des modes viennent de la décomposition d'une corde
    // pincée en triangle : plus on pince près du centre, plus la
    // fondamentale domine ; près d'un bout, le son est plus riche.
    const pluck = (i: number, p: number, h: number, dir: number, audible: boolean) => {
      const pp = Math.min(Math.max(p, 0.08), 0.92);
      for (let k = 0; k < MODES; k++) {
        const kk = k + 1;
        const A =
          ((2 * h) / (kk * kk * Math.PI * Math.PI * pp * (1 - pp))) *
          Math.sin(kk * Math.PI * pp);
        q[i][k] = Math.max(-0.14, Math.min(0.14, q[i][k] + dir * A));
      }
      lastPluck[i] = performance.now();
      if (audible) playNote(i, h);
    };

    // fait avancer les oscillateurs de dt secondes (solution exacte)
    const stepStrings = (dt: number) => {
      let total = 0;
      for (let i = 0; i < RIBBONS; i++) {
        let e2 = 0;
        for (let k = 0; k < MODES; k++) {
          const w = omegaOf(i, k);
          const g = gammaOf(i, k);
          const e = Math.exp(-g * dt);
          const c = Math.cos(w * dt);
          const s = Math.sin(w * dt);
          const A = q[i][k];
          const B = (qv[i][k] + g * A) / w;
          const x = e * (A * c + B * s);
          const v = -g * x + e * w * (-A * s + B * c);
          q[i][k] = x;
          qv[i][k] = v;
          const vw = v / w;
          e2 += x * x + vw * vw;
        }
        const env = Math.sqrt(e2);
        uniforms.u_str.value[i].set(q[i][0], q[i][1], q[i][2], q[i][3]);
        uniforms.u_env.value[i] = env < 0.0003 ? 0 : env;
        total += env;
      }
      // le feu s'avive quand les cordes vibrent
      heatS += (clamp01(total * 3) - heatS) * (1 - Math.exp(-dt * 3.5));
      uniforms.u_heat.value = heatS;
    };

    /* ---------- pincements automatiques (pour attirer l'oeil) ---------- */

    type Queued = { at: number; i: number; p: number; h: number; dir: number };
    let queue: Queued[] = [];

    const strum = (at: number, up: boolean, gap: number, h: number) => {
      for (let n = 0; n < RIBBONS; n++) {
        queue.push({
          at: at + n * gap,
          i: up ? n : RIBBONS - 1 - n,
          p: rnd(0.3, 0.7),
          h,
          dir: up ? 1 : -1,
        });
      }
    };

    const t0 = performance.now();
    let nextSingle = t0 + 6000;
    let nextStrum = t0 + 16000;
    let lastScrollPluck = 0;

    // petit arpège de bienvenue, des graves vers les aigus
    if (AUTO_PLUCK && !reduce) strum(t0 + 1400, true, 85, 0.055);

    const autoPlay = (now: number) => {
      const due = queue.filter((e) => e.at <= now).sort((a, b) => a.at - b.at);
      if (due.length) {
        queue = queue.filter((e) => e.at > now);
        due.forEach((e) => pluck(e.i, e.p, e.h, e.dir, false));
      }
      if (now > nextSingle) {
        nextSingle = now + rnd(3500, 7000);
        queue.push({
          at: now,
          i: Math.floor(rnd(0, RIBBONS)),
          p: rnd(0.2, 0.8),
          h: rnd(0.05, 0.095),
          dir: Math.random() < 0.5 ? 1 : -1,
        });
      }
      if (now > nextStrum) {
        nextStrum = now + rnd(16000, 26000);
        strum(now, Math.random() < 0.5, rnd(60, 90), rnd(0.04, 0.065));
      }
    };

    /* ---------- evenements ---------- */

    let prevX = -1;
    let prevY = -1;
    let prevT = 0;

    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX / window.innerWidth;
      const ny = 1 - e.clientY / window.innerHeight;
      targetX = nx;
      targetY = ny;
      lastMove = performance.now();

      if (reduce) return;

      // si le pointeur traverse une corde, il la gratte
      if (prevX >= 0) {
        const dist = Math.hypot(nx - prevX, ny - prevY);
        if (dist > 0.0005 && dist < 0.5) {
          const dtE = Math.max((e.timeStamp - prevT) / 1000, 0.008);
          const vy = (ny - prevY) / dtE;
          const asp = window.innerWidth / (window.innerHeight || 1);
          const now = performance.now();
          for (let i = 0; i < RIBBONS; i++) {
            const y0 = yAt(i, prevX, asp);
            const y1 = yAt(i, nx, asp);
            if ((prevY - y0) * (ny - y1) < 0 && now - lastPluck[i] > 90) {
              const h = Math.min(0.1, 0.03 + Math.abs(vy) * 0.03);
              pluck(i, nx, h, Math.sign(ny - prevY) || 1, true);
            }
          }
        }
      }
      prevX = nx;
      prevY = ny;
      prevT = e.timeStamp;
    };

    // un clic ou un tap près d'une corde la pince
    const onPointerDown = (e: PointerEvent) => {
      ensureAudio();
      if (reduce) return;
      const nx = e.clientX / window.innerWidth;
      const ny = 1 - e.clientY / window.innerHeight;
      const asp = window.innerWidth / (window.innerHeight || 1);
      let best = -1;
      let bd = 0.055;
      for (let i = 0; i < RIBBONS; i++) {
        const d = Math.abs(ny - yAt(i, nx, asp));
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best >= 0) pluck(best, nx, 0.085, Math.random() < 0.5 ? 1 : -1, true);
      prevX = nx;
      prevY = ny;
      prevT = e.timeStamp;
    };

    // on ne relie pas deux positions séparées par un relâchement
    const onPointerUp = () => {
      prevX = -1;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    document.addEventListener("mouseleave", onPointerUp);

    // la navigation envoie une onde de choc depuis le point clique :
    // elle fait aussi vibrer la corde la plus proche
    const onPulse = (e: Event) => {
      const d = (e as CustomEvent<{ x: number; y: number }>).detail;
      if (!d || reduce) return;
      uniforms.u_pPos.value.set(clamp01(d.x), clamp01(d.y));
      pulseAge = 0;
      pulseBoost = 1.2; // les vagues accelerent un instant

      const asp = window.innerWidth / (window.innerHeight || 1);
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < RIBBONS; i++) {
        const dd = Math.abs(d.y - yAt(i, d.x, asp));
        if (dd < bd) {
          bd = dd;
          best = i;
        }
      }
      pluck(best, clamp01(d.x), 0.09, Math.random() < 0.5 ? 1 : -1, false);
    };

    // chaque section peut teinter les cordes
    const onTint = (e: Event) => {
      const d = (
        e as CustomEvent<{
          front: [number, number, number];
          back: [number, number, number];
        }>
      ).detail;
      if (!d) return;
      frontTarget.set(...d.front);
      backTarget.set(...d.back);
      if (reduce) {
        uniforms.u_front.value.copy(frontTarget);
        uniforms.u_back.value.copy(backTarget);
        renderer.render(scene, camera);
      }
    };

    window.addEventListener("waves:pulse", onPulse);
    window.addEventListener("waves:tint", onTint);

    /* ---------- rendu ---------- */

    const render = (now: number) => {
      const raw = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
      last = now;
      dtS += (raw - dtS) * 0.12;
      const dt = dtS;

      // curseur : au repos, la lumiere glisse progressivement vers son
      // trajet automatique (plus de saut brusque)
      const idleK = clamp01((now - lastMove - 2000) / 1500);
      const idle = idleK * idleK * (3 - 2 * idleK);
      const ax = 0.5 + Math.sin(simTime * 0.9) * 0.32;
      const ay = 0.5 + Math.sin(simTime * 0.63 + 1.3) * 0.22;
      const mx = spring(mouseXS, targetX + (ax - targetX) * idle, 0.55, dt);
      const my = spring(mouseYS, targetY + (ay - targetY) * idle, 0.55, dt);

      // scroll : decalage des cordes + acceleration douce du temps
      let scroll = 0;
      let boost = 0;
      if (SCROLL_REACTIVE) {
        const vh = window.innerHeight || 1;
        const y = window.scrollY;
        const speed = Math.abs(y - lastScrollY) / vh / Math.max(raw, 1 / 240);
        lastScrollY = y;
        spring(boostS, Math.min(speed, 2), 0.6, dt);
        scroll = Math.min(spring(scrollS, y / vh, 0.28, dt), 30);
        boost = Math.max(boostS.v, 0);
      }
      pulseBoost *= Math.exp(-dt * 1.4);

      simTime += dt * SPEED * (1 + (boost + pulseBoost) * 1.2);

      cur.mx = mx;
      cur.my = my;
      cur.scroll = scroll;
      cur.t = simTime;

      // les cordes : pincements automatiques, frisson au défilement rapide
      if (AUTO_PLUCK) autoPlay(now);
      if (boost > 0.9 && now - lastScrollPluck > 260) {
        lastScrollPluck = now;
        pluck(
          Math.floor(rnd(0, RIBBONS)),
          rnd(0.2, 0.8),
          rnd(0.02, 0.04),
          Math.random() < 0.5 ? 1 : -1,
          false
        );
      }
      stepStrings(dt);

      // teinte de section : fondu lent
      const ck = 1 - Math.exp(-dt * 1.6);
      uniforms.u_front.value.lerp(frontTarget, ck);
      uniforms.u_back.value.lerp(backTarget, ck);

      // onde de choc
      pulseAge += dt;
      uniforms.u_pT.value = Math.min(pulseAge / PULSE_TIME, 1);

      uniforms.u_time.value = simTime;
      uniforms.u_scroll.value = scroll;
      uniforms.u_mouse.value.set(mx, my);

      renderer.render(scene, camera);

      if (!revealed) {
        revealed = true;
        canvas.style.opacity = "1";
      }
    };

    /* ---------- redimensionnement ---------- */

    let lastW = 0;
    let lastH = 0;

    const resize = (force = false) => {
      const cssW = window.innerWidth;
      const cssH = window.innerHeight;

      // ignore les petites variations de hauteur (barre d'adresse mobile)
      if (
        !force &&
        cssW === lastW &&
        Math.abs(cssH - lastH) / lastH < 0.2
      ) {
        return;
      }
      lastW = cssW;
      lastH = cssH;

      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const w = Math.max(1, Math.floor(cssW * dpr * quality));
      const h = Math.max(1, Math.floor(cssH * dpr * quality));

      // false = ne touche pas au style CSS (le canvas reste en 100% / 100%)
      renderer.setSize(w, h, false);
      uniforms.u_res.value.set(w, h);

      // on redessine tout de suite : jamais d'image vide apres un changement
      renderer.render(scene, camera);
      if (reduce) canvas.style.opacity = "1";
    };

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => resize(), 100);
    };
    window.addEventListener("resize", onResize, { passive: true });

    /* ---------- onglet cache : on repart proprement ---------- */

    const onVisibility = () => {
      last = 0;
      lastRender = 0;
      // pas de rafale de pincements en revenant sur l'onglet
      queue = [];
      const n = performance.now();
      nextSingle = n + 2500;
      nextStrum = n + 14000;
    };
    document.addEventListener("visibilitychange", onVisibility);

    /* ---------- perte de contexte ---------- */
    // Three.js restaure tout seul le contexte : il suffit d'autoriser
    // la restauration avec preventDefault.
    const onLost = (e: Event) => e.preventDefault();
    canvas.addEventListener("webglcontextlost", onLost);

    /* ---------- boucle + qualite adaptative ---------- */

    let raf = 0;
    let lastRender = 0;
    let warmup = 0;
    let frames = 0;
    let acc = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);

      if (MAX_FPS > 0 && now - lastRender < 1000 / MAX_FPS - 2) return;
      const delta = now - lastRender;
      lastRender = now;

      render(now);

      if (warmup < 45) {
        warmup++;
        return;
      }

      if (delta < 100) {
        acc += delta;
        frames++;
      }

      if (frames >= 90) {
        if (acc / frames > 34 && quality > 0.45) {
          quality = Math.max(0.45, quality - 0.08);
          resize(true);
        }
        frames = 0;
        acc = 0;
      }
    };

    resize(true);
    if (!reduce) raf = requestAnimationFrame(loop);

    /* ---------- nettoyage ---------- */

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      document.removeEventListener("mouseleave", onPointerUp);
      window.removeEventListener("waves:pulse", onPulse);
      window.removeEventListener("waves:tint", onTint);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      if (actx) void actx.close();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
      style={{
        background:
          "radial-gradient(ellipse at 50% 55%, #180208 0%, #070002 48%, #020001 100%)",
      }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{ opacity: 0, transition: "opacity 1.2s ease" }}
      />
    </div>
  );
}