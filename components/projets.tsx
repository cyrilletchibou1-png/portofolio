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
    image: "https://res.cloudinary.com/mbzmtyrg/image/upload/v1793779375/Capture_d_%C3%A9cran_du_2026-11-04_08-58-49_uw7cbe.png", // ex : "/projets/grand-commerces-web.png" ou "https://…"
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
   RÉGLAGES DE LA FOUDRE
   ============================================================ */

// Intensité du flash plein écran lors d'un grand éclair (0 = aucun, 1 = max).
const FLASH = 0.62;

// Petite vibration du téléphone à chaque grand éclair (Android surtout :
// Safari sur iPhone ne permet pas la vibration web).
const HAPTICS = true;

// Éclairs « d'ambiance » : une carte déjà affichée est de temps en temps
// frappée à nouveau. Intervalle en secondes (min / max).
const AMBIENT_MIN = 3.5;
const AMBIENT_MAX = 7;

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

// Nuage d'orage fixe en haut de l'écran, d'où partent les éclairs.
const STORM_BG = [
  "radial-gradient(ellipse 38% 58% at 28% 62%, rgba(62,66,86,0.9), transparent 72%)",
  "radial-gradient(ellipse 44% 66% at 52% 40%, rgba(88,93,118,0.95), transparent 74%)",
  "radial-gradient(ellipse 36% 54% at 76% 62%, rgba(58,62,84,0.9), transparent 72%)",
].join(",");

const pickBolt = (): BoltColor => {
  const total = BOLT_COLORS.reduce((s, c) => s + c.w, 0);
  let r = Math.random() * total;
  for (const c of BOLT_COLORS) {
    r -= c.w;
    if (r <= 0) return c;
  }
  return BOLT_COLORS[0];
};

const css = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/* ---------- géométrie d'un éclair ---------- */

type Pt = { x: number; y: number };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// décalages aléatoires de chaque sommet (0 aux deux extrémités)
const makeJag = (n: number) =>
  Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? 0 : rnd(-1, 1)));

// ligne brisée de a vers b, dévoyée perpendiculairement par jag * amp
function boltPath(a: Pt, b: Pt, jag: number[], amp: number) {
  const n = jag.length - 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: Pt[] = [];
  let d = "";
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const off = jag[i] * amp * (0.35 + 0.65 * Math.sin(Math.PI * t));
    const p = { x: a.x + dx * t + nx * off, y: a.y + dy * t + ny * off };
    pts.push(p);
    d += `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)} `;
  }
  return { d, pts };
}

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
     ANIMATIONS DE LA SECTION : intro + foudre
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
             3. LA FOUDRE
             Un nuage d'orage reste fixe en haut de l'écran. Quand une
             carte arrive, un éclair coloré la frappe : l'écran s'illumine,
             tremble, le téléphone vibre, et la carte apparaît sous
             l'impact. De temps en temps, un éclair d'ambiance retombe
             sur une carte déjà affichée.
             ====================================================== */

          const grid = q(".proj-grid")[0] as HTMLElement | undefined;
          const svg = q(".bolt-svg")[0] as unknown as SVGSVGElement | undefined;
          const flashEl = q(".bolt-flash")[0] as HTMLElement | undefined;
          const storm = q(".proj-storm")[0] as HTMLElement | undefined;
          const stormLit = q(".proj-storm-lit")[0] as HTMLElement | undefined;
          const shakeEl = q(".proj-shake")[0] as HTMLElement | undefined;
          const mainG = q(".bolt-main")[0] as unknown as SVGGElement | undefined;
          const branchG = q(".bolt-branch")[0] as unknown as SVGGElement | undefined;
          const ring = q(".bolt-ring")[0] as unknown as SVGCircleElement | undefined;
          const hot = q(".bolt-hot")[0] as unknown as SVGCircleElement | undefined;
          const path = (sel: string) =>
            q(sel)[0] as unknown as SVGPathElement | undefined;
          const pHalo = path(".bolt-halo");
          const pMid = path(".bolt-mid");
          const pCore = path(".bolt-core");
          const pbHalo = path(".bolt-bhalo");
          const pbMid = path(".bolt-bmid");
          const pbCore = path(".bolt-bcore");
          const flashes = q(".proj-flash") as HTMLElement[];
          const charges = q(".proj-charge") as HTMLElement[];

          if (
            grid && svg && flashEl && storm && stormLit && shakeEl &&
            mainG && branchG && ring && hot &&
            pHalo && pMid && pCore && pbHalo && pbMid && pbCore &&
            items.length
          ) {
            // hauteur du nuage dans l'écran (sous la navbar)
            const emitterY = () =>
              Math.min(Math.max(window.innerHeight * 0.14, 88), 140);

            const placeStorm = () => {
              storm.style.top = `${emitterY() - 85}px`;
            };
            placeStorm();
            window.addEventListener("resize", placeStorm);
            cleanups.push(() =>
              window.removeEventListener("resize", placeStorm)
            );

            // état de départ : rien de visible, cartes cachées
            gsap.set([svg, flashEl], { autoAlpha: 0 });
            gsap.set([mainG, branchG, ring, hot], { opacity: 0 });
            gsap.set(cards, { opacity: 0, "--reveal": "0%" });

            const struck = items.map(() => false);
            const queue: number[] = [];
            let busy = false;
            let first = true;
            let activeRender: (() => void) | null = null;

            const revealInstant = (i: number) => {
              gsap.set(cards[i], {
                opacity: 1,
                y: 0,
                scale: 1,
                "--reveal": "114%",
              });
            };

            // les cartes déjà visibles au chargement apparaissent sans éclair
            items.forEach((el, i) => {
              if (el.getBoundingClientRect().top < window.innerHeight * 0.78) {
                struck[i] = true;
                revealInstant(i);
              }
            });

            /* ---------- secousse de l'écran ---------- */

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

            /* ---------- vibration du téléphone ---------- */

            const haptic = () => {
              if (!HAPTICS) return;
              const nav = navigator as Navigator & {
                userActivation?: { hasBeenActive: boolean };
              };
              if (typeof nav.vibrate !== "function") return;
              if (nav.userActivation && !nav.userActivation.hasBeenActive) return;
              try {
                nav.vibrate([16, 28, 34]);
              } catch {
                /* vibration refusée : on ignore */
              }
            };

            /* ---------- un éclair ---------- */

            const strike = (o: StrikeOpts) => {
              const W = window.innerWidth;
              const narrow = W < 768;
              const big = !!o.big;
              const c = o.color ?? pickBolt();

              // départ : sous le nuage. Arrivée : le haut de la carte.
              const cloudW = Math.min(W * 0.92, 520);
              const a: Pt = {
                x: W / 2 + rnd(-0.1, 0.1) * cloudW,
                y: emitterY() + 14,
              };
              const endFrac = rnd(0.25, 0.75);
              const getEnd = (): Pt => {
                const r = items[o.card].getBoundingClientRect();
                return {
                  x: r.left + r.width * endFrac,
                  y: Math.max(r.top + 2, a.y + 40),
                };
              };

              let b = getEnd();
              const len0 = Math.hypot(b.x - a.x, b.y - a.y);
              const n = Math.max(8, Math.min(30, Math.round(len0 / 22)));
              let jag = makeJag(n);
              const amp = Math.min(narrow ? 12 : 22, len0 * 0.05);
              const branches = Array.from({ length: narrow ? 2 : 3 }, () => ({
                k: Math.floor(rnd(0.25, 0.75) * n),
                ang: rnd(0.45, 0.95) * (Math.random() < 0.5 ? -1 : 1),
                len: rnd(0.1, 0.2),
                jag: makeJag(5),
              }));

              // le tracé suit la carte à chaque image (si la page défile)
              const render = () => {
                b = getEnd();
                const { d, pts } = boltPath(a, b, jag, amp);
                pHalo.setAttribute("d", d);
                pMid.setAttribute("d", d);
                pCore.setAttribute("d", d);

                const L = Math.hypot(b.x - a.x, b.y - a.y);
                const dir = Math.atan2(b.y - a.y, b.x - a.x);
                let bd = "";
                branches.forEach((br) => {
                  const s = pts[Math.min(br.k, pts.length - 1)];
                  const ang = dir + br.ang;
                  const e = {
                    x: s.x + Math.cos(ang) * L * br.len,
                    y: s.y + Math.sin(ang) * L * br.len,
                  };
                  bd += boltPath(s, e, br.jag, amp * 0.7).d;
                });
                pbHalo.setAttribute("d", bd);
                pbMid.setAttribute("d", bd);
                pbCore.setAttribute("d", bd);

                ring.setAttribute("cx", b.x.toFixed(1));
                ring.setAttribute("cy", b.y.toFixed(1));
                hot.setAttribute("cx", b.x.toFixed(1));
                hot.setAttribute("cy", b.y.toFixed(1));
              };

              // second coup : l'éclair se redessine un peu différemment
              const reroll = () => {
                jag = jag.map((v, i) =>
                  i === 0 || i === n ? 0 : v * 0.35 + rnd(-0.65, 0.65)
                );
                branches.forEach((br) => {
                  br.jag = makeJag(5);
                });
              };

              // couleurs et épaisseurs (plus fines sur mobile)
              const stroke = (
                p: SVGPathElement,
                color: RGB,
                alpha: number,
                width: number
              ) => {
                p.setAttribute("stroke", css(color, alpha));
                p.setAttribute("stroke-width", String(width));
              };
              stroke(pHalo, c.glow, 0.28, narrow ? 14 : 20);
              stroke(pMid, c.mid, 0.75, narrow ? 5 : 7);
              stroke(pCore, c.core, 1, narrow ? 2 : 2.6);
              stroke(pbHalo, c.glow, 0.25, narrow ? 8 : 11);
              stroke(pbMid, c.mid, 0.7, narrow ? 3 : 4);
              stroke(pbCore, c.core, 1, narrow ? 1.2 : 1.5);
              ring.setAttribute("stroke", css(c.mid, 0.9));
              ring.setAttribute("stroke-width", narrow ? "2" : "3");
              hot.setAttribute("fill", css(c.core, 0.95));

              // lumière : plein écran (centrée sur l'impact) et nuage d'orage
              flashEl.style.background = `radial-gradient(circle at ${b.x}px ${b.y}px, ${css(
                c.core,
                0.95
              )} 0%, ${css(c.mid, 0.6)} 26%, ${css(c.mid, 0.24)} 58%, ${css(
                c.glow,
                0.1
              )} 100%)`;
              stormLit.style.background = `radial-gradient(ellipse 60% 75% at 50% 85%, ${css(
                c.mid,
                0.9
              )}, ${css(c.glow, 0.3)} 45%, transparent 72%)`;

              render();
              activeRender = render;
              gsap.ticker.add(render);

              const finish = () => {
                gsap.ticker.remove(render);
                activeRender = null;
                gsap.set([svg, flashEl], { autoAlpha: 0 });
                gsap.set([mainG, branchG, ring, hot], { opacity: 0 });
                o.onDone?.();
              };

              const peak =
                (o.flash ?? (big ? FLASH : 0.16)) * (narrow ? 0.9 : 1);
              const bolts = [mainG, branchG];

              const tl = gsap.timeline({ onComplete: finish });

              tl.set(svg, { autoAlpha: 1 }, 0)
                .set(bolts, { opacity: 1 }, 0)
                .set(ring, { attr: { r: 6 }, opacity: 0.95 }, 0)
                .set(hot, { attr: { r: 16 }, opacity: 1 }, 0)
                .set(flashEl, { autoAlpha: 1, opacity: 0 }, 0)

                // flash plein écran : deux pics très rapides, puis il s'éteint
                .to(flashEl, { opacity: peak, duration: 0.035, ease: "power2.out" }, 0)
                .to(flashEl, { opacity: peak * 0.22, duration: 0.06, ease: "none" }, 0.035)
                .to(flashEl, { opacity: peak * 0.75, duration: 0.03, ease: "power2.out" }, 0.11)
                .to(flashEl, { opacity: 0, duration: 0.6, ease: "power2.out" }, 0.14)

                // le nuage s'allume avec l'éclair
                .to(stormLit, { opacity: 1, duration: 0.04, ease: "none" }, 0)
                .to(stormLit, { opacity: 0.2, duration: 0.06, ease: "none" }, 0.04)
                .to(stormLit, { opacity: 0.8, duration: 0.03, ease: "none" }, 0.11)
                .to(stormLit, { opacity: 0, duration: 0.7, ease: "power2.out" }, 0.14)

                // l'éclair vacille comme un vrai : plein, presque éteint, plein…
                .to(bolts, { opacity: 0.12, duration: 0.05, ease: "none" }, 0.05)
                .call(reroll, [], 0.1)
                .to(bolts, { opacity: 1, duration: 0.025, ease: "none" }, 0.1)
                .to(bolts, { opacity: 0.35, duration: 0.05, ease: "none" }, 0.2)
                .to(bolts, { opacity: 0.9, duration: 0.03, ease: "none" }, 0.27)
                .to(bolts, { opacity: 0, duration: 0.3, ease: "power2.in" }, 0.32)

                // impact : onde de choc et point incandescent
                .to(
                  ring,
                  { attr: { r: narrow ? 90 : 130 }, opacity: 0, duration: 0.55, ease: "power2.out" },
                  0
                )
                .to(hot, { attr: { r: 0 }, opacity: 0, duration: 0.4, ease: "power2.out" }, 0.05);

              // la carte encaisse : bord et halo à la couleur de l'éclair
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

              tl.fromTo(ch, { opacity: 1 }, { opacity: 0, duration: 1.1, ease: "power2.out" }, 0.04)
                .fromTo(fl, { opacity: 1 }, { opacity: 0, duration: 0.45, ease: "power2.out" }, 0.03)
                .set(el, { transition: "none" }, 0)
                .fromTo(
                  el,
                  { borderColor: css(c.mid, 1) },
                  {
                    borderColor: "rgba(239,68,68,0.3)",
                    duration: 0.9,
                    ease: "power2.out",
                    clearProps: "borderColor,transition",
                  },
                  0.04
                );

              // première frappe : la carte apparaît sous l'impact
              if (o.reveal) {
                tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.04, ease: "none" }, 0.05)
                  .to(el, { opacity: 0.3, duration: 0.04, ease: "none" }, 0.09)
                  .to(el, { opacity: 1, duration: 0.04, ease: "none" }, 0.13)
                  .fromTo(
                    el,
                    { "--reveal": "0%" },
                    { "--reveal": "114%", duration: 0.75, ease: "power2.out" },
                    0.06
                  )
                  .fromTo(
                    el,
                    { y: 28, scale: 0.97 },
                    { y: 0, scale: 1, duration: 0.8, ease: "power3.out" },
                    0.06
                  );
              }

              // l'écran le ressent
              if (big) {
                if (o.shake !== false) shake(narrow ? 2.5 : 5);
                haptic();
              }
            };

            /* ---------- file d'attente des frappes ---------- */
            // Une seule frappe à la fois, avec une pause entre deux :
            // jamais plus de deux flashs par seconde.

            const run = (o: StrikeOpts) => {
              busy = true;
              strike({
                ...o,
                onDone: () => {
                  busy = false;
                  gsap.delayedCall(0.6, pump);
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

            /* ---------- nuage d'orage : visible tant que la grille est à l'écran ---------- */

            const inView = { v: false };
            ScrollTrigger.create({
              trigger: grid,
              start: "top 85%",
              end: "bottom 15%",
              onToggle: (self) => {
                inView.v = self.isActive;
                gsap.to(storm, {
                  opacity: self.isActive ? 1 : 0,
                  duration: 0.5,
                  overwrite: true,
                });
              },
            });

            /* ---------- éclairs d'ambiance ---------- */

            const ambient = () => {
              gsap.delayedCall(rnd(AMBIENT_MIN, AMBIENT_MAX), () => {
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
              if (activeRender) gsap.ticker.remove(activeRender);
              gsap.killTweensOf(shakeEl);
              gsap.set(shakeEl, { clearProps: "transform" });
              gsap.set([svg, flashEl, storm], { autoAlpha: 0 });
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

      {/* ---------------- Foudre : calques plein écran ---------------- */}

      {/* nuage d'orage fixe en haut de l'écran */}
      <div
        aria-hidden
        className="proj-storm pointer-events-none fixed left-1/2 z-30 h-[120px] w-[min(92vw,520px)] -translate-x-1/2 opacity-0"
      >
        <div className="absolute inset-0" style={{ background: STORM_BG }} />
        <div className="proj-storm-lit absolute inset-0 opacity-0" />
      </div>

      {/* flash qui illumine tout l'écran */}
      <div
        aria-hidden
        className="bolt-flash pointer-events-none fixed inset-0 z-[84]"
        style={{ visibility: "hidden", opacity: 0, willChange: "opacity" }}
      />

      {/* l'éclair lui-même (halo, corps, cœur, branches, impact) */}
      <svg
        aria-hidden
        className="bolt-svg pointer-events-none fixed inset-0 z-[85] h-full w-full"
        style={{ visibility: "hidden", mixBlendMode: "screen" }}
      >
        <g
          className="bolt-main"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ opacity: 0 }}
        >
          <path className="bolt-halo" />
          <path className="bolt-mid" />
          <path className="bolt-core" />
        </g>
        <g
          className="bolt-branch"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ opacity: 0 }}
        >
          <path className="bolt-bhalo" />
          <path className="bolt-bmid" />
          <path className="bolt-bcore" />
        </g>
        <circle className="bolt-ring" fill="none" r={6} style={{ opacity: 0 }} />
        <circle className="bolt-hot" r={0} style={{ opacity: 0 }} />
      </svg>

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