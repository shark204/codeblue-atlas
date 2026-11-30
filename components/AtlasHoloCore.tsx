"use client";

import React, { useState } from "react";

interface HoloStep {
  num: string;
  titleAr: string;
  bodyAr: string;
  titleEn: string;
  bodyEn: string;
}

const LEFT_STEPS: HoloStep[] = [
  {
    num: "01",
    titleAr: "12 جهازاً تشريحياً 3D",
    bodyAr: "العظام والعضلات والأعصاب والأوعية والأحشاء بطبقات دقيقة وتفكيك تفاعلي.",
    titleEn: "12 Interactive 3D Systems",
    bodyEn: "Skeletal, muscular, nervous, vascular & visceral layers with live explode.",
  },
  {
    num: "03",
    titleAr: "خريطة العظام والمعالم",
    bodyAr: "تحديد فوري للمعالم التشريحية، المنشأ والمرتكز، والعلاقات الوعائية والعصبية.",
    titleEn: "Bone Map & Landmarks",
    bodyEn: "Instant landmarks, origins/insertions, and neurovascular anatomical relations.",
  },
];

const RIGHT_STEPS: HoloStep[] = [
  {
    num: "02",
    titleAr: "عزل وتشريح الأعضاء",
    bodyAr: "اعزل أي عضو أو أخفِ الطبقات المحيطة بضغطة واحدة مع التراجع الفوري.",
    titleEn: "Organ Isolation & Dissection",
    bodyEn: "Isolate any structure or peel surrounding layers with instant undo.",
  },
  {
    num: "04",
    titleAr: "تحكم كاميرا احترافي 360°",
    bodyAr: "دوران وتكبير نحو المؤشر وزوايا قياسية وتوسيط ذكي على الموبايل والديسكتوب.",
    titleEn: "Pro 360° Viewport Controls",
    bodyEn: "Cursor zoom, preset views, smooth focus & free-area centering on any device.",
  },
];

const STEP_5: HoloStep = {
  num: "05",
  titleAr: "الملاحظات السريرية وMRCS",
  bodyAr: "كسور وإصابات الأعصاب والتشريح الجراحي ثنائي اللغة (عربي / إنجليزي) لكل جزء.",
  titleEn: "Clinical & Surgical Pearls",
  bodyEn: "Bilingual fractures, nerve palsies & high-yield MRCS/USMLE surgical anatomy.",
};

export function AtlasHoloCore({
  isAr,
  isLight,
}: {
  isAr: boolean;
  isLight: boolean;
}) {
  const [activeNum, setActiveNum] = useState<string | null>(null);

  const renderBox = (st: HoloStep, dotPos: "right" | "left" | "top") => {
    const isActive = activeNum === st.num;
    return (
      <div
        key={st.num}
        dir={isAr ? "rtl" : "ltr"}
        onMouseEnter={() => setActiveNum(st.num)}
        onMouseLeave={() => setActiveNum(null)}
        className={`relative rounded-xl border p-2 md:p-2.5 backdrop-blur-xl transition-all duration-300 select-none cursor-default ${
          isLight
            ? isActive
              ? "bg-white/95 border-emerald-500/75 shadow-[0_8px_20px_rgba(16,185,129,0.22)] -translate-y-0.5 scale-[1.02]"
              : "bg-white/88 border-emerald-200/90 shadow-sm hover:border-emerald-400/60"
            : isActive
              ? "bg-[#071f24]/92 border-emerald-400/75 shadow-[0_0_20px_rgba(16,185,129,0.36)] -translate-y-0.5 scale-[1.02]"
              : "bg-[#061321]/80 border-emerald-400/24 hover:border-emerald-400/50"
        }`}
      >
        <span
          aria-hidden="true"
          className={`block absolute w-1.5 h-1.5 md:w-2 md:h-2 rounded-full transition-all duration-300 ${
            dotPos === "right"
              ? "top-1/2 -translate-y-1/2 -right-[4px] md:-right-[5px]"
              : dotPos === "left"
                ? "top-1/2 -translate-y-1/2 -left-[4px] md:-left-[5px]"
                : "left-1/2 -translate-x-1/2 -top-[4px] md:-top-[5px]"
          } ${
            isActive
              ? "bg-emerald-100 scale-125 shadow-[0_0_10px_rgba(52,211,153,1)] ring-2 ring-emerald-500/70"
              : isLight
                ? "bg-emerald-600 shadow-[0_0_6px_rgba(16,185,129,0.55)]"
                : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
          }`}
        />

        <div className="flex items-center gap-1.5 mb-0.5">
          <span
            className={`inline-flex items-center justify-center w-4 h-4 md:w-4.5 md:h-4.5 rounded-full text-[7.5px] md:text-[9px] font-black font-mono shrink-0 border ${
              isLight
                ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                : "bg-emerald-950/75 text-emerald-300 border-emerald-400/45"
            }`}
          >
            {st.num}
          </span>
          <h3 className={`text-[8.5px] sm:text-[10px] md:text-[11px] font-black leading-tight ${isLight ? "text-slate-900" : "text-white"}`}>
            {isAr ? st.titleAr : st.titleEn}
          </h3>
        </div>
        <p className={`text-[7.5px] sm:text-[8.5px] md:text-[9.5px] leading-[1.28] md:leading-[1.35] ${isLight ? "text-slate-600" : "text-slate-300/90"}`}>
          {isAr ? st.bodyAr : st.bodyEn}
        </p>
      </div>
    );
  };

  const maskStyle: React.CSSProperties = {
    WebkitMaskImage: "url('/atlas-holo-core.png?v=2')",
    maskImage: "url('/atlas-holo-core.png?v=2')",
    WebkitMaskSize: "contain",
    maskSize: "contain",
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
  };

  return (
    <div className="w-full space-y-2.5 select-none">
      <style>{`
        @keyframes cbAtlasScanBeam {
          0%   { background-position: 50% 135%; opacity: 0; }
          8%   { opacity: 0.95; }
          55%  { background-position: 50% -25%; opacity: 0.92; }
          64%  { background-position: 50% -45%; opacity: 0; }
          100% { background-position: 50% -45%; opacity: 0; }
        }
        .cb-atlas-beam {
          background-image: linear-gradient(
            to top,
            transparent 0%,
            rgba(16, 185, 129, 0.35) 36%,
            rgba(52, 211, 153, 0.92) 48%,
            rgba(209, 250, 229, 1) 51%,
            rgba(34, 211, 238, 0.85) 55%,
            transparent 70%
          );
          background-size: 100% 340%;
          background-repeat: no-repeat;
          animation: cbAtlasScanBeam 9s cubic-bezier(0.32, 0.04, 0.25, 1) infinite;
        }
      `}</style>

      {/* Eyebrow Headline */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        className={`text-center text-[11px] sm:text-xs font-extrabold leading-snug ${
          isLight ? "text-emerald-800" : "text-emerald-300/95"
        }`}
      >
        {isAr
          ? "من النظرة التشريحية الكاملة للتشريح الجراحي السريري في 5 طبقات تفاعلية."
          : "From full-body 3D anatomy to surgical clinical mastery in 5 interactive layers."}
      </div>

      {/* Tight 5-Step Orbiting Hologram Layout */}
      <div dir="ltr" className="relative w-full max-w-[680px] mx-auto h-[330px] sm:h-[365px] lg:h-[400px]">
        {/* Central Glowing Emerald-Cyan 3D Anatomical Skeleton Hologram Core */}
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-[74px] md:bottom-[82px] flex items-center justify-center">
          
          <div className="relative h-[200px] w-[200px] sm:h-[235px] sm:w-[235px] md:h-[272px] md:w-[272px] flex items-center justify-center">
            <img
              src="/atlas-holo-core.png?v=2"
              alt="Code Blue 3D Holographic Anatomical Skeleton"
              draggable={false}
              className={`relative h-full w-full object-contain select-none ${
                isLight
                  ? "brightness-90 contrast-115 drop-shadow-[0_10px_22px_rgba(16,185,129,0.28)]"
                  : "opacity-95 drop-shadow-[0_0_26px_rgba(52,211,153,0.45)]"
              }`}
            />
            <div
              aria-hidden="true"
              style={maskStyle}
              className="cb-atlas-beam pointer-events-none absolute inset-0 mix-blend-screen drop-shadow-[0_0_12px_rgba(52,211,153,0.9)]"
            />
          </div>
        </div>

        {/* Left 2 Panels (01, 03) */}
        <div className="absolute left-[1%] sm:left-[3%] md:left-[4%] top-[14px] md:top-[22px] bottom-[96px] md:bottom-[108px] w-[33%] sm:w-[31%] md:w-[30%] flex flex-col justify-between z-10">
          {LEFT_STEPS.map((st) => renderBox(st, "right"))}
        </div>

        {/* Right 2 Panels (02, 04) */}
        <div className="absolute right-[1%] sm:right-[3%] md:right-[4%] top-[42px] md:top-[56px] bottom-[68px] md:bottom-[76px] w-[33%] sm:w-[31%] md:w-[30%] flex flex-col justify-between z-10">
          {RIGHT_STEPS.map((st) => renderBox(st, "left"))}
        </div>

        {/* Bottom Center Finale Box (05) */}
        <div className="absolute left-1/2 -translate-x-1/2 bottom-0 w-[56%] sm:w-[46%] md:w-[42%] z-10">
          {renderBox(STEP_5, "top")}
        </div>
      </div>
    </div>
  );
}
