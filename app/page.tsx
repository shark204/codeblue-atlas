"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Box,
  Layers,
  Moon,
  Sun,
} from "lucide-react";
import { AtlasHoloCore } from "@/components/AtlasHoloCore";
import { useAtlasLocale } from "@/lib/atlasI18n";
import { useUIStore } from "@/stores/uiStore";
import { useOrganAtelierStore } from "@/features/study/StudyPanel";

import { AuthHeaderButton, useAppAuth } from "@/components/AuthGate";

const MAIN_URL = process.env.NEXT_PUBLIC_MAIN_URL || "https://codebluebank.com";

function AtlasBootLoader() {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "14px",
        background: "radial-gradient(circle at 50% 35%, #0f1b38 0%, #060913 75%)",
        color: "#e2e8f0",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <img
        src="/icon.png"
        alt="Code Blue Atlas"
        style={{ width: 68, height: 68, borderRadius: 16, boxShadow: "0 0 30px rgba(16,185,129,0.35)" }}
      />
      <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: "0.04em" }}>CODE BLUE ATLAS</div>
      <div style={{ fontSize: 12, color: "#94a3b8" }}>Loading 3D Anatomy Studio...</div>
    </div>
  );
}

const AtlasScreen = dynamic(() => import("@/components/screens/AtlasScreen"), {
  ssr: false,
  loading: () => <AtlasBootLoader />,
});

export default function StandaloneAtlasPage() {
  const { requireAuth } = useAppAuth();
  const [mounted, setMounted] = useState(false);
  const [enteredAtlas, setEnteredAtlas] = useState(false);
  const [initialTab, setInitialTab] = useState<"atlas" | "organs">("atlas");
  const { locale, setLocale } = useAtlasLocale();
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const isAr = locale === "ar";
  const isLight = theme === "light";

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("codeblue_theme", theme);
      localStorage.removeItem("sky:mode-override");
      localStorage.removeItem("sky:manual-mode");
      document.documentElement.dataset.theme = theme;
      document.documentElement.classList.toggle("dark", theme === "dark");
      document.documentElement.classList.toggle("light", theme === "light");
    } catch {}
  }, [theme]);

  const handleToggleTheme = () => {
    toggleTheme();
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("codeblue_theme", next);
      localStorage.removeItem("sky:manual-mode");
      document.documentElement.dataset.theme = next;
      document.documentElement.classList.toggle("dark", next === "dark");
    } catch {}
  };

  const openFullAtlas = () => {
    requireAuth(() => {
      setInitialTab("atlas");
      useOrganAtelierStore.getState().setActiveTab("atlas");
      setEnteredAtlas(true);
    });
  };

  const openSingleOrganAtelier = () => {
    requireAuth(() => {
      setInitialTab("organs");
      useOrganAtelierStore.getState().setActiveTab("organs");
      setEnteredAtlas(true);
    });
  };

  if (!mounted) return <AtlasBootLoader />;
  if (enteredAtlas) return <AtlasScreen initialTab={initialTab} onGoHome={() => setEnteredAtlas(false)} />;

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className={`h-[100dvh] w-full overflow-y-auto overflow-x-hidden bg-transparent flex flex-col ${
        isLight ? "text-slate-900" : "text-slate-100"
      }`}
    >
      {/* Floating Glass Pill Header — Exact Match to Code Blue ECG Mobile & Desktop Layout */}
      <header className="shrink-0 mx-3 sm:mx-6 mt-2.5 cb-glass-pill min-h-[54px] px-4 sm:px-6 py-1.5 flex items-center justify-between gap-4 z-40">
        <div className="flex items-center gap-2.5">
          <img
            src="/icon.png"
            alt="Code Blue 3D Atlas"
            className="w-7 h-7 rounded-xl border border-emerald-400/45 shadow-lg shadow-emerald-950/40"
          />
          <div className="leading-tight">
            <div className={`font-extrabold text-sm tracking-tight ${isLight ? "text-slate-900" : "text-white"}`}>
              Code Blue
            </div>
            <div className={`text-[10px] font-mono ${isLight ? "text-emerald-700" : "text-emerald-300"}`}>
              codeblue-atlas
            </div>
          </div>
        </div>

        <div
          aria-hidden="true"
          className={`hidden md:flex items-center gap-5 text-xs font-semibold select-none cursor-default ${
            isLight ? "text-slate-500" : "text-slate-300/80"
          }`}
        >
          <span>{isAr ? "الأطلس 3D" : "3D Atlas"}</span>
          <span className="opacity-40">•</span>
          <span>{isAr ? "تشريح الأعضاء" : "Organ Dissection"}</span>
          <span className="opacity-40">•</span>
          <span>{isAr ? "الأجهزة التشريحية" : "Body Systems"}</span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <AuthHeaderButton isAr={isAr} isLight={isLight} />
          <a
            href={MAIN_URL}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border transition ${
              isLight
                ? "bg-slate-100/80 hover:bg-slate-200/80 text-slate-800 border-slate-300/70"
                : "bg-white/5 hover:bg-white/10 text-slate-200 border-white/10"
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isAr ? "بنك الأسئلة" : "Main Bank"}</span>
          </a>
          <button
            type="button"
            onClick={() => setLocale(isAr ? "en" : "ar")}
            className={`px-2.5 py-1 rounded-xl border font-bold transition cursor-pointer ${
              isLight
                ? "bg-emerald-50/90 hover:bg-emerald-100 text-emerald-800 border-emerald-300/80"
                : "bg-emerald-950/45 hover:bg-emerald-900/55 text-emerald-100 border-emerald-400/35"
            }`}
          >
            {isAr ? "EN" : "AR"}
          </button>
          <button
            type="button"
            onClick={handleToggleTheme}
            className={`p-1.5 rounded-xl border transition cursor-pointer ${
              isLight
                ? "bg-slate-100/80 hover:bg-slate-200/80 text-slate-800 border-slate-300/70"
                : "bg-white/5 hover:bg-white/10 text-slate-200 border-white/10"
            }`}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Compact Mobile-First Single-Viewport Hero (Matches Code Blue ECG Mobile Layout) */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 md:px-8 lg:px-10 py-3 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-center gap-4 lg:gap-6 xl:gap-8">
          {/* Start Column: Compact Headline + Description + 2 Action Buttons */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="space-y-1.5">
              <h1 className={`text-xl sm:text-2xl xl:text-[28px] font-black leading-[1.18] ${isLight ? "text-slate-900" : "text-white"}`}>
                {isAr ? "الأطلس التشريحي التفاعلي ثلاثي الأبعاد" : "Interactive 3D Human Anatomy Atlas"}
              </h1>
              <p className={`text-xs sm:text-[13px] leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                {isAr ? (
                  <>
                    استكشف العظام والعضلات والأعصاب والأوعية والأحشاء بطبقات ثلاثية الأبعاد، مع{" "}
                    <span className={isLight ? "text-emerald-700 font-extrabold" : "text-emerald-300 font-extrabold"}>
                      عزل فوري للأعضاء وشرح سريري جراحي مدمج
                    </span>
                  </>
                ) : (
                  <>
                    Explore bones, muscles, nerves, vessels &amp; viscera in real-time 3D layers, paired with{" "}
                    <span className={isLight ? "text-emerald-700 font-extrabold" : "text-emerald-300 font-extrabold"}>
                      instant organ isolation &amp; high-yield surgical anatomy
                    </span>
                  </>
                )}
              </p>

              {/* Two Compact Buttons Matching ECG Mobile Proportion (Primary First) */}
              <div className="pt-1.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openFullAtlas}
                  className="min-h-[42px] px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center gap-2 shadow-[0_0_24px_rgba(16,185,129,0.4)] transition transform hover:scale-[1.02] cursor-pointer"
                >
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>{isAr ? "افتح الأطلس ثلاثي الأبعاد" : "Open 3D Anatomy Atlas"}</span>
                </button>

                <button
                  type="button"
                  onClick={openSingleOrganAtelier}
                  className={`min-h-[42px] px-4 py-2 rounded-2xl border font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 transition transform hover:scale-[1.02] cursor-pointer ${
                    isLight
                      ? "cb-glass-nested border-emerald-400/60 text-emerald-800 hover:bg-emerald-50/90"
                      : "cb-glass-nested border-emerald-400/45 text-emerald-100 hover:bg-emerald-950/45"
                  }`}
                >
                  <Box className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>{isAr ? "تشريح الأعضاء الفردية 3D" : "3D Organ Dissection"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Visual Column: 5-Step Ring-Free 3D Anatomy Hologram Core */}
          <div className="lg:col-span-7 flex items-center justify-center">
            <AtlasHoloCore isAr={isAr} isLight={isLight} />
          </div>
        </div>
      </main>
    </div>
  );
}
