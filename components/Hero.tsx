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

const STACK = ["Next.js", "Django", "React Native", "PostgreSQL",'github','Docker','SonarQube','Sonarscanner'];

const SOCIALS = [
  { label: "github", href: "https://github.com/cyrilletchibou1-png" },
  { label: "linkedin", href: "https://www.linkedin.com/in/cyrille-tchibou-816a693b5/" },
  { label: "email", href: "mailto:cyrilletchibou1@gmail.com" },
];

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
   CADRE PHOTO
   ============================================================ */

function PhotoFrame() {
  return (
    <div className="hero-photo relative mx-auto w-full max-w-[230px] opacity-0 sm:max-w-xs lg:max-w-md">
      <div className="photo-float relative">
        {/* lueur derrière le cadre */}
        <div
          aria-hidden
          className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-red-500/30 via-fuchsia-700/10 to-transparent blur-3xl"
        />

        {/* cadre */}
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-red-500/30 bg-black/40 shadow-[0_0_60px_-15px_rgba(255,40,60,0.5)]">
          {PHOTO ? (
            <Image
              src={PHOTO}
              alt={`Portrait de ${NAME}`}
              fill
              priority
              sizes="(min-width: 1024px) 28rem, 70vw"
              className="object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-red-950/60 to-black text-white/40">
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

          {/* léger dégradé en bas pour fondre l'image dans le fond */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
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