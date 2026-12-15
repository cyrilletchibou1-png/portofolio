"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/* ============================================================
   À PERSONNALISER
   ============================================================ */

const TITLE = "Travaillons ensemble";
const PROMPT = "> ./contact.sh";
const INTRO =
  "Un projet, une question, une idée ? Remplis le formulaire et je te réponds rapidement.";

const EMAIL = "cyrilletchibou1@gmail.com";

// Envoi du formulaire.
// - "" : le bouton ouvre l'application mail avec le message pré-rempli.
// - une URL (ex : "https://formspree.io/f/xxxx") : le message est envoyé par ce service.
const ENDPOINT = "";

/* ============================================================
   RÉGLAGES
   ============================================================ */

// Longueur du scroll pour jouer toute l'histoire (en hauteurs d'écran).
const PIN_SCREENS = 4;

// Taille maximale des nuages (px) et arrondi du formulaire (px, = rounded-2xl).
const CELL_MAX_RADIUS = 130;
const FORM_RADIUS = 16;

// Distance entre le sol (où la pluie tombe) et le bas de la scène (px).
const GROUND_MARGIN = 28;

// Taille maximale d'un petit cube (demi-côté, en px).
const CUBE_MAX = 12;

// Pluie : quantité de traits (0.3 = bruine, 1 = pluie, 1.5 = averse)
// et inclinaison du vent (0 = verticale, négatif = penche de l'autre côté).
const RAIN_AMOUNT = 1.0;
const WIND = 0.1;

// Couleurs des gouttes (RGB de 0 à 1). Chaque goutte en prend une au hasard.
// Les proportions se règlent dans la fonction rainTint() du shader.
const RAIN_COLORS: Array<[number, number, number]> = [
  [1.0, 0.2, 0.28], // rouge
  [0.62, 0.38, 1.0], // violet
  [1.0, 0.35, 0.72], // rose
  [0.92, 0.95, 1.0], // argent
];

// La pluie s'accélère pendant la division (orage). 0 = vitesse constante.
const STORM_BOOST = 1.4;

// Éclairs : intervalle (en secondes) entre deux éclairs. Désactive avec false.
const LIGHTNING = true;
const LIGHTNING_MIN = 5;
const LIGHTNING_MAX = 11;

const MAX_DPR = 1.5;

type Status = "idle" | "sending" | "sent" | "mailto" | "error";

const STATUS_TEXT: Record<Status, string> = {
  idle: "",
  sending: "Envoi en cours…",
  sent: "Message envoyé, merci !",
  mailto: "Ton application mail s’ouvre…",
  error: "L’envoi a échoué. Écris-moi directement par email.",
};

/* Position d'un élément dans la scène, sans tenir compte des transformations */
function pos(el: HTMLElement, stop: HTMLElement) {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== stop) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const smooth01 = (x: number) => sstep(0, 1, x);

const glVec3 = (c: [number, number, number]) =>
  `vec3(${c.map((n) => n.toFixed(3)).join(", ")})`;

/* ============================================================
   ÉTAT PARTAGÉ ENTRE GSAP ET LE SHADER
   GSAP anime les valeurs 0 -> 1, le canvas les lit à chaque image.
   ============================================================ */

type SceneState = {
  // progression de chaque étape (0 -> 1), animées par GSAP
  appear: number; // le nuage se forme
  prep: number; // le noyau se prépare, les nœuds s'alignent
  split: number; // le nuage se scinde en deux
  travel: number; // le deuxième nuage migre vers le formulaire
  morph: number; // le deuxième nuage devient une carte (le formulaire)
  cubes: number; // les petits cubes viennent s'abriter sous le formulaire

  // géométrie en px, mesurée dans la scène
  O: [number, number]; // centre de la division
  F: [number, number]; // centre du formulaire
  R0: number; // taille du nuage avant division
  R1: number; // taille des nuages après division
  dEnd: number; // écart final entre le centre d'origine et chaque nuage
  arc: number; // hauteur de l'arc de migration
  hw: number; // demi-largeur du formulaire
  hh: number; // demi-hauteur du formulaire
  rr: number; // arrondi des coins
  ground: number; // y du sol où la pluie tombe

  invalidate?: () => void; // redessine une image (mode statique)
};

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

uniform vec2 u_res;     // taille du canvas (px appareil)
uniform float u_dpr;
uniform float u_time;
uniform float u_rain;   // temps de la pluie (accelere pendant l'orage)
uniform float u_storm;  // intensite de l'orage (0 = calme)
uniform float u_ground; // y du sol (px CSS)
uniform vec4 u_bolt;    // eclair : x, y de depart, graine, age (secondes)
uniform vec4 u_cube;    // abri des cubes : x du centre, y du sol, demi-largeur, taille
uniform float u_cubeT;  // arrivee des cubes (0 -> 1)
uniform vec3 u_c1;      // nuage 1 : x, y, taille (px CSS)
uniform vec3 u_c2;      // nuage 2 : x, y, taille
uniform vec3 u_rect;    // formulaire : demi-largeur, demi-hauteur, arrondi
uniform vec2 u_O;       // centre de la division
uniform float u_R1;     // taille de reference
uniform float u_k;      // lissage de la jonction entre les deux nuages
uniform float u_appear;
uniform float u_prep;
uniform float u_split;
uniform float u_morph;

const float RAIN_K = ${RAIN_AMOUNT.toFixed(2)};
const float SLANT = ${WIND.toFixed(2)};
const float PITCH = 0.55;   // inclinaison de la vue sur les cubes

// couleurs des gouttes
const vec3 RC0 = ${glVec3(RAIN_COLORS[0])};
const vec3 RC1 = ${glVec3(RAIN_COLORS[1])};
const vec3 RC2 = ${glVec3(RAIN_COLORS[2])};
const vec3 RC3 = ${glVec3(RAIN_COLORS[3])};

// nuage : uniquement des gris, de l'argent et du blanc froid
const vec3 ICE = vec3(0.88, 0.95, 1.0);
const vec3 SILVER = vec3(0.86, 0.89, 0.94);

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  return vec2(hash12(p), hash12(p + 19.19));
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// union lisse : c'est elle qui forme le "cou" pendant la division
float smin(float a, float b, float k) {
  if (k <= 0.0001) return min(a, b);
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}

// arc electrique : un trait qui crepite entre deux points
float sdArc(vec2 p, vec2 a, vec2 b, float seed, float amp) {
  vec2 ba = b - a;
  float L = max(length(ba), 0.001);
  vec2 dir = ba / L;
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 pa = p - a;
  float along = dot(pa, dir);
  float t = clamp(along / L, 0.0, 1.0);
  float j = (noise(vec2(t * L * 0.09 + seed, u_time * 9.0 + seed * 0.7)) - 0.5) * 2.0
          + 0.5 * (noise(vec2(t * L * 0.25 + seed * 2.0, u_time * 15.0)) - 0.5) * 2.0;
  j *= amp * sin(3.14159 * t);
  float dperp = dot(pa, nrm) - j;
  float dover = along - clamp(along, 0.0, L);
  return length(vec2(dperp, dover));
}

// poussiere argentee tres discrete
float specks(vec2 p, float cell, float speed, float rad) {
  vec2 g = p / cell + vec2(0.0, u_time * speed / cell);
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash12(id);
  if (h < 0.7) return 0.0;
  vec2 off = (hash22(id + 3.7) - 0.5) * 0.6;
  float d = length(f - off) * cell;
  return exp(-(d * d) / (rad * rad)) * (0.5 + 0.5 * sin(u_time * 1.2 + h * 40.0));
}

/* ---------- le nuage : six bulles (x, y, rayon) en unites de nuage ---------- */

vec3 puffAt(int i) {
  if (i == 0) return vec3(-0.50, 0.12, 0.27);
  if (i == 1) return vec3(-0.36, -0.06, 0.33);
  if (i == 2) return vec3(0.02, -0.28, 0.46);
  if (i == 3) return vec3(0.44, -0.04, 0.32);
  if (i == 4) return vec3(0.52, 0.12, 0.27);
  return vec3(0.0, 0.10, 0.34);
}

// forme : union lisse des bulles, qui "respirent" doucement
float sdCloud(vec2 q, float s) {
  vec2 u = q / max(s, 1.0);
  float d = 100000.0;
  for (int i = 0; i < 6; i++) {
    vec3 pf = puffAt(i);
    float wob = 0.012 * sin(u_time * (1.1 + 0.17 * float(i)) + float(i) * 1.7);
    float di = length(u - pf.xy) - pf.z - wob;
    d = (i == 0) ? di : smin(d, di, 0.13);
  }
  return d * s;
}

// couleur : chaque bulle est un petit dome eclaire d'en haut a gauche.
// Nuage d'orage : blanc argente au sommet, gris sombre en dessous.
vec3 cloudShade(vec2 q, float s) {
  vec2 u = q / max(s, 1.0);
  float hBest = 0.0;
  vec3 nBest = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < 6; i++) {
    vec3 pf = puffAt(i);
    vec2 v = (u - pf.xy) / pf.z;
    float h = sqrt(max(1.0 - dot(v, v), 0.0));
    if (h > hBest) {
      hBest = h;
      nBest = vec3(v, h);
    }
  }
  vec3 n = normalize(nBest);
  vec3 L = normalize(vec3(-0.35, -0.75, 0.55));
  float diff = clamp(dot(n, L) * 0.5 + 0.5, 0.0, 1.0);
  diff = diff * diff * (3.0 - 2.0 * diff);
  vec3 col = mix(vec3(0.28, 0.30, 0.36), vec3(0.94, 0.95, 0.98), diff);
  float low = smoothstep(-0.10, 0.55, u.y);
  col *= 1.0 - 0.25 * low;
  return col;
}

/* ---------- effets electroniques ---------- */

// arcs qui crepitent entre deux bulles du nuage (0..1)
float cloudArcs(vec2 p, vec2 c, float s, float seed, float storm) {
  float I = 0.0;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float slice = floor(u_time * (3.0 + 2.0 * storm) + fk * 1.7 + seed);
    float hh = hash12(vec2(slice, fk + seed));
    if (hh < 0.55 + 0.25 * storm) {
      int ia = int(mod(floor(hash12(vec2(slice, 11.0 + fk)) * 6.0), 6.0));
      int ib = int(mod(float(ia) + 2.0 + floor(hash12(vec2(slice, 23.0 + fk)) * 3.0), 6.0));
      vec2 a = c + puffAt(ia).xy * s;
      vec2 b = c + puffAt(ib).xy * s;
      float d = sdArc(p, a, b, slice + fk * 3.1, 0.07 * s);
      float flick = 0.55 + 0.45 * hash12(vec2(floor(u_time * 40.0), fk));
      I = max(I, (exp(-d * d / 1.2) + 0.35 * exp(-d * d / 30.0)) * flick);
    }
  }
  return I;
}

// boule de plasma : un coeur blanc avec des arcs qui partent dans tous les sens
float plasma(vec2 p, vec2 c, float rn) {
  vec2 q = p - c;
  float dn = length(q);
  float I = exp(-dn * dn / (rn * rn * 0.45)) + exp(-dn * dn / (rn * rn * 7.0)) * 0.35;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float tick = floor(u_time * 9.0 + fk * 1.3);
    float ang = hash12(vec2(tick, fk + 5.0)) * 6.2832;
    float L = rn * (2.2 + 2.0 * hash12(vec2(tick, fk + 9.0)));
    vec2 b = c + vec2(cos(ang), sin(ang)) * L;
    float da = sdArc(p, c, b, tick + fk * 4.1, 0.10 * L);
    I = max(I, exp(-da * da / 1.0) * 0.9);
  }
  return clamp(I, 0.0, 1.0);
}

// eclair : ligne brisee du nuage jusqu'au sol, avec une branche
float boltDist(vec2 p, vec2 a, float seed) {
  float H = u_ground - a.y;
  float xEnd = a.x + (hash12(vec2(seed, 1.0)) - 0.5) * 0.30 * H;
  vec2 prev = a;
  vec2 mid = a;
  float dmin = 100000.0;
  for (int i = 1; i <= 8; i++) {
    float fi = float(i);
    float t = fi / 8.0;
    float jx = (hash12(vec2(seed, fi * 7.7)) - 0.5) * 40.0;
    if (i == 8) jx = 0.0;
    vec2 cur = vec2(mix(a.x, xEnd, t) + jx, a.y + t * H);
    dmin = min(dmin, sdSeg(p, prev, cur));
    if (i == 4) mid = cur;
    prev = cur;
  }
  float dir = hash12(vec2(seed, 91.0)) > 0.5 ? 1.0 : -1.0;
  prev = mid;
  for (int i = 1; i <= 4; i++) {
    float fi = float(i);
    float t = fi / 4.0;
    float jx = (hash12(vec2(seed, 40.0 + fi)) - 0.5) * 20.0;
    vec2 cur = mid + vec2(dir * 0.22 * H * t + jx, 0.42 * H * t);
    dmin = min(dmin, 1.6 * sdSeg(p, prev, cur));
    prev = cur;
  }
  return dmin;
}

/* ---------- la pluie coloree ---------- */

// couleur d'une goutte : rouge, violet, rose ou argent
vec3 rainTint(float h) {
  if (h < 0.34) return RC0;
  if (h < 0.68) return RC1;
  if (h < 0.84) return RC2;
  return RC3;
}

// Une couche de pluie : des traits fins, inclines par le vent, avec une tete
// nette et une queue qui s'efface (flou de mouvement). Plus la couche est
// proche, plus les traits sont longs, epais, rapides et brillants.
vec3 rainLayer(
  vec2 p, float colW, float period, float speed,
  float len, float width, float seed, float density
) {
  vec2 pr = vec2(p.x + p.y * SLANT, p.y);
  float cx = floor(pr.x / colW);
  float hx = hash12(vec2(cx, seed));
  float fx = pr.x / colW - cx;
  float xo = 0.2 + 0.6 * hash12(vec2(cx, seed + 3.1));
  float dxp = abs(fx - xo) * colW;
  if (dxp > width * 3.5) return vec3(0.0);

  float g = pr.y / period - u_rain * speed * (0.85 + 0.3 * hx) + hx * 17.0;
  float cid = floor(g);
  float f = fract(g);
  float hc = hash12(vec2(cx + seed * 13.0, cid));
  if (hc > clamp(density * RAIN_K, 0.0, 1.0)) return vec3(0.0);

  float lf = len / period;
  float head = lf + (0.97 - lf) * hash12(vec2(cx, cid + 5.0));
  float u = (head - f) / lf;          // 0 = tete (en bas), 1 = queue (en haut)
  if (u < 0.0 || u > 1.0) return vec3(0.0);

  float along = smoothstep(0.0, 0.06, u) * (1.0 - u);
  float across = exp(-dxp * dxp / (width * width));
  float shimmer = 0.7 + 0.3 * hash12(vec2(cx, cid + floor(u_time * 18.0)));

  // chaque trait a sa couleur, avec une tete plus claire
  vec3 tint = rainTint(hash12(vec2(cx * 1.7 + seed, cid + 31.0)));
  tint = mix(tint, vec3(1.0), 0.35 * (1.0 - smoothstep(0.0, 0.3, u)));
  return tint * (along * across * shimmer);
}

// Une zone de pluie. xs = x + y * SLANT : tous les points d'un meme trait de
// pluie ont le meme xs. zone = [xs min, xs max], y0 = ou la pluie commence.
// sh = abri : les traits dont xs est dans [sh.x, sh.y] s'arretent a y = sh.z
// (sh.z = 0 : pas d'abri).
vec3 rainZone(
  vec2 p, vec2 zone, float edge, float y0,
  float amt, float seed, float flash, vec3 sh
) {
  if (amt < 0.01 || p.y < y0 - 4.0 || p.y > u_ground + 2.0) return vec3(0.0);

  float xs = p.x + p.y * SLANT;
  float mask = smoothstep(zone.x - edge, zone.x, xs)
             * (1.0 - smoothstep(zone.y, zone.y + edge, xs))
             * smoothstep(y0 - 2.0, y0 + 22.0, p.y);
  if (sh.z > 0.0 && xs > sh.x && xs < sh.y && p.y > sh.z) mask = 0.0;
  if (mask < 0.01) return vec3(0.0);

  vec3 col = rainLayer(p, 9.0, 90.0, 3.0, 30.0, 0.55, seed + 1.0, 0.55) * 0.40
           + rainLayer(p, 13.0, 130.0, 5.0, 52.0, 0.75, seed + 2.0, 0.50) * 0.70
           + rainLayer(p, 22.0, 190.0, 5.6, 88.0, 1.15, seed + 3.0, 0.42);
  return col * mask * amt * (1.0 + 1.6 * flash);
}

// pluie qui tombe sous un nuage
vec3 rainCloud(vec2 p, vec3 c, float amt, float seed, float flash) {
  float s = c.z * 1.2;
  float yTop = c.y + 0.30 * s;
  if (u_ground - yTop < 10.0) return vec3(0.0);
  float xc = c.x + yTop * SLANT;
  return rainZone(
    p, vec2(xc - 0.55 * s, xc + 0.55 * s), 0.25 * s, yTop,
    amt, seed, flash, vec3(0.0)
  );
}

// Quand les gouttes touchent une surface (le sol ou le toit) : un anneau
// ecrase qui s'etale, et quelques gouttelettes projetees qui retombent.
// gy = hauteur de la surface, zone = traits concernes, sh = abri (sans pluie).
vec3 splashes(
  vec2 p, vec2 zone, float gy,
  float amt, float seed, float flash, vec3 sh
) {
  vec3 col = vec3(0.0);
  float dyg = p.y - gy;
  if (amt < 0.01 || dyg > 8.0 || dyg < -34.0) return col;

  float cw = 16.0;
  float k0 = floor((p.x + gy * SLANT) / cw);
  for (int k = -1; k <= 1; k++) {
    float kc = k0 + float(k);
    float cxs = (kc + 0.5) * cw;
    bool inZone = cxs > zone.x && cxs < zone.y;
    bool covered = sh.z > 0.0 && cxs > sh.x && cxs < sh.y;
    if (inZone && !covered) {
      float hc = hash12(vec2(kc, seed));
      float ph = u_rain * 2.4 + hc * 10.0;
      float ev = floor(ph);
      float age = fract(ph);
      if (hash12(vec2(kc + seed, ev)) < 0.5 * clamp(RAIN_K, 0.0, 1.5)) {
        float sxp = (kc + 0.2 + 0.6 * hash12(vec2(kc, ev + 3.0))) * cw - gy * SLANT;
        vec3 sc = rainTint(hash12(vec2(kc + seed * 3.0, ev + 55.0)));

        float rad = 2.5 + age * 13.0;
        vec2 e = vec2((p.x - sxp) / rad, dyg / (rad * 0.26));
        float a = length(e) - 1.0;
        col += sc * exp(-a * a * 36.0) * (1.0 - age) * (1.0 - age) * 0.7;

        for (int j = 0; j < 3; j++) {
          float fj = float(j);
          float vx = (hash12(vec2(kc + fj, ev + 8.0)) - 0.5) * 24.0;
          float vy = 16.0 + 18.0 * hash12(vec2(kc + fj, ev + 12.0));
          vec2 dp = vec2(sxp + vx * age, gy - vy * age * (1.0 - age) * 2.0);
          float dd = length(p - dp);
          col += mix(sc, vec3(1.0), 0.4) * exp(-dd * dd / 1.6) * (1.0 - age) * 0.9;
        }
      }
    }
  }
  return col * amt * (1.0 + 1.2 * flash);
}

// eclaboussures au sol sous un nuage
vec3 splashCloud(vec2 p, vec3 c, float amt, float seed, float flash) {
  float s = c.z * 1.2;
  float yTop = c.y + 0.30 * s;
  if (u_ground - yTop < 10.0) return vec3(0.0);
  float xc = c.x + yTop * SLANT;
  return splashes(
    p, vec2(xc - 0.62 * s, xc + 0.62 * s), u_ground,
    amt, seed, flash, vec3(0.0)
  );
}

// brume basse et reflet humide sur le sol, sous un nuage
float groundMist(vec2 p, vec3 c, float amt) {
  float s = c.z * 1.2;
  float yTop = c.y + 0.30 * s;
  float above = u_ground - p.y;           // > 0 au-dessus du sol
  if (above < -6.0 || above > 60.0 || amt < 0.01) return 0.0;
  float xc = c.x - (u_ground - yTop) * SLANT;
  float dx = (p.x - xc) / (0.9 * s);
  float n = noise(vec2(p.x * 0.02 + u_time * 0.15, p.y * 0.07));
  float fog = exp(-max(above, 0.0) / 16.0) * (0.5 + 0.7 * n) * 0.10;
  float sheen = exp(-above * above / 4.0) * 0.10;
  return (fog + sheen) * exp(-dx * dx) * amt;
}

/* ---------- les petits cubes ---------- */

vec3 cubeTint(float fi) {
  if (fi < 0.5) return RC0;
  if (fi < 1.5) return RC1;
  if (fi < 2.5) return RC3;
  if (fi < 3.5) return RC2;
  return mix(RC0, RC1, 0.5);
}

// Un cube de cote 2h, centre en c, tourne de yaw autour de la verticale, vu
// legerement d'en haut. On lance un rayon par pixel contre la boite : on voit
// donc vraiment les faces apparaitre et disparaitre quand il tourne.
// Sur la face avant : deux yeux dont les pupilles suivent le regard (look).
vec4 cubeShade(vec2 p, vec2 c, float h, float yaw, float look, float blink, vec3 col) {
  vec2 q = p - c;
  if (abs(q.x) > h * 1.9 || abs(q.y) > h * 1.9) return vec4(0.0);

  float cb = cos(yaw);
  float sb = sin(yaw);
  float cP = cos(PITCH);
  float sP = sin(PITCH);
  float z0 = 3.0 * h;

  // rayon : repere de la vue -> repere du cube
  vec3 rx = vec3(q.x, cP * q.y - sP * z0, sP * q.y + cP * z0);
  vec3 ro = vec3(cb * rx.x - sb * rx.z, rx.y, sb * rx.x + cb * rx.z);
  vec3 rd = vec3(sb * cP, sP, -cb * cP);

  vec3 inv = 1.0 / (rd + vec3(0.00001));
  vec3 t1 = (-vec3(h) - ro) * inv;
  vec3 t2 = (vec3(h) - ro) * inv;
  vec3 tn = min(t1, t2);
  vec3 tf = max(t1, t2);
  float tNear = max(max(tn.x, tn.y), tn.z);
  float tFar = min(min(tf.x, tf.y), tf.z);
  if (tNear > tFar || tFar < 0.0) return vec4(0.0);

  vec3 hit = ro + rd * tNear;
  vec3 n = -sign(rd) * step(tn.yzx, tn.xyz) * step(tn.zxy, tn.xyz);

  // eclairage : normale dans la vue
  vec3 nv = vec3(cb * n.x + sb * n.z, n.y, -sb * n.x + cb * n.z);
  vec3 nw = vec3(nv.x, cP * nv.y + sP * nv.z, -sP * nv.y + cP * nv.z);
  vec3 Lv = normalize(vec3(-0.4, -0.7, 0.6));
  float diff = clamp(dot(nw, Lv), 0.0, 1.0);

  // coordonnees sur la face, bords lumineux
  vec2 uv = abs(n.z) > 0.5 ? hit.xy / h : (abs(n.y) > 0.5 ? hit.xz / h : hit.zy / h);
  float edge = max(abs(uv.x), abs(uv.y));
  float rim = smoothstep(0.80, 1.0, edge);

  vec3 c0 = col * (0.20 + 0.60 * diff) + col * rim * 0.9;
  c0 += vec3(0.10) * diff * diff;

  // visage sur la face avant
  if (n.z > 0.5) {
    float er = 1.0 - 0.9 * blink;
    vec2 eL = vec2(-0.34, -0.06);
    vec2 eR = vec2(0.34, -0.06);
    vec2 sz = vec2(0.20, 0.26 * er + 0.001);
    float dL = length((uv - eL) / sz);
    float dR = length((uv - eR) / sz);
    float eye = max(1.0 - smoothstep(0.85, 1.0, dL), 1.0 - smoothstep(0.85, 1.0, dR));

    vec2 po = vec2(look * 0.09, 0.0);
    vec2 pz = vec2(0.10, 0.12 * er + 0.001);
    float pL = 1.0 - smoothstep(0.7, 1.0, length((uv - eL - po) / pz));
    float pR = 1.0 - smoothstep(0.7, 1.0, length((uv - eR - po) / pz));

    c0 = mix(c0, vec3(0.96, 0.97, 1.0), eye);
    c0 = mix(c0, vec3(0.03, 0.03, 0.07), max(pL, pR) * eye);
  }
  return vec4(c0, 1.0);
}

void main() {
  // pixel courant en px CSS, origine en haut a gauche (comme le DOM)
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  float T = u_time;
  float R1 = u_R1;

  vec3 rgb = vec3(0.0);
  float alpha = 0.0;

  // ---------- eclair : intensite du flash (0..1) ----------
  float age = u_bolt.w;
  float flash = 0.0;
  if (age >= 0.0 && age < 1.2) {
    flash = exp(-age * 8.0);
    if (age > 0.13) flash += 0.7 * exp(-(age - 0.13) * 9.0);
  }
  flash = clamp(flash, 0.0, 1.0);

  // ---------- milieu : poussiere argentee tres discrete ----------
  float sp0 = specks(p, 70.0, 6.0, 2.2) * 0.5 + specks(p + 40.0, 140.0, 3.0, 3.6) * 0.3;
  rgb += SILVER * sp0 * 0.25 * u_appear;

  // rien d'autre a dessiner tant que le nuage n'existe pas
  if (u_c1.z > 0.5) {
    float s1 = u_c1.z * 1.2;
    float s2 = u_c2.z * 1.2;
    float ap = smoothstep(0.7, 1.0, u_appear);

    // glitch electronique : par moments, des bandes de pixels glissent
    float band = floor(p.y / 5.0);
    float gt = floor(T * 7.0);
    float gOn = step(0.93, hash12(vec2(floor(T * 2.0), 3.3)));
    float gb = step(0.72, hash12(vec2(band, gt)));
    float gx = gOn * gb * (hash12(vec2(band, gt + 9.0)) - 0.5) * 14.0;
    vec2 pg = vec2(p.x + gx, p.y);

    vec2 q1 = pg - u_c1.xy;
    vec2 q2 = mix(pg, p, u_morph) - u_c2.xy;   // la carte finale ne glitche pas

    // nuage 1 : un nuage. nuage 2 : un nuage qui devient le rectangle du formulaire
    float d1 = sdCloud(q1, s1);
    float d2 = mix(sdCloud(q2, s2), sdRoundBox(q2, u_rect.xy, u_rect.z), u_morph);
    float d = smin(d1, d2, u_k);

    float wd = smoothstep(-5.0, 5.0, d1 - d2);  // 0 = nuage 1, 1 = nuage 2
    float mm = u_morph * wd;                     // morphing local au nuage 2
    float cover = 1.0 - smoothstep(-0.75, 0.75, d);

    vec2 qm = mix(q1, q2, wd);
    float sm = mix(s1, s2, wd);
    vec2 qn = qm / max(sm, 1.0);

    // flash au moment ou les deux nuages se separent
    float sx = (u_split - 0.9) * 9.0;
    float sep = exp(-sx * sx);

    // ---------- corps du nuage (ou verre sombre du formulaire) ----------
    vec3 body = vec3(0.0);
    if (d < 3.0) {
      vec3 cloudC = cloudShade(qm, sm);
      cloudC *= 0.95 + 0.09 * noise(qn * 6.0 + vec2(T * 0.03, 0.0));
      cloudC *= 1.0 - 0.05 * (0.5 + 0.5 * sin(p.y * 1.8 - T * 4.0));  // balayage electronique
      cloudC += vec3(0.55, 0.65, 0.85) * flash * 0.35;                 // l'eclair illumine le nuage
      body = mix(cloudC, vec3(0.020, 0.022, 0.032), mm);

      // coeur de plasma : un seul avant la division, un par nuage apres
      float n0 = (1.0 - smoothstep(0.0, 0.35, u_prep)) * (1.0 - smoothstep(0.0, 0.08, u_split));
      float nn = smoothstep(0.78, 1.0, u_split);
      float nD = nn * (1.0 - smoothstep(0.0, 0.45, u_morph));
      vec2 oc = vec2(0.0, -0.05 * s1);
      vec2 cm = 0.5 * (u_c1.xy + u_c2.xy) + oc;

      if (n0 > 0.01) body = mix(body, ICE, plasma(p, cm, 0.14 * s1) * n0);
      if (nn > 0.01) body = mix(body, ICE, plasma(p, u_c1.xy + oc, 0.14 * s1) * nn);
      if (nD > 0.01) body = mix(body, ICE, plasma(p, u_c2.xy + oc, 0.14 * s2) * nD);

      // arcs qui crepitent dans chaque nuage (plus nombreux pendant l'orage)
      float ar1 = cloudArcs(p, u_c1.xy, s1, 0.0, u_storm);
      float ar2 = cloudArcs(p, u_c2.xy, s2, 17.0, u_storm)
                * smoothstep(0.02, 0.25, u_split) * (1.0 - smoothstep(0.0, 0.4, u_morph));
      float arcI = clamp(max(ar1, ar2) * ap, 0.0, 1.0);
      body = mix(body, ICE, arcI * 0.9);
      body += ICE * arcI * 0.25;

      // replication : noeuds de donnees + arcs electriques entre les poles
      float chrA = smoothstep(0.0, 0.5, u_prep) * (1.0 - smoothstep(0.78, 0.97, u_split));
      if (chrA > 0.01) {
        float pull = smoothstep(0.12, 0.78, u_split);
        float eqk = smoothstep(0.0, 0.9, u_prep);
        vec2 pole1 = u_c1.xy + oc - vec2(0.62 * u_c1.z, 0.0);
        vec2 pole2 = u_c2.xy + oc + vec2(0.62 * u_c2.z, 0.0);
        float chCore = 0.0;
        float fib = 0.0;

        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          float yi = (fi - 1.5) * 0.30 * R1;
          float ang = fi * 1.9 + 0.7;

          // disperses autour du coeur, puis alignes sur l'equateur
          vec2 scatter = u_O + oc + vec2(cos(ang), sin(ang)) * 0.26 * R1;
          vec2 base = mix(scatter, u_O + oc + vec2(0.0, yi), eqk);

          // chaque noeud se dedouble : une copie part vers chaque nuage
          vec2 tl = u_c1.xy + oc + vec2(sin(fi * 2.3) * 0.10 * R1, yi * 0.55);
          vec2 tr = u_c2.xy + oc + vec2(sin(fi * 2.3 + 1.0) * 0.10 * R1, yi * 0.55);
          vec2 lp = mix(base + vec2(-0.03 * R1, 0.0), tl, pull);
          vec2 rp = mix(base + vec2(0.03 * R1, 0.0), tr, pull);

          vec2 hv = vec2(0.0, 0.10 * R1);
          float dc = min(sdSeg(p, lp - hv, lp + hv), sdSeg(p, rp - hv, rp + hv));
          chCore = max(chCore, 1.0 - smoothstep(0.030 * R1, 0.030 * R1 + 1.5, dc));

          float df = min(
            sdArc(p, pole1, lp, fi * 5.3, 0.06 * R1),
            sdArc(p, pole2, rp, fi * 5.3 + 2.0, 0.06 * R1)
          );
          fib = max(fib, exp(-df * df / 1.2));
        }

        float sa = smoothstep(0.3, 0.7, u_prep) * (1.0 - smoothstep(0.7, 0.95, u_split));
        body = mix(body, ICE, fib * 0.8 * sa);
        body = mix(body, vec3(1.0), chCore * chrA);
      }
    }

    float fillA = mix(0.96, 0.82, mm);
    rgb += body * fillA * cover;
    alpha = max(alpha, fillA * cover);

    // ---------- contour : liseré clair du nuage, bord argente de la carte ----------
    // sur la carte, un reflet de lumiere fait le tour du bord
    float ang2 = atan(q2.y, q2.x);
    float hiCard = pow(0.5 + 0.5 * sin(ang2 * 2.0 - T * 2.2), 8.0) * mm;
    float line = exp(-d * d / 1.6);
    vec3 memC = mix(vec3(0.85, 0.88, 0.95), ICE, mm);
    float memI = mix(0.35, 0.55 + 1.2 * hiCard, mm);
    rgb += memC * line * memI;
    alpha = max(alpha, line * 0.6);

    // etincelles qui sautent le long du bord du nuage
    float ang = atan(qm.y, qm.x);
    float sparks = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float tick = floor(T * 6.0 + fi * 2.3);
      float ha = hash12(vec2(tick, fi + 40.0)) * 6.2832 - 3.1416;
      float da = abs(ang - ha);
      da = min(da, 6.2832 - da);
      float on = step(0.55, hash12(vec2(tick, fi + 70.0)));
      sparks += exp(-d * d / 2.5) * exp(-da * da * 40.0) * on;
    }
    rgb += ICE * sparks * 1.3 * (1.0 - mm) * ap;

    // ---------- halo argente (plus vif pendant un eclair) ----------
    float gs = mix(0.28 * sm, 0.12 * sm, mm);
    float outGlow = exp(-max(d, 0.0) / gs) * (1.0 - cover);
    rgb += mix(vec3(0.62, 0.68, 0.80), ICE, flash) * outGlow * mix(0.22, 0.14, mm)
         * (1.0 + (sep * 0.8 + flash * 2.0 + u_storm * 0.4) * (1.0 - mm));

    // ---------- la pluie coloree ----------
    float am1 = ap;
    float am2 = ap * smoothstep(0.02, 0.25, u_split) * (1.0 - smoothstep(0.0, 0.5, u_morph));
    float amR = ap * smoothstep(0.35, 0.95, u_morph);

    vec3 rn = rainCloud(p, u_c1, am1, 0.0, flash) + rainCloud(p, u_c2, am2, 41.0, flash)
            + splashCloud(p, u_c1, am1, 0.0, flash) + splashCloud(p, u_c2, am2, 41.0, flash);

    // le formulaire sert de toit : la pluie tombe dessus et autour,
    // et jamais en dessous (l'ombre du toit suit l'inclinaison du vent)
    if (amR > 0.01) {
      float cTop = u_c2.y - u_rect.y;
      float lo = u_c2.x - u_rect.x + cTop * SLANT;
      float hi = u_c2.x + u_rect.x + cTop * SLANT;
      float wm = 0.6 * u_rect.x;
      vec3 shel = vec3(lo, hi, cTop);
      rn += rainZone(p, vec2(lo - wm, hi + wm), 30.0, 0.0, amR, 77.0, flash, shel);
      rn += splashes(p, vec2(lo, hi), cTop, amR, 91.0, flash, vec3(0.0));
      rn += splashes(p, vec2(lo - wm, hi + wm), u_ground, amR, 63.0, flash, shel);
    }

    rn += SILVER * (groundMist(p, u_c1, am1) + groundMist(p, u_c2, am2)) * (1.0 + flash * 2.0);

    // ---------- l'eclair ----------
    if (age >= 0.0 && age < 0.4) {
      float H = u_ground - u_bolt.y;
      if (H > 20.0 && p.y > u_bolt.y - 6.0 && p.y < u_ground + 4.0
          && abs(p.x - u_bolt.x) < 0.45 * H + 60.0) {
        float bd = boltDist(p, u_bolt.xy, u_bolt.z);
        rn += (ICE * exp(-bd * bd / 1.4) * 1.3 + vec3(0.7, 0.8, 1.0) * exp(-bd * bd / 60.0) * 0.45) * flash;
      }
    }
    // le sol s'illumine au point d'impact
    float bgx = (p.x - u_bolt.x) / 90.0;
    float bgy = p.y - u_ground;
    rn += SILVER * exp(-bgx * bgx) * exp(-bgy * bgy / 30.0) * flash * 0.25;

    rgb += rn * (1.0 - cover);
  }

  // ---------- les petits cubes, abrites sous le formulaire ----------
  if (u_cubeT > 0.001 && u_cube.w > 1.0) {
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float hr = hash12(vec2(fi, 9.7));
      float h = u_cube.w * (0.8 + 0.4 * hr);
      float slotX = u_cube.x + u_cube.z * (-0.62 + 0.32 * fi + (hr - 0.5) * 0.08);

      // arrivee : chaque cube entre par la droite en faisant trois petits bonds
      float ti = clamp((u_cubeT * 1.25 - fi * 0.14) / 0.6, 0.0, 1.0);
      if (ti > 0.0) {
        float e = 1.0 - pow(1.0 - ti, 3.0);
        float startX = u_res.x / u_dpr + 40.0 + fi * 26.0;
        float cx = mix(startX, slotX, e);
        float hop = abs(sin(ti * 9.4248)) * 10.0 * (1.0 - ti);
        float cy = u_cube.y - h * 1.15 - hop;

        // regard : il tourne a gauche, marque une pause, puis a droite...
        float ph = u_time * (0.55 + 0.25 * hr) + hr * 20.0;
        float look = smoothstep(-0.35, 0.35, sin(ph)) * 2.0 - 1.0;
        float moving = 1.0 - smoothstep(0.8, 1.0, ti);   // en route : regarde devant lui
        float yaw = mix(0.55 * look, -0.65, moving);
        float lookEff = mix(look, -1.0, moving);
        float blink = step(0.96, fract(u_time * 0.21 + hr * 7.0));
        vec3 cc = cubeTint(fi);

        // ombre sur le sol et petite lueur
        float shx = (p.x - cx) / (h * 1.6);
        float shy = (p.y - u_cube.y) / (h * 0.35);
        rgb += cc * exp(-(shx * shx + shy * shy)) * 0.35;
        vec2 gq = p - vec2(cx, cy);
        rgb += cc * exp(-dot(gq, gq) / (h * h * 8.0)) * 0.12;

        vec4 cb = cubeShade(p, vec2(cx, cy), h, yaw, lookEff, blink, cc);
        rgb = rgb * (1.0 - cb.a) + cb.rgb * cb.a;
        alpha = max(alpha, cb.a);
      }
    }
  }

  gl_FragColor = vec4(rgb, clamp(alpha, 0.0, 1.0));
}
`;

/* ============================================================
   CANVAS WEBGL DES NUAGES
   ============================================================ */

function CloudCanvas({
  scene,
  onFail,
}: {
  scene: MutableRefObject<SceneState>;
  onFail: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let teardown: (() => void) | null = null;

    const setup = (): (() => void) | null => {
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
      if (!vert || !frag || !program || !buffer) return null;

      gl.attachShader(program, vert);
      gl.attachShader(program, frag);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return null;
      }
      gl.useProgram(program);

      // un grand triangle qui couvre toute la scene
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );
      const position = gl.getAttribLocation(program, "a_pos");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      const loc = (name: string) => gl.getUniformLocation(program, name);
      const U = {
        res: loc("u_res"),
        dpr: loc("u_dpr"),
        time: loc("u_time"),
        rain: loc("u_rain"),
        storm: loc("u_storm"),
        ground: loc("u_ground"),
        bolt: loc("u_bolt"),
        cube: loc("u_cube"),
        cubeT: loc("u_cubeT"),
        c1: loc("u_c1"),
        c2: loc("u_c2"),
        rect: loc("u_rect"),
        O: loc("u_O"),
        R1: loc("u_R1"),
        k: loc("u_k"),
        appear: loc("u_appear"),
        prep: loc("u_prep"),
        split: loc("u_split"),
        morph: loc("u_morph"),
      };

      let time = 0;
      let rainT = 0;
      let stormV = 0;
      let last = 0;
      let raf = 0;

      // éclair
      let boltAge = 99;
      let boltCloud = 0;
      let boltDx = 0;
      let boltSeed = 1;
      let nextBolt = 3.5;
      let prevSplit = 0;

      const triggerBolt = () => {
        const s = scene.current;
        boltAge = 0;
        boltSeed = 1 + Math.random() * 500;
        boltDx = (Math.random() - 0.5) * 0.8;
        boltCloud = s.split > 0.9 && s.morph < 0.3 && Math.random() < 0.5 ? 1 : 0;
      };

      /* ---------- dessin : tout est calcule a partir de l'etat GSAP ---------- */

      const draw = () => {
        const s = scene.current;

        const appearE = 1 - Math.pow(1 - s.appear, 3);
        const split = s.split;
        const se = smooth01(split);

        // le nuage grandit, puis chaque nuage fils est plus petit que le premier
        const R0 = s.R0 * appearE;
        const breath = 1 + 0.012 * Math.sin(time * 1.6);
        const r = (R0 + (s.R1 - R0) * se) * breath;

        // les deux centres s'ecartent de part et d'autre du point de division
        const dv = s.dEnd * split;
        const c1x = s.O[0] - dv;
        const c1y = s.O[1];
        const bx = s.O[0] + dv;
        const by = s.O[1];

        // le deuxieme nuage migre vers le formulaire, en arc
        const te = smooth01(s.travel);
        const c2x = bx + (s.F[0] - bx) * te;
        const c2y = by + (s.F[1] - by) * te - Math.sin(Math.PI * te) * s.arc;

        // jonction lisse : epaisse au debut, de plus en plus fine, puis rompue
        const k =
          s.R1 * 0.9 * sstep(0, 0.25, split) * (1 - sstep(0.55, 0.97, split));

        // depart de l'eclair : sous le nuage choisi
        const sc = r * 1.2;
        const boltX = (boltCloud === 1 ? c2x : c1x) + boltDx * sc;
        const boltY = (boltCloud === 1 ? c2y : c1y) + 0.3 * sc;

        // abri des cubes : sous le formulaire, dans l'ombre de son toit
        // (l'ombre est decalee par le vent, comme la pluie)
        const cTop = s.F[1] - s.hh;
        const gap = s.ground - (s.F[1] + s.hh);
        const cubeH = Math.max(0, Math.min(CUBE_MAX, (gap - 8) * 0.3));
        const shelterX = s.F[0] - (s.ground - cTop) * WIND;

        gl.uniform1f(U.time, time);
        gl.uniform1f(U.rain, rainT);
        gl.uniform1f(U.storm, stormV);
        gl.uniform1f(U.ground, s.ground);
        gl.uniform4f(U.bolt, boltX, boltY, boltSeed, boltAge);
        gl.uniform4f(U.cube, shelterX, s.ground - 2, s.hw * 0.78, cubeH);
        gl.uniform1f(U.cubeT, s.cubes);
        gl.uniform3f(U.c1, c1x, c1y, r);
        gl.uniform3f(U.c2, c2x, c2y, r);
        gl.uniform3f(U.rect, s.hw, s.hh, s.rr);
        gl.uniform2f(U.O, s.O[0], s.O[1]);
        gl.uniform1f(U.R1, Math.max(s.R1, 1));
        gl.uniform1f(U.k, k);
        gl.uniform1f(U.appear, appearE);
        gl.uniform1f(U.prep, s.prep);
        gl.uniform1f(U.split, split);
        gl.uniform1f(U.morph, s.morph);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      /* ---------- taille ---------- */

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        const cw = canvas.clientWidth || 1;
        const ch = canvas.clientHeight || 1;
        const w = Math.max(1, Math.round(cw * dpr));
        const h = Math.max(1, Math.round(ch * dpr));
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(U.res, w, h);
        gl.uniform1f(U.dpr, w / cw);
        draw(); // le canvas vient d'etre efface
      };

      const ro = new ResizeObserver(resize);
      ro.observe(canvas);

      /* ---------- boucle (uniquement quand la scene est a l'ecran) ---------- */

      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
        last = now;
        time += dt;

        // orage : monte pendant la replication, retombe ensuite
        const s = scene.current;
        const sx = (s.split - 0.9) * 9;
        stormV =
          sstep(0, 0.3, s.prep) * (1 - sstep(0.7, 1, s.split)) +
          Math.exp(-sx * sx);
        rainT += dt * (1 + STORM_BOOST * stormV);

        // eclairs : de temps en temps, et au moment ou les deux nuages se separent
        boltAge += dt;
        const ready = LIGHTNING && s.appear > 0.98 && s.R1 > 0;
        const separated = prevSplit < 0.88 && s.split >= 0.88;
        prevSplit = s.split;
        if (ready && (time > nextBolt || separated)) {
          triggerBolt();
          nextBolt =
            time + LIGHTNING_MIN + Math.random() * (LIGHTNING_MAX - LIGHTNING_MIN);
        }

        draw();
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

      scene.current.invalidate = draw;
      resize();

      let io: IntersectionObserver | null = null;
      if (!reduce) {
        io = new IntersectionObserver(([entry]) =>
          entry.isIntersecting ? start() : stop()
        );
        io.observe(canvas);
      }

      return () => {
        stop();
        io?.disconnect();
        ro.disconnect();
        scene.current.invalidate = undefined;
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
    if (!teardown) onFail();

    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      teardown?.();
    };
  }, [scene, onFail]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-0 block h-full w-full"
    />
  );
}

/* ============================================================
   CONTACT
   ============================================================ */

export default function Contact() {
  const container = useRef<HTMLElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [glFail, setGlFail] = useState(false);
  const onFail = useCallback(() => setGlFail(true), []);

  const scene = useRef<SceneState>({
    appear: 0,
    prep: 0,
    split: 0,
    travel: 0,
    morph: 0,
    cubes: 0,
    O: [0, 0],
    F: [0, 0],
    R0: 0,
    R1: 0,
    dEnd: 0,
    arc: 0,
    hw: 0,
    hh: 0,
    rr: FORM_RADIUS,
    ground: 0,
  });

  useGSAP(
    () => {
      const root = container.current;
      if (!root) return;

      const q = gsap.utils.selector(root);
      const S = scene.current;
      const mm = gsap.matchMedia();

      mm.add(
        {
          reduce: "(prefers-reduced-motion: reduce)",
          ok: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          const { reduce } = context.conditions as { reduce: boolean };

          const stage = q(".ct-stage")[0] as HTMLElement | undefined;
          const slot = q(".ct-cloud-slot")[0] as HTMLElement | undefined;
          const form = q(".ct-form")[0] as HTMLElement | undefined;
          const prompt = q(".ct-prompt")[0] as HTMLElement | undefined;
          const phaseEl = q(".ct-phase")[0] as HTMLElement | undefined;

          /* ---------- mesures (indépendantes des transformations) ---------- */

          const measure = () => {
            if (!stage || !slot || !form) return;
            const sW = stage.offsetWidth;
            const sH = stage.offsetHeight;

            // la division se fait au centre de l'emplacement du nuage
            const sp = pos(slot, stage);
            const w = slot.offsetWidth;
            const h = slot.offsetHeight;
            const R1 = Math.max(28, Math.min(CELL_MAX_RADIUS, w / 4.6, h * 0.34));
            S.R1 = R1;
            S.R0 = R1 * 1.38;
            S.dEnd = R1 * 1.2;
            S.O = [sp.x + w / 2, sp.y + h / 2];

            // le deuxième nuage migre jusqu'à la place du formulaire
            const fp = pos(form, stage);
            S.hw = form.offsetWidth / 2;
            S.hh = form.offsetHeight / 2;
            S.rr = FORM_RADIUS;
            S.F = [fp.x + S.hw, fp.y + S.hh];
            S.arc = Math.min(sH * 0.25, 200) * (sW >= 768 ? 1 : 0.4);

            // le sol où la pluie tombe
            S.ground = sH - GROUND_MARGIN;

            S.invalidate?.();
          };

          /* ------------------------------------------------------
             Mouvement réduit ou WebGL indisponible :
             tout est affiché dans son état final, sans animation
             ------------------------------------------------------ */
          if (reduce || glFail) {
            if (prompt) prompt.textContent = PROMPT;

            gsap.set(
              q(".ct-hello, .ct-char, .ct-intro, .ct-field"),
              { opacity: 1 }
            );
            gsap.set(q(".ct-hint, .ct-phase"), { opacity: 0 });
            gsap.set(q(".ct-form"), {
              visibility: "visible",
              pointerEvents: "auto",
            });

            if (!glFail && stage) {
              // état final : un nuage, le formulaire, et les cubes à l'abri
              S.appear = 1;
              S.prep = 1;
              S.split = 1;
              S.travel = 1;
              S.morph = 1;
              S.cubes = 1;
              measure();
              const ro = new ResizeObserver(measure);
              ro.observe(stage);
              return () => ro.disconnect();
            }
            return;
          }

          /* ------------------------------------------------------
             Version animée : tout est lié au scroll
             ------------------------------------------------------ */

          if (!stage || !slot || !form) return;

          const cleanups: Array<() => void> = [];

          measure();
          ScrollTrigger.addEventListener("refreshInit", measure);
          cleanups.push(() =>
            ScrollTrigger.removeEventListener("refreshInit", measure)
          );

          /* ======================================================
             1. TITRE : apparaît quand la section arrive à l'écran
             ====================================================== */

          const typed = { n: 0 };

          gsap
            .timeline({
              defaults: { ease: "power3.out" },
              scrollTrigger: { trigger: stage, start: "top 80%", once: true },
            })
            .fromTo(
              q(".ct-hello"),
              { y: 20, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.5 }
            )
            .to(
              typed,
              {
                n: PROMPT.length,
                duration: 0.6,
                ease: "none",
                onUpdate: () => {
                  if (prompt) {
                    prompt.textContent = PROMPT.slice(0, Math.round(typed.n));
                  }
                },
              },
              0.15
            )
            .fromTo(
              q(".ct-char"),
              { y: 70, opacity: 0, rotate: 6 },
              { y: 0, opacity: 1, rotate: 0, duration: 0.9, stagger: 0.04 },
              0.3
            )
            .fromTo(
              q(".ct-intro"),
              { y: 20, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.7 },
              0.8
            );

          /* ======================================================
             2. L'HISTOIRE : une seule timeline, liée au scroll
             ====================================================== */

          // légende de l'étape en cours
          let lastPhase = "";
          const setPhase = () => {
            if (!phaseEl) return;
            let text = "cloud.init() · un nuage se forme";
            if (S.morph >= 0.999) {
              text =
                S.cubes >= 0.999
                  ? "prêt à recevoir ton message"
                  : "des petits cubes viennent s'abriter";
            } else if (S.morph > 0.02) text = "build · le nuage devient formulaire";
            else if (S.travel > 0.02) text = "déploiement vers le formulaire";
            else if (S.split > 0.75) text = "scale out · deux nuages en ligne";
            else if (S.split > 0.12) text = "réplication des nœuds · 1 → 2 instances";
            else if (S.prep > 0.05) text = "préparation · alignement des nœuds";
            if (text !== lastPhase) {
              lastPhase = text;
              phaseEl.textContent = text;
            }
          };
          setPhase();

          const tl = gsap.timeline({
            defaults: { ease: "none" },
            onUpdate: setPhase,
            scrollTrigger: {
              trigger: stage,
              start: "top 64px", // juste sous la navbar
              end: () => `+=${window.innerHeight * PIN_SCREENS}`,
              pin: true,
              scrub: 0.3,
              anticipatePin: 1,
              invalidateOnRefresh: true,
            },
          });

          // l'invite de scroll s'efface, la légende prend sa place
          tl.to(q(".ct-hint"), { opacity: 0, duration: 0.6 }, 0.5).fromTo(
            q(".ct-phase"),
            { opacity: 0 },
            { opacity: 1, duration: 0.6 },
            0.8
          );

          // 1. le nuage se forme, la pluie commence
          tl.fromTo(
            S,
            { appear: 0 },
            { appear: 1, duration: 1.8, ease: "power2.out" },
            0.3
          );

          // 2. préparation : le coeur de plasma se dissout, les nœuds s'alignent
          tl.fromTo(
            S,
            { prep: 0 },
            { prep: 1, duration: 1.6, ease: "power1.inOut" },
            2.0
          );

          // 3. réplication : le nuage s'étire, se pince, puis se scinde en deux
          tl.fromTo(
            S,
            { split: 0 },
            { split: 1, duration: 2.6, ease: "power1.inOut" },
            3.4
          );

          // 4. le deuxième nuage migre jusqu'à la place du formulaire
          tl.fromTo(
            S,
            { travel: 0 },
            { travel: 1, duration: 1.8, ease: "power2.inOut" },
            5.8
          );

          // 5. le deuxième nuage devient une carte : le formulaire,
          //    qui sert de toit à la pluie
          tl.fromTo(
            S,
            { morph: 0 },
            { morph: 1, duration: 1.4, ease: "power2.inOut" },
            7.0
          );

          // 6. les petits cubes viennent s'abriter sous le formulaire
          tl.fromTo(
            S,
            { cubes: 0 },
            { cubes: 1, duration: 1.8, ease: "none" },
            8.2
          );

          // les champs se remplissent une fois la carte formée
          tl.set(form, { visibility: "visible" }, 8.2)
            .fromTo(
              q(".ct-field"),
              { opacity: 0, y: 12 },
              {
                opacity: 1,
                y: 0,
                duration: 0.5,
                stagger: 0.12,
                ease: "power2.out",
              },
              8.3
            )
            .set(form, { pointerEvents: "auto" }, 9.2);

          // temps de pause à la fin
          tl.to({}, { duration: 0.01 }, 9.99);

          return () => cleanups.forEach((fn) => fn());
        }
      );

      return () => mm.revert();
    },
    { scope: container, dependencies: [glFail], revertOnUpdate: true }
  );

  /* ============================================================
     ENVOI DU FORMULAIRE
     ============================================================ */

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const data = new FormData(formEl);

    if (ENDPOINT) {
      setStatus("sending");
      try {
        const res = await fetch(ENDPOINT, {
          method: "POST",
          body: data,
          headers: { Accept: "application/json" },
        });
        if (!res.ok) throw new Error("send failed");
        setStatus("sent");
        formEl.reset();
      } catch {
        setStatus("error");
      }
      return;
    }

    // sans service d'envoi : on ouvre l'application mail avec le message
    const name = String(data.get("name") ?? "");
    const email = String(data.get("email") ?? "");
    const message = String(data.get("message") ?? "");
    const subject = encodeURIComponent(`Message de ${name} (portfolio)`);
    const body = encodeURIComponent(`${message}\n\n— ${name} (${email})`);
    window.location.href = `mailto:${EMAIL}?subject=${subject}&body=${body}`;
    setStatus("mailto");
  };

  const words = TITLE.split(" ");

  const inputClass =
    "mt-1.5 w-full rounded border border-white/10 bg-black/50 px-3 py-2.5 text-white outline-none transition-colors placeholder:text-white/25 focus:border-red-500";

  /* ============================================================
     RENDU
     ============================================================ */

  return (
    <section id="contact" ref={container} className="relative text-white">
      <div className="ct-stage relative h-[calc(100svh-4rem)] overflow-hidden">
        {/* ---------------- Les nuages, la pluie et les cubes (WebGL) ---------------- */}
        {!glFail && <CloudCanvas scene={scene} onFail={onFail} />}

        {/* ---------------- Contenu ---------------- */}
        <div className="relative z-10 mx-auto grid h-full w-full max-w-6xl grid-cols-1 grid-rows-[auto_1fr_auto] gap-3 px-6 pb-5 pt-6 md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-10 md:pb-8 md:pt-10">
          {/* titre */}
          <div className="md:col-start-1 md:row-start-1">
            <p className="ct-hello font-mono text-sm text-red-500 opacity-0 md:text-base">
              <span className="sr-only">./contact.sh</span>
              <span aria-hidden>
                <span className="ct-prompt" />
                <span className="ml-1 inline-block h-[0.95em] w-[0.5em] translate-y-[0.12em] animate-pulse bg-red-500" />
              </span>
            </p>

            <h2
              aria-label={TITLE}
              className="mt-2 text-3xl font-bold leading-[1.05] tracking-tight drop-shadow-[0_0_30px_rgba(255,40,60,0.25)] sm:text-4xl xl:text-5xl"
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
                      <span key={i} className="ct-char inline-block opacity-0">
                        {c}
                      </span>
                    ))}
                  </span>
                  {w < words.length - 1 && " "}
                </span>
              ))}
            </h2>

            <p className="ct-intro mt-3 max-w-sm text-sm leading-relaxed text-white/60 opacity-0 md:text-base">
              {INTRO}
            </p>
          </div>

          {/* emplacement du formulaire : le deuxième nuage vient s'y transformer.
              Le cadre (fond, bordure, halo) est dessiné par le canvas WebGL ;
              si WebGL est indisponible, on remet un cadre classique. */}
          <div className="flex items-center justify-center md:col-start-2 md:row-span-2 md:row-start-1 md:justify-end">
            <form
              onSubmit={onSubmit}
              className={`ct-form pointer-events-none invisible w-full max-w-md p-4 md:p-7 ${
                glFail
                  ? "rounded-2xl border border-red-500/30 bg-black/75 shadow-[0_0_60px_-20px_rgba(255,40,60,0.55)] backdrop-blur-md"
                  : ""
              }`}
            >
              <div className="ct-field opacity-0">
                <p className="font-mono text-xs text-red-500">
                  &gt; nouveau_message()
                </p>
                <h3 className="mt-1 text-xl font-semibold tracking-tight">
                  Écris-moi
                </h3>
              </div>

              <div className="mt-4 space-y-3 md:mt-5 md:space-y-4">
                <label className="ct-field block opacity-0">
                  <span className="font-mono text-[11px] text-red-500">nom</span>
                  <input
                    name="name"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="Ton nom"
                    className={inputClass}
                  />
                </label>

                <label className="ct-field block opacity-0">
                  <span className="font-mono text-[11px] text-red-500">
                    email
                  </span>
                  <input
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="ton@email.com"
                    className={inputClass}
                  />
                </label>

                <label className="ct-field block opacity-0">
                  <span className="font-mono text-[11px] text-red-500">
                    message
                  </span>
                  <textarea
                    name="message"
                    required
                    placeholder="Parle-moi de ton projet…"
                    className={`${inputClass} h-20 resize-none md:h-28`}
                  />
                </label>

                <button
                  type="submit"
                  disabled={status === "sending"}
                  className="ct-field w-full rounded bg-red-500 px-5 py-3 font-mono text-sm font-semibold text-black opacity-0 shadow-[0_0_30px_-5px_rgba(255,40,60,0.7)] transition-colors hover:bg-red-400"
                >
                  Envoyer <span aria-hidden>→</span>
                </button>

                <p
                  role="status"
                  aria-live="polite"
                  className="ct-field min-h-[1.25rem] font-mono text-xs text-white/60 opacity-0"
                >
                  {STATUS_TEXT[status]}
                </p>

                <p className="ct-field font-mono text-[11px] text-white/35 opacity-0">
                  ou directement :{" "}
                  <a
                    href={`mailto:${EMAIL}`}
                    className="text-white/60 transition-colors hover:text-red-500"
                  >
                    {EMAIL}
                  </a>
                </p>
              </div>
            </form>
          </div>

          {/* emplacement du nuage (la division se fait ici) */}
          <div className="ct-cloud-slot h-44 w-full md:col-start-1 md:row-start-2 md:h-full" />
        </div>

        {/* invite de scroll, puis légende de l'étape en cours */}
        <p
          aria-hidden
          className="ct-hint pointer-events-none absolute inset-x-0 bottom-3 z-20 text-center font-mono text-[10px] uppercase tracking-[0.3em] text-white/40"
        >
          scroll pour démarrer ↓
        </p>
        <p
          aria-hidden
          className="ct-phase pointer-events-none absolute inset-x-0 bottom-3 z-20 text-center font-mono text-[10px] uppercase tracking-[0.3em] text-red-500/80 opacity-0"
        />
      </div>
    </section>
  );
}