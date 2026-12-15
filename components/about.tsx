"use client";

import { Fragment, useRef } from "react";
import type { MouseEvent } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useLenis } from "lenis/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/* ============================================================
   À PERSONNALISER
   ============================================================ */

const TITLE = "À propos de moi";

const NAME = "Cyrille";

// Petit badge sous la fiche. Laisse "" pour le cacher.
const STATUS = "Disponible pour de nouveaux projets";

// Commande « tapée » au-dessus du titre.
const PROMPT = "> whoami";

// Lignes de la fiche (colonne de gauche). Elles se « décodent » à l'arrivée.
const PROFILE = [
  { key: "nom", value: NAME },
  { key: "rôle", value: "développeur full-stack" },
  { key: "base", value: "Afrique / cameroun" },
  { key: "focus", value: "web, mobile, API" },
];

const BIO = [
  "Je suis développeur full-stack. Je travaille sur toute la chaîne d’un produit : modélisation des données, API, interface web et application mobile. Cela me permet de garder une vision d’ensemble et d’éviter les allers-retours inutiles.",
  "Je préfère les solutions simples aux architectures impressionnantes. Je livre par petites étapes, je montre ce qui avance et j’explique mes choix pour que le projet reste compréhensible après mon passage.",
];

// Défile dans le bandeau. Sa vitesse et son sens suivent le scroll.
const STACK = [
  "Next.js",
  "Django",
  "React Native",
  "PostgreSQL",
  "Docker",
  "PHP",
  "GitHub",
];

const SERVICES = [
  {
    label: "web",
    title: "Applications web",
    text: "Sites et applications sur mesure, rapides et accessibles, de la maquette à la mise en ligne.",
  },
  {
    label: "mobile",
    title: "Applications mobiles",
    text: "Applications iOS et Android à partir d’un seul code, connectées à une API sur mesure.",
  },
  {
    label: "api",
    title: "API et backend",
    text: "Des API claires, une base de données bien pensée et un déploiement reproductible.",
  },
];

/* ============================================================
   RÉGLAGES DES ANIMATIONS
   ============================================================ */

// Texte « lu » au scroll : mot non lu → mot en cours (rouge) → mot lu.
const DIM = "rgba(255,255,255,0.14)";
const HOT = "#ef4444";
const READ = "rgba(255,255,255,0.68)";

// Bandeau : vitesse de base (px/s) et gain par unité de vitesse du scroll.
const MARQUEE_BASE = 60;
const MARQUEE_BOOST = 10;

// Lissage des animations liées au scroll. Lenis lisse déjà le scroll :
// garde ces valeurs petites, sinon on lisse deux fois et ça devient mou.
const SCRUB_READ = 0.25;
const SCRUB_TOSS = 0.3;
const SCRUB_CARD = 0.25;

// Caractères utilisés pendant le décodage de la fiche.
const GLYPHS = "!<>-_\\/[]{}=+*^?#01";

// Arrivée très freinée en fin de course pour les ancres Lenis.
const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

/* ============================================================
   OUTILS
   ============================================================ */

// Envoie une onde de choc dans les vagues (voir Waves.tsx) depuis un élément.
let lastPulse = 0;
function pulseFrom(el: Element) {
  const now = performance.now();
  if (now - lastPulse < 600) return;
  lastPulse = now;
  const r = el.getBoundingClientRect();
  window.dispatchEvent(
    new CustomEvent("waves:pulse", {
      detail: {
        x: (r.left + r.width / 2) / window.innerWidth,
        y: 1 - (r.top + r.height / 2) / window.innerHeight,
      },
    })
  );
}

// Ressort amorti : la vitesse reste continue quand la cible change,
// bien plus doux qu'une interpolation exponentielle.
type Spring = { v: number; vel: number };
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
   CARTES « LANCÉES » AU SCROLL
   ============================================================ */

/* Point de départ (en largeur / hauteur d'écran) et angle de départ. */
type Throw = { x: number; y: number; rotation: number };

const THROW_WIDE: Throw[] = [
  { x: -0.7, y: -0.45, rotation: -60 }, // web : depuis le haut gauche
  { x: 0.05, y: -0.9, rotation: 28 }, // mobile : depuis le haut
  { x: 0.7, y: 0.5, rotation: 70 }, // api : depuis le bas droite
];

const THROW_NARROW: Throw[] = [
  { x: -1.1, y: 0.1, rotation: -45 },
  { x: 1.1, y: 0.1, rotation: 45 },
  { x: -1.1, y: 0.1, rotation: -45 },
];

// Inclinaison finale de chaque carte, comme lancée sur une table.
const REST = [-2.5, 1.8, -1.5];

function addThrow(
  tl: gsap.core.Timeline,
  card: HTMLElement,
  at: number,
  from: Throw,
  rest: number,
  onImpact?: () => void
) {
  const flash = card.querySelector<HTMLElement>(".service-flash");
  const D = 1.1;

  tl.fromTo(card, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "none" }, at)
    // horizontal : part vite puis ralentit
    .fromTo(
      card,
      { x: () => from.x * window.innerWidth },
      { x: 0, duration: D, ease: "power3.out" },
      at
    )
    // vertical : retombe avec un petit rebond
    .fromTo(
      card,
      { y: () => from.y * window.innerHeight },
      { y: 0, duration: D, ease: "back.out(1.2)" },
      at
    )
    // la carte tourne et « vient vers toi » avant de se poser
    .fromTo(
      card,
      { rotation: from.rotation, scale: 1.45 },
      { rotation: rest, scale: 1, duration: D, ease: "back.out(1.4)" },
      at
    );

  // flash rouge au moment de l'impact
  if (flash) {
    tl.fromTo(
      flash,
      { opacity: 0 },
      { opacity: 1, duration: 0.06, ease: "none" },
      at + D * 0.62
    ).to(
      flash,
      { opacity: 0, duration: 0.4, ease: "power2.out" },
      at + D * 0.62 + 0.06
    );
  }

  // l'impact fait aussi onduler les vagues du fond
  if (onImpact) tl.call(onImpact, [], at + D * 0.62);
}

/* Décodage : le texte se résout de gauche à droite, le reste est brouillé. */
function addScramble(
  tl: gsap.core.Timeline,
  el: HTMLElement,
  at: number,
  duration: number
) {
  const finalText = el.dataset.value ?? el.textContent ?? "";
  const state = { p: 0 };

  tl.to(
    state,
    {
      p: 1,
      duration,
      ease: "none",
      onUpdate: () => {
        const done = Math.floor(state.p * finalText.length);
        let out = finalText.slice(0, done);
        for (let i = done; i < finalText.length; i++) {
          out +=
            finalText[i] === " "
              ? " "
              : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
        el.textContent = out;
      },
      onComplete: () => {
        el.textContent = finalText;
      },
    },
    at
  );
}

/* ============================================================
   FICHE (même cadre que la photo du hero)
   ============================================================ */

function ProfileCard() {
  return (
    <div
      className="about-card group relative mx-auto w-full max-w-sm opacity-0 lg:mx-0 lg:max-w-md"
    >
      <div className="about-float relative">
        <div className="about-tilt relative">
          {/* lueur derrière le cadre */}
          <div
            aria-hidden
            className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-red-500/30 via-fuchsia-700/10 to-transparent blur-3xl"
          />

          {/* cadre */}
          <div className="relative overflow-hidden rounded-2xl border border-red-500/30 bg-black/40 p-6 shadow-[0_0_60px_-15px_rgba(255,40,60,0.5)] sm:p-8">
            {/* halo qui suit le curseur */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(320px_circle_at_var(--mx,50%)_var(--my,50%),rgba(255,40,60,0.16),transparent_70%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
            />

            <dl className="relative divide-y divide-white/10">
              {PROFILE.map(({ key, value }) => (
                <div
                  key={key}
                  className="about-row flex items-baseline justify-between gap-6 py-3.5 opacity-0 first:pt-0 last:pb-0"
                >
                  <dt className="font-mono text-xs text-white/40 sm:text-sm">
                    {key}
                  </dt>
                  <dd className="text-right font-mono text-sm text-white/80 sm:text-base">
                    <span className="about-scramble" data-value={value}>
                      {value}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* coins façon code */}
          <span
            aria-hidden
            className="absolute -left-3 -top-4 font-mono text-3xl text-red-500"
          >
            &lt;
          </span>
          <span
            aria-hidden
            className="absolute -bottom-4 -right-3 font-mono text-3xl text-red-500"
          >
            /&gt;
          </span>

          {/* badge de statut */}
          {STATUS && (
            <div className="absolute -bottom-5 left-4 flex items-center gap-2 rounded border border-red-500/40 bg-black/80 px-3 py-2 font-mono text-[11px] text-white/80 backdrop-blur sm:text-xs">
              <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" />
              {STATUS}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   TEXTE « LU » AU SCROLL
   Chaque mot est dans un span, avec un curseur rouge qui avance.
   ============================================================ */

function ReadText({ paragraphs }: { paragraphs: string[] }) {
  return (
    <div className="about-read about-item max-w-xl space-y-5 text-base leading-relaxed opacity-0 md:text-lg">
      {paragraphs.map((paragraph) => (
        <p key={paragraph}>
          <span className="sr-only">{paragraph}</span>
          <span aria-hidden>
            {paragraph.split(" ").map((word, i) => (
              <Fragment key={i}>
                <span className="read-word relative inline-block text-white/[0.14]">
                  {word}
                  <span className="read-caret pointer-events-none absolute -right-[0.12em] top-[0.14em] h-[1.05em] w-[0.12em] bg-red-500 opacity-0" />
                </span>{" "}
              </Fragment>
            ))}
          </span>
        </p>
      ))}
    </div>
  );
}

/* ============================================================
   BANDEAU DE TECHNOLOGIES
   ============================================================ */

function MarqueeGroup() {
  return (
    <ul aria-hidden className="flex shrink-0 items-center">
      {STACK.map((tech) => (
        <li key={tech} className="flex items-center whitespace-nowrap">
          <span className="px-6 text-5xl font-bold tracking-tight text-transparent [-webkit-text-stroke:1px_rgba(255,255,255,0.28)] md:px-10 md:text-7xl">
            {tech}
          </span>
          <span className="font-mono text-2xl text-red-500 md:text-4xl">
            /&gt;
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ============================================================
   ABOUT
   ============================================================ */

export default function About() {
  const container = useRef<HTMLElement>(null);

  // Vitesse du scroll lissé par Lenis, lue à chaque frame par le bandeau.
  const scroll = useRef({ v: 0, t: 0 });

  const lenis = useLenis((l) => {
    scroll.current.v = l.velocity;
    scroll.current.t = performance.now();
    // garde ScrollTrigger parfaitement synchronisé avec Lenis
    ScrollTrigger.update();
  });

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
          wide: "(min-width: 768px)",
        },
        (context) => {
          const { motion, fine, wide } = context.conditions as {
            motion: boolean;
            fine: boolean;
            wide: boolean;
          };

          const prompt = q(".about-prompt")[0] as HTMLElement | undefined;
          const words = q(".read-word") as HTMLElement[];
          const cards = q(".about-service") as HTMLElement[];
          const rows = q(".about-row") as HTMLElement[];
          const cleanups: Array<() => void> = [];

          /* ---------- mouvement réduit : tout est affiché, rien ne bouge ---------- */
          if (!motion) {
            gsap.set(
              q(
                ".about-hello, .about-char, .about-card, .about-item, .about-row, .about-service, .about-throw-label"
              ),
              { opacity: 1 }
            );
            gsap.set(words, { color: READ });
            if (prompt) prompt.textContent = PROMPT;
            return;
          }

          // un impact de carte n'envoie une onde que si on descend la page
          const impact = (el: HTMLElement) => {
            if (scroll.current.v < -0.5) return;
            pulseFrom(el);
          };

          /* ======================================================
             1. INTRO « TERMINAL » (une seule fois)
             La commande se tape, le titre monte, puis la fiche
             se décode ligne après ligne comme une sortie de commande.
             ====================================================== */

          const tl = gsap.timeline({
            defaults: { ease: "power3.out" },
            scrollTrigger: { trigger: root, start: "top 60%", once: true },
          });

          const typed = { n: 0 };

          tl.fromTo(
            ".about-hello",
            { y: 20, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.5 }
          )
            .to(
              typed,
              {
                n: PROMPT.length,
                duration: 0.7,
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
              ".about-card",
              { y: 40, scale: 0.94, opacity: 0 },
              { y: 0, scale: 1, opacity: 1, duration: 1.1 },
              0.2
            )
            .fromTo(
              ".about-char",
              { y: 70, opacity: 0, rotate: 6 },
              { y: 0, opacity: 1, rotate: 0, duration: 0.9, stagger: 0.04 },
              0.3
            );

          rows.forEach((row, i) => {
            const at = 0.9 + i * 0.22;
            tl.fromTo(
              row,
              { opacity: 0, x: -12 },
              { opacity: 1, x: 0, duration: 0.4 },
              at
            );
            const target = row.querySelector<HTMLElement>(".about-scramble");
            if (target) addScramble(tl, target, at, 0.8);
          });

          tl.fromTo(
            ".about-item",
            { y: 24, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.8, stagger: 0.12 },
            1.0
          );

          /* ======================================================
             2. LECTURE AU SCROLL
             Le scroll « tape » le texte : un curseur rouge avance
             mot après mot, chaque mot passe au rouge puis se pose.
             ====================================================== */

          const readEl = q(".about-read")[0];

          if (readEl && words.length) {
            const read = gsap.timeline({
              defaults: { ease: "none" },
              scrollTrigger: {
                trigger: readEl,
                start: "top 78%",
                end: "bottom 48%",
                scrub: SCRUB_READ,
              },
            });

            words.forEach((word, i) => {
              const caret = word.querySelector<HTMLElement>(".read-caret");

              read
                .fromTo(word, { color: DIM }, { color: HOT, duration: 0.35 }, i)
                .to(word, { color: READ, duration: 0.9 }, i + 0.35);

              if (caret) {
                read.fromTo(
                  caret,
                  { opacity: 0 },
                  { opacity: 1, duration: 0.01 },
                  i
                );
                // le dernier curseur reste en place, comme dans un terminal
                if (i < words.length - 1) {
                  read.to(caret, { opacity: 0, duration: 0.01 }, i + 1);
                }
              }
            });
          }

          /* ======================================================
             3. CARTES « LANCÉES » AU SCROLL
             Grand écran : la section s'épingle et les cartes sont
             lancées l'une après l'autre, liées au scroll.
             Mobile : chaque carte est lancée à son arrivée.
             Chaque impact fait onduler les vagues du fond.
             ====================================================== */

          const throwEl = q(".about-throw")[0] as HTMLElement | undefined;
          const label = q(".about-throw-label")[0] as HTMLElement | undefined;

          if (cards.length) {
            if (wide && throwEl) {
              const toss = gsap.timeline({
                defaults: { ease: "none" },
                scrollTrigger: {
                  trigger: throwEl,
                  start: "center center",
                  end: () => `+=${window.innerHeight * 1.6}`,
                  pin: true,
                  scrub: SCRUB_TOSS,
                  anticipatePin: 1,
                  invalidateOnRefresh: true,
                },
              });

              if (label) {
                toss.fromTo(
                  label,
                  { y: 12, opacity: 0 },
                  { y: 0, opacity: 1, duration: 0.4 },
                  0
                );
              }

              cards.forEach((card, i) =>
                addThrow(
                  toss,
                  card,
                  0.15 + i * 0.75,
                  THROW_WIDE[i % THROW_WIDE.length],
                  REST[i % REST.length],
                  () => impact(card)
                )
              );

              // courte pause : les cartes restent posées avant que la page reprenne
              toss.to({}, { duration: 0.5 });
            } else {
              if (label) {
                gsap.fromTo(
                  label,
                  { y: 12, opacity: 0 },
                  {
                    y: 0,
                    opacity: 1,
                    duration: 0.6,
                    ease: "power3.out",
                    scrollTrigger: {
                      trigger: label,
                      start: "top 90%",
                      once: true,
                    },
                  }
                );
              }

              cards.forEach((card, i) => {
                const cardTl = gsap.timeline({
                  defaults: { ease: "none" },
                  scrollTrigger: {
                    trigger: card,
                    start: "top 105%",
                    end: "top 55%",
                    scrub: SCRUB_CARD,
                    invalidateOnRefresh: true,
                  },
                });
                addThrow(
                  cardTl,
                  card,
                  0,
                  THROW_NARROW[i % THROW_NARROW.length],
                  REST[i % REST.length],
                  () => impact(card)
                );
              });
            }
          }

          /* ---------- la fiche flotte doucement (en pause hors écran) ---------- */
          const floatTween = gsap.to(".about-float", {
            y: -12,
            duration: 3.2,
            ease: "sine.inOut",
            yoyo: true,
            repeat: -1,
          });
          ScrollTrigger.create({
            trigger: root,
            start: "top bottom",
            end: "bottom top",
            onToggle: (self) =>
              self.isActive ? floatTween.play() : floatTween.pause(),
          });

          /* ======================================================
             4. BANDEAU PILOTÉ PAR LA VITESSE DE LENIS
             - il défile en continu à vitesse de croisière
             - il accélère avec la vitesse du scroll
             - il freine, s'inverse et repart si on remonte
             - il s'incline selon la vitesse
             - les trois blocs du bas se penchent légèrement
             - il ne tourne que quand la section est à l'écran
             Vitesse et sens passent par des ressorts amortis :
             plus aucun à-coup quand le scroll démarre ou s'arrête.
             ====================================================== */

          const track = q(".about-track")[0] as HTMLElement | undefined;
          const readout = q(".about-velocity")[0] as HTMLElement | undefined;
          const lean = q(".about-services")[0] as HTMLElement | undefined;

          if (track) {
            const group = track.firstElementChild as HTMLElement | null;
            const state = { x: 0, v: 0, dir: -1 };
            const vSpring: Spring = { v: 0, vel: 0 };
            const dirSpring: Spring = { v: -1, vel: 0 };
            let wanted = -1;
            let groupW = 1;
            let wrap = gsap.utils.wrap(-1, 0);
            let active = false;
            let lastLabel = "";

            const setX = gsap.quickSetter(track, "x", "px");
            const setSkew = gsap.quickSetter(track, "skewX", "deg");
            const setLean = lean ? gsap.quickSetter(lean, "skewY", "deg") : null;

            const measure = () => {
              groupW = group?.offsetWidth || 1;
              wrap = gsap.utils.wrap(-groupW, 0);
            };

            const ro = new ResizeObserver(measure);
            if (group) ro.observe(group);
            measure();

            const visibility = ScrollTrigger.create({
              trigger: root,
              start: "top bottom",
              end: "bottom top",
              onToggle: (self) => {
                active = self.isActive;
              },
            });
            active = visibility.isActive;

            const tick = (_time: number, delta: number) => {
              if (!active) return;

              const dt = Math.min(delta, 64) / 1000;
              const { v, t } = scroll.current;

              // Lenis n'émet rien quand le scroll s'arrête : on laisse retomber.
              const target = performance.now() - t < 140 ? v : 0;
              state.v = spring(vSpring, target, 0.2, dt);

              // le sens ne change que sur un vrai mouvement, puis glisse en douceur
              if (Math.abs(state.v) > 0.6) wanted = state.v > 0 ? -1 : 1;
              state.dir = Math.max(
                -1,
                Math.min(1, spring(dirSpring, wanted, 0.35, dt))
              );

              const speed = MARQUEE_BASE + Math.abs(state.v) * MARQUEE_BOOST;
              state.x = wrap(state.x + state.dir * speed * dt);

              setX(state.x);
              setSkew(gsap.utils.clamp(-8, 8, -state.v * 0.3));
              setLean?.(gsap.utils.clamp(-2.5, 2.5, state.v * 0.05));

              if (readout) {
                const text = `${state.v >= 0 ? "+" : "-"}${Math.abs(
                  state.v
                ).toFixed(1)}`;
                if (text !== lastLabel) {
                  readout.textContent = text;
                  lastLabel = text;
                }
              }
            };

            gsap.ticker.add(tick);

            cleanups.push(() => {
              gsap.ticker.remove(tick);
              ro.disconnect();
              gsap.set(track, { x: 0, skewX: 0 });
              if (lean) gsap.set(lean, { skewY: 0 });
            });
          }

          /* ======================================================
             5. INTERACTIONS SOURIS (souris précise uniquement)
             inclinaison 3D de la fiche, halos qui suivent le curseur,
             boutons magnétiques
             ====================================================== */

          if (fine) {
            const card = q(".about-card")[0] as HTMLElement | undefined;
            const tilt = q(".about-tilt")[0] as HTMLElement | undefined;

            if (card && tilt) {
              gsap.set(tilt, { transformPerspective: 900 });

              const rotX = gsap.quickTo(tilt, "rotationX", {
                duration: 0.7,
                ease: "power3.out",
              });
              const rotY = gsap.quickTo(tilt, "rotationY", {
                duration: 0.7,
                ease: "power3.out",
              });

              const onMove = (e: PointerEvent) => {
                const r = card.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width - 0.5;
                const py = (e.clientY - r.top) / r.height - 0.5;
                rotY(px * 12);
                rotX(-py * 10);
                card.style.setProperty("--mx", `${e.clientX - r.left}px`);
                card.style.setProperty("--my", `${e.clientY - r.top}px`);
              };
              const onLeave = () => {
                rotX(0);
                rotY(0);
              };

              card.addEventListener("pointermove", onMove);
              card.addEventListener("pointerleave", onLeave);
              cleanups.push(() => {
                card.removeEventListener("pointermove", onMove);
                card.removeEventListener("pointerleave", onLeave);
                gsap.set(tilt, { rotationX: 0, rotationY: 0 });
              });
            }

            cards.forEach((el) => {
              const onMove = (e: PointerEvent) => {
                const r = el.getBoundingClientRect();
                el.style.setProperty("--mx", `${e.clientX - r.left}px`);
                el.style.setProperty("--my", `${e.clientY - r.top}px`);
              };
              el.addEventListener("pointermove", onMove);
              cleanups.push(() => el.removeEventListener("pointermove", onMove));
            });

            (q(".about-magnet") as HTMLElement[]).forEach((el) => {
              const mx = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" });
              const my = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" });

              const onMove = (e: PointerEvent) => {
                const r = el.getBoundingClientRect();
                mx((e.clientX - (r.left + r.width / 2)) * 0.3);
                my((e.clientY - (r.top + r.height / 2)) * 0.4);
              };
              const onLeave = () => {
                mx(0);
                my(0);
              };

              el.addEventListener("pointermove", onMove);
              el.addEventListener("pointerleave", onLeave);
              cleanups.push(() => {
                el.removeEventListener("pointermove", onMove);
                el.removeEventListener("pointerleave", onLeave);
                gsap.set(el, { x: 0, y: 0 });
              });
            });
          }

          return () => cleanups.forEach((fn) => fn());
        }
      );

      return () => mm.revert();
    },
    { scope: container }
  );

  /* Ancres : trajet plus long, très freiné à l'arrivée.
     Chaque clic envoie aussi une onde de choc dans les vagues. */
  const goTo = (
    e: MouseEvent<HTMLAnchorElement>,
    id: string,
    filter?: string
  ) => {
    if (!lenis) return; // sans Lenis, l’ancre native prend le relais
    e.preventDefault();
    pulseFrom(e.currentTarget);

    // crochet facultatif : ta section Projets peut écouter cet évènement
    // pour pré-filtrer ses projets (web, mobile, api)
    if (filter) {
      window.dispatchEvent(
        new CustomEvent("projets:filter", { detail: { category: filter } })
      );
    }

    lenis.scrollTo(`#${id}`, {
      offset: -70,
      duration: 1.6,
      easing: easeOutExpo,
    });
  };

  const words = TITLE.split(" ");

  return (
    <section id="a-propos" ref={container} className="relative overflow-x-clip text-white">
      <div className="mx-auto w-full max-w-6xl px-6 pt-24 lg:pt-32">
        {/* ---------------- Titre ---------------- */}
        <p className="about-hello font-mono text-sm text-red-500 opacity-0 md:text-base">
          <span className="sr-only">whoami</span>
          <span aria-hidden>
            <span className="about-prompt" />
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
                  <span key={i} className="about-char inline-block opacity-0">
                    {c}
                  </span>
                ))}
              </span>
              {w < words.length - 1 && " "}
            </span>
          ))}
        </h2>

        {/* ---------------- Fiche + texte ---------------- */}
        <div className="mt-14 grid items-start gap-16 lg:mt-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div className="pb-5">
            <ProfileCard />
          </div>

          <div>
            <ReadText paragraphs={BIO} />

            <div className="about-item mt-10 flex flex-wrap gap-3 opacity-0">
              <a
                href="#projets"
                onClick={(e) => goTo(e, "projets")}
                className="about-magnet inline-block rounded bg-red-500 px-6 py-3 font-mono text-sm font-semibold text-black shadow-[0_0_30px_-5px_rgba(255,40,60,0.7)] transition-colors hover:bg-red-400"
              >
                Voir mes projets
              </a>
              <a
                href="#contact"
                onClick={(e) => goTo(e, "contact")}
                className="about-magnet inline-block rounded border border-red-500/60 px-6 py-3 font-mono text-sm text-white transition-colors hover:bg-red-500/10"
              >
                Me contacter
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- Bandeau piloté par le scroll ---------------- */}
      <div className="mt-20 lg:mt-28">
        <div className="mx-auto max-w-6xl px-6">
          <p
            aria-hidden
            className="mb-3 text-right font-mono text-[11px] text-white/35"
          >
            scroll.velocity ={" "}
            <span className="about-velocity inline-block min-w-[4ch] text-left tabular-nums text-red-500">
              +0.0
            </span>
          </p>
        </div>

        <ul className="sr-only">
          {STACK.map((tech) => (
            <li key={tech}>{tech}</li>
          ))}
        </ul>

        <div
          className="overflow-hidden border-y border-red-500/20 py-5"
          style={{
            maskImage:
              "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)",
            WebkitMaskImage:
              "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)",
          }}
        >
          <div className="about-track flex w-max will-change-transform">
            <MarqueeGroup />
            <MarqueeGroup />
          </div>
        </div>
      </div>

      {/* ---------------- Ce que je fais ---------------- */}
      <div className="mx-auto w-full max-w-6xl px-6 pb-24 pt-16 lg:pb-32 lg:pt-20">
        <div className="about-throw py-6">
          <p className="about-throw-label mb-6 font-mono text-sm text-red-500 opacity-0">
            &gt; ce_que_je_fais()
          </p>

          <ul className="about-services grid gap-4 md:grid-cols-3">
            {SERVICES.map(({ label, title, text }) => (
              <li
                key={label}
                className="about-service group relative overflow-hidden rounded-2xl border border-red-500/30 bg-red-500/5 p-6 opacity-0 will-change-transform"
              >
                {/* halo qui suit le curseur */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(260px_circle_at_var(--mx,50%)_var(--my,50%),rgba(255,40,60,0.2),transparent_70%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                />
                {/* flash d'impact quand la carte se pose */}
                <div
                  aria-hidden
                  className="service-flash pointer-events-none absolute inset-0 bg-red-500/25 opacity-0"
                />
                <p className="relative font-mono text-sm text-red-500">
                  &gt; {label}
                </p>
                <h3 className="relative mt-3 text-xl font-semibold tracking-tight text-white">
                  {title}
                </h3>
                <p className="relative mt-2 text-base leading-relaxed text-white/60">
                  {text}
                </p>

                {/* la carte devient une porte d'entrée vers les projets */}
                <a
                  href="#projets"
                  onClick={(e) => goTo(e, "projets", label)}
                  className="relative mt-4 inline-block font-mono text-xs text-red-500/80 transition-colors hover:text-red-400"
                >
                  voir les projets {label} ↗
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* sortie de section : invite à continuer */}
        <div className="mt-14 flex justify-center">
          <a
            href="#projets"
            onClick={(e) => goTo(e, "projets")}
            className="about-magnet inline-flex items-center gap-3 font-mono text-sm text-white/50 transition-colors hover:text-red-500"
          >
            <span>&gt; suite : projets</span>
            <span aria-hidden className="inline-block animate-bounce">
              ↓
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}