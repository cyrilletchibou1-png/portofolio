"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useLenis } from "lenis/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/* ============================================================
   À PERSONNALISER
   ============================================================ */

const NAME = "Dev cyrille";

// Chemin de ta photo dans le dossier public/ (ex : "/moi.jpg").
// Laisse "" pour afficher l'emplacement vide.
const PHOTO = "/moi.jpeg";

// Petit badge sous la photo. Laisse "" pour le cacher.
const STATUS = "Disponible pour de nouveaux projets";

const ROLES = [
  "développeur full-stack",
  "créateur d’applications web",
  "développeur mobile",
];

const DESCRIPTION =
  "Je conçois et développe des applications web et mobiles, de l’API jusqu’à l’interface. J’aime les projets propres, rapides et utiles.";

const STACK = ["Next.js", "Django", "React Native", "PostgreSQL",'github','Docker','linux','réseaux et sécurité'];

const SOCIALS = [
  { label: "github", href: "https://github.com/cyrilletchibou1-png" },
  { label: "linkedin", href: "https://www.linkedin.com/in/cyrille-tchibou-816a693b5/" },
  { label: "email", href: "mailto:cyrilletchibou1@gmail.com" },
];

/* ============================================================
   RÉGLAGES DU SCANNER (photo WebGL)
   ============================================================ */

const GL_MAX_DPR = 2;
const GL_TEX_MAX = 1400; // taille max (px) de la texture envoyee au GPU

const GL_INTRO_DELAY = 0.6; // secondes avant le premier scan
const GL_INTRO_TIME = 3.2; // duree du premier scan (haut -> bas)
const GL_LOOP_WAIT = 2.0; // pause apres le premier scan
const GL_LOOP_PERIOD = 5.5; // un nouveau passage toutes les X secondes
const GL_LOOP_SWEEP = 3.4; // duree de chaque nouveau passage

// Cadre de la cible verrouillee : [x, y, largeur, hauteur]
// en fraction de la photo (0 a 1, y = 0 en bas). Ajuste-le pour
// qu'il tombe sur ton visage.
const GL_TARGET: [number, number, number, number] = [0.5, 0.66, 0.44, 0.34];

// Version sans WebGL : la photo se fond quand meme dans le decor.
const FADE_MASK =
  "radial-gradient(ellipse 78% 80% at 50% 42%, #000 52%, transparent 100%)";

/* ============================================================
   OUTILS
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

// courbes d'acceleration : depart et arrivee tout en douceur
const smoother = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);
const sineInOut = (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * k);
// la ligne de scan apparait et disparait en fondu aux deux bouts de sa course
const edgeIn = (k: number) => Math.min(1, Math.min(k, 1 - k) * 10);

/* ============================================================
   SHADERS (ASCII uniquement : WebGL est strict sur les caracteres)
   ============================================================ */

const VERT = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D u_tex;
uniform vec2 u_res;
uniform float u_dpr;
uniform float u_imgAspect;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_hover;
uniform float u_line;    // position de la ligne de scan (0 = bas, 1 = haut)
uniform float u_lineOn;  // intensite de la ligne (0 a 1, en fondu)
uniform float u_done;    // 1 quand le premier scan est termine
uniform float u_lock;    // apparition de la cible verrouillee
uniform vec4 u_target;   // x, y, largeur, hauteur (0..1)

const vec3 GREEN = vec3(0.12, 1.0, 0.38);

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// equivalent de object-fit: cover + object-position: top
vec2 cover(vec2 uv) {
  float ratio = u_res.x / u_res.y / u_imgAspect;
  vec2 t = uv;
  if (ratio > 1.0) {
    t.y = 1.0 - (1.0 - uv.y) / ratio;
  } else {
    t.x = 0.5 + (uv.x - 0.5) * ratio;
  }
  return t;
}

float lumAt(vec2 p) {
  vec3 c = texture2D(u_tex, cover(p)).rgb;
  return dot(c, vec3(0.299, 0.587, 0.114));
}

// detection de contours (Sobel) : donne l'aspect fil de fer
float sobel(vec2 p, vec2 px) {
  float tl = lumAt(p + vec2(-px.x,  px.y));
  float t  = lumAt(p + vec2( 0.0,   px.y));
  float tr = lumAt(p + vec2( px.x,  px.y));
  float l  = lumAt(p + vec2(-px.x,  0.0));
  float r  = lumAt(p + vec2( px.x,  0.0));
  float bl = lumAt(p + vec2(-px.x, -px.y));
  float b  = lumAt(p + vec2( 0.0,  -px.y));
  float br = lumAt(p + vec2( px.x, -px.y));
  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
  float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
  return length(vec2(gx, gy));
}

// repere en L : q = distance au coin (en px), arm = longueur, t = epaisseur
float bracket(vec2 q, float arm, float t) {
  float h = (1.0 - smoothstep(t - 0.5, t + 0.5, abs(q.y)))
          * step(-t, q.x) * step(q.x, arm);
  float v = (1.0 - smoothstep(t - 0.5, t + 0.5, abs(q.x)))
          * step(-t, q.y) * step(q.y, arm);
  return max(h, v);
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 css = u_res / u_dpr;               // taille du cadre en px CSS
  vec2 p = gl_FragCoord.xy / u_dpr;       // pixel courant en px CSS

  /* ---------- incrustation : les bords se fondent dans le decor ---------- */

  float fw = min(css.x, css.y) * 0.16;    // largeur du fondu
  vec2 hb = css * 0.5;
  float sd = sdRoundBox(p - hb, hb - vec2(fw * 0.2), fw * 0.9);
  float edgeFade = smoothstep(0.0, 1.0, clamp(-sd / fw, 0.0, 1.0));
  float bottomFade = smoothstep(0.0, 0.45, uv.y);   // le bas se perd dans le fond
  float feather = edgeFade * bottomFade;

  /* ---------- curseur ---------- */

  vec2 m = u_mouse * css;
  vec2 dm = p - m;
  float rm = length(dm);

  /* ---------- mouvement : respiration lente, parallaxe douce, loupe ---------- */

  vec2 s = (uv - 0.5) * (1.0 - 0.012 * (0.5 + 0.5 * sin(u_time * 0.45))) + 0.5;
  s -= (u_mouse - 0.5) * 0.012 * u_hover;

  float dy = uv.y - u_line;
  float fall = exp(-(rm * rm) / 4900.0) * u_hover;
  s -= (uv - u_mouse) * fall * 0.05;

  // ondulation douce de l'image au passage de la ligne
  s.x += sin(uv.y * 18.0 + u_time * 5.0) * 0.0012 * exp(-dy * dy * 90.0) * u_lineOn;

  vec3 raw = texture2D(u_tex, cover(s)).rgb;
  float lum = dot(raw, vec3(0.299, 0.587, 0.114));

  /* ---------- zone scannee : transition large et douce ---------- */

  float mask = max(u_done, smoothstep(-0.05, 0.09, dy));
  float trail = dy > 0.0 ? exp(-dy * 5.0) : 0.0;
  trail *= u_lineOn * u_done;

  // vue fil de fer verte
  float ed = 0.0;
  if (mask < 0.999 || trail > 0.01) {
    ed = smoothstep(0.25, 1.1, sobel(s, 1.6 / u_res));
  }
  vec3 wire = GREEN * (ed * 1.1 + lum * 0.14) + vec3(0.0, 0.015, 0.008);

  // vue scannee : la photo, a peine chauffee vers le rouge du site
  vec3 scanned = mix(raw, raw * vec3(1.08, 0.92, 0.94), 0.5);
  scanned *= 0.97 + 0.03 * sin(p.y * 2.1);

  vec3 base = mix(wire, scanned, mask) + wire * trail * 0.8;
  base += (hash12(gl_FragCoord.xy + floor(u_time * 24.0)) - 0.5) * 0.02;

  /* ---------- transparence : la photo laisse voir le fond ---------- */

  // les zones sombres sont plus transparentes, les contours restent visibles
  float aPhoto = mix(0.62, 1.0, smoothstep(0.02, 0.40, lum));
  float aWire = clamp(0.10 + ed * 0.95, 0.0, 1.0);
  float a = mix(aWire, aPhoto, mask);
  a = max(a, trail * ed * 0.7);
  a *= feather;

  /* ---------- ligne de scan (large et douce) ---------- */

  float core = exp(-(dy * dy) * 40000.0);
  float glow = dy > 0.0 ? exp(-dy * 9.0) * 0.28 : exp(dy * 26.0) * 0.20;
  vec3 lineC = GREEN * (core * 1.2 + glow) + vec3(0.6, 1.0, 0.7) * core * 0.35;
  float lineA = clamp(lineC.g, 0.0, 1.0) * u_lineOn * edgeFade;

  /* ---------- reperes verts (ils se fondent avec la photo) ---------- */

  float hud = 0.0;

  // grille (plus visible tant que la zone n'est pas scannee)
  vec2 gp = abs(fract(p / 32.0 - 0.5) - 0.5) * 32.0;
  float grid = 1.0 - smoothstep(0.0, 1.0, min(gp.x, gp.y));
  hud += grid * mix(0.09, 0.03, mask);

  // cible verrouillee (cadre + croix au centre)
  vec2 tc = u_target.xy * css;
  vec2 th = u_target.zw * css * 0.5;
  vec2 qt = th - abs(p - tc);
  vec2 dc = abs(p - tc);
  float plus = max(
    step(dc.y, 0.7) * step(dc.x, 9.0) * step(3.0, dc.x),
    step(dc.x, 0.7) * step(dc.y, 9.0) * step(3.0, dc.y)
  );
  float lockPulse = 0.85 + 0.15 * sin(u_time * 3.0);
  hud += (bracket(qt, 20.0, 1.6) + plus * 0.8) * u_lock * lockPulse;

  // reticule qui suit le curseur
  float ring = 1.0 - smoothstep(0.7, 1.5, abs(rm - 22.0));
  float arms = step(min(abs(dm.x), abs(dm.y)), 0.7) * step(12.0, rm) * step(rm, 36.0);
  float cdot = 1.0 - smoothstep(1.2, 2.2, rm);
  hud += (ring + arms + cdot) * u_hover;

  float hudA = clamp(hud * 0.85, 0.0, 1.0) * edgeFade;

  /* ---------- assemblage (alpha premultiplie) ---------- */

  vec3 rgb = base * a + lineC * u_lineOn * edgeFade + GREEN * hud * 0.85 * edgeFade;
  float A = clamp(a + lineA + hudA, 0.0, 1.0);

  gl_FragColor = vec4(rgb, A);
}
`;

/* ============================================================
   PHOTO EN MODE SCANNER (WebGL), INCRUSTÉE DANS LE FOND
   ============================================================ */

function PhotoGL({
  src,
  alt,
  label,
}: {
  src: string;
  alt: string;
  label: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const coordsRef = useRef<HTMLSpanElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let disposed = false;
    let loaded: HTMLImageElement | null = null;
    let teardown: (() => void) | null = null;

    const setup = (img: HTMLImageElement): (() => void) | null => {
      // canal alpha : les bords et les zones sombres laissent voir le fond
      const gl = canvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
      });
      if (!gl) return null;

      const compile = (type: number, source: string) => {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          console.error(gl.getShaderInfoLog(shader));
          gl.deleteShader(shader);
          return null;
        }
        return shader;
      };

      const vert = compile(gl.VERTEX_SHADER, VERT);
      const frag = compile(gl.FRAGMENT_SHADER, FRAG);
      const program = gl.createProgram();
      const buffer = gl.createBuffer();
      const texture = gl.createTexture();
      if (!vert || !frag || !program || !buffer || !texture) return null;

      gl.attachShader(program, vert);
      gl.attachShader(program, frag);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return null;
      }
      gl.useProgram(program);

      // un grand triangle qui couvre tout le cadre
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );
      const position = gl.getAttribLocation(program, "a_pos");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      /* ---------- texture (reduite via un canvas 2D) ---------- */

      const scale = Math.min(
        1,
        GL_TEX_MAX / Math.max(img.naturalWidth, img.naturalHeight)
      );
      const tw = Math.max(1, Math.round(img.naturalWidth * scale));
      const th = Math.max(1, Math.round(img.naturalHeight * scale));
      const src2d = document.createElement("canvas");
      src2d.width = tw;
      src2d.height = th;
      const ctx = src2d.getContext("2d");
      if (!ctx) return null;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, tw, th);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        src2d
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      /* ---------- uniforms ---------- */

      const uRes = gl.getUniformLocation(program, "u_res");
      const uDpr = gl.getUniformLocation(program, "u_dpr");
      const uTime = gl.getUniformLocation(program, "u_time");
      const uMouse = gl.getUniformLocation(program, "u_mouse");
      const uHover = gl.getUniformLocation(program, "u_hover");
      const uLine = gl.getUniformLocation(program, "u_line");
      const uLineOn = gl.getUniformLocation(program, "u_lineOn");
      const uDone = gl.getUniformLocation(program, "u_done");
      const uLock = gl.getUniformLocation(program, "u_lock");

      gl.uniform1i(gl.getUniformLocation(program, "u_tex"), 0);
      gl.uniform1f(
        gl.getUniformLocation(program, "u_imgAspect"),
        img.naturalWidth / img.naturalHeight
      );
      gl.uniform4f(
        gl.getUniformLocation(program, "u_target"),
        ...GL_TARGET
      );

      /* ---------- textes (mis a jour sans re-render React) ---------- */

      let lastStatus = "";
      const setStatus = (s: string) => {
        if (s === lastStatus) return;
        lastStatus = s;
        if (statusRef.current) statusRef.current.textContent = s;
      };
      const pad = (n: number) =>
        String(Math.max(0, Math.round(n))).padStart(3, "0");

      /* ---------- curseur (ressorts : mouvement continu, jamais d'a-coup) ---------- */

      let targetX = 0.5;
      let targetY = 0.5;
      let targetHover = 0;
      const mxS: Spring = { v: 0.5, vel: 0 };
      const myS: Spring = { v: 0.5, vel: 0 };
      const hovS: Spring = { v: 0, vel: 0 };
      let mouseX = 0.5;
      let mouseY = 0.5;
      let hover = 0;

      const onPointerMove = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        targetX = (e.clientX - r.left) / r.width;
        targetY = 1 - (e.clientY - r.top) / r.height;
        targetHover = 1;
        if (coordsRef.current) {
          coordsRef.current.textContent = `X ${pad(e.clientX - r.left)} Y ${pad(
            e.clientY - r.top
          )}`;
        }
      };
      const onPointerLeave = () => {
        targetHover = 0;
        if (coordsRef.current) coordsRef.current.textContent = "X --- Y ---";
      };
      canvas.addEventListener("pointermove", onPointerMove, { passive: true });
      canvas.addEventListener("pointerleave", onPointerLeave);

      /* ---------- rendu ---------- */

      let time = 0;
      let last = 0;

      const render = (now: number) => {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
        last = now;

        let line = 1.1; // au-dessus de la photo : rien n'est encore scanne
        let lineOn = 0;
        let done = 0;
        let lock = 0;
        let pct = 0;

        if (reduce) {
          done = 1;
          lock = 1;
        } else {
          time += dt;
          mouseX = spring(mxS, targetX, 0.16, dt);
          mouseY = spring(myS, targetY, 0.16, dt);
          hover = clamp01(spring(hovS, targetHover, 0.22, dt));

          const t = time - GL_INTRO_DELAY;

          if (t >= 0 && t < GL_INTRO_TIME) {
            // premier scan : la photo se revele de haut en bas, tout en douceur
            const k = t / GL_INTRO_TIME;
            const e = smoother(k);
            line = 1.08 - e * 1.16;
            lineOn = edgeIn(k);
            pct = e * 100;
          } else if (t >= GL_INTRO_TIME) {
            done = 1;
            lock = clamp01((t - GL_INTRO_TIME - 0.2) / 0.9);

            // passages suivants : une onde lumineuse qui traverse la photo
            const phase = t - GL_INTRO_TIME - GL_LOOP_WAIT;
            if (phase >= 0) {
              const u = phase % GL_LOOP_PERIOD;
              if (u < GL_LOOP_SWEEP) {
                const k = u / GL_LOOP_SWEEP;
                const e = sineInOut(k);
                line = 1.08 - e * 1.16;
                lineOn = edgeIn(k);
                pct = e * 100;
              }
            }
          }
        }

        setStatus(
          lineOn > 0.02
            ? `SCAN ${Math.round(pct)}%`
            : done
            ? "SCAN OK"
            : "SCAN 0%"
        );

        gl.uniform1f(uTime, time);
        gl.uniform2f(uMouse, mouseX, mouseY);
        gl.uniform1f(uHover, hover);
        gl.uniform1f(uLine, line);
        gl.uniform1f(uLineOn, lineOn);
        gl.uniform1f(uDone, done);
        gl.uniform1f(uLock, lock);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      /* ---------- taille ---------- */

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, GL_MAX_DPR);
        const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width === w && canvas.height === h) return;
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uRes, w, h);
        gl.uniform1f(uDpr, w / (canvas.clientWidth || 1));
        render(performance.now()); // le canvas vient d'etre efface
      };

      const ro = new ResizeObserver(resize);
      ro.observe(canvas);

      /* ---------- boucle (en pause hors ecran) ---------- */

      let raf = 0;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        render(now);
      };
      const start = () => {
        if (!raf) {
          last = 0;
          raf = requestAnimationFrame(loop);
        }
      };
      const stop = () => {
        cancelAnimationFrame(raf);
        raf = 0;
      };

      resize();
      let io: IntersectionObserver | null = null;
      if (reduce) {
        render(performance.now());
      } else {
        io = new IntersectionObserver(([entry]) =>
          entry.isIntersecting ? start() : stop()
        );
        io.observe(canvas);
      }

      return () => {
        stop();
        io?.disconnect();
        ro.disconnect();
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerleave", onPointerLeave);
        gl.deleteTexture(texture);
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
        gl.deleteShader(vert);
        gl.deleteShader(frag);
      };
    };

    /* ---------- perte / restauration du contexte ---------- */

    const onLost = (e: Event) => {
      e.preventDefault();
      teardown?.();
      teardown = null;
    };
    const onRestored = () => {
      if (loaded && !disposed) teardown = setup(loaded);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    /* ---------- chargement de l'image ---------- */

    const img = new window.Image();
    img.decoding = "async";
    img.onload = () => {
      if (disposed) return;
      loaded = img;
      teardown = setup(img);
      if (!teardown) setFallback(true);
    };
    img.onerror = () => {
      if (!disposed) setFallback(true);
    };
    img.src = src;

    return () => {
      disposed = true;
      img.onload = null;
      img.onerror = null;
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      teardown?.();
    };
  }, [src]);

  // plan B : l'image classique, mais fondue dans le décor
  if (fallback) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        priority
        sizes="(min-width: 1024px) 28rem, 70vw"
        className="object-cover object-top"
        style={{ WebkitMaskImage: FADE_MASK, maskImage: FADE_MASK }}
      />
    );
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={alt}
        className="absolute inset-0 block h-full w-full"
      />

      {/* textes du scanner (HTML, par-dessus le canvas) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 font-mono text-[9px] uppercase tracking-widest text-green-400/90 sm:text-[10px]"
      >
        <span ref={statusRef} className="absolute left-8 top-7">
          SCAN 0%
        </span>
        <span className="absolute right-8 top-7 hidden sm:block">
          ID // {label}
        </span>
        <span
          ref={coordsRef}
          className="absolute bottom-10 right-8 text-green-400/70"
        >
          X --- Y ---
        </span>
      </div>
    </>
  );
}

/* ============================================================
   EFFET MACHINE À ÉCRIRE
   ============================================================ */

function Typewriter({ words }: { words: string[] }) {
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [ready, setReady] = useState(false);

  // on attend la fin de l'animation d'entrée avant de commencer à écrire
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 1800);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!ready) return;

    const word = words[index % words.length];
    const delay = deleting ? 35 : text === word ? 1600 : 70;

    const id = setTimeout(() => {
      if (!deleting && text === word) {
        setDeleting(true);
      } else if (deleting && text === "") {
        setDeleting(false);
        setIndex((i) => i + 1);
      } else {
        setText(
          deleting
            ? word.slice(0, text.length - 1)
            : word.slice(0, text.length + 1)
        );
      }
    }, delay);

    return () => clearTimeout(id);
  }, [ready, text, deleting, index, words]);

  return (
    <span className="text-red-500">
      {text}
      <span className="ml-1 inline-block h-[0.9em] w-[3px] translate-y-[0.1em] animate-pulse bg-red-500" />
    </span>
  );
}

/* ============================================================
   PHOTO (sans cadre : elle est incrustée dans le fond)
   ============================================================ */

function PhotoFrame() {
  return (
    <div className="hero-photo relative mx-auto w-full max-w-[230px] opacity-0 sm:max-w-xs lg:max-w-md">
      <div className="photo-float relative">
        {/* lueur derrière la photo, qui la relie au décor */}
        <div
          aria-hidden
          className="absolute -inset-10 rounded-[3rem] bg-gradient-to-br from-red-500/25 via-fuchsia-700/10 to-transparent blur-3xl"
        />

        {/* la photo : aucun cadre, aucune bordure, aucune ombre */}
        <div className="relative aspect-[4/5]">
          {PHOTO ? (
            <PhotoGL
              src={PHOTO}
              alt={`Portrait de ${NAME}`}
              label={NAME.toUpperCase().replace(/\s+/g, "-")}
            />
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-red-950/60 to-black text-white/40"
              style={{ WebkitMaskImage: FADE_MASK, maskImage: FADE_MASK }}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-16 w-16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
              </svg>
              <span className="font-mono text-xs">ta photo ici</span>
              <span className="font-mono text-[10px] text-white/30">
                public/moi.jpg
              </span>
            </div>
          )}
        </div>

        {/* badge de statut */}
        {STATUS && (
          <div className="absolute -bottom-5 left-4 flex items-center gap-2 rounded border border-red-500/40 bg-black/80 px-3 py-2 font-mono text-[11px] text-white/80 backdrop-blur sm:text-xs">
            <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" />
            {STATUS}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   HERO
   ============================================================ */

export default function Hero() {
  const container = useRef<HTMLElement>(null);
  const lenis = useLenis();

  useGSAP(
    () => {
      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      // sans animation : on affiche simplement tout
      if (reduce) {
        gsap.set(
          ".hero-hello, .char, .hero-item, .hero-photo, .hero-scroll",
          { opacity: 1 }
        );
        return;
      }

      // animation d'entrée
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        delay: 0.3,
      });

      tl.fromTo(
        ".hero-hello",
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7 }
      )
        .fromTo(
          ".hero-photo",
          { y: 40, scale: 0.92, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 1.2 },
          0.2
        )
        .fromTo(
          ".char",
          { y: 70, opacity: 0, rotate: 6 },
          { y: 0, opacity: 1, rotate: 0, duration: 0.9, stagger: 0.045 },
          0.5
        )
        .fromTo(
          ".hero-item",
          { y: 24, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.8, stagger: 0.12 },
          1.1
        )
        .fromTo(
          ".hero-scroll",
          { opacity: 0 },
          { opacity: 1, duration: 0.8 },
          2
        );

      // la photo flotte doucement
      gsap.to(".photo-float", {
        y: -12,
        duration: 3.2,
        ease: "sine.inOut",
        yoyo: true,
        repeat: -1,
      });

      // petite barre qui descend en boucle (indicateur de scroll)
      gsap.fromTo(
        ".scroll-dot",
        { yPercent: -100 },
        {
          yPercent: 100,
          duration: 1.6,
          ease: "power2.inOut",
          repeat: -1,
          repeatDelay: 0.3,
        }
      );

      // sortie : le contenu monte et s'estompe pendant le scroll
      gsap.to(".hero-content", {
        yPercent: -10,
        opacity: 0.15,
        ease: "none",
        scrollTrigger: {
          trigger: container.current,
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
    },
    { scope: container }
  );

  const goTo = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    lenis?.scrollTo(`#${id}`, { offset: -70 });
  };

  const words = NAME.split(" ");

  return (
    <section
      id="accueil"
      ref={container}
      className="relative flex min-h-svh items-center"
    >
      <div className="hero-content mx-auto grid w-full max-w-6xl items-center gap-14 px-6 pb-24 pt-28 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10 lg:pb-16 lg:pt-24">
        {/* ---------------- Colonne texte ---------------- */}
        <div>
          {/* titre */}
          <p className="hero-hello font-mono text-sm text-red-500 opacity-0 md:text-base">
            &gt; Bonjour, je m’appelle
          </p>

          <h1
            aria-label={NAME}
            className="mt-3 text-5xl font-bold leading-[1.05] tracking-tight drop-shadow-[0_0_30px_rgba(255,40,60,0.25)] sm:text-6xl xl:text-7xl"
          >
            {words.map((word, w) => (
              <span key={w}>
                <span
                  aria-hidden
                  className={`inline-block whitespace-nowrap ${
                    words.length > 1 && w === words.length - 1
                      ? "text-red-500"
                      : "text-white"
                  }`}
                >
                  {word.split("").map((c, i) => (
                    <span key={i} className="char inline-block opacity-0">
                      {c}
                    </span>
                  ))}
                </span>
                {w < words.length - 1 && " "}
              </span>
            ))}
          </h1>

          <p className="hero-item mt-4 font-mono text-lg text-white/80 opacity-0 md:text-2xl">
            Je suis <Typewriter words={ROLES} />
          </p>

          {/* présentation */}
          <p className="hero-item mt-8 max-w-lg text-base leading-relaxed text-white/60 opacity-0 md:text-lg">
            {DESCRIPTION}
          </p>

          <ul className="hero-item mt-5 flex flex-wrap gap-2 font-mono text-xs text-white/70 opacity-0 md:text-sm">
            {STACK.map((tech) => (
              <li
                key={tech}
                className="rounded border border-red-500/30 bg-red-500/5 px-3 py-1"
              >
                {tech}
              </li>
            ))}
          </ul>

          {/* actions */}
          <div className="hero-item mt-10 flex flex-wrap items-center gap-x-8 gap-y-5 opacity-0">
            <div className="flex flex-wrap gap-3">
              <a
                href="#projets"
                onClick={(e) => goTo(e, "projets")}
                className="rounded bg-red-500 px-6 py-3 font-mono text-sm font-semibold text-black shadow-[0_0_30px_-5px_rgba(255,40,60,0.7)] transition hover:bg-red-400"
              >
                Voir mes projets
              </a>
              <a
                href="#contact"
                onClick={(e) => goTo(e, "contact")}
                className="rounded border border-red-500/60 px-6 py-3 font-mono text-sm text-white transition hover:bg-red-500/10"
              >
                Me contacter
              </a>
            </div>

            <ul className="flex gap-5 font-mono text-sm text-white/50">
              {SOCIALS.map(({ label, href }) => (
                <li key={label}>
                  <a
                    href={href}
                    target={href.startsWith("http") ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-red-500"
                  >
                    {label} ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* ---------------- Colonne photo ---------------- */}
        {/* sur mobile, la photo passe au-dessus du texte */}
        <div className="order-first lg:order-last">
          <PhotoFrame />
        </div>
      </div>

      {/* indicateur de scroll (grands écrans uniquement) */}
      <div className="hero-scroll absolute bottom-8 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-3 opacity-0 lg:flex">
        <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/40">
          scroll
        </span>
        <span className="block h-12 w-px overflow-hidden bg-white/10">
          <span className="scroll-dot block h-full w-full bg-red-500" />
        </span>
      </div>
    </section>
  );
}