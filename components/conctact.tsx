"use client";

import { useRef, useState } from "react";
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

const EMAIL = "ton@email.com";

// Photo du conducteur : chemin dans public/ (ex : "/moi.jpg").
// Laisse "" pour afficher une silhouette à la place.
const PHOTO = "";

// Envoi du formulaire.
// - "" : le bouton ouvre l'application mail avec le message pré-rempli.
// - une URL (ex : "https://formspree.io/f/xxxx") : le message est envoyé par ce service.
const ENDPOINT = "";

/* ============================================================
   RÉGLAGES
   ============================================================ */

// Longueur du scroll pour jouer toute l'histoire (en hauteurs d'écran).
const PIN_SCREENS = 4;

// Hauteur du sol (part de la scène). L'horizon est au-dessus.
const FLOOR = 0.54;
const HORIZON = 1 - FLOOR;

// Géométrie de la voiture (dans son viewBox)
const VB_W = 640;
const VB_H = 260;
const WIN = { x: 306, y: 102 }; // centre de la tête du conducteur / de la fenêtre
const GLASS_DROP = 72; // distance dont la vitre descend
const WHEEL_F = { x: 150, y: 196 };
const WHEEL_R = { x: 492, y: 196 };

const D_BODY =
  "M 62 218 C 40 218 26 210 24 190 C 22 172 28 160 44 154 C 110 138 170 128 224 124 C 246 120 268 86 302 64 C 322 52 360 48 392 50 C 440 54 500 86 556 110 C 580 118 606 116 616 126 C 622 134 622 160 621 184 C 621 202 618 216 606 218 L 541 214 A 52 52 0 1 0 443 214 L 199 214 A 52 52 0 1 0 101 214 Z";

const D_WIN =
  "M 236 126 L 286 84 C 300 72 330 62 372 61 C 420 62 480 88 528 119 Z";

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

/* ============================================================
   ROUE
   ============================================================ */

const r2 = (n: number) => Number(n.toFixed(2));

/* Anneau en un seul tracé : cercle extérieur + cercle intérieur */
const ring = (cx: number, cy: number, r: number) =>
  `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`;

/* Puits de roue sombre (derrière la caisse, suit la carrosserie) */
function WheelWell({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g clipPath="url(#ct-wellclip)">
      <circle cx={cx} cy={cy} r={54} fill="#030001" />
    </g>
  );
}

/* Disque de frein et étrier rouge (fixes, ils ne tournent pas) */
function Brake({ cx, cy }: { cx: number; cy: number }) {
  const pt = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${r2(cx + r * Math.cos(a))} ${r2(cy + r * Math.sin(a))}`;
  };
  const caliper = `M ${pt(20, -80)} L ${pt(30, -80)} A 30 30 0 0 1 ${pt(
    30,
    -20
  )} L ${pt(20, -20)} A 20 20 0 0 0 ${pt(20, -80)} Z`;

  return (
    <g>
      <circle cx={cx} cy={cy} r={29} fill="url(#ct-disc)" />
      <circle
        cx={cx}
        cy={cy}
        r={22}
        fill="none"
        stroke="rgba(0,0,0,0.35)"
        strokeWidth={1.5}
      />
      <circle cx={cx} cy={cy} r={12} fill="#23252b" />
      <path d={caliper} fill="#d10f1c" stroke="#6b0810" strokeWidth={0.8} />
    </g>
  );
}

/* Partie qui tourne : pneu, jante, branches, moyeu */
function Wheel({
  cx,
  cy,
  className,
}: {
  cx: number;
  cy: number;
  className: string;
}) {
  const spokes = Array.from({ length: 10 }, (_, i) => {
    const a = (i * 36 * Math.PI) / 180;
    return {
      x1: r2(cx + Math.sin(a) * 9),
      y1: r2(cy - Math.cos(a) * 9),
      x2: r2(cx + Math.sin(a) * 28),
      y2: r2(cy - Math.cos(a) * 28),
      tone: i % 2 ? "#aeb3be" : "#dfe3ea",
    };
  });

  return (
    <g className={className}>
      {/* pneu (évidé au centre pour voir le disque) */}
      <path
        d={`${ring(cx, cy, 44)} ${ring(cx, cy, 31)}`}
        fill="url(#ct-tire)"
        fillRule="evenodd"
      />
      <circle
        cx={cx}
        cy={cy}
        r={39.5}
        fill="none"
        stroke="rgba(255,255,255,0.07)"
        strokeWidth={1}
      />

      {/* jante */}
      <circle
        cx={cx}
        cy={cy}
        r={31}
        fill="none"
        stroke="url(#ct-chrome)"
        strokeWidth={3.5}
      />
      {spokes.map((s, i) => (
        <line
          key={i}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          stroke={s.tone}
          strokeWidth={3.4}
          strokeLinecap="round"
        />
      ))}

      {/* moyeu */}
      <circle
        cx={cx}
        cy={cy}
        r={9}
        fill="url(#ct-chrome)"
        stroke="#4b4f5a"
        strokeWidth={1}
      />
      <circle cx={cx} cy={cy} r={3} fill="#d4121f" />
    </g>
  );
}

/* ============================================================
   VOITURE (vue de profil, face à gauche)
   ============================================================ */

function CarSvg() {
  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      aria-hidden
      className="block h-full w-full overflow-visible"
    >
      <defs>
        {/* peinture */}
        <linearGradient id="ct-paint" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff4147" />
          <stop offset="0.35" stopColor="#e0151f" />
          <stop offset="0.7" stopColor="#a50c15" />
          <stop offset="1" stopColor="#5b050b" />
        </linearGradient>
        <linearGradient id="ct-spec" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.3" stopColor="#ffffff" stopOpacity="0.38" />
          <stop offset="0.55" stopColor="#ffffff" stopOpacity="0.12" />
          <stop offset="0.8" stopColor="#ffffff" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ct-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.55" />
        </linearGradient>

        {/* verre, chrome, pneu, disque */}
        <linearGradient id="ct-glassgrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1220" stopOpacity="0.82" />
          <stop offset="0.6" stopColor="#2a0f18" stopOpacity="0.62" />
          <stop offset="1" stopColor="#7a1a26" stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id="ct-chrome" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3f5fa" />
          <stop offset="0.5" stopColor="#9aa0ad" />
          <stop offset="1" stopColor="#dfe3ea" />
        </linearGradient>
        <radialGradient id="ct-tire" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.68" stopColor="#2b2b31" />
          <stop offset="0.85" stopColor="#111114" />
          <stop offset="1" stopColor="#050506" />
        </radialGradient>
        <radialGradient id="ct-disc" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#4a4d55" />
          <stop offset="0.6" stopColor="#8c909b" />
          <stop offset="1" stopColor="#5b5e67" />
        </radialGradient>

        {/* lumières */}
        <linearGradient id="ct-beamgrad" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#fff1d6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff1d6" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="ct-brakegrad">
          <stop offset="0" stopColor="#ff2a3a" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ff2a3a" stopOpacity="0" />
        </radialGradient>

        <filter id="ct-blur" x="-20%" y="-300%" width="140%" height="700%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id="ct-soft" x="-20%" y="-300%" width="140%" height="700%">
          <feGaussianBlur stdDeviation="3" />
        </filter>

        <clipPath id="ct-bodyclip">
          <path d={D_BODY} />
        </clipPath>
        <clipPath id="ct-wellclip">
          <rect x="0" y="0" width={VB_W} height="214" />
        </clipPath>
        <clipPath id="ct-win">
          <path d={D_WIN} />
        </clipPath>
        <clipPath id="ct-head">
          <circle cx={WIN.x} cy={WIN.y} r={28} />
        </clipPath>
      </defs>

      {/* ombres et lueur sous la voiture */}
      <ellipse
        cx="322"
        cy="242"
        rx="312"
        ry="8"
        fill="rgba(0,0,0,0.7)"
        filter="url(#ct-soft)"
      />
      <ellipse
        cx="322"
        cy="246"
        rx="250"
        ry="8"
        fill="rgba(255,40,60,0.45)"
        filter="url(#ct-blur)"
      />
      <ellipse
        cx={WHEEL_F.x}
        cy={WHEEL_F.y + 44}
        rx="36"
        ry="4.5"
        fill="rgba(0,0,0,0.75)"
      />
      <ellipse
        cx={WHEEL_R.x}
        cy={WHEEL_R.y + 44}
        rx="36"
        ry="4.5"
        fill="rgba(0,0,0,0.75)"
      />

      {/* faisceau des phares */}
      <path
        className="ct-beam"
        d="M 32 172 L -280 114 L -280 236 Z"
        fill="url(#ct-beamgrad)"
        style={{ opacity: 0 }}
      />

      {/* ---------- carrosserie ---------- */}
      <g className="ct-body">
        {/* puits de roues sombres (derrière la caisse) */}
        <WheelWell cx={WHEEL_F.x} cy={WHEEL_F.y} />
        <WheelWell cx={WHEEL_R.x} cy={WHEEL_R.y} />

        {/* peinture */}
        <path d={D_BODY} fill="url(#ct-paint)" />

        {/* reflets et ombres, limités à la caisse */}
        <g clipPath="url(#ct-bodyclip)">
          {/* reflet de la ligne d'épaule */}
          <path
            d="M 40 152 C 120 136 230 130 330 134 C 430 138 520 134 618 140 L 618 150 C 520 146 430 150 330 150 C 230 148 120 152 44 168 Z"
            fill="url(#ct-spec)"
          />
          {/* reflet du capot */}
          <path
            d="M 48 156 C 110 142 170 134 222 130 L 222 134 C 170 140 112 148 50 162 Z"
            fill="rgba(255,255,255,0.28)"
          />
          {/* bas de caisse assombri */}
          <rect x="0" y="150" width={VB_W} height="80" fill="url(#ct-shade)" />
          {/* lumière de rive sur le toit et la lunette */}
          <path
            d="M 302 64 C 322 52 360 48 392 50 C 440 54 500 86 556 110"
            fill="none"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth={3}
          />
          {/* pli de caractère sur la portière */}
          <path
            d="M 60 170 C 150 152 230 148 310 150 L 440 148 C 500 148 560 142 612 138"
            fill="none"
            stroke="rgba(0,0,0,0.28)"
            strokeWidth={1.6}
            transform="translate(0 3)"
          />
          <path
            d="M 60 170 C 150 152 230 148 310 150 L 440 148 C 500 148 560 142 612 138"
            fill="none"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth={1.5}
          />
          {/* bord des passages de roues */}
          <circle
            cx={WHEEL_F.x}
            cy={WHEEL_F.y}
            r={52}
            fill="none"
            stroke="rgba(0,0,0,0.45)"
            strokeWidth={3}
          />
          <circle
            cx={WHEEL_R.x}
            cy={WHEEL_R.y}
            r={52}
            fill="none"
            stroke="rgba(0,0,0,0.45)"
            strokeWidth={3}
          />
          <circle
            cx={WHEEL_F.x}
            cy={WHEEL_F.y}
            r={54.5}
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth={1.5}
          />
          <circle
            cx={WHEEL_R.x}
            cy={WHEEL_R.y}
            r={54.5}
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth={1.5}
          />
          {/* bas de caisse */}
          <rect x="199" y="204" width="244" height="10" fill="rgba(0,0,0,0.5)" />
          <path
            d="M 199 204 L 443 204"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth={1.2}
          />
        </g>

        {/* prise d'air avant */}
        <path d="M 36 196 L 88 192 L 92 208 L 44 210 Z" fill="#0a0a0c" />
        <path
          d="M 40 200 L 90 196 M 42 204 L 91 201"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={1}
        />

        {/* phare avant (LED) */}
        <path
          d="M 34 170 C 38 162 52 158 70 156 L 104 150 L 100 160 C 80 164 56 172 38 182 Z"
          fill="#13131a"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth={1}
        />
        <path
          d="M 40 172 C 54 166 72 162 98 156"
          fill="none"
          stroke="#fff4dd"
          strokeWidth={3.5}
          strokeLinecap="round"
        />
        <circle cx="46" cy="170" r="3" fill="#ffffff" />

        {/* feu arrière (LED) + diffuseur + échappements */}
        <path
          d="M 600 126 L 619 132 L 620 150 L 603 146 Z"
          fill="#b80f1b"
          stroke="rgba(0,0,0,0.4)"
          strokeWidth={0.8}
        />
        <path
          d="M 604 133 L 618 137"
          stroke="#ff6670"
          strokeWidth={2}
          strokeLinecap="round"
        />
        <path d="M 556 208 L 606 206 L 604 218 L 566 216 Z" fill="#0b0b0d" />
        <ellipse cx="580" cy="212" rx="6" ry="3" fill="url(#ct-chrome)" />
        <ellipse cx="598" cy="212" rx="6" ry="3" fill="url(#ct-chrome)" />

        {/* habitacle */}
        <path d={D_WIN} fill="#12030a" />

        <g clipPath="url(#ct-win)">
          {/* appui-tête */}
          <rect x="334" y="86" width="18" height="42" rx="7" fill="#240a12" />

          {/* conducteur : photo ou silhouette */}
          <g className="ct-driver" style={{ opacity: 0 }}>
            <path
              d="M 258 132 Q 260 114 288 110 L 326 110 Q 352 114 356 132 Z"
              fill="#2a0c14"
            />
            {PHOTO ? (
              <>
                <circle cx={WIN.x} cy={WIN.y} r={28} fill="#3a0f18" />
                <image
                  href={PHOTO}
                  x={WIN.x - 28}
                  y={WIN.y - 28}
                  width={56}
                  height={56}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath="url(#ct-head)"
                />
                <circle
                  cx={WIN.x}
                  cy={WIN.y}
                  r={28}
                  fill="none"
                  stroke="#ff4a55"
                  strokeWidth={2}
                />
              </>
            ) : (
              <>
                <circle cx={WIN.x} cy={WIN.y} r={28} fill="#4a1520" />
                <circle cx={WIN.x} cy={WIN.y - 5} r={10} fill="#7a2a36" />
                <path
                  d={`M ${WIN.x - 22} ${WIN.y + 22} Q ${WIN.x - 20} ${
                    WIN.y + 8
                  } ${WIN.x} ${WIN.y + 6} Q ${WIN.x + 20} ${WIN.y + 8} ${
                    WIN.x + 22
                  } ${WIN.y + 22} Z`}
                  fill="#7a2a36"
                />
              </>
            )}
          </g>

          {/* volant */}
          <path
            d="M 262 98 L 273 124"
            stroke="#1c1c22"
            strokeWidth={5}
            strokeLinecap="round"
          />

          {/* vitre qui descend */}
          <g className="ct-glass-inner">
            <path d={D_WIN} fill="url(#ct-glassgrad)" />
            <path
              d="M 300 60 L 346 60 L 276 130 L 236 130 Z"
              fill="rgba(255,255,255,0.10)"
            />
            <path
              d="M 358 60 L 374 60 L 304 130 L 288 130 Z"
              fill="rgba(255,255,255,0.07)"
            />
            <rect x="220" y="118" width="320" height="10" fill="#0b0b0d" />
          </g>
        </g>

        {/* montant central */}
        <path d="M 364 62 L 382 62 L 389 126 L 371 126 Z" fill="#0b0b0d" />

        {/* joint noir et liseré chromé de la vitre */}
        <path
          d={D_WIN}
          fill="none"
          stroke="#0b0b0d"
          strokeWidth={5}
          strokeLinejoin="round"
        />
        <path
          d={D_WIN}
          fill="none"
          stroke="rgba(201,204,214,0.6)"
          strokeWidth={1.5}
          strokeLinejoin="round"
        />

        {/* portière : joints, poignée */}
        <path
          d="M 240 128 L 234 212"
          stroke="rgba(0,0,0,0.4)"
          strokeWidth={2}
        />
        <path
          d="M 392 126 L 396 212"
          stroke="rgba(0,0,0,0.4)"
          strokeWidth={2}
        />
        <rect x="346" y="136" width="24" height="6" rx="3" fill="#6b0810" />
        <rect
          x="346"
          y="136"
          width="24"
          height="2"
          rx="1"
          fill="rgba(255,255,255,0.35)"
        />

        {/* rétroviseur */}
        <path
          d="M 246 124 L 226 114 C 218 111 212 114 212 120 C 212 126 220 128 246 128 Z"
          fill="url(#ct-paint)"
          stroke="rgba(0,0,0,0.35)"
          strokeWidth={1}
        />
        <path
          d="M 216 118 L 214 122 L 222 125 Z"
          fill="rgba(10,10,14,0.85)"
        />

        {/* lueur du feu de frein */}
        <ellipse
          className="ct-brake"
          cx="618"
          cy="140"
          rx="40"
          ry="26"
          fill="url(#ct-brakegrad)"
          style={{ opacity: 0 }}
        />
      </g>

      {/* ---------- freins (fixes) puis roues (la partie qui tourne) ---------- */}
      <Brake cx={WHEEL_F.x} cy={WHEEL_F.y} />
      <Brake cx={WHEEL_R.x} cy={WHEEL_R.y} />
      <Wheel cx={WHEEL_F.x} cy={WHEEL_F.y} className="ct-wheel-f" />
      <Wheel cx={WHEEL_R.x} cy={WHEEL_R.y} className="ct-wheel-r" />
    </svg>
  );
}

/* ============================================================
   CONTACT
   ============================================================ */

export default function Contact() {
  const container = useRef<HTMLElement>(null);
  const [status, setStatus] = useState<Status>("idle");

  useGSAP(
    () => {
      const root = container.current;
      if (!root) return;

      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      /* ------------------------------------------------------
         Mouvement réduit : tout est affiché dans son état final
         ------------------------------------------------------ */
      mm.add("(prefers-reduced-motion: reduce)", () => {
        const prompt = q(".ct-prompt")[0] as HTMLElement | undefined;
        if (prompt) prompt.textContent = PROMPT;

        gsap.set(
          q(
            ".ct-hello, .ct-char, .ct-intro, .ct-floor, .ct-sun, .ct-car, .ct-field, .ct-driver"
          ),
          { opacity: 1 }
        );
        gsap.set(q(".ct-hint"), { opacity: 0 });
        gsap.set(q(".ct-glass-inner"), { y: GLASS_DROP });
        gsap.set(q(".ct-form"), { visibility: "visible", pointerEvents: "auto" });
      });

      /* ------------------------------------------------------
         Version animée : tout est lié au scroll
         ------------------------------------------------------ */
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const stage = q(".ct-stage")[0] as HTMLElement | undefined;
        const car = q(".ct-car")[0] as HTMLElement | undefined;
        const form = q(".ct-form")[0] as HTMLElement | undefined;
        const grid = q(".ct-grid")[0] as HTMLElement | undefined;
      const body = q(".ct-body")[0] as unknown as SVGGElement | undefined;
const wheelF = q(".ct-wheel-f")[0] as unknown as SVGGElement | undefined;
const wheelR = q(".ct-wheel-r")[0] as unknown as SVGGElement | undefined;
        const prompt = q(".ct-prompt")[0] as HTMLElement | undefined;

        if (!stage || !car || !form || !grid || !body || !wheelF || !wheelR) {
          return;
        }

        const cleanups: Array<() => void> = [];

        /* ---------- mesures (indépendantes des transformations) ---------- */

        const v = { carX: 0, carY: 0, throwX: 0, throwY: 0, arc: 0 };

        const measure = () => {
          const sW = stage.offsetWidth;
          const sH = stage.offsetHeight;

          // départ de la voiture : le point de fuite, au centre de l'horizon
          const cp = pos(car, stage);
          const restX = cp.x + car.offsetWidth / 2;
          const restY = cp.y + car.offsetHeight;
          v.carX = sW * 0.5 - restX;
          v.carY = sH * HORIZON - restY;

          // lancer : de la fenêtre de la voiture jusqu'à la place du formulaire
          const wx = cp.x + (WIN.x / VB_W) * car.offsetWidth;
          const wy = cp.y + (WIN.y / VB_H) * car.offsetHeight;
          const fp = pos(form, stage);
          const fx = fp.x + form.offsetWidth / 2;
          const fy = fp.y + form.offsetHeight / 2;
          v.throwX = wx - fx;
          v.throwY = wy - fy;
          v.arc = Math.min(sH * 0.3, 240);
        };

        measure();
        ScrollTrigger.addEventListener("refreshInit", measure);
        cleanups.push(() =>
          ScrollTrigger.removeEventListener("refreshInit", measure)
        );

        gsap.set(car, { transformOrigin: "50% 100%" });
        gsap.set(wheelF, { svgOrigin: `${WHEEL_F.x} ${WHEEL_F.y}` });
        gsap.set(wheelR, { svgOrigin: `${WHEEL_R.x} ${WHEEL_R.y}` });
        gsap.set(body, { svgOrigin: "320 240" });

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

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: stage,
            start: "top 64px", // juste sous la navbar
            end: () => `+=${window.innerHeight * PIN_SCREENS}`,
            pin: true,
            scrub: 0.6,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        // l'invite de scroll s'efface dès qu'on commence
        tl.to(q(".ct-hint"), { opacity: 0, duration: 0.6 }, 0.5);

        // le sol et l'horizon apparaissent
        tl.fromTo(q(".ct-floor"), { opacity: 0 }, { opacity: 1, duration: 1.2 }, 0.2)
          .fromTo(q(".ct-sun"), { opacity: 0 }, { opacity: 1, duration: 1.2 }, 0.2);

        // la voiture part du fond et roule jusqu'à sa place
        tl.fromTo(
          car,
          { x: () => v.carX, scale: 0.14 },
          { x: 0, scale: 1, duration: 4, ease: "power2.inOut" },
          1
        )
          .fromTo(
            car,
            { y: () => v.carY },
            { y: 0, duration: 4, ease: "power1.inOut" },
            1
          )
          .fromTo(car, { opacity: 0 }, { opacity: 1, duration: 0.8 }, 1);

        // les roues tournent, le sol défile à la même vitesse
        tl.fromTo(
          wheelF,
          { rotation: 0 },
          { rotation: -1440, duration: 4, ease: "power2.inOut" },
          1
        )
          .fromTo(
            wheelR,
            { rotation: 0 },
            { rotation: -1440, duration: 4, ease: "power2.inOut" },
            1
          )
          .fromTo(
            grid,
            { backgroundPositionY: "0px" },
            { backgroundPositionY: "900px", duration: 4, ease: "power2.inOut" },
            1
          );

        // la carrosserie vibre pendant la route
        tl.fromTo(
          body,
          { y: 0 },
          {
            y: -2.5,
            duration: 0.125,
            ease: "sine.inOut",
            repeat: 23,
            yoyo: true,
          },
          1.4
        );

        // phares : allumés pendant la route, atténués à l'arrêt
        tl.fromTo(q(".ct-beam"), { opacity: 0 }, { opacity: 1, duration: 0.6 }, 1).to(
          q(".ct-beam"),
          { opacity: 0.25, duration: 0.8 },
          4.6
        );

        // freinage : la face avant plonge, les feux arrière s'allument
        tl.to(body, { rotation: -1.6, duration: 0.4, ease: "power2.out" }, 4.4)
          .to(body, { rotation: 0, duration: 0.6, ease: "power2.inOut" }, 4.8)
          .fromTo(q(".ct-brake"), { opacity: 0 }, { opacity: 1, duration: 0.3 }, 4.4)
          .to(q(".ct-brake"), { opacity: 0.35, duration: 0.6 }, 8.6);

        // la vitre descend, le conducteur apparaît
        tl.fromTo(q(".ct-driver"), { opacity: 0 }, { opacity: 1, duration: 0.5 }, 5.4).fromTo(
          q(".ct-glass-inner"),
          { y: 0 },
          { y: GLASS_DROP, duration: 1, ease: "power2.inOut" },
          5.5
        );

        // le formulaire est jeté par la fenêtre : arc, rotation, grossissement
        const proxy = { p: 0 };

        const apply = () => {
          const p = proxy.p;
          gsap.set(form, {
            x: v.throwX * (1 - p),
            y: v.throwY * (1 - p) - Math.sin(Math.PI * p) * v.arc,
            scale: 0.1 + 0.9 * p,
            rotation: -420 * (1 - p),
          });
        };

        tl.set(form, { visibility: "visible" }, 6.6).to(
          proxy,
          { p: 1, duration: 1.8, ease: "power1.inOut", onUpdate: apply },
          6.6
        );

        // les champs se remplissent une fois le formulaire posé
        tl.fromTo(
          q(".ct-field"),
          { opacity: 0, y: 12 },
          { opacity: 1, y: 0, duration: 0.5, stagger: 0.12, ease: "power2.out" },
          7.7
        ).set(form, { pointerEvents: "auto" }, 8.8);

        // temps de pause à la fin
        tl.to({}, { duration: 0.01 }, 9.99);

        return () => cleanups.forEach((fn) => fn());
      });

      return () => mm.revert();
    },
    { scope: container }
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
        {/* ---------------- Décor : sol en perspective + horizon ---------------- */}
        <div
          aria-hidden
          className="ct-floor pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden opacity-0"
          style={{
            height: `${FLOOR * 100}%`,
            perspective: "700px",
            perspectiveOrigin: "50% 0%",
            WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 30%)",
            maskImage: "linear-gradient(to bottom, transparent, #000 30%)",
          }}
        >
          <div
            className="ct-grid absolute top-0"
            style={{
              left: "-100%",
              width: "300%",
              height: "170%",
              transformOrigin: "50% 0%",
              transform: "rotateX(68deg)",
              backgroundImage:
                "linear-gradient(rgba(255,40,60,0.6) 2px, transparent 2px), linear-gradient(90deg, rgba(255,40,60,0.4) 2px, transparent 2px)",
              backgroundSize: "100px 100px",
              backgroundPosition: "0px 0px",
            }}
          />
        </div>

        <div
          aria-hidden
          className="ct-sun pointer-events-none absolute left-1/2 h-44 w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600/30 opacity-0 blur-3xl"
          style={{ top: `${HORIZON * 100}%` }}
        />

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

          {/* emplacement du formulaire (il atterrit ici) */}
          <div className="flex items-center justify-center md:col-start-2 md:row-span-2 md:row-start-1 md:justify-end">
            <form
              onSubmit={onSubmit}
              className="ct-form pointer-events-none invisible w-full max-w-md rounded-2xl border border-red-500/30 bg-black/75 p-4 shadow-[0_0_60px_-20px_rgba(255,40,60,0.55)] backdrop-blur-md md:p-7"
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

          {/* emplacement de la voiture (elle s'arrête ici) */}
          <div className="flex items-end md:col-start-1 md:row-start-2">
            <div
              className="ct-car mx-auto w-[82%] max-w-[360px] opacity-0 md:mx-0 md:w-full md:max-w-[620px]"
              style={{ aspectRatio: `${VB_W} / ${VB_H}` }}
            >
              <CarSvg />
            </div>
          </div>
        </div>

        {/* invite de scroll */}
        <p
          aria-hidden
          className="ct-hint pointer-events-none absolute inset-x-0 bottom-3 z-20 text-center font-mono text-[10px] uppercase tracking-[0.3em] text-white/40"
        >
          scroll pour démarrer ↓
        </p>
      </div>
    </section>
  );
}