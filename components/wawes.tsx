"use client";

import { useEffect, useRef } from "react";

/* ============================================================
   RÉGLAGES
   ============================================================ */

const FRONT_COLOR: [number, number, number] = [1.0, 0.1, 0.16];
const BACK_COLOR: [number, number, number] = [0.58, 0.015, 0.28];

const SPEED = 0.18; // vitesse de base
const RIBBONS = 7; // nombre de rubans (minimum 2)
const INTENSITY = 1.0; // luminosité globale (0.7 = plus sombre, 1.3 = plus vif)
const SCROLL_REACTIVE = true; // les vagues glissent et accélèrent au scroll

const QUALITY = 0.78; // résolution de rendu (baisse seule si le PC rame)
const MAX_DPR = 1.75;
const MAX_FPS = 60;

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

uniform vec2 u_res;
uniform float u_time;
uniform float u_scroll;
uniform float u_intensity;
uniform vec3 u_front;
uniform vec3 u_back;
uniform vec2 u_mouse;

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

// points lumineux qui montent lentement (et suivent le scroll)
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

  // largeur du monde : evite des vagues plates sur telephone (portrait)
  float px = uv.x * max(aspect, 1.6);

  // ---------- fond ----------
  vec3 color = mix(
    vec3(0.036, 0.002, 0.010),
    vec3(0.004, 0.000, 0.002),
    smoothstep(0.0, 1.0, uv.y)
  );

  float ambient = exp(-length((uv - vec2(0.52, 0.48)) * vec2(0.9, 1.5)) * 2.8);
  color += mix(u_back, u_front, 0.45) * ambient * 0.045;

  // lueur qui suit la souris (ou se balade seule)
  float md = length((uv - u_mouse) * vec2(aspect, 1.0));
  color += u_front * exp(-md * md * 8.0) * 0.035;

  // ---------- rubans ----------
  for (int i = 0; i < N; i++) {
    float fi = float(i);
    float depth = fi / max(float(N - 1), 1.0); // 0 = fond, 1 = premier plan
    float seed = fi * 1.61803398875;

    // parallaxe souris + scroll : les rubans proches bougent plus
    float x = px
      + u_mouse.x * (depth - 0.35) * 0.18
      + u_scroll * (0.25 + depth * 0.5);

    // centre du ruban
    float a1 = x * 2.15 + time * 0.38 + seed;
    float mainWave = sin(a1) * 0.080;
    float slowWave = sin(x * 0.72 + time * 0.11 + seed * 2.7) * 0.050;
    float secondary = sin(x * 4.25 - time * 0.23 + seed * 2.1) * 0.032;

    // mouvement organique : sinus a phase deformee (leger, sans bruit)
    float organic =
      sin(x * 1.3 + sin(x * 0.9 + time * 0.17 + seed * 4.0) * 2.2 + seed) * 0.022;

    float center = 0.14 + depth * 0.71
      + slowWave + mainWave + secondary + organic
      + (u_mouse.y - 0.5) * 0.025 * depth;

    // largeur : le ruban se pince puis s'elargit
    float widthWave = sin(x * 1.85 - time * 0.16 + seed);
    float width = max(0.054 + widthWave * 0.018 + depth * 0.010, 0.028);

    float d = (uv.y - center) / width;
    float ad = abs(d);

    // trop loin du ruban : aucune influence sur ce pixel
    if (ad > 4.0) continue;

    vec3 rc = mix(u_back, u_front, smoothstep(0.0, 1.0, depth));
    vec3 hot = mix(rc, vec3(1.0, 0.78, 0.80), 0.52);

    // corps et halo
    float body = exp(-d * d * 1.45);
    float halo = exp(-d * d * 0.25);

    // aretes : nettes devant, floues au fond
    float es = mix(5.0, 10.0, depth);
    float e1 = (ad - 0.80) * es;
    float edge = exp(-e1 * e1);

    float e2 = (ad - 0.48) * 5.0;
    float innerEdge = exp(-e2 * e2);

    // fils de soie : ils s'estompent si le ruban est trop etroit
    // pour les afficher sans scintillement
    float pxH = width * u_res.y;
    float aa1 = smoothstep(3.5, 7.0, pxH * 0.185);
    float aa2 = smoothstep(3.5, 7.0, pxH * 0.286);

    float f1 = 0.5 + 0.5 * sin(d * 34.0 + sin(x * 3.2 + time * 0.30 + seed) * 3.5);
    float f2 = 0.5 + 0.5 * sin(d * 22.0 - sin(x * 2.3 - time * 0.24 + seed * 1.7) * 4.5);

    float silk = pow7(f1) * 0.62 * aa1 + pow8(f2) * 0.38 * aa2;
    silk *= 1.0 - smoothstep(0.18, 1.08, ad);

    // relief : la lumiere accroche les pentes, le bord haut est plus eclaire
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

  // ---------- particules ----------
  float pn = particles(uv, aspect, time, u_scroll * 3.4, 17.0, 0.70, 0.055);
  float pf = particles(uv + 0.37, aspect, time, u_scroll * 0.7, 7.0, 0.42, 0.105);
  vec3 pc = mix(u_front, vec3(1.0, 0.72, 0.76), 0.58);
  color += pc * (pn * 0.24 + pf * 0.055);

  // ---------- finitions ----------
  color *= u_intensity;

  // compression douce des hautes lumieres (croisements de rubans)
  color = 1.0 - exp(-color * 1.38);

  float vd = length((uv - 0.5) * vec2(1.0, 0.90));
  color *= mix(0.56, 1.0, 1.0 - smoothstep(0.30, 0.88, vd));

  // grain fixe : evite les bandes de couleur dans les degrades
  color += (hash12(floor(gl_FragCoord.xy)) - 0.5) * 0.007;

  gl_FragColor = vec4(color, 1.0);
}
`;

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

    // partages entre les (re)creations du contexte WebGL
    let quality = QUALITY;
    let teardown: (() => void) | null = null;

    const setup = (): (() => void) | null => {
      const gl = canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "default",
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
      if (!vert || !frag || !program || !buffer) return null;

      gl.attachShader(program, vert);
      gl.attachShader(program, frag);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return null;
      }
      gl.useProgram(program);

      // un grand triangle qui couvre tout l'ecran
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );
      const position = gl.getAttribLocation(program, "a_pos");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      const uRes = gl.getUniformLocation(program, "u_res");
      const uTime = gl.getUniformLocation(program, "u_time");
      const uScroll = gl.getUniformLocation(program, "u_scroll");
      const uMouse = gl.getUniformLocation(program, "u_mouse");

      gl.uniform3f(gl.getUniformLocation(program, "u_front"), ...FRONT_COLOR);
      gl.uniform3f(gl.getUniformLocation(program, "u_back"), ...BACK_COLOR);
      gl.uniform1f(gl.getUniformLocation(program, "u_intensity"), INTENSITY);

      /* ---------- souris ---------- */

      let targetX = 0.5;
      let targetY = 0.5;
      let mouseX = 0.5;
      let mouseY = 0.5;
      let lastMove = -Infinity;

      const onPointerMove = (e: PointerEvent) => {
        targetX = e.clientX / window.innerWidth;
        targetY = 1 - e.clientY / window.innerHeight;
        lastMove = performance.now();
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });

      /* ---------- rendu ---------- */

      let simTime = 12;
      let last = 0;
      let lastScrollY = window.scrollY;
      let scrollSmooth = lastScrollY / (window.innerHeight || 1);
      let boost = 0;
      let revealed = false;

      const render = (now: number) => {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
        last = now;

        // sans mouvement de souris, la lumiere se balade toute seule
        if (now - lastMove > 2500) {
          targetX = 0.5 + Math.sin(simTime * 0.9) * 0.32;
          targetY = 0.5 + Math.sin(simTime * 0.63 + 1.3) * 0.22;
        }
        const k = 1 - Math.exp(-dt * 2.2);
        mouseX += (targetX - mouseX) * k;
        mouseY += (targetY - mouseY) * k;

        // scroll : decalage des rubans + acceleration du temps
        let scroll = 0;
        if (SCROLL_REACTIVE) {
          const vh = window.innerHeight || 1;
          const y = window.scrollY;
          const speed = Math.abs(y - lastScrollY) / vh / dt; // ecrans/seconde
          lastScrollY = y;
          boost += (Math.min(speed, 2) - boost) * (1 - Math.exp(-dt * 4));
          scrollSmooth += (y / vh - scrollSmooth) * (1 - Math.exp(-dt * 6));
          scroll = Math.min(scrollSmooth, 30);
        }

        simTime += dt * SPEED * (1 + boost * 1.2);

        gl.uniform1f(uTime, simTime);
        gl.uniform1f(uScroll, scroll);
        gl.uniform2f(uMouse, mouseX, mouseY);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // apparition en fondu apres le premier rendu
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

        // sur mobile, la barre d'adresse fait varier la hauteur pendant le
        // scroll : on ignore ces petites variations (pas de clignotement)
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

        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uRes, w, h);

        // le canvas vient d'etre efface : en mode sans animation, on redessine
        if (reduce) render(performance.now());
      };

      let resizeTimer = 0;
      const onResize = () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => resize(), 100);
      };
      window.addEventListener("resize", onResize, { passive: true });

      /* ---------- boucle + qualite adaptative ---------- */

      let raf = 0;
      let lastRender = 0;
      let warmup = 0;
      let frames = 0;
      let acc = 0;

      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);

        // plafond de FPS (inutile de tourner a 144 Hz pour un fond lent)
        if (now - lastRender < 1000 / MAX_FPS - 4) return;
        const delta = now - lastRender;
        lastRender = now;

        render(now);

        // on ignore les premieres images (chargement de la page)
        if (warmup < 45) {
          warmup++;
          return;
        }

        if (delta < 100) {
          acc += delta;
          frames++;
        }

        if (frames >= 90) {
          // moyenne > 34 ms par image : moins de 30 fps, on baisse la resolution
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

      return () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(resizeTimer);
        window.removeEventListener("resize", onResize);
        window.removeEventListener("pointermove", onPointerMove);
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
        gl.deleteShader(vert);
        gl.deleteShader(frag);
      };
    };

    /* ---------- perte / restauration du contexte WebGL ---------- */

    const onLost = (e: Event) => {
      e.preventDefault();
      teardown?.();
      teardown = null;
    };
    const onRestored = () => {
      teardown = setup();
    };

    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    teardown = setup();

    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      teardown?.();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
      style={{
        // visible avant le premier rendu, et si WebGL n'est pas disponible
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