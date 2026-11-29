'use client';

import { useEffect, useState } from "react";
import { Activity, Cpu, Download, Gauge, RefreshCw, Sparkles } from "lucide-react";
import { useAtlasLocale } from "@/lib/atlasI18n";
import { useQualityStore, type QualityPreference } from "@/lib/deviceTier";
import { formatBytes, useAtlasPerfStore } from "@/lib/atlasPerf";
import { ATLAS_Z } from "@/stores/useAtlasLayout";

/**
 * Thin non-blocking top progress bar with staged status text
 * ("Loading skeleton… → Refining detail…"), real bytes progress,
 * and a "Load HD" button when on saveData / 2G / 3G connections.
 */
export function AtlasLoadingBar() {
  const { at } = useAtlasLocale();
  const stage = useAtlasPerfStore((s) => s.stage);
  const progress = useAtlasPerfStore((s) => s.progress);
  const bytesLoaded = useAtlasPerfStore((s) => s.bytesLoaded);
  const bytesTotal = useAtlasPerfStore((s) => s.bytesTotal);
  const contextLost = useAtlasPerfStore((s) => s.contextLost);

  const budget = useQualityStore((s) => s.budget);
  const network = useQualityStore((s) => s.network);
  const enableHdOverride = useQualityStore((s) => s.enableHdOverride);

  if (contextLost) {
    return (
      <div
        style={{ zIndex: ATLAS_Z.modals }}
        className="pointer-events-auto absolute inset-x-0 top-12 flex justify-center px-3"
      >
        <div className="flex items-center gap-2 rounded-full border border-amber-400/70 bg-[#0b1120]/95 px-3.5 py-1.5 text-[11px] font-bold text-amber-200 shadow-xl">
          <RefreshCw size={13} className="animate-spin text-amber-400" />
          <span>{at("جارٍ استعادة سياق العرض ثلاثي الأبعاد…", "Restoring 3D graphics context…")}</span>
        </div>
      </div>
    );
  }

  const isLoading =
    stage === "loading-manifest" ||
    stage === "loading-skeleton" ||
    stage === "refining-detail";

  const statusText =
    stage === "loading-manifest"
      ? at("جارٍ تجهيز فهرس الأطلس…", "Preparing atlas manifest…")
      : stage === "loading-skeleton"
        ? at("جارٍ تحميل الهيكل العظمي…", "Loading skeleton…")
        : stage === "refining-detail"
          ? at("جارٍ تحسين التفاصيل عالية الدقة…", "Refining HD detail…")
          : "";

  return (
    <>
      {isLoading && (
        <div
          style={{ zIndex: ATLAS_Z.floating }}
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center"
        >
          <div className="h-[2.5px] w-full bg-[#1e293b]/70 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-[#d98a96] to-emerald-400 transition-[width] duration-150 ease-out"
              style={{ width: `${Math.max(12, Math.round(progress * 100))}%` }}
            />
          </div>
          <div className="mt-1.5 inline-flex items-center gap-2 rounded-full border border-[#26324d] bg-[#0b1120]/90 px-3 py-1 text-[10px] font-bold text-[#f1f5f9] shadow-lg backdrop-blur-md">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
            <span>{statusText}</span>
            {bytesTotal > 0 && (
              <span className="font-mono text-[9.5px] text-[#94a3b8]">
                {formatBytes(bytesLoaded)} / {formatBytes(bytesTotal)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Slow connection / Save-Data banner with one-tap "Load HD" */}
      {budget.preferLod0Only && network.isSlowConnection && !isLoading && (
        <div
          style={{ zIndex: ATLAS_Z.floating }}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute left-1/2 top-11 -translate-x-1/2"
        >
          <button
            type="button"
            onClick={enableHdOverride}
            className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/50 bg-[#0f172a]/92 px-3 py-1 text-[10px] font-black text-cyan-200 shadow-lg backdrop-blur-md transition hover:border-[#d98a96] hover:text-white"
          >
            <Download size={11} className="text-cyan-400" />
            <span>{at("وضع التوفير نشط · تحميل الدقة الكاملة HD", "Data-Saver Mode · Load HD")}</span>
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Hidden performance & renderer telemetry HUD.
 * Activate by adding `?debug=1` to the URL.
 */
export function PerfDebugOverlay() {
  const [enabled, setEnabled] = useState(false);
  const stats = useAtlasPerfStore((s) => s.stats);
  const marks = useAtlasPerfStore((s) => s.marks);
  const bytesLoaded = useAtlasPerfStore((s) => s.bytesLoaded);
  const preference = useQualityStore((s) => s.preference);
  const detectedTier = useQualityStore((s) => s.detectedTier);
  const budget = useQualityStore((s) => s.budget);
  const network = useQualityStore((s) => s.network);
  const setPreference = useQualityStore((s) => s.setPreference);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setEnabled(params.get("debug") === "1");
  }, []);

  if (!enabled) return null;

  return (
    <aside
      dir="ltr"
      onPointerDown={(e) => e.stopPropagation()}
      style={{ zIndex: ATLAS_Z.modals }}
      className="pointer-events-auto fixed left-2 bottom-20 w-64 rounded-2xl border border-cyan-400/45 bg-[#0b1120]/94 p-3 font-mono text-[10px] text-[#f1f5f9] shadow-2xl backdrop-blur-xl"
    >
      <div className="mb-2 flex items-center justify-between border-b border-[#26324d] pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-bold text-cyan-300">
          <Gauge size={12} /> ATLAS PERF HUD
        </span>
        <span className="rounded bg-[#1e293b] px-1.5 py-0.5 text-[9px] uppercase text-[#d98a96]">
          {budget.tier} ({network.effectiveType})
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[9.5px]">
        <div className="text-[#94a3b8]">FPS / DPR</div>
        <div className={stats.fps < 30 ? "text-rose-400 font-bold" : "text-emerald-400 font-bold"}>
          {stats.fps} fps · {stats.dpr}x
        </div>

        <div className="text-[#94a3b8]">Draw Calls</div>
        <div className={stats.drawCalls > 150 ? "text-amber-300" : "text-white"}>
          {stats.drawCalls}
        </div>

        <div className="text-[#94a3b8]">Triangles</div>
        <div>{stats.triangles.toLocaleString()}</div>

        <div className="text-[#94a3b8]">GPU Geom / Tex</div>
        <div>
          {stats.geometries} / {stats.textures}
        </div>

        <div className="text-[#94a3b8]">Resident Sys</div>
        <div>
          {stats.residentSystems} / max {budget.maxResidentSystems}
        </div>

        <div className="text-[#94a3b8]">Streamed</div>
        <div>{formatBytes(bytesLoaded)}</div>
      </div>

      <div className="mt-2 border-t border-[#26324d] pt-1.5 space-y-0.5 text-[9px]">
        <div className="flex justify-between">
          <span className="text-[#94a3b8]">lod0-visible:</span>
          <span className="text-cyan-300">{marks["atlas:lod0-visible"] ?? "—"} ms</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#94a3b8]">interactive:</span>
          <span className="text-emerald-300">{marks["atlas:interactive"] ?? "—"} ms</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#94a3b8]">hd-complete:</span>
          <span className="text-[#d98a96]">{marks["atlas:hd-complete"] ?? "—"} ms</span>
        </div>
      </div>

      {/* Manual Quality Switcher (Auto / Low / High) */}
      <div className="mt-2.5 flex items-center gap-1 border-t border-[#26324d] pt-2">
        <Cpu size={11} className="shrink-0 text-[#94a3b8]" />
        {(["auto", "low", "high"] as QualityPreference[]).map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => setPreference(opt)}
            className={`flex-1 rounded-lg border px-1.5 py-0.5 text-[9px] font-bold uppercase transition ${
              preference === opt
                ? "border-[#d98a96] bg-[#d98a96] text-[#0b1120]"
                : "border-[#26324d] bg-[#131c31] text-[#94a3b8] hover:text-white"
            }`}
          >
            {opt === "auto" ? `Auto(${detectedTier[0]})` : opt}
          </button>
        ))}
      </div>
    </aside>
  );
}

/**
 * Compact quality selector pill (Auto / Low / High) suitable for TopBar or Settings.
 */
export function QualitySwitcherPill() {
  const { at } = useAtlasLocale();
  const preference = useQualityStore((s) => s.preference);
  const budget = useQualityStore((s) => s.budget);
  const setPreference = useQualityStore((s) => s.setPreference);

  const cycle = () => {
    const order: QualityPreference[] = ["auto", "low", "high"];
    const next = order[(order.indexOf(preference) + 1) % order.length]!;
    setPreference(next);
  };

  return (
    <button
      type="button"
      onClick={cycle}
      title={at("جودة العرض 3D (Auto / Low / High)", "3D Graphics Quality (Auto / Low / High)")}
      className="touch-manipulation inline-flex items-center gap-1 rounded-xl border border-[#26324d] bg-[#131c31] px-2 py-1 font-mono text-[10px] font-bold text-[#f1f5f9] transition hover:border-[#d98a96]"
    >
      {budget.tier === "high" ? (
        <Sparkles size={11} className="text-cyan-400" />
      ) : (
        <Activity size={11} className="text-[#d98a96]" />
      )}
      <span className="uppercase">
        {preference === "auto" ? `3D:${budget.tier}` : `3D:${preference}`}
      </span>
    </button>
  );
}
