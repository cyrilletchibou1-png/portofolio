"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

const SYMBOLS = [
  "</>", "{ }", "( )", "[ ]", "=>", "&&", "||", "!==", "//", "/* */",
  ";", "::", "#!", "0x1F", "0101", "<div>", "</div>", "<Hero />",
  "npm i", "git push", "const", "return", "async", "import", "sudo",
  "$_", "console.log()", "SELECT *", "def main():", "404", "<?>",
];

// Générateur pseudo-aléatoire à graine : mêmes valeurs côté serveur
// et navigateur, donc pas d'erreur d'hydratation.
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = seeded(7);

const ITEMS = Array.from({ length: 30 }, (_, id) => {
  const depth = rand(); // 0 = loin, 1 = proche
  return {
    id,
    text: SYMBOLS[Math.floor(rand() * SYMBOLS.length)],
    left: Math.round(rand() * 95),
    size: Math.round(14 + depth * 34),
    opacity: Number((0.1 + depth * 0.25).toFixed(2)),
    duration: Math.round(80 - depth * 45), // secondes pour traverser l'écran
  };
});

export default function CodeSymbols() {
  const container = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const els = gsap.utils.toArray<HTMLElement>(".symbol");

      els.forEach((el, i) => {
        if (reduce) {
          // pas d'animation : on les répartit simplement sur l'écran
          gsap.set(el, { y: `-${gsap.utils.random(10, 100)}vh` });
          return;
        }

        // montée lente, en boucle, à un point de départ aléatoire
        gsap
          .to(el, {
            y: "-115vh",
            duration: ITEMS[i].duration,
            ease: "none",
            repeat: -1,
          })
          .progress(Math.random());

        // léger balancement horizontal
        gsap.to(el, {
          x: gsap.utils.random(-30, 30),
          duration: gsap.utils.random(4, 8),
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        });
      });
    },
    { scope: container }
  );

  return (
    <div
      ref={container}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {ITEMS.map((it) => (
        <span
          key={it.id}
          className="symbol absolute select-none whitespace-nowrap font-mono text-red-500"
          style={{
            left: `${it.left}%`,
            top: "100%",
            fontSize: it.size,
            opacity: it.opacity,
          }}
        >
          {it.text}
        </span>
      ))}
    </div>
  );
}