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
  {
    id: "portfolio",
    title: "Ce portfolio",
    category: "web",
    short: "Portfolio animé : fond WebGL, scroll fluide et animations GSAP.",
    description: [
      "Mon portfolio, construit avec Next.js. Le fond est un shader WebGL, le défilement est lissé par Lenis et les animations sont pilotées par GSAP et ScrollTrigger.",
      "J’y ai travaillé l’accessibilité (mouvement réduit, navigation au clavier) et la performance (qualité adaptative du fond).",
    ],
    features: [
      "Fond de vagues en shader WebGL",
      "Animations liées au scroll avec GSAP",
      "Menu mobile plein écran animé",
    ],
    stack: ["Next.js", "GSAP", "Lenis", "WebGL", "Tailwind CSS"],
    year: "2026",
    role: "Conception et développement",
    status: "En ligne",
    image: "",
    link: "",
    links: [],
  },
];

const pad = (n: number) => String(n).padStart(2, "0");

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
     ANIMATIONS DE LA SECTION : intro + lasers liés au scroll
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

          /* ---------- mouvement réduit : tout est affiché ---------- */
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
             2. LASERS LIÉS AU SCROLL
             Un émetteur reste fixe en haut de l'écran, dans le fond.
             Chaque carte a son propre déclencheur : le tir, l'impact
             et la révélation avancent au rythme du scroll.
             ====================================================== */

          const grid = q(".proj-grid")[0] as HTMLElement | undefined;
         const orb = q(".proj-orb")[0] as unknown as SVGCircleElement | undefined;
const halo = q(".proj-orb-halo")[0] as unknown as SVGCircleElement | undefined;

const glows = q(".beam-glow") as unknown as SVGPathElement[];
const cores = q(".beam-core") as unknown as SVGPathElement[];
          const scans = q(".proj-scan") as HTMLElement[];
          const flashes = q(".proj-flash") as HTMLElement[];

          if (!grid || !items.length) return;

          // hauteur de l'émetteur dans l'écran (sous la navbar)
          const emitterY = () =>
            Math.min(Math.max(window.innerHeight * 0.14, 88), 140);

          // trace les faisceaux : de l'émetteur (fixe dans l'écran)
          // jusqu'au haut de chaque carte (coordonnées relatives à la grille)
          const layout = () => {
            const g = grid.getBoundingClientRect();
            const rects = items.map((el) => el.getBoundingClientRect());

            const sx = window.innerWidth / 2 - g.left;
            const sy = emitterY() - g.top;

            orb?.setAttribute("cx", String(sx));
            orb?.setAttribute("cy", String(sy));
            halo?.setAttribute("cx", String(sx));
            halo?.setAttribute("cy", String(sy));

            rects.forEach((r, i) => {
              const tx = r.left - g.left + r.width / 2;
              const ty = r.top - g.top;
              const d = `M ${sx} ${sy} L ${tx} ${ty}`;
              glows[i]?.setAttribute("d", d);
              cores[i]?.setAttribute("d", d);
            });
          };

          layout();

          // l'émetteur reste fixe pendant que la grille défile
          const follow = ScrollTrigger.create({
            trigger: grid,
            start: "top bottom",
            end: "bottom top",
            onUpdate: layout,
            onRefresh: layout,
          });
          const ro = new ResizeObserver(layout);
          ro.observe(grid);
          cleanups.push(() => {
            follow.kill();
            ro.disconnect();
          });

          // l'émetteur s'allume pendant la traversée des projets
          const emitterEls = [halo, orb].filter(Boolean) as SVGCircleElement[];
          if (emitterEls.length) {
            gsap.fromTo(
              emitterEls,
              { opacity: 0 },
              {
                opacity: 1,
                duration: 0.4,
                ease: "power2.out",
                scrollTrigger: {
                  trigger: items[0],
                  start: "top 98%",
                  endTrigger: items[items.length - 1],
                  end: "top 40%",
                  toggleActions: "play reverse play reverse",
                },
              }
            );
          }
          if (halo) {
            gsap.fromTo(
              halo,
              { attr: { r: 9 } },
              {
                attr: { r: 17 },
                duration: 1.1,
                ease: "sine.inOut",
                yoyo: true,
                repeat: -1,
              }
            );
          }

          // un tir par carte, lié au scroll (et réversible)
          items.forEach((_, i) => {
            const beam = [glows[i], cores[i]];

            gsap
              .timeline({
                defaults: { ease: "none" },
                scrollTrigger: {
                  trigger: items[i],
                  start: "top 95%",
                  end: "top 40%",
                  scrub: 0.6,
                },
              })
              // 1. le faisceau part de l'émetteur
              .fromTo(
                beam,
                { strokeDashoffset: 1 },
                { strokeDashoffset: 0, duration: 0.3, ease: "power2.in" },
                0
              )
              // 2. impact : la carte est imprimée de haut en bas, bord adouci
              .fromTo(
                cards[i],
                { "--reveal": "0%" },
                { "--reveal": "114%", duration: 0.57 },
                0.28
              )
              .fromTo(
                cards[i],
                { opacity: 0 },
                { opacity: 1, duration: 0.2 },
                0.28
              )
              .fromTo(
                cards[i],
                { y: 40, scale: 0.97 },
                { y: 0, scale: 1, duration: 0.62, ease: "power2.out" },
                0.28
              )
              // la ligne de scan suit le bord de la révélation
              .fromTo(
                scans[i],
                { top: "-7%" },
                { top: "107%", duration: 0.57 },
                0.28
              )
              .fromTo(scans[i], { opacity: 0 }, { opacity: 1, duration: 0.04 }, 0.28)
              .to(scans[i], { opacity: 0, duration: 0.1 }, 0.85)
              // flash d'impact
              .fromTo(flashes[i], { opacity: 0 }, { opacity: 1, duration: 0.03 }, 0.28)
              .to(flashes[i], { opacity: 0, duration: 0.25 }, 0.31)
              // le faisceau se retire vers l'impact
              .to(
                beam,
                { strokeDashoffset: -1, duration: 0.4, ease: "power2.out" },
                0.34
              );
          });

          /* ======================================================
             3. Halo qui suit le curseur (souris précise)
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
      // laser de scan qui traverse la fiche pendant l'ouverture
      .fromTo(
        q(".pm-scan"),
        { top: "0%", opacity: 1 },
        { top: "100%", duration: 0.9, ease: "power2.inOut" },
        0.1
      )
      .to(q(".pm-scan"), { opacity: 0, duration: 0.15 }, 1.0)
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

        {/* ---------------- Grille + lasers ---------------- */}
        <div className="proj-grid relative mt-20">
          {/* émetteur et faisceaux (sous les cartes) */}
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible"
            style={{ filter: "drop-shadow(0 0 6px rgba(255,40,60,0.9))" }}
          >
            <circle
              className="proj-orb-halo"
              r={12}
              fill="rgba(255,40,60,0.35)"
              style={{ opacity: 0 }}
            />
            <circle
              className="proj-orb"
              r={3.5}
              fill="#ffffff"
              style={{ opacity: 0 }}
            />

            {PROJECTS.map((p) => (
              <g key={p.id} fill="none" strokeLinecap="round">
                <path
                  className="beam-glow"
                  pathLength={1}
                  stroke="rgba(255,40,60,0.45)"
                  strokeWidth={8}
                  style={{ strokeDasharray: "1", strokeDashoffset: "1" }}
                />
                <path
                  className="beam-core"
                  pathLength={1}
                  stroke="#ffe3e6"
                  strokeWidth={1.5}
                  style={{ strokeDasharray: "1", strokeDashoffset: "1" }}
                />
              </g>
            ))}
          </svg>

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

                    <div className="mt-auto flex items-center justify-between pt-6">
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
                            className="font-mono text-sm text-white/60 transition-colors hover:text-red-500"
                          >
                            {p.linkLabel ?? "Visiter"} ↗
                          </a>
                        )}

                        <button
                          type="button"
                          aria-label={`Lire : ${p.title}`}
                          className="rounded border border-red-500/60 px-4 py-2 font-mono text-sm text-white transition-colors group-hover:bg-red-500 group-hover:text-black"
                        >
                          Lire <span aria-hidden>→</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ligne de scan et flash d'impact (hors de la carte masquée) */}
                <span
                  aria-hidden
                  className="proj-scan pointer-events-none absolute inset-x-3 top-0 z-20 h-px bg-gradient-to-r from-transparent via-red-300 to-transparent opacity-0 shadow-[0_0_14px_3px_rgba(255,50,70,0.9)]"
                />
                <span
                  aria-hidden
                  className="proj-flash pointer-events-none absolute inset-x-0 -top-6 z-20 h-28 opacity-0"
                  style={{
                    background:
                      "radial-gradient(60% 100% at 50% 20%, rgba(255,90,110,0.55), transparent 70%)",
                  }}
                />
              </li>
            ))}
          </ul>
        </div>
      </div>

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

            {/* laser de scan à l'ouverture */}
            <span
              aria-hidden
              className="pm-scan pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-red-300 to-transparent opacity-0 shadow-[0_0_16px_4px_rgba(255,50,70,0.9)]"
            />

            <button
              ref={closeRef}
              type="button"
              onClick={closeProject}
              aria-label="Fermer la fiche du projet"
              className="absolute right-4 top-4 z-30 font-mono text-sm text-white sm:right-8 sm:top-6"
            >
              <span className="text-red-500">[</span> fermer{" "}
              <span className="text-red-500">]</span>
            </button>

            {project && selected !== null && (
              <div
                data-lenis-prevent
                className="relative h-full overflow-y-auto overscroll-contain"
              >
                <div className="mx-auto max-w-5xl px-6 pb-20 pt-24 lg:pt-28">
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
                                  ? "rounded bg-red-500 px-5 py-3 text-center font-mono text-sm font-semibold text-black shadow-[0_0_30px_-5px_rgba(255,40,60,0.7)] transition-colors hover:bg-red-400"
                                  : "rounded border border-red-500/60 px-5 py-3 text-center font-mono text-sm text-white transition-colors hover:bg-red-500/10"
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