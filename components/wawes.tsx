"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/* ============================================================
   RÉGLAGES
   ============================================================ */

const FRONT_COLOR: [number, number, number] = [1.0, 0.1, 0.16];
const BACK_COLOR: [number, number, number] = [0.58, 0.015, 0.28];

const SPEED = 0.18;
const RIBBONS = 7; // minimum 2
const INTENSITY = 1.0;
const SCROLL_REACTIVE = true;

const QUALITY = 0.78;
const MAX_DPR = 1.75;
const MAX_FPS = 120; // 0 = aucun plafond (suit l'ecran)

const PULSE_TIME = 2.0; // duree de l'onde de choc de navigation (secondes)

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

const int N = ${RIBBONS};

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

  // ---------- rubans ----------
  for (int i = 0; i < N; i++) {
    float fi = float(i);
    float depth = fi / max(float(N - 1), 1.0);
    float seed = fi * 1.61803398875;

    float x = px
      + u_mouse.x * (depth - 0.35) * 0.18
      + u_scroll * (0.25 + depth * 0.5);

    float a1 = x * 2.15 + time * 0.38 + seed;
    float mainWave = sin(a1) * 0.080;
    float slowWave = sin(x * 0.72 + time * 0.11 + seed * 2.7) * 0.050;
    float secondary = sin(x * 4.25 - time * 0.23 + seed * 2.1) * 0.032;

    float organic =
      sin(x * 1.3 + sin(x * 0.9 + time * 0.17 + seed * 4.0) * 2.2 + seed) * 0.022;

    float center = 0.14 + depth * 0.71
      + slowWave + mainWave + secondary + organic
      + (u_mouse.y - 0.5) * 0.025 * depth
      + ring * ringWave * 0.04;

    float widthWave = sin(x * 1.85 - time * 0.16 + seed);
    float width = max(0.054 + widthWave * 0.018 + depth * 0.010, 0.028);

    float d = (uv.y - center) / width;
    float ad = abs(d);

    if (ad > 4.0) continue;

    vec3 rc = mix(u_back, u_front, smoothstep(0.0, 1.0, depth));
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
    float strength = mix(0.38, 1.0, depth);
    float shimmer = 0.90 + 0.10 * sin(x * 7.0 + time * 1.05 + seed);
    float fg = 1.0 + depth * 0.35;
    float light = 0.75 + pinch * 0.35;

    color += rc * body * 0.145 * strength * shimmer * fg;
    color += rc * silk * 0.27 * strength * light * sheen;
    color += hot * edge * 0.34 * strength * sheen * topLight;
    color += hot * innerEdge * 0.055 * strength;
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
   OUTILS DE FLUIDITE
   ============================================================ */

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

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

    /* ---------- evenements ---------- */

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX / window.innerWidth;
      targetY = 1 - e.clientY / window.innerHeight;
      lastMove = performance.now();
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    // la navigation envoie une onde de choc depuis le point clique
    const onPulse = (e: Event) => {
      const d = (e as CustomEvent<{ x: number; y: number }>).detail;
      if (!d || reduce) return;
      uniforms.u_pPos.value.set(clamp01(d.x), clamp01(d.y));
      pulseAge = 0;
      pulseBoost = 1.2; // les vagues accelerent un instant
    };

    // chaque section peut teinter les vagues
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

      // scroll : decalage des rubans + acceleration douce du temps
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
      window.removeEventListener("waves:pulse", onPulse);
      window.removeEventListener("waves:tint", onTint);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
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