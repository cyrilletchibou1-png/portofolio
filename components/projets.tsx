"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useLenis } from "lenis/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/* ============================================================
   À PERSONNALISER
   ============================================================ */

const TITLE = "Mes projets";
const PROMPT = "> ls ./projets";
const INTRO =
  "Une sélection de ce que j’ai construit. Clique sur un projet pour lire le détail.";

type Project = {
  id: string;
  title: string;
  category: string; // web, mobile, api…
  short: string; // phrase affichée sur la carte
  description: string[]; // paragraphes de la fiche détaillée
  features: string[];
  stack: string[];
  year: string;
  role: string;
  status: string;
  // Image du projet : chemin dans public/ (ex : "/projets/mon-projet.png")
  // OU URL complète (ex : "https://…/image.png"). "" = aperçu par défaut.
  image: string;
  // Lien principal (site en ligne, dépôt GitHub…). Affiché sur la carte et
  // dans la fiche. "" ou absent = aucun lien.
  link?: string;
  // Texte du lien principal. Par défaut : « Visiter » sur la carte,
  // « Voir le projet » dans la fiche.
  linkLabel?: string;
  // Liens supplémentaires, affichés dans la fiche détaillée.
  links: { label: string; href: string }[];
};

const PROJECTS: Project[] = [
  {
    id: "grand-commerces-web",
    title: "GrandCommerces — Web",
    category: "web",
    short:
      "Interface web d’une plateforme de commerce en ligne, rapide et responsive.",
    description: [
      "Application web construite avec Next.js. Elle présente les boutiques et les produits dans une interface claire, pensée d’abord pour le mobile.",
      "Le front communique avec une API sur mesure et reste simple à faire évoluer grâce à des composants réutilisables.",
    ],
    features: [
      "Interface responsive du mobile au grand écran",
      "Composants réutilisables avec Tailwind CSS et daisyUI",
      "Communication avec une API dédiée",
    ],
    stack: ["Next.js", "Tailwind CSS", "daisyUI"],
    year: "2026",
    role: "Développeur front-end",
    status: "En ligne",
    image: "https://res.cloudinary.com/mbzmtyrg/image/upload/v1797614448/Capture_d_%C3%A9cran_du_2026-12-18_18-15-17_ftz7lg.png", // ex : "/projets/grand-commerces-web.png" ou "https://…"
    link: "https://grandcommerces.com", // ex : "https://mon-site.com"
    linkLabel: "Voir le site",
    links: [
      { label: "Code source", href: "https://github.com/ton-pseudo/ton-repo" },
    ],
  },
  {
    id: "grand-commerces-api",
    title: "Grand Commerces — API",
    category: "api",
    short:
      "API et base de données qui alimentent la plateforme, avec notifications web push.",
    description: [
      "Backend développé avec Django et PostgreSQL. Il expose les données de la plateforme aux applications web et mobile.",
      "Il gère aussi l’envoi de notifications web push, et il est déployé sur Render.",
    ],
    features: [
      "Modèles de données PostgreSQL",
      "Notifications web push",
      "Déploiement automatisé sur Render",
    ],
    stack: ["Django", "PostgreSQL", "Render"],
    year: "2026",
    role: "Développeur back-end",
    status: "En ligne",
    image: "",
    link: "",
    links: [],
  },
  {
    id: "grand-commerces-mobile",
    title: "Grand Commerces — Mobile",
    category: "mobile",
    short: "Application mobile iOS et Android pour parcourir boutiques et produits.",
    description: [
      "Application mobile développée avec React Native, à partir d’un seul code pour iOS et Android.",
      "Elle se connecte à l’API de la plateforme et propose des écrans dédiés aux produits et aux boutiques.",
    ],
    features: [
      "Un seul code pour iOS et Android",
      "Écrans produits et boutiques",
      "Connexion à l’API de la plateforme",
    ],
    stack: ["React Native", "API REST"],
    year: "2026",
    role: "Développeur mobile",
    status: "En développement",
    image: "",
    link: "",
    links: [],
  },
];

const pad = (n: number) => String(n).padStart(2, "0");

/* ============================================================
   RÉGLAGES DE LA FOUDRE ET DE LA POUSSIÈRE D'ÉTOILES
   ============================================================ */

// Intensité du flash plein écran lors d'un grand éclair (0 = aucun, 1 = max).
const FLASH = 0.62;

// Petite vibration du téléphone à chaque grand éclair (Android surtout :
// Safari sur iPhone ne permet pas la vibration web).
const HAPTICS = true;

// Éclairs « d'ambiance » : une carte déjà affichée est de temps en temps
// frappée à nouveau. Intervalle en secondes (min / max). Parfois, deux
// éclairs se suivent de près, comme dans un vrai orage.
const AMBIENT_MIN = 4;
const AMBIENT_MAX = 8;

// Quantité de poussière d'étoiles : 0 = aucune, 1 = normal, 1.6 = beaucoup.
const STARDUST = 1;

// Durée de base de la descente du précurseur (la lueur fine qui trace le
// chemin avant le vrai coup de foudre), en secondes. Elle s'adapte à la
// longueur de l'éclair : un éclair long descend un peu plus longtemps.
const LEADER_TIME = 0.1;

// Écart minimal (en secondes) entre le DÉBUT de deux éclairs. Ne descends pas
// sous 1 : chaque éclair fait jusqu'à deux flashs plein écran, et il ne faut
// pas dépasser trois flashs par seconde (confort et sécurité visuelle).
const STRIKE_GAP = 1.1;

// Le tonnerre arrive après l'éclair : un petit « crac » tout de suite, puis
// un grondement (secousse + vibration) retardé selon la distance, comme dans
// la réalité. false = tout arrive en même temps que l'éclair.
const THUNDER = true;

type RGB = [number, number, number];
type BoltColor = { w: number; core: RGB; mid: RGB; glow: RGB };

// Couleurs des éclairs. « w » = chances d'apparaître : le jaune sort le plus
// souvent. Le premier éclair de la page est toujours jaune.
const BOLT_COLORS: BoltColor[] = [
  { w: 0.55, core: [255, 251, 225], mid: [255, 226, 70], glow: [255, 176, 0] }, // jaune
  { w: 0.17, core: [243, 232, 255], mid: [179, 107, 255], glow: [122, 44, 255] }, // violet
  { w: 0.14, core: [255, 227, 230], mid: [255, 68, 88], glow: [255, 31, 61] }, // rouge
  { w: 0.14, core: [230, 251, 255], mid: [82, 217, 255], glow: [26, 140, 255] }, // cyan
];

// La nébuleuse d'où partent les éclairs : bords qui s'estompent en douceur.
const NEB_MASK =
  "radial-gradient(ellipse 54% 64% at 50% 38%, #000 40%, transparent 100%)";

const NEB_REGION = 120; // hauteur (px) de la nébuleuse dans son calque de 200 px

/* ---------- petits outils ---------- */

const GOLD: RGB = [255, 214, 120];
const WHITE: RGB = [255, 255, 255];
const TAU = Math.PI * 2;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const css = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const lerpRGB = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
// quantifie une couleur (8 niveaux par canal) pour limiter le cache des sprites
const quant = (c: RGB): RGB => [
  Math.min(255, Math.round(c[0] / 32) * 32),
  Math.min(255, Math.round(c[1] / 32) * 32),
  Math.min(255, Math.round(c[2] / 32) * 32),
];
// loi en cloche entre -1 et 1
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

const pickBolt = (): BoltColor => {
  const total = BOLT_COLORS.reduce((s, c) => s + c.w, 0);
  let r = Math.random() * total;
  for (const c of BOLT_COLORS) {
    r -= c.w;
    if (r <= 0) return c;
  }
  return BOLT_COLORS[0];
};

/* ---------- sprites lumineux (dessinés une fois, réutilisés) ---------- */

const sprites = new Map<string, HTMLCanvasElement>();

// point lumineux : cœur blanc, halo coloré
function glowSprite(rgb: RGB): HTMLCanvasElement {
  const key = `g${rgb.join(",")}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const s = document.createElement("canvas");
  s.width = s.height = 64;
  const g = s.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.16, css(rgb, 0.95));
    grad.addColorStop(0.5, css(rgb, 0.28));
    grad.addColorStop(1, css(rgb, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  sprites.set(key, s);
  return s;
}

// étoile à quatre branches qui scintille
function starSprite(rgb: RGB): HTMLCanvasElement {
  const key = `s${rgb.join(",")}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const s = document.createElement("canvas");
  s.width = s.height = 64;
  const g = s.getContext("2d");
  if (g) {
    g.beginPath();
    g.moveTo(32, 0);
    g.quadraticCurveTo(34.5, 29.5, 64, 32);
    g.quadraticCurveTo(34.5, 34.5, 32, 64);
    g.quadraticCurveTo(29.5, 34.5, 0, 32);
    g.quadraticCurveTo(29.5, 29.5, 32, 0);
    g.closePath();
    const arms = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    arms.addColorStop(0, "rgba(255,255,255,1)");
    arms.addColorStop(0.45, css(rgb, 0.85));
    arms.addColorStop(1, css(rgb, 0));
    g.fillStyle = arms;
    g.fill();
    const core = g.createRadialGradient(32, 32, 0, 32, 32, 11);
    core.addColorStop(0, "rgba(255,255,255,1)");
    core.addColorStop(1, css(rgb, 0));
    g.fillStyle = core;
    g.fillRect(0, 0, 64, 64);
  }
  sprites.set(key, s);
  return s;
}

/* ---------- géométrie réaliste d'un éclair ---------- */

type Pt = { x: number; y: number };

// Repère propre à l'éclair : u court de la nuée (0) à l'impact (1), v est le
// décalage latéral. Tout est en fraction de la longueur : si la carte bouge
// pendant que la page défile, l'éclair s'étire avec elle.
type V = { u: number; v: number };

type Chan = {
  pts: V[];
  w: number; // épaisseur relative
  start: number; // le précurseur atteint ce canal à cette progression (u)
  depth: number; // 0 = canal principal, 1 = branche, 2 = sous-branche
  bright: number; // luminosité relative
};

// Déplacement du point milieu, répété : c'est ainsi qu'on obtient le tracé
// fractal, irrégulier à toutes les échelles, d'un vrai éclair.
function displace(p0: V, p1: V, rough: number, minSeg: number): V[] {
  let pts: V[] = [p0, p1];
  let seg = Math.hypot(p1.u - p0.u, p1.v - p0.v);
  let disp = seg * rough;
  while (seg > minSeg) {
    const next: V[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const du = b.u - a.u;
      const dv = b.v - a.v;
      const len = Math.hypot(du, dv) || 1e-6;
      const off = rnd(-1, 1) * disp;
      next.push(a, {
        u: (a.u + b.u) / 2 + (-dv / len) * off,
        v: (a.v + b.v) / 2 + (du / len) * off,
      });
    }
    next.push(pts[pts.length - 1]);
    pts = next;
    seg /= 2;
    disp *= 0.55;
  }
  return pts;
}

// canal principal + branches + sous-branches, comme dans un vrai orage
function buildBolt(L0: number, narrow: boolean): Chan[] {
  const minSeg = Math.max(5 / L0, 0.005);
  const main = displace({ u: 0, v: 0 }, { u: 1, v: 0 }, 0.14, minSeg);
  const chans: Chan[] = [{ pts: main, w: 1, start: 0, depth: 0, bright: 1 }];

  const addBranches = (
    src: V[],
    depth: number,
    count: number,
    lenRange: [number, number],
    dirAng: number,
    bright: number,
    w: number
  ) => {
    for (let i = 0; i < count; i++) {
      const k = Math.floor(rnd(0.12, 0.85) * (src.length - 1));
      const S = src[k];
      // les branches repartent surtout vers le bas, jamais en arrière
      const ang = dirAng + rnd(0.3, 0.9) * (Math.random() < 0.5 ? -1 : 1);
      let len = rnd(lenRange[0], lenRange[1]);
      let E: V = { u: S.u + Math.cos(ang) * len, v: S.v + Math.sin(ang) * len };
      if (E.u > 0.98) {
        len *= Math.max(0.2, (0.98 - S.u) / (E.u - S.u));
        E = { u: S.u + Math.cos(ang) * len, v: S.v + Math.sin(ang) * len };
      }
      const pts = displace(S, E, 0.22, minSeg);
      chans.push({ pts, w, start: S.u, depth, bright });

      if (depth === 1 && Math.random() < 0.6) {
        const dirB = Math.atan2(E.v - S.v, E.u - S.u);
        addBranches(
          pts,
          2,
          narrow ? 1 : 1 + Math.floor(Math.random() * 2),
          [len * 0.3, len * 0.55],
          dirB,
          bright * 0.65,
          w * 0.6
        );
      }
    }
  };

  addBranches(main, 1, narrow ? 5 : 7, [0.1, 0.26], 0, 0.8, 0.5);
  return chans;
}

// petites décharges qui montent du sol à la rencontre de l'éclair
function makeStreamers(narrow: boolean): Pt[][] {
  return Array.from({ length: narrow ? 3 : 5 }, () => {
    const ang = -Math.PI / 2 + rnd(-0.95, 0.95);
    const len = rnd(18, 46) * (narrow ? 0.8 : 1);
    const pts: Pt[] = [{ x: 0, y: 0 }];
    const n = 6;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      pts.push({
        x: Math.cos(ang) * len * t + rnd(-4, 4) * t,
        y: Math.sin(ang) * len * t + rnd(-4, 4) * t,
      });
    }
    return pts;
  });
}

/* ---------- le déroulé d'un coup de foudre ---------- */

// Un coup de retour : « at » = moment (s) après le premier coup, « amp » =
// intensité, « k » = vitesse d'extinction, « screen » = part du flash plein
// écran (0 = seul l'éclair brille, il n'éclaire pas tout l'écran).
type Stroke = { at: number; amp: number; k: number; screen: number };

type BoltState = {
  t: number;
  c: BoltColor;
  A: Pt;
  chans: Chan[];
  streamers: Pt[][];
  getEnd: () => Pt;
  narrow: boolean;
  T: number; // durée du précurseur (s)
  steps: Array<[number, number]>; // [fin du bond (s), progression atteinte]
  strokes: Stroke[];
  end: number; // l'éclair disparaît à ce moment (s)
  peak: number; // intensité du flash plein écran
  chargeEl: HTMLElement | null; // lueur de la carte frappée
  haloEl: HTMLElement | null; // halo d'impact au-dessus de la carte
};

// Un vrai éclair : un premier coup puissant, puis 1 à 3 coups plus faibles
// qui repassent dans le même canal à 40–110 ms d'intervalle (le scintillement).
// Seuls deux coups au maximum éclairent tout l'écran.
function makeStrokes(big: boolean): Stroke[] {
  const out: Stroke[] = [{ at: 0, amp: 1, k: rnd(22, 28), screen: 1 }];
  const extra = big
    ? Math.random() < 0.8
      ? Math.random() < 0.5
        ? 3
        : 2
      : 1
    : Math.random() < 0.5
    ? 1
    : 0;
  let at = 0;
  for (let i = 0; i < extra; i++) {
    at += rnd(0.045, 0.11);
    out.push({
      at,
      amp: rnd(0.45, 0.95),
      k: rnd(20, 30),
      screen: i === 1 ? 0.45 : 0,
    });
  }
  return out;
}

// Le précurseur ne descend pas à vitesse constante : il avance par bonds
// brusques, de longueurs et de durées irrégulières, avec des pauses.
function makeLeaderSteps(T: number): Array<[number, number]> {
  const n = 10 + Math.floor(Math.random() * 7);
  const w = Array.from({ length: n }, () => rnd(0.6, 1.4));
  const p = Array.from({ length: n }, () => rnd(0.5, 1.5));
  const wSum = w.reduce((a, b) => a + b, 0);
  const pSum = p.reduce((a, b) => a + b, 0);
  let tt = 0;
  let pp = 0;
  return w.map((wi, i) => {
    tt += (wi / wSum) * T;
    pp += p[i] / pSum;
    return [tt, Math.min(1, pp)] as [number, number];
  });
}

// progression du précurseur (0..1) à l'instant t
function leadAt(s: BoltState, t: number) {
  let t0 = 0;
  let p0 = 0;
  for (const [t1, p1] of s.steps) {
    if (t < t1) {
      const f = (t - t0) / (t1 - t0);
      return p0 + (p1 - p0) * sstep(0, 0.3, f); // le bond, puis la pause
    }
    t0 = t1;
    p0 = p1;
  }
  return 1;
}

// Luminosité du canal à la hauteur u (0 = nuée, 1 = impact), d secondes après
// le premier coup. Le coup de retour REMONTE du sol vers la nuée (en ~50 ms) :
// le bas du canal s'allume avant le haut. Les branches s'éteignent plus vite
// que le canal principal, qui garde un courant persistant.
function brightAt(s: BoltState, u: number, d: number, branch: boolean) {
  if (d < 0) return 0;
  let b = (branch ? 0.1 : 0.2) * Math.exp(-d * (branch ? 3.8 : 2.4));
  for (const st of s.strokes) {
    const dd = d - st.at - (1 - u) * 0.05;
    if (dd >= 0) b += st.amp * Math.exp(-dd * st.k * (branch ? 1.5 : 1));
  }
  return b;
}

// Éclairage de l'écran : pics courts et nets sur les coups qui éclairent tout
// l'écran, avec une petite traîne (le courant persistant).
function flashLevel(s: BoltState, d: number) {
  if (d < 0) return 0;
  let L = 0.14 * Math.exp(-d * 3.2);
  for (const st of s.strokes) {
    if (st.screen > 0 && d >= st.at) {
      L += st.screen * Math.exp(-(d - st.at) * 15);
    }
  }
  return Math.min(1, L);
}

type Dust = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  delay: number;
  size: number;
  kind: 0 | 1; // 0 = poussière lumineuse, 1 = étoile scintillante
  rgb: RGB;
  ph: number;
  sp: number;
  g: number;
  drag: number;
};

type StrikeOpts = {
  card: number; // index de la carte frappée
  big?: boolean; // grand éclair : flash, secousse, vibration
  reveal?: boolean; // la carte apparaît sous l'impact
  flash?: number; // intensité du flash (0..1)
  shake?: boolean; // secousse de l'écran (par défaut : oui si grand éclair)
  color?: BoltColor;
  onDone?: () => void;
};

/*
  Révélation douce des cartes : un dégradé de masque dont le bord descend.
  --reveal va de 0% (caché) à 114% (tout visible). La valeur par défaut
  (114%) garde la carte visible si l'animation ne tourne pas.
  Le « 14% » est la largeur du bord adouci.
*/
const REVEAL_MASK =
  "linear-gradient(to bottom, #000 calc(var(--reveal, 114%) - 14%), transparent var(--reveal, 114%))";

/* ============================================================
   APERÇU (image, ou fausse fenêtre tant qu'il n'y a pas d'image)
   ============================================================ */

function Visual({
  project,
  index,
  priority = false,
}: {
  project: Project;
  index: number;
  priority?: boolean;
}) {
  if (project.image) {
    // URL complète (Cloudinary, etc.) : image classique, aucune
    // configuration de Next.js n'est nécessaire.
    if (/^https?:\/\//i.test(project.image)) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={project.image}
          alt={`Aperçu du projet ${project.title}`}
          loading={priority ? "eager" : "lazy"}
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
      );
    }

    // Fichier du dossier public/ : image optimisée par Next.js
    return (
      <Image
        src={project.image}
        alt={`Aperçu du projet ${project.title}`}
        fill
        priority={priority}
        sizes="(min-width: 1024px) 40rem, 90vw"
        className="object-cover object-top"
      />
    );
  }

  return (
    <div
      aria-hidden
      className="relative h-full w-full overflow-hidden bg-gradient-to-br from-red-950/70 via-black to-black"
    >
      <div className="flex items-center gap-1.5 border-b border-red-500/20 px-4 py-2.5">
        <span className="h-2 w-2 rounded-full bg-red-500/70" />
        <span className="h-2 w-2 rounded-full bg-white/20" />
        <span className="h-2 w-2 rounded-full bg-white/20" />
        <span className="ml-3 font-mono text-[10px] text-white/30">
          ~/{project.id}
        </span>
      </div>

      <div className="space-y-2.5 p-5">
        <span className="block h-2 w-2/3 rounded bg-white/10" />
        <span className="block h-2 w-1/2 rounded bg-white/10" />
        <span className="block h-2 w-3/5 rounded bg-red-500/20" />
        <span className="block h-2 w-1/3 rounded bg-white/10" />
      </div>

      <p className="absolute bottom-3 right-5 font-mono text-6xl font-bold text-red-500/15 md:text-7xl">
        {pad(index + 1)}
      </p>
    </div>
  );
}

/* ============================================================
   PROJECTS
   ============================================================ */

export default function Projects() {
  const container = useRef<HTMLElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const originRef = useRef<{ rect: DOMRect; btn: HTMLElement | null } | null>(
    null
  );

  const [selected, setSelected] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const lenis = useLenis();

  // lus par la foudre (qui vit dans un effet) sans le relancer
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selected;
  const strikeRef = useRef<((index: number) => void) | null>(null);

  const project = selected !== null ? PROJECTS[selected] : null;

  // liens de la fiche : le lien principal d'abord, puis les liens supplémentaires
  const allLinks = project
    ? [
        ...(project.link
          ? [{ label: project.linkLabel ?? "Voir le projet", href: project.link }]
          : []),
        ...project.links,
      ]
    : [];

  useEffect(() => setMounted(true), []);

  /* ============================================================
     ANIMATIONS DE LA SECTION : intro + foudre + poussière d'étoiles
     ============================================================ */

  useGSAP(
    () => {
      const root = container.current;
      if (!root) return;

      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      mm.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          fine: "(hover: hover) and (pointer: fine)",
        },
        (context) => {
          const { motion, fine } = context.conditions as {
            motion: boolean;
            fine: boolean;
          };

          const prompt = q(".proj-prompt")[0] as HTMLElement | undefined;
          const cards = q(".proj-card") as HTMLElement[];
          const items = q(".proj") as HTMLElement[];
          const cleanups: Array<() => void> = [];

          /* ---------- mouvement réduit : tout est affiché, sans éclair ---------- */
          if (!motion) {
            gsap.set(
              q(".proj-hello, .proj-char, .proj-intro, .proj-card"),
              { opacity: 1 }
            );
            if (prompt) prompt.textContent = PROMPT;
            return;
          }

          /* ======================================================
             1. INTRO : commande tapée, titre, phrase d'intro
             ====================================================== */

          const typed = { n: 0 };

          gsap
            .timeline({
              defaults: { ease: "power3.out" },
              scrollTrigger: { trigger: root, start: "top 65%", once: true },
            })
            .fromTo(
              q(".proj-hello"),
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
              q(".proj-char"),
              { y: 70, opacity: 0, rotate: 6 },
              { y: 0, opacity: 1, rotate: 0, duration: 0.9, stagger: 0.04 },
              0.3
            )
            .fromTo(
              q(".proj-intro"),
              { y: 20, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.7 },
              0.8
            );

          /* ======================================================
             2. Halo qui suit le curseur (souris précise)
             ====================================================== */

          if (fine) {
            cards.forEach((el) => {
              const onMove = (e: PointerEvent) => {
                const r = el.getBoundingClientRect();
                el.style.setProperty("--mx", `${e.clientX - r.left}px`);
                el.style.setProperty("--my", `${e.clientY - r.top}px`);
              };
              el.addEventListener("pointermove", onMove);
              cleanups.push(() => el.removeEventListener("pointermove", onMove));
            });
          }

          /* ======================================================
             3. LA FOUDRE ET LA POUSSIÈRE D'ÉTOILES
             Une nébuleuse d'étoiles scintillantes reste fixe en haut de
             l'écran. Quand une carte arrive, un précurseur descend par
             bonds irréguliers, puis le coup de retour embrase le canal du
             sol vers la nuée, suivi de coups plus faibles. Toute la
             lumière (éclair, flash de l'écran, nébuleuse, carte) suit la
             même horloge. Le tonnerre arrive après : un « crac », puis un
             grondement retardé selon la distance.
             ====================================================== */

          const grid = q(".proj-grid")[0] as HTMLElement | undefined;
          const fx = q(".bolt-fx")[0] as HTMLCanvasElement | undefined;
          const nebCv = q(".proj-neb")[0] as HTMLCanvasElement | undefined;
          const flashEl = q(".bolt-flash")[0] as HTMLElement | undefined;
          const storm = q(".proj-storm")[0] as HTMLElement | undefined;
          const shakeEl = q(".proj-shake")[0] as HTMLElement | undefined;
          const flashes = q(".proj-flash") as HTMLElement[];
          const charges = q(".proj-charge") as HTMLElement[];

          const fctx = fx?.getContext("2d") ?? null;
          const nctx = nebCv?.getContext("2d") ?? null;

          if (
            grid && fx && nebCv && flashEl && storm && shakeEl &&
            fctx && nctx && items.length
          ) {
            // hauteur de la nébuleuse dans l'écran (sous la navbar)
            const emitterY = () =>
              Math.min(Math.max(window.innerHeight * 0.14, 88), 140);

            // état de départ : rien de visible, cartes cachées
            gsap.set([fx, flashEl], { autoAlpha: 0 });
            gsap.set(cards, { opacity: 0, "--reveal": "0%" });

            /* ---------- tailles des calques ---------- */

            let vw = 0;
            let vh = 0;
            let nW = 0;
            let nH = 0;

            const sizeFx = () => {
              const narrow = window.innerWidth < 768;
              const dpr = Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2);
              vw = fx.clientWidth || window.innerWidth;
              vh = fx.clientHeight || window.innerHeight;
              fx.width = Math.round(vw * dpr);
              fx.height = Math.round(vh * dpr);
              fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            };

            const sizeNeb = () => {
              const narrow = window.innerWidth < 768;
              const dpr = Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2);
              nW = nebCv.clientWidth || 480;
              nH = nebCv.clientHeight || 200;
              nebCv.width = Math.round(nW * dpr);
              nebCv.height = Math.round(nH * dpr);
              nctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            };

            const placeStorm = () => {
              storm.style.top = `${emitterY() - 85}px`;
            };

            const onResize = () => {
              sizeFx();
              sizeNeb();
              placeStorm();
            };
            sizeFx();
            sizeNeb();
            placeStorm();
            window.addEventListener("resize", onResize);
            cleanups.push(() => window.removeEventListener("resize", onResize));

            /* ======================================================
               A. LA NÉBULEUSE (poussière d'étoiles qui scintille)
               ====================================================== */

            const neb = {
              lit: 0, // illumination par la foudre (0..1)
              form: 0, // la nébuleuse « se forme » étoile par étoile (0..1)
              tint: [255, 226, 70] as RGB, // couleur du dernier éclair
            };

            type Star = {
              x: number;
              y: number;
              r: number;
              ph: number;
              sp: number;
              col: number;
              big: boolean;
              k: number;
            };
            type Mote = {
              x: number;
              y: number;
              vy: number;
              ph: number;
              age: number;
              life: number;
              size: number;
            };

            const narrowNow = () => window.innerWidth < 768;

            const starCount = narrowNow() ? 70 : 120;
            const stars: Star[] = Array.from({ length: starCount }, (_, i) => ({
              x: clamp01(0.5 + gauss() * 0.38),
              y: clamp01(0.5 + gauss() * 0.34),
              r: rnd(0.5, 1.5),
              ph: rnd(0, TAU),
              sp: rnd(1.5, 5),
              col: Math.random(),
              big: Math.random() < 0.09,
              k: i / starCount,
            }));

            const motes: Mote[] = Array.from(
              { length: narrowNow() ? 16 : 26 },
              () => ({
                x: rnd(0.2, 0.8),
                y: rnd(0.45, 0.8) * NEB_REGION,
                vy: rnd(12, 30),
                ph: rnd(0, TAU),
                age: rnd(0, 3),
                life: rnd(2.4, 4.2),
                size: rnd(4, 9),
              })
            );

            // grands nuages de poussière colorée, en dérive lente
            const blobs = [
              { x: 0.28, y: 0.6, r: 0.3, col: [110, 80, 255] as RGB, a: 0.2, sp: 0.15, ph: 0 },
              { x: 0.5, y: 0.4, r: 0.34, col: [60, 130, 255] as RGB, a: 0.18, sp: 0.12, ph: 2 },
              { x: 0.72, y: 0.62, r: 0.28, col: [210, 90, 255] as RGB, a: 0.18, sp: 0.18, ph: 4 },
              { x: 0.5, y: 0.55, r: 0.2, col: [255, 190, 90] as RGB, a: 0.12, sp: 0.2, ph: 1 },
            ];

            const STAR_COLORS: RGB[] = [[210, 225, 255], [255, 240, 200]];

            let nebClock = 0;
            let nebOn = false;
            let skipFrame = false;

            const nebTick = (_t: number, delta: number) => {
              // sur mobile : 30 images par seconde suffisent (batterie)
              if (narrowNow()) {
                skipFrame = !skipFrame;
                if (skipFrame) return;
              }
              const dt = Math.min(delta, 60) / 1000;
              nebClock += dt;

              nctx.clearRect(0, 0, nW, nH);
              nctx.globalCompositeOperation = "lighter";

              const formA = Math.min(1, neb.form * 1.2);

              // nuages de poussière
              blobs.forEach((bl) => {
                const cx = (bl.x + Math.sin(nebClock * bl.sp + bl.ph) * 0.03) * nW;
                const cy = bl.y * NEB_REGION + Math.cos(nebClock * bl.sp * 0.8 + bl.ph) * 4;
                const r = bl.r * nW;
                const col = lerpRGB(bl.col, neb.tint, neb.lit * 0.75);
                const a = bl.a * (1 + neb.lit * 1.6) * formA;
                nctx.save();
                nctx.translate(cx, cy);
                nctx.scale(1, 0.62);
                const g = nctx.createRadialGradient(0, 0, 0, 0, 0, r);
                g.addColorStop(0, css(col, a));
                g.addColorStop(0.5, css(col, a * 0.4));
                g.addColorStop(1, css(col, 0));
                nctx.fillStyle = g;
                nctx.fillRect(-r, -r, r * 2, r * 2);
                nctx.restore();
              });

              // étoiles qui scintillent (elles apparaissent une à une)
              stars.forEach((s) => {
                const vis = clamp01((neb.form - s.k * 0.8) / 0.2);
                if (vis <= 0) return;
                const tw = 0.5 + 0.5 * Math.sin(nebClock * s.sp + s.ph);
                const a = Math.min(1, vis * (0.22 + 0.78 * tw) * (0.7 + neb.lit * 1.1));
                const base =
                  s.col < 0.55 ? STAR_COLORS[0] : s.col < 0.85 ? STAR_COLORS[1] : WHITE;
                const col = quant(lerpRGB(base, neb.tint, neb.lit * 0.6));
                const x = s.x * nW;
                const y = s.y * NEB_REGION;
                if (s.big) {
                  const sz = 14 + 8 * tw;
                  nctx.globalAlpha = a;
                  nctx.drawImage(starSprite(col), x - sz / 2, y - sz / 2, sz, sz);
                } else {
                  const sz = s.r * 5 + tw * 2;
                  nctx.globalAlpha = a;
                  nctx.drawImage(glowSprite(col), x - sz / 2, y - sz / 2, sz, sz);
                }
              });

              // poussière qui tombe doucement de la nébuleuse
              motes.forEach((m) => {
                m.age += dt;
                if (m.age > m.life) {
                  m.x = rnd(0.2, 0.8);
                  m.y = rnd(0.45, 0.8) * NEB_REGION;
                  m.age = 0;
                  m.life = rnd(2.4, 4.2);
                  m.vy = rnd(12, 30);
                  m.size = rnd(4, 9);
                }
                m.y += m.vy * dt;
                const x = (m.x + Math.sin(nebClock * 0.9 + m.ph) * 0.015) * nW;
                const a = Math.sin(Math.PI * (m.age / m.life)) * 0.7 * formA;
                const col = quant(lerpRGB(STAR_COLORS[1], neb.tint, 0.35 + neb.lit * 0.5));
                nctx.globalAlpha = a;
                nctx.drawImage(
                  glowSprite(col),
                  x - m.size / 2,
                  m.y - m.size / 2,
                  m.size,
                  m.size
                );
              });
              nctx.globalAlpha = 1;
            };

            const startNeb = () => {
              if (nebOn) return;
              nebOn = true;
              gsap.ticker.add(nebTick);
            };
            const stopNeb = () => {
              if (!nebOn) return;
              nebOn = false;
              gsap.ticker.remove(nebTick);
            };

            /* ======================================================
               B. LE MOTEUR DE FOUDRE (calque plein écran)
               ====================================================== */

            const bolts: BoltState[] = [];
            const dust: Dust[] = [];
            let fxOn = false;
            let fxClock = 0;

            const spr = (
              img: HTMLCanvasElement,
              x: number,
              y: number,
              w: number,
              h: number,
              a: number
            ) => {
              if (a <= 0.003) return;
              fctx.globalAlpha = Math.min(1, a);
              fctx.drawImage(img, x - w / 2, y - h / 2, w, h);
            };

            const strokePoly = (
              pts: Pt[],
              from: number,
              to: number,
              w: number,
              rgb: RGB,
              a: number
            ) => {
              if (a <= 0.003 || to - from < 1) return;
              fctx.beginPath();
              fctx.moveTo(pts[from].x, pts[from].y);
              for (let i = from + 1; i <= to; i++) fctx.lineTo(pts[i].x, pts[i].y);
              fctx.lineWidth = w;
              fctx.strokeStyle = css(rgb, Math.min(1, a));
              fctx.stroke();
            };

            // Couches de lumière : halo atmosphérique, halo, lueur, corps coloré,
            // cœur brûlant. En se refroidissant, le canal passe du blanc brûlant
            // à la couleur de l'éclair, puis à une braise sombre.
            const layers = (
              pts: Pt[],
              from: number,
              to: number,
              w: number,
              c: BoltColor,
              b: number
            ) => {
              if (b <= 0.004) return;
              const hotK = clamp01(b * 1.1);
              const midC = lerpRGB(c.glow, c.mid, hotK);
              const coreC = lerpRGB(c.mid, c.core, Math.min(1, hotK * 1.3));
              if (b > 0.45) strokePoly(pts, from, to, w * 16, c.glow, 0.035 * b);
              strokePoly(pts, from, to, w * 7, c.glow, 0.1 * b);
              strokePoly(pts, from, to, w * 3.4, midC, 0.22 * b);
              strokePoly(pts, from, to, w * 1.7, midC, 0.78 * b);
              strokePoly(pts, from, to, w * 0.8, coreC, 1.05 * b);
            };

            const drawBolt = (s: BoltState) => {
              const B = s.getEnd();
              const dx = B.x - s.A.x;
              const dy = B.y - s.A.y;
              const L = Math.hypot(dx, dy) || 1;
              const ux = dx / L;
              const uy = dy / L;
              const map = (p: V): Pt => ({
                x: s.A.x + (ux * p.u - uy * p.v) * L,
                y: s.A.y + (uy * p.u + ux * p.v) * L,
              });

              const T = s.T;
              const tt = s.t;
              const d = tt - T; // temps depuis le premier coup (négatif pendant le précurseur)
              const c = s.c;
              const baseW = s.narrow ? 1.6 : 2.2;
              const inLeader = tt < T;
              const lead = inLeader ? leadAt(s, tt) : 1;

              fctx.lineCap = "round";
              fctx.lineJoin = "round";
              let head: Pt | null = null;

              for (const ch of s.chans) {
                const frac =
                  ch.depth === 0 ? lead : clamp01((lead - ch.start) / 0.22);
                if (frac <= 0) continue;
                const branch = ch.depth > 0;
                const n = Math.max(2, Math.floor(ch.pts.length * frac));

                // le plasma chaud tremble légèrement (air qui vibre)
                const wob = inLeader ? 0 : 0.9 * Math.exp(-d * 3);
                const mp = ch.pts.slice(0, n).map((p, i) => {
                  const q0 = map(p);
                  return wob > 0.03
                    ? {
                        x: q0.x + Math.sin(i * 1.7 + tt * 60) * wob,
                        y: q0.y + Math.cos(i * 2.3 + tt * 47) * wob,
                      }
                    : q0;
                });
                const last = mp.length - 1;

                if (!branch) {
                  head = mp[last];
                  // le canal s'affine en descendant ; chaque tronçon a sa
                  // propre luminosité (le coup de retour monte du sol)
                  const chunks = 5;
                  for (let k = 0; k < chunks; k++) {
                    const from = Math.floor((last * k) / chunks);
                    const to = Math.min(last, Math.floor((last * (k + 1)) / chunks) + 1);
                    const uMid =
                      ch.pts[Math.min(ch.pts.length - 1, Math.floor((from + to) / 2))].u;
                    const b = inLeader ? 0.3 : brightAt(s, uMid, d, false);
                    layers(mp, from, to, baseW * (1 - 0.07 * k), c, b);
                  }
                } else {
                  const b =
                    (inLeader ? 0.22 : brightAt(s, ch.start, d, true)) * ch.bright;
                  layers(mp, 0, last, baseW * ch.w, c, b);
                }
              }

              // pointe lumineuse du précurseur
              if (inLeader && head) {
                const sz = s.narrow ? 34 : 46;
                spr(glowSprite(c.core), head.x, head.y, sz, sz, 0.85);
              }

              // lumière diffusée par l'atmosphère, à la base de la nuée
              if (!inLeader) {
                const bTop = brightAt(s, 0, d, false);
                const sz = s.narrow ? 140 : 200;
                spr(glowSprite(c.glow), s.A.x, s.A.y, sz, sz, Math.min(1, bTop * 0.5));
              }

              // décharges ascendantes (juste avant et après l'impact)
              if (tt >= T - 0.04 && tt < T + 0.14) {
                const sa = tt < T ? 0.7 : Math.max(0, 1 - (tt - T) / 0.14);
                s.streamers.forEach((st) => {
                  const sp = st.map((p) => ({ x: B.x + p.x, y: B.y + p.y }));
                  strokePoly(sp, 0, sp.length - 1, 3, c.mid, 0.35 * sa);
                  strokePoly(sp, 0, sp.length - 1, 1.2, c.core, 0.95 * sa);
                });
              }

              // impact : point incandescent et onde de choc écrasée sur la surface
              if (!inLeader) {
                const bImp = brightAt(s, 1, d, false);
                const gsz = (s.narrow ? 90 : 130) * (0.6 + 0.4 * Math.min(bImp, 1.2));
                spr(glowSprite(c.mid), B.x, B.y, gsz, gsz, Math.min(1, bImp * 0.9));
                spr(glowSprite(c.core), B.x, B.y, gsz * 0.35, gsz * 0.35, Math.min(1, bImp));

                if (d < 0.55) {
                  const k = d / 0.55;
                  const r = 6 + k * (s.narrow ? 90 : 130);
                  fctx.beginPath();
                  fctx.ellipse(B.x, B.y, r, r * 0.32, 0, 0, TAU);
                  fctx.lineWidth = 3 * (1 - k) + 0.5;
                  fctx.strokeStyle = css(c.mid, 0.8 * (1 - k) * (1 - k));
                  fctx.stroke();
                }
              }
              fctx.globalAlpha = 1;
            };

            const pickDustColor = (c: BoltColor): RGB => {
              const r = Math.random();
              return r < 0.3 ? c.core : r < 0.7 ? c.mid : r < 0.88 ? c.glow : r < 0.95 ? GOLD : WHITE;
            };

            const addDust = (d: Partial<Dust> & { x: number; y: number; rgb: RGB }) => {
              dust.push({
                vx: 0,
                vy: 0,
                age: 0,
                life: 2,
                delay: 0,
                size: 12,
                kind: 0,
                ph: rnd(0, TAU),
                sp: rnd(5, 14),
                g: 0,
                drag: 1,
                ...d,
              });
            };

            // Poussière d'étoiles : étincelles le long du canal (qui s'allument
            // quand le précurseur passe), nuage de poussière lumineuse qui
            // flotte, et gerbe de paillettes à l'impact.
            const spawnStardust = (s: BoltState, big: boolean) => {
              const B = s.getEnd();
              const dx = B.x - s.A.x;
              const dy = B.y - s.A.y;
              const L = Math.hypot(dx, dy) || 1;
              const ux = dx / L;
              const uy = dy / L;
              const map = (p: V): Pt => ({
                x: s.A.x + (ux * p.u - uy * p.v) * L,
                y: s.A.y + (uy * p.u + ux * p.v) * L,
              });

              const amount = (big ? 1 : 0.55) * STARDUST * (s.narrow ? 0.65 : 1);
              const c = s.c;

              // 1. étincelles le long de l'éclair
              for (let i = 0; i < Math.round(70 * amount); i++) {
                const ch = s.chans[Math.random() < 0.6 ? 0 : Math.floor(Math.random() * s.chans.length)];
                const p = ch.pts[Math.floor(Math.random() * ch.pts.length)];
                const pos = map(p);
                const star = Math.random() < 0.45;
                addDust({
                  x: pos.x + rnd(-4, 4),
                  y: pos.y + rnd(-4, 4),
                  vx: rnd(-22, 22),
                  vy: rnd(-40, 10),
                  g: 30,
                  drag: 0.8,
                  life: rnd(1.2, 2.6),
                  delay: Math.max(0, p.u) * s.T + rnd(0, 0.06),
                  size: star ? rnd(10, 22) : rnd(6, 14),
                  kind: star ? 1 : 0,
                  rgb: pickDustColor(c),
                });
              }

              // 2. nuage de poussière lumineuse qui flotte autour de l'éclair
              const main = s.chans[0].pts;
              for (let i = 0; i < Math.round(36 * amount); i++) {
                const p = main[Math.floor(Math.random() * main.length)];
                const pos = map(p);
                addDust({
                  x: pos.x + rnd(-16, 16),
                  y: pos.y + rnd(-16, 16),
                  vx: rnd(-9, 9),
                  vy: rnd(-12, 8),
                  g: -2,
                  drag: 0.5,
                  life: rnd(2, 3.4),
                  delay: p.u * s.T + rnd(0.05, 0.2),
                  size: rnd(10, 22),
                  kind: 0,
                  rgb: pickDustColor(c),
                });
              }

              // 3. gerbe de paillettes à l'impact
              for (let i = 0; i < Math.round(80 * amount); i++) {
                const ang = -Math.PI * rnd(0.05, 0.95);
                const speed = rnd(40, 300) * (Math.random() < 0.2 ? 1.4 : 1);
                const star = Math.random() < 0.5;
                addDust({
                  x: B.x + rnd(-6, 6),
                  y: B.y,
                  vx: Math.cos(ang) * speed,
                  vy: Math.sin(ang) * speed,
                  g: 160,
                  drag: 1.4,
                  life: rnd(1, 2.6),
                  delay: s.T,
                  size: star ? rnd(10, 22) : rnd(6, 14),
                  kind: star ? 1 : 0,
                  rgb: pickDustColor(c),
                });
              }

              // 4. paillettes lentes qui flottent longtemps au-dessus de la carte
              for (let i = 0; i < Math.round(20 * amount); i++) {
                const ang = rnd(0, TAU);
                const speed = rnd(8, 50);
                addDust({
                  x: B.x + rnd(-20, 20),
                  y: B.y + rnd(-6, 6),
                  vx: Math.cos(ang) * speed,
                  vy: Math.sin(ang) * speed - 10,
                  g: -6,
                  drag: 0.9,
                  life: rnd(2, 3.4),
                  delay: s.T + rnd(0, 0.15),
                  size: rnd(8, 16),
                  kind: Math.random() < 0.6 ? 1 : 0,
                  rgb: pickDustColor(c),
                });
              }
            };

            const drawDust = (dt: number) => {
              for (let i = dust.length - 1; i >= 0; i--) {
                const p = dust[i];
                if (p.delay > 0) {
                  p.delay -= dt;
                  continue;
                }
                p.age += dt;
                if (p.age >= p.life) {
                  dust.splice(i, 1);
                  continue;
                }
                const k = Math.exp(-p.drag * dt);
                p.vx *= k;
                p.vy = p.vy * k + p.g * dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;

                const fade =
                  Math.min(1, p.age / 0.08) * Math.pow(1 - p.age / p.life, 1.4);
                const tw = 0.5 + 0.5 * Math.sin(fxClock * p.sp + p.ph);
                const a = fade * (0.35 + 0.65 * tw);

                if (p.kind === 1) {
                  const sz = p.size * (0.5 + 0.9 * tw);
                  spr(starSprite(p.rgb), p.x, p.y, sz, sz, a);
                  spr(glowSprite(p.rgb), p.x, p.y, sz * 1.2, sz * 1.2, a * 0.5);
                } else {
                  const sz = p.size * (0.85 + 0.3 * tw);
                  spr(glowSprite(p.rgb), p.x, p.y, sz, sz, a * 0.9);
                }
              }
              fctx.globalAlpha = 1;
            };

            const fxTick = (_t: number, delta: number) => {
              const dt = Math.min(delta, 50) / 1000;
              fxClock += dt;

              fctx.clearRect(0, 0, vw, vh);
              fctx.globalCompositeOperation = "lighter";

              let chan = 0;
              for (const s of bolts) {
                s.t += dt;
                drawBolt(s);

                // Une seule horloge pour toute la lumière : le flash de
                // l'écran, la nébuleuse et la carte suivent exactement les
                // coups de l'éclair.
                const d = s.t - s.T;
                const level = d < 0 ? 0.03 : flashLevel(s, d);
                const glow = d < 0 ? 0.32 : Math.min(1, brightAt(s, 0.5, d, false));
                chan = Math.max(chan, glow);
                flashEl.style.opacity = String(Math.min(1, s.peak * level));
                if (s.chargeEl) {
                  s.chargeEl.style.opacity = d < 0 ? "0" : String(Math.min(1, glow * 1.1));
                }
                if (s.haloEl) {
                  s.haloEl.style.opacity =
                    d < 0 ? "0" : String(Math.min(1, level + glow * 0.25));
                }
              }

              // éclairs terminés : tout s'éteint proprement
              for (let i = bolts.length - 1; i >= 0; i--) {
                if (bolts[i].t > bolts[i].end) {
                  const s = bolts[i];
                  if (s.chargeEl) s.chargeEl.style.opacity = "0";
                  if (s.haloEl) s.haloEl.style.opacity = "0";
                  bolts.splice(i, 1);
                }
              }
              if (bolts.length) {
                neb.lit = chan;
              } else {
                neb.lit = 0;
                flashEl.style.opacity = "0";
                flashEl.style.visibility = "hidden";
              }

              drawDust(dt);

              // plus rien à dessiner : le calque s'éteint et ne coûte plus rien
              if (!bolts.length && !dust.length) stopFx();
            };

            const ensureFx = () => {
              if (fxOn) return;
              fxOn = true;
              gsap.set(fx, { autoAlpha: 1 });
              gsap.ticker.add(fxTick);
            };
            const stopFx = () => {
              if (!fxOn) return;
              fxOn = false;
              gsap.ticker.remove(fxTick);
              fctx.clearRect(0, 0, vw, vh);
              gsap.set(fx, { autoAlpha: 0 });
            };

            /* ---------- l'écran le ressent ---------- */

            const revealInstant = (i: number) => {
              gsap.set(cards[i], {
                opacity: 1,
                y: 0,
                scale: 1,
                "--reveal": "114%",
              });
            };

            // les cartes déjà visibles au chargement apparaissent sans éclair
            const struck = items.map(() => false);
            items.forEach((el, i) => {
              if (el.getBoundingClientRect().top < window.innerHeight * 0.78) {
                struck[i] = true;
                revealInstant(i);
              }
            });

            // le « crac » : une petite secousse sèche
            const shake = (amp: number) => {
              gsap.killTweensOf(shakeEl);
              gsap
                .timeline({
                  defaults: { ease: "none" },
                  onComplete: () => {
                    gsap.set(shakeEl, { clearProps: "transform" });
                  },
                })
                .to(shakeEl, { x: amp, y: -amp * 0.6, duration: 0.04 })
                .to(shakeEl, { x: -amp * 0.85, y: amp * 0.5, duration: 0.05 })
                .to(shakeEl, { x: amp * 0.55, y: -amp * 0.35, duration: 0.05 })
                .to(shakeEl, { x: -amp * 0.3, y: amp * 0.2, duration: 0.06 })
                .to(shakeEl, { x: 0, y: 0, duration: 0.09, ease: "power2.out" });
            };

            // le grondement du tonnerre : oscillations lentes qui s'amortissent
            const rumble = (amp: number) => {
              gsap.killTweensOf(shakeEl);
              const tl = gsap.timeline({
                defaults: { ease: "sine.inOut" },
                onComplete: () => {
                  gsap.set(shakeEl, { clearProps: "transform" });
                },
              });
              let a = amp;
              for (let i = 0; i < 9; i++) {
                tl.to(shakeEl, {
                  x: (i % 2 ? -1 : 1) * a,
                  y: (i % 2 ? 1 : -1) * a * 0.45,
                  duration: 0.06,
                });
                a *= 0.72;
              }
              tl.to(shakeEl, { x: 0, y: 0, duration: 0.08 });
            };

            // vibration : un coup sec, une pause (le temps que le son arrive),
            // puis un grondement
            const haptic = (thunderMs: number | null) => {
              if (!HAPTICS) return;
              const nav = navigator as Navigator & {
                userActivation?: { hasBeenActive: boolean };
              };
              if (typeof nav.vibrate !== "function") return;
              if (nav.userActivation && !nav.userActivation.hasBeenActive) return;
              const pattern =
                thunderMs === null
                  ? [16, 28, 34]
                  : [12, Math.max(40, Math.round(thunderMs) - 12), 30, 24, 46, 24, 70];
              try {
                nav.vibrate(pattern);
              } catch {
                /* vibration refusée : on ignore */
              }
            };

            /* ---------- un coup de foudre ---------- */

            const strike = (o: StrikeOpts) => {
              const W = window.innerWidth;
              const H = window.innerHeight;
              const narrow = W < 768;
              const big = !!o.big;
              const c = o.color ?? pickBolt();

              // départ : dans la nébuleuse. Arrivée : le haut de la carte.
              const cloudW = Math.min(W * 0.92, 520);
              const A: Pt = {
                x: W / 2 + rnd(-0.1, 0.1) * cloudW,
                y: emitterY() + 14,
              };
              const endFrac = rnd(0.25, 0.75);
              const getEnd = (): Pt => {
                const r = items[o.card].getBoundingClientRect();
                return {
                  x: r.left + r.width * endFrac,
                  y: Math.max(r.top + 2, A.y + 40),
                };
              };

              const B0 = getEnd();
              const L0 = Math.hypot(B0.x - A.x, B0.y - A.y);
              if (L0 < 40) {
                if (o.reveal) revealInstant(o.card);
                o.onDone?.();
                return;
              }

              // un éclair long descend un peu plus longtemps qu'un éclair court
              const lenK = clamp01(L0 / (H * 0.9));
              const T = LEADER_TIME * (0.6 + 0.8 * lenK);
              const strokes = makeStrokes(big);
              const lastAt = strokes[strokes.length - 1].at;
              const peak = (o.flash ?? (big ? FLASH : 0.16)) * (narrow ? 0.9 : 1);

              // la carte frappée : couleurs de l'éclair
              const el = cards[o.card];
              const fl = flashes[o.card];
              const ch = charges[o.card];

              ch.style.background = `radial-gradient(90% 70% at 50% 0%, ${css(
                c.mid,
                0.6
              )}, transparent 70%)`;
              ch.style.boxShadow = `inset 0 0 0 1px ${css(
                c.mid,
                0.95
              )}, inset 0 0 36px ${css(c.glow, 0.4)}`;
              fl.style.background = `radial-gradient(60% 100% at 50% 20%, ${css(
                c.mid,
                0.7
              )}, transparent 70%)`;

              // l'éclair et sa poussière d'étoiles
              const state: BoltState = {
                t: 0,
                c,
                A,
                chans: buildBolt(L0, narrow),
                streamers: makeStreamers(narrow),
                getEnd,
                narrow,
                T,
                steps: makeLeaderSteps(T),
                strokes,
                end: T + lastAt + 0.6,
                peak,
                chargeEl: ch,
                haloEl: fl,
              };
              bolts.push(state);
              spawnStardust(state, big);
              ensureFx();

              neb.tint = [c.mid[0], c.mid[1], c.mid[2]];

              // lumière plein écran, centrée sur l'impact (son intensité
              // est ensuite pilotée image par image par l'horloge de l'éclair)
              flashEl.style.background = `radial-gradient(circle at ${B0.x}px ${B0.y}px, ${css(
                c.core,
                0.95
              )} 0%, ${css(c.mid, 0.6)} 26%, ${css(c.mid, 0.24)} 58%, ${css(
                c.glow,
                0.1
              )} 100%)`;
              flashEl.style.visibility = "visible";
              flashEl.style.opacity = "0";

              // tout ce qui concerne la carte démarre au premier coup
              const tl = gsap.timeline({
                delay: T,
                onComplete: () => o.onDone?.(),
              });

              tl.set(el, { transition: "none" }, 0).fromTo(
                el,
                { borderColor: css(c.mid, 1) },
                {
                  borderColor: "rgba(239,68,68,0.3)",
                  duration: 0.9,
                  ease: "power2.out",
                  clearProps: "borderColor,transition",
                },
                0.02
              );

              // première frappe : la carte apparaît sous l'impact
              if (o.reveal) {
                tl.set(el, { opacity: 1 }, 0.02)
                  .fromTo(
                    el,
                    { "--reveal": "0%" },
                    { "--reveal": "114%", duration: 0.75, ease: "power2.out" },
                    0.04
                  )
                  .fromTo(
                    el,
                    { y: 28, scale: 0.97 },
                    { y: 0, scale: 1, duration: 0.8, ease: "power3.out" },
                    0.04
                  );
              }

              // L'écran le ressent. La lumière va plus vite que le son :
              // « crac » au moment du coup, grondement un peu après
              // (d'autant plus tard que l'éclair est loin).
              if (big) {
                const withShake = o.shake !== false;
                const thunderS = THUNDER ? 0.14 + 0.26 * lenK : 0;

                gsap.delayedCall(T, () => {
                  if (withShake) {
                    shake(THUNDER ? (narrow ? 1.2 : 2) : narrow ? 2.5 : 5);
                  }
                  haptic(withShake && THUNDER ? thunderS * 1000 : null);
                });

                if (withShake && THUNDER) {
                  gsap.delayedCall(T + thunderS, () =>
                    rumble((narrow ? 2.5 : 5) * (0.6 + 0.4 * lenK))
                  );
                }
              }
            };

            /* ---------- file d'attente des frappes ---------- */
            // Une seule frappe à la fois. L'écart est compté entre les DÉBUTS
            // de deux éclairs : jamais plus de trois flashs par seconde.

            const queue: number[] = [];
            let busy = false;
            let first = true;

            const run = (o: StrikeOpts) => {
              busy = true;
              const startedAt = performance.now();
              strike({
                ...o,
                onDone: () => {
                  const wait = Math.max(
                    0.25,
                    STRIKE_GAP - (performance.now() - startedAt) / 1000
                  );
                  gsap.delayedCall(wait, () => {
                    busy = false;
                    pump();
                  });
                },
              });
            };

            const pump = () => {
              if (busy) return;
              while (queue.length) {
                const i = queue.shift() as number;
                if (struck[i]) continue;
                struck[i] = true;

                // carte déjà hors de l'écran (saut de page) : pas d'effet
                const r = items[i].getBoundingClientRect();
                if (r.top < emitterY() + 30 || r.top > window.innerHeight) {
                  revealInstant(i);
                  continue;
                }

                const color = first ? BOLT_COLORS[0] : pickBolt();
                first = false;
                run({ card: i, big: true, reveal: true, color });
                return;
              }
            };

            items.forEach((el, i) => {
              ScrollTrigger.create({
                trigger: el,
                start: "top 78%",
                onEnter: () => {
                  if (!struck[i]) {
                    queue.push(i);
                    pump();
                  }
                },
              });
            });

            // si on remonte au-dessus de la grille, les cartes pourront
            // être frappées de nouveau à la prochaine descente
            ScrollTrigger.create({
              trigger: grid,
              start: "top bottom",
              onLeaveBack: () => {
                queue.length = 0;
                struck.fill(false);
                gsap.set(cards, { opacity: 0, "--reveal": "0%" });
              },
            });

            /* ---------- la nébuleuse : visible tant que la grille est à l'écran ---------- */

            const inView = { v: false };
            ScrollTrigger.create({
              trigger: grid,
              start: "top 85%",
              end: "bottom 15%",
              onToggle: (self) => {
                inView.v = self.isActive;
                if (self.isActive) {
                  startNeb();
                  gsap.to(storm, { opacity: 1, duration: 0.5, overwrite: "auto" });
                  // les étoiles s'allument une à une
                  gsap.to(neb, {
                    form: 1,
                    duration: 1.6,
                    ease: "power2.out",
                    overwrite: "auto",
                  });
                } else {
                  gsap.to(storm, {
                    opacity: 0,
                    duration: 0.5,
                    overwrite: "auto",
                    onComplete: stopNeb,
                  });
                  gsap.to(neb, { form: 0, duration: 0.5, overwrite: "auto" });
                }
              },
            });

            /* ---------- éclairs d'ambiance ---------- */
            // Rythme irrégulier, comme un vrai orage : en général quelques
            // secondes d'écart, mais parfois deux éclairs rapprochés.

            const ambient = () => {
              const wait =
                Math.random() < 0.25 ? rnd(1.4, 2.4) : rnd(AMBIENT_MIN, AMBIENT_MAX);
              gsap.delayedCall(wait, () => {
                if (
                  inView.v &&
                  !busy &&
                  !queue.length &&
                  selectedRef.current === null &&
                  document.visibilityState === "visible"
                ) {
                  const H = window.innerHeight;
                  const visible = items
                    .map((el, i) => ({ i, r: el.getBoundingClientRect() }))
                    .filter(
                      ({ i, r }) =>
                        struck[i] && r.top > emitterY() + 90 && r.top < H - 70
                    );
                  if (visible.length) {
                    const pickCard =
                      visible[Math.floor(Math.random() * visible.length)];
                    run({ card: pickCard.i, big: false, color: pickBolt() });
                  }
                }
                ambient();
              });
            };
            ambient();

            // la fiche détaillée déclenche aussi un éclair sur la carte cliquée
            strikeRef.current = (index: number) => {
              if (busy) return;
              run({
                card: index,
                big: true,
                flash: 0.4,
                shake: false,
                color: pickBolt(),
              });
            };

            cleanups.push(() => {
              strikeRef.current = null;
              stopFx();
              stopNeb();
              bolts.length = 0;
              dust.length = 0;
              gsap.killTweensOf(shakeEl);
              gsap.killTweensOf(neb);
              gsap.set(shakeEl, { clearProps: "transform" });
              flashEl.style.opacity = "0";
              flashEl.style.visibility = "hidden";
              gsap.set(storm, { autoAlpha: 0 });
              charges.forEach((e) => (e.style.opacity = "0"));
              flashes.forEach((e) => (e.style.opacity = "0"));
            });
          }

          return () => cleanups.forEach((fn) => fn());
        }
      );

      return () => mm.revert();
    },
    { scope: container }
  );

  /* ============================================================
     FICHE DÉTAILLÉE : la carte grandit jusqu'au plein écran
     ============================================================ */

  const buildOpen = (modal: HTMLElement) => {
    const q = gsap.utils.selector(modal);
    const tl = gsap.timeline({
      paused: true,
      onReverseComplete: () => {
        gsap.set(modal, { visibility: "hidden" });
        originRef.current?.btn?.focus({ preventScroll: true });
        setSelected(null);
      },
    });

    tl.set(modal, { visibility: "visible" });

    const origin = originRef.current;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    // mouvement réduit : simple fondu
    if (reduce || !origin) {
      tl.fromTo(modal, { opacity: 0 }, { opacity: 1, duration: 0.2 }).call(
        () => closeRef.current?.focus({ preventScroll: true })
      );
      return tl;
    }

    const o = origin.rect;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const from = `inset(${o.top}px ${W - o.right}px ${H - o.bottom}px ${o.left}px round 16px)`;

    tl.fromTo(
      modal,
      { clipPath: from },
      {
        clipPath: "inset(0px 0px 0px 0px round 0px)",
        duration: 0.8,
        ease: "power3.inOut",
      },
      0
    )
      // éclair de lumière jaune à l'ouverture de la fiche
      .fromTo(
        q(".pm-flash"),
        { opacity: 0 },
        { opacity: 1, duration: 0.05, ease: "none" },
        0.12
      )
      .to(q(".pm-flash"), { opacity: 0.25, duration: 0.06, ease: "none" }, 0.17)
      .to(q(".pm-flash"), { opacity: 0.8, duration: 0.04, ease: "none" }, 0.23)
      .to(q(".pm-flash"), { opacity: 0, duration: 0.7, ease: "power2.out" }, 0.27)
      .fromTo(
        q(".pm-fade"),
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.6, ease: "power3.out", stagger: 0.06 },
        0.45
      )
      .fromTo(
        q(".pm-line"),
        { scaleX: 0 },
        { scaleX: 1, duration: 0.8, ease: "power3.out" },
        0.5
      )
      .call(() => closeRef.current?.focus({ preventScroll: true }), [], 0.4);

    return tl;
  };

  // ouverture : une fois la fiche rendue, on joue la timeline
  useGSAP(
    () => {
      if (selected === null) return;
      const modal = modalRef.current;
      if (!modal) return;

      tlRef.current?.kill();
      tlRef.current = buildOpen(modal);
      tlRef.current.play();
    },
    { dependencies: [selected], revertOnUpdate: false }
  );

  const openProject = (index: number, li: HTMLElement | null) => {
    if (selected !== null || !li) return;
    originRef.current = {
      rect: li.getBoundingClientRect(),
      btn: li.querySelector("button"),
    };
    strikeRef.current?.(index); // un éclair frappe la carte cliquée
    setSelected(index);
  };

  const closeProject = () => {
    if (tlRef.current) tlRef.current.timeScale(1.4).reverse();
    else setSelected(null);
  };

  // bloque le scroll de la page pendant que la fiche est ouverte
  useEffect(() => {
    if (selected !== null) lenis?.stop();
    else lenis?.start();
  }, [selected, lenis]);

  // Échap ferme la fiche
  useEffect(() => {
    if (selected === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeProject();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const words = TITLE.split(" ");

  /* ============================================================
     RENDU
     ============================================================ */

  return (
    <section
      id="projets"
      ref={container}
      className="relative overflow-x-clip py-24 text-white lg:py-32"
    >
      {/* tout ce qui tremble quand la foudre frappe */}
      <div className="proj-shake">
        <div className="mx-auto w-full max-w-6xl px-6">
          {/* ---------------- Titre ---------------- */}
          <p className="proj-hello font-mono text-sm text-red-500 opacity-0 md:text-base">
            <span className="sr-only">ls ./projets</span>
            <span aria-hidden>
              <span className="proj-prompt" />
              <span className="ml-1 inline-block h-[0.95em] w-[0.5em] translate-y-[0.12em] animate-pulse bg-red-500" />
            </span>
          </p>

          <h2
            aria-label={TITLE}
            className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight drop-shadow-[0_0_30px_rgba(255,40,60,0.25)] sm:text-5xl xl:text-6xl"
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
                    <span key={i} className="proj-char inline-block opacity-0">
                      {c}
                    </span>
                  ))}
                </span>
                {w < words.length - 1 && " "}
              </span>
            ))}
          </h2>

          <p className="proj-intro mt-5 max-w-xl text-base leading-relaxed text-white/60 opacity-0 md:text-lg">
            {INTRO}
          </p>

          {/* ---------------- Grille ---------------- */}
          <div className="proj-grid relative mt-20">
            <ul className="relative z-10 grid gap-8 md:grid-cols-2 md:gap-10">
              {PROJECTS.map((p, i) => (
                <li key={p.id} className="proj relative">
                  <div
                    onClick={(e) =>
                      openProject(i, e.currentTarget.closest("li"))
                    }
                    className="proj-card group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-red-500/30 bg-black/70 opacity-0 shadow-[inset_0_0_40px_-20px_rgba(255,40,60,0.45)] transition-colors hover:border-red-500/60"
                    style={{ WebkitMaskImage: REVEAL_MASK, maskImage: REVEAL_MASK }}
                  >
                    {/* halo qui suit le curseur */}
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(300px_circle_at_var(--mx,50%)_var(--my,50%),rgba(255,40,60,0.16),transparent_70%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                    />

                    {/* charge électrique : la carte s'illumine quand la foudre la frappe */}
                    <div
                      aria-hidden
                      className="proj-charge pointer-events-none absolute inset-0 z-10 opacity-0"
                    />

                    {/* aperçu */}
                    <div className="relative aspect-[16/10] overflow-hidden border-b border-red-500/20">
                      <Visual project={p} index={i} />
                    </div>

                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-center justify-between font-mono text-xs">
                        <span className="text-red-500">&gt; {p.category}</span>
                        <span className="text-white/30">
                          {pad(i + 1)}/{pad(PROJECTS.length)}
                        </span>
                      </div>

                      <h3 className="mt-3 text-2xl font-semibold tracking-tight">
                        {p.title}
                      </h3>
                      <p className="mt-2 leading-relaxed text-white/60">
                        {p.short}
                      </p>

                      <ul className="mt-5 flex flex-wrap gap-2 font-mono text-[11px] text-white/70">
                        {p.stack.map((tech) => (
                          <li
                            key={tech}
                            className="rounded border border-red-500/30 bg-red-500/5 px-2.5 py-1"
                          >
                            {tech}
                          </li>
                        ))}
                      </ul>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-6">
                        <span className="font-mono text-xs text-white/30">
                          {p.year}
                        </span>

                        <div className="flex items-center gap-4">
                          {/* lien principal : s'ouvre sans ouvrir la fiche */}
                          {p.link && (
                            <a
                              href={p.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`${p.linkLabel ?? "Visiter"} : ${p.title}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex min-h-[44px] items-center font-mono text-sm text-white/60 transition-colors hover:text-red-500"
                            >
                              {p.linkLabel ?? "Visiter"} ↗
                            </a>
                          )}

                          <button
                            type="button"
                            aria-label={`Lire : ${p.title}`}
                            className="inline-flex min-h-[44px] items-center rounded border border-red-500/60 px-4 font-mono text-sm text-white transition-colors group-hover:bg-red-500 group-hover:text-black"
                          >
                            Lire <span aria-hidden>→</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* halo d'impact au-dessus de la carte (hors de la carte masquée) */}
                  <span
                    aria-hidden
                    className="proj-flash pointer-events-none absolute inset-x-0 -top-6 z-20 h-28 opacity-0"
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* ---------------- Foudre et poussière d'étoiles : calques plein écran ---------------- */}

      {/* nébuleuse fixe en haut de l'écran, d'où partent les éclairs */}
      <div
        aria-hidden
        className="proj-storm pointer-events-none fixed left-1/2 z-30 h-[200px] w-[min(92vw,520px)] -translate-x-1/2 opacity-0"
      >
        <canvas
          className="proj-neb block h-full w-full"
          style={{ WebkitMaskImage: NEB_MASK, maskImage: NEB_MASK }}
        />
      </div>

      {/* flash qui illumine tout l'écran */}
      <div
        aria-hidden
        className="bolt-flash pointer-events-none fixed inset-0 z-[84]"
        style={{ visibility: "hidden", opacity: 0, willChange: "opacity" }}
      />

      {/* l'éclair, ses étincelles et la poussière d'étoiles */}
      <canvas
        aria-hidden
        className="bolt-fx pointer-events-none fixed inset-0 z-[85] h-full w-full"
        style={{ visibility: "hidden" }}
      />

      {/* ---------------- Fiche détaillée (plein écran) ---------------- */}
      {mounted &&
        createPortal(
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-title"
            className="invisible fixed inset-0 z-[100] bg-black text-white"
          >
            {/* décor : lueur + grille */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  "radial-gradient(60% 50% at 85% 10%, rgba(255,40,60,0.22), transparent 70%), linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
                backgroundSize: "auto, 44px 44px, 44px 44px",
              }}
            />

            {/* éclair de lumière à l'ouverture */}
            <span
              aria-hidden
              className="pm-flash pointer-events-none absolute inset-0 z-20 opacity-0"
              style={{
                background:
                  "radial-gradient(75% 55% at 50% 0%, rgba(255,226,70,0.5), rgba(255,176,0,0.12) 55%, transparent 80%)",
              }}
            />

            <button
              ref={closeRef}
              type="button"
              onClick={closeProject}
              aria-label="Fermer la fiche du projet"
              className="absolute z-30 inline-flex min-h-[44px] items-center font-mono text-sm text-white"
              style={{
                top: "max(1rem, env(safe-area-inset-top))",
                right: "max(1rem, env(safe-area-inset-right))",
              }}
            >
              <span className="text-red-500">[</span>&nbsp;fermer&nbsp;
              <span className="text-red-500">]</span>
            </button>

            {project && selected !== null && (
              <div
                data-lenis-prevent
                className="relative h-full overflow-y-auto overscroll-contain"
              >
                <div className="mx-auto max-w-5xl px-6 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-24 lg:pt-28">
                  <p className="pm-fade font-mono text-xs text-red-500 md:text-sm">
                    &gt; projet {pad(selected + 1)}/{pad(PROJECTS.length)} ·{" "}
                    {project.category}
                  </p>

                  <h2
                    id="project-title"
                    className="pm-fade mt-3 text-4xl font-bold leading-[1.05] tracking-tight drop-shadow-[0_0_30px_rgba(255,40,60,0.25)] md:text-6xl"
                  >
                    {project.title}
                  </h2>

                  <p className="pm-fade mt-4 max-w-2xl text-lg text-white/60">
                    {project.short}
                  </p>

                  <div className="pm-line mt-8 h-px origin-left bg-gradient-to-r from-red-500 via-red-500/40 to-transparent" />

                  <div className="mt-10 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
                    {/* colonne principale */}
                    <div>
                      <div className="pm-fade relative aspect-[16/10] overflow-hidden rounded-2xl border border-red-500/30 shadow-[0_0_60px_-15px_rgba(255,40,60,0.5)]">
                        <Visual project={project} index={selected} priority />
                      </div>

                      <div className="mt-8 space-y-4">
                        {project.description.map((paragraph) => (
                          <p
                            key={paragraph}
                            className="pm-fade leading-relaxed text-white/70 md:text-lg"
                          >
                            {paragraph}
                          </p>
                        ))}
                      </div>

                      <h3 className="pm-fade mt-10 font-mono text-sm text-red-500">
                        &gt; fonctionnalités
                      </h3>
                      <ul className="mt-4 space-y-3">
                        {project.features.map((feature) => (
                          <li
                            key={feature}
                            className="pm-fade flex gap-3 text-white/70"
                          >
                            <span aria-hidden className="font-mono text-red-500">
                              ›
                            </span>
                            {feature}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* colonne d'infos */}
                    <aside className="space-y-8 lg:pt-1">
                      <dl className="pm-fade divide-y divide-white/10 rounded-2xl border border-red-500/30 bg-red-500/5 px-5">
                        {[
                          { key: "rôle", value: project.role },
                          { key: "année", value: project.year },
                          { key: "statut", value: project.status },
                        ].map(({ key, value }) => (
                          <div
                            key={key}
                            className="flex items-baseline justify-between gap-6 py-3.5"
                          >
                            <dt className="font-mono text-xs text-white/40">
                              {key}
                            </dt>
                            <dd className="text-right font-mono text-sm text-white/80">
                              {value}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      <div className="pm-fade">
                        <h3 className="font-mono text-sm text-red-500">
                          &gt; stack
                        </h3>
                        <ul className="mt-3 flex flex-wrap gap-2 font-mono text-xs text-white/70">
                          {project.stack.map((tech) => (
                            <li
                              key={tech}
                              className="rounded border border-red-500/30 bg-red-500/5 px-3 py-1"
                            >
                              {tech}
                            </li>
                          ))}
                        </ul>
                      </div>

                      {allLinks.length > 0 && (
                        <div className="pm-fade flex flex-col gap-3">
                          {allLinks.map((link, i) => (
                            <a
                              key={link.href}
                              href={link.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={
                                i === 0
                                  ? "rounded bg-red-500 px-5 py-3.5 text-center font-mono text-sm font-semibold text-black shadow-[0_0_30px_-5px_rgba(255,40,60,0.7)] transition-colors hover:bg-red-400"
                                  : "rounded border border-red-500/60 px-5 py-3.5 text-center font-mono text-sm text-white transition-colors hover:bg-red-500/10"
                              }
                            >
                              {link.label} ↗
                            </a>
                          ))}
                        </div>
                      )}
                    </aside>
                  </div>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </section>
  );
}