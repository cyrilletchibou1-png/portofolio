"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useLenis } from "lenis/react";

gsap.registerPlugin(useGSAP);

const LINKS = [
  { id: "accueil", label: "Accueil" },
  { id: "a-propos", label: "À propos" },
  { id: "projets", label: "Projets" },
  { id: "contact", label: "Contact" },
];

// Nom affiché dans la ligne de commande du menu mobile.
const USER = "cyrille";

// Caractères utilisés pendant le décodage des titres du menu.
const GLYPHS = "!<>-_\\/[]{}=+*^?#01";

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

export default function Navbar() {
  const root = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);

  const [active, setActive] = useState("accueil");
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // fond flou, barre de progression et pourcentage de lecture
  const lenis = useLenis((l) => {
    setScrolled(l.scroll > 20);

    const p = Math.min(Math.max(l.progress || 0, 0), 1);
    if (bar.current) bar.current.style.transform = `scaleX(${p})`;
    if (pct.current) pct.current.textContent = `${Math.round(p * 100)}%`;
  });

  // animation d'entrée de la barre
  const { contextSafe } = useGSAP(
    () => {
      gsap.from(header.current, {
        y: -80,
        opacity: 0,
        duration: 0.8,
        ease: "power3.out",
      });
    },
    { scope: root }
  );

  /* ============================================================
     MENU MOBILE : timeline d'ouverture (rejouée à l'envers à la fermeture)
     ============================================================ */

  const buildTimeline = () => {
    const menu = menuRef.current;
    const btn = btnRef.current;
    const tl = gsap.timeline({
      paused: true,
      onReverseComplete: () => {
        if (menu) gsap.set(menu, { visibility: "hidden" });
      },
    });
    if (!menu || !btn) return tl;

    // mouvement réduit : simple fondu
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return tl
        .set(menu, { visibility: "visible" })
        .fromTo(menu, { opacity: 0 }, { opacity: 1, duration: 0.2 });
    }

    // le cercle part du centre du bouton et grandit jusqu'au coin le plus éloigné
    const r = btn.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const radius =
      Math.hypot(
        Math.max(cx, window.innerWidth - cx),
        Math.max(cy, window.innerHeight - cy)
      ) + 24;

    const q = gsap.utils.selector(menu);

    tl.set(menu, { visibility: "visible" })
      .fromTo(
        menu,
        { clipPath: `circle(0px at ${cx}px ${cy}px)` },
        {
          clipPath: `circle(${radius}px at ${cx}px ${cy}px)`,
          duration: 0.85,
          ease: "power3.inOut",
        },
        0
      )
      .fromTo(
        q(".menu-item"),
        { yPercent: 115 },
        { yPercent: 0, duration: 0.7, ease: "power3.out", stagger: 0.08 },
        0.3
      )
      .fromTo(
        q(".menu-line"),
        { scaleX: 0 },
        { scaleX: 1, duration: 0.7, ease: "power3.out", stagger: 0.08 },
        0.35
      )
      .fromTo(
        q(".menu-fade"),
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.5, ease: "power2.out", stagger: 0.04 },
        0.4
      );

    q<HTMLElement>(".menu-label").forEach((el, i) =>
      addScramble(tl, el, 0.4 + i * 0.09, 0.6)
    );

    return tl;
  };

  const openMenu = contextSafe(() => {
    tlRef.current?.kill();
    tlRef.current = buildTimeline();
    tlRef.current.play();
    setOpen(true);
  });

  const closeMenu = contextSafe(() => {
    tlRef.current?.timeScale(1.5).reverse();
    setOpen(false);
  });

  /* ============================================================
     EFFETS
     ============================================================ */

  // section active : celle qui traverse le milieu de l'écran
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id);
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    LINKS.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  // bloque le scroll de la page quand le menu mobile est ouvert
  useEffect(() => {
    if (open) lenis?.stop();
    else lenis?.start();
  }, [open, lenis]);

  // Échap ferme le menu, et on le ferme aussi si l'écran devient grand
  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    const onResize = () => {
      if (window.innerWidth >= 768) closeMenu();
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const goTo = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    if (open) closeMenu();
    // on relance Lenis tout de suite : le menu se referme pendant que la page défile
    lenis?.start();
    lenis?.scrollTo(`#${id}`, { offset: -70 });
  };

  /* ============================================================
     RENDU
     ============================================================ */

  return (
    <div ref={root}>
      <header
        ref={header}
        className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
          scrolled && !open
            ? "border-b border-red-500/20 bg-black/70 backdrop-blur-md"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6 font-mono">
          <a
            href="#accueil"
            onClick={(e) => goTo(e, "accueil")}
            className="text-lg font-bold text-red-500"
          >
            &lt;Dev<span className="text-white">cyrille</span> /&gt;
          </a>

          {/* Desktop */}
          <ul className="hidden items-center gap-8 md:flex">
            {LINKS.map(({ id, label }, i) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  onClick={(e) => goTo(e, id)}
                  className={`text-sm transition-colors hover:text-red-400 ${
                    active === id ? "text-red-500" : "text-white/70"
                  }`}
                >
                  <span className="text-red-500/60">0{i + 1}.</span> {label}
                </a>
              </li>
            ))}
          </ul>

          <a
            href="/CV_Cyrille_Tresor.pdf"
            download
            className="hidden rounded border border-red-500 px-4 py-1.5 text-sm text-red-500 transition hover:bg-red-500 hover:text-black md:block"
          >
            Mon CV
          </a>

          {/* Bouton du menu mobile */}
          <button
            ref={btnRef}
            onClick={() => (open ? closeMenu() : openMenu())}
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            className="min-w-[5.5rem] py-2 text-right text-sm text-white md:hidden"
          >
            <span className="text-red-500">[</span>{" "}
            {open ? "fermer" : "menu"}{" "}
            <span className="text-red-500">]</span>
          </button>
        </nav>

        {/* barre de progression de lecture */}
        <span
          ref={bar}
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-px origin-left bg-red-500"
          style={{ transform: "scaleX(0)" }}
        />
      </header>

      {/* ---------------- Menu mobile plein écran ---------------- */}
      <div
        id="mobile-menu"
        ref={menuRef}
        role="dialog"
        aria-label="Menu de navigation"
        className="invisible fixed inset-0 z-40 overflow-y-auto bg-black/95 md:hidden"
        style={{ overscrollBehavior: "contain" }}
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

        <div className="relative mx-auto flex min-h-full max-w-6xl flex-col px-6 pb-10 pt-24">
          <p className="menu-fade font-mono text-xs text-white/40">
            {USER}@portfolio:~${" "}
            <span className="text-red-500">ls ./sections</span>
          </p>

          <nav aria-label="Navigation mobile" className="mt-6">
            <ul>
              {LINKS.map(({ id, label }, i) => (
                <li key={id} className="relative">
                  <a
                    href={`#${id}`}
                    aria-label={label}
                    aria-current={active === id ? "true" : undefined}
                    onClick={(e) => goTo(e, id)}
                    className="group flex items-center gap-4 py-5"
                  >
                    <span
                      aria-hidden
                      className="menu-fade font-mono text-xs text-red-500/70"
                    >
                      0{i + 1}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block overflow-hidden py-1">
                        <span
                          aria-hidden
                          className={`menu-item block text-4xl font-bold leading-tight tracking-tight sm:text-5xl ${
                            active === id ? "text-red-500" : "text-white"
                          }`}
                        >
                          <span className="menu-label" data-value={label}>
                            {label}
                          </span>
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className="menu-fade mt-0.5 block font-mono text-[11px] text-white/30"
                      >
                        cd ./{id}
                      </span>
                    </span>

                    <span
                      aria-hidden
                      className="menu-fade font-mono text-sm text-white/30 transition-colors group-active:text-red-500"
                    >
                      {active === id ? "●" : "→"}
                    </span>
                  </a>

                  <span
                    aria-hidden
                    className="menu-line absolute bottom-0 left-0 h-px w-full origin-left bg-white/10"
                  />
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-auto pt-10">
            <a
              href="/CV_Cyrille_Tresor.pdf"
              download
              className="menu-fade block rounded border border-red-500 px-4 py-3 text-center font-mono text-sm text-red-500 transition-colors active:bg-red-500 active:text-black"
            >
              Télécharger mon CV
            </a>

            <p className="menu-fade mt-5 flex justify-between font-mono text-[11px] text-white/30">
              <span>
                status: <span className="text-green-500">online</span>
              </span>
              <span>
                scroll: <span ref={pct}>0%</span>
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}