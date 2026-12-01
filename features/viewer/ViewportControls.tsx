'use client';

import { useEffect } from "react";
import {
  HelpCircle,
  Maximize2,
  Minus,
  MousePointerClick,
  Plus,
  RotateCcw,
  Smartphone,
  X,
} from "lucide-react";
import { useAtlasLocale } from "@/lib/atlasI18n";
import { useSceneStore } from "@/stores/sceneStore";
import { useUIStore } from "@/stores/uiStore";
import { ATLAS_LAYOUT_CONFIG, ATLAS_Z, useAtlasLayout } from "@/stores/useAtlasLayout";
import { DOLLY_IN, DOLLY_OUT } from "./cameraViews";

/**
 * Floating on-screen camera controls (+ / − / Fit / Reset / ?),
 * keyboard & gesture help popover, and dismissible first-visit hint overlay.
 */
export function ViewportControls({
  hasActivePanelContent,
}: {
  hasActivePanelContent: boolean;
}) {
  const { isAr, at } = useAtlasLocale();
  const dollyView = useSceneStore((s) => s.dollyView);
  const fitView = useSceneStore((s) => s.fitView);
  const orientView = useSceneStore((s) => s.orientView);
  const clearSelection = useSceneStore((s) => s.clearSelection);
  const background = useSceneStore((s) => s.background);
  const siteTheme = useUIStore((s) => s.theme);
  const isLight = background === "light" || siteTheme === "light";

  const breakpoint = useAtlasLayout((s) => s.breakpoint);
  const isLandscapePhone = useAtlasLayout((s) => s.isLandscapePhone);
  const rightPanel = useAtlasLayout((s) => s.rightPanel);
  const mobileSheet = useAtlasLayout((s) => s.mobileSheet);
  const shortcutsOpen = useAtlasLayout((s) => s.shortcutsOpen);
  const setShortcutsOpen = useAtlasLayout((s) => s.setShortcutsOpen);
  const toggleShortcuts = useAtlasLayout((s) => s.toggleShortcuts);
  const hintDismissed = useAtlasLayout((s) => s.hintDismissed);
  const dismissHint = useAtlasLayout((s) => s.dismissHint);
  const setActivePreset = useAtlasLayout((s) => s.setActivePreset);

  // Close shortcuts popover on Escape
  useEffect(() => {
    if (!shortcutsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShortcutsOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcutsOpen, setShortcutsOpen]);

  // Compute safe right offset so floating controls NEVER collide with right panel or landscape sheet
  let rightOffsetPx = 12;
  if (hasActivePanelContent) {
    if (breakpoint === "desktop") {
      if (rightPanel === "open") rightOffsetPx = ATLAS_LAYOUT_CONFIG.panelWidth.desktopRight + 16;
      else if (rightPanel === "collapsed") rightOffsetPx = ATLAS_LAYOUT_CONFIG.panelWidth.collapsedRail + 14;
    } else if (breakpoint === "tablet") {
      if (rightPanel === "open") rightOffsetPx = ATLAS_LAYOUT_CONFIG.panelWidth.tablet + 14;
      else if (rightPanel === "collapsed") rightOffsetPx = ATLAS_LAYOUT_CONFIG.panelWidth.collapsedRail + 12;
    } else if (breakpoint === "mobile" && isLandscapePhone && mobileSheet !== "hidden") {
      rightOffsetPx = Math.round(
        (typeof window !== "undefined" ? window.innerWidth : 800) *
          ATLAS_LAYOUT_CONFIG.panelWidth.landscapeSheetFraction +
          10,
      );
    }
  }

  // Hide floating pill when mobile bottom sheet is expanded to full
  const hideFloating = breakpoint === "mobile" && !isLandscapePhone && mobileSheet === "full";

  const handleReset = () => {
    window.dispatchEvent(new CustomEvent("atlas-camera-action", { detail: { action: "reset" } }));
    setActivePreset("anterior");
  };

  const handleFit = () => {
    window.dispatchEvent(new CustomEvent("atlas-camera-action", { detail: { action: "fit" } }));
  };

  const surfaceCls = isLight
    ? "border-[#bae6fd] bg-white/90 text-[#0f172a] shadow-lg"
    : "border-[#26324d] bg-[#0f172a]/90 text-[#f1f5f9] shadow-[0_12px_32px_rgba(0,0,0,0.65)]";

  const btnCls = isLight
    ? "text-[#334155] hover:bg-sky-50 hover:text-[#0f172a] active:bg-sky-100"
    : "text-[#94a3b8] hover:bg-[#1e293b] hover:text-[#f1f5f9] active:bg-[#26324d]";

  return (
    <>
      {/* Floating camera controls (+ / − / Fit / Reset / ?) */}
      {!hideFloating && (
        <div
          dir="ltr"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            zIndex: ATLAS_Z.floating,
            right: rightOffsetPx,
            bottom:
              breakpoint === "mobile" && !isLandscapePhone && mobileSheet === "peek"
                ? 148
                : breakpoint === "mobile" && !isLandscapePhone && mobileSheet === "half"
                  ? "52%"
                  : 124,
          }}
          className={`pointer-events-auto absolute flex flex-col items-center gap-0.5 rounded-2xl border p-1 backdrop-blur-xl transition-[right,bottom] duration-250 ease-out ${surfaceCls}`}
          role="toolbar"
          aria-label={at("أدوات التحكم في الكاميرا", "Viewport camera controls")}
        >
          <button
            type="button"
            onClick={() => dollyView(DOLLY_IN)}
            title={at("تكبير (+)", "Zoom in (+)")}
            aria-label={at("تكبير", "Zoom in")}
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${btnCls}`}
          >
            <Plus size={15} />
          </button>

          <button
            type="button"
            onClick={() => dollyView(DOLLY_OUT)}
            title={at("تصغير (−)", "Zoom out (−)")}
            aria-label={at("تصغير", "Zoom out")}
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${btnCls}`}
          >
            <Minus size={15} />
          </button>

          <div
            className={`my-0.5 h-px w-5 ${isLight ? "bg-[#bae6fd]" : "bg-[#26324d]"}`}
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={handleFit}
            title={at("توسيط المجسم في المساحة الحرة (F)", "Fit to free area (F)")}
            aria-label={at("توسيط", "Fit view")}
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${btnCls}`}
          >
            <Maximize2 size={14} />
          </button>

          <button
            type="button"
            onClick={handleReset}
            title={at("إعادة ضبط زاوية الكاميرا (R)", "Reset camera view (R)")}
            aria-label={at("إعادة ضبط الزاوية", "Reset view")}
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${btnCls}`}
          >
            <RotateCcw size={14} />
          </button>

          <div
            className={`my-0.5 h-px w-5 ${isLight ? "bg-[#bae6fd]" : "bg-[#26324d]"}`}
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={toggleShortcuts}
            aria-expanded={shortcutsOpen}
            title={at("اختصارات لوحة المفاتيح والإيماءات (?)", "Keyboard & touch controls (?)")}
            aria-label={at("اختصارات التحكم", "Controls help")}
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
              shortcutsOpen
                ? "bg-[#d98a96]/25 text-[#d98a96]"
                : btnCls
            }`}
          >
            <HelpCircle size={15} />
          </button>
        </div>
      )}

      {/* Dismissible first-visit hint overlay */}
      {!hintDismissed && !hideFloating && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          style={{ zIndex: ATLAS_Z.floating }}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute left-1/2 top-12 -translate-x-1/2 max-w-[92vw] animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10.5px] font-bold shadow-xl backdrop-blur-xl ${surfaceCls}`}
          >
            {breakpoint === "mobile" ? (
              <Smartphone size={13} className="shrink-0 text-[#d98a96]" />
            ) : (
              <MousePointerClick size={13} className="shrink-0 text-[#d98a96]" />
            )}
            <span className="leading-snug" dir="auto">
              {breakpoint === "mobile"
                ? at(
                    "اضغط مطوّلاً على أي جزء لتحديده · إصبع واحد للدوران · إصبعان للتكبير",
                    "Long-press a part to select it · 1 finger orbit · 2 fingers pinch/pan",
                  )
                : at(
                    "اسحب للدوران · العجلة للتكبير نحو المؤشر · كليك يمين للتحريك · نقر مزدوج للتركيز",
                    "Drag to orbit · Scroll to zoom at cursor · Right-drag to pan · Double-click to focus",
                  )}
            </span>
            <button
              type="button"
              onClick={dismissHint}
              aria-label={at("إخفاء التلميح", "Dismiss hint")}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#26324d] bg-[#131c31] text-[#94a3b8] transition hover:border-[#d98a96] hover:text-white"
            >
              <X size={11} />
            </button>
          </div>
        </div>
      )}

      {/* Keyboard & Touch Shortcuts Help Popover */}
      {shortcutsOpen && (
        <div
          style={{ zIndex: ATLAS_Z.modals }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setShortcutsOpen(false)}
          className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={at("اختصارات التحكم في المجسم", "3D Viewport Controls & Shortcuts")}
            dir={isAr ? "rtl" : "ltr"}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl ${surfaceCls}`}
          >
            <div
              className={`flex items-center justify-between border-b px-4 py-3 ${
                isLight ? "border-[#bae6fd]" : "border-[#26324d]"
              }`}
            >
              <div className="flex items-center gap-2">
                <HelpCircle size={16} className="text-[#d98a96]" />
                <h3 className="text-xs font-black uppercase tracking-wider text-[#d98a96]">
                  {at("اختصارات التحكم والكاميرا", "Viewport Controls & Shortcuts")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label={at("إغلاق", "Close")}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#26324d] bg-[#131c31] text-[#94a3b8] hover:border-[#d98a96] hover:text-white"
              >
                <X size={14} />
              </button>
            </div>

            <div className="atlas-scrollbar max-h-[70dvh] space-y-3 overflow-y-auto p-4 text-[11px]">
              <ShortcutGroup
                title={at("الماوس والتراك باد (Desktop)", "Mouse & Trackpad")}
                isLight={isLight}
                rows={[
                  [at("سحب بالزر الأيسر", "Left-drag"), at("دوران حول المجسم", "Orbit")],
                  [
                    at("كليك يمين / Shift+سحب / الزر الأوسط", "Right / Shift+Left / Middle drag"),
                    at("تحريك (Pan)", "Pan"),
                  ],
                  [at("عجلة الماوس / Pinch", "Wheel / Trackpad pinch"), at("تكبير نحو المؤشر", "Zoom toward cursor")],
                  [at("نقر مزدوج على جزء", "Double-click part"), at("تحديد وتركيز سلس", "Select & focus")],
                  [at("نقر مزدوج على الفراغ", "Double-click empty"), at("إعادة ضبط العرض", "Reset framed view")],
                ]}
              />

              <ShortcutGroup
                title={at("لوحة المفاتيح (Keyboard)", "Keyboard")}
                isLight={isLight}
                rows={[
                  ["← ↑ ↓ →", at("تدوير الكاميرا", "Orbit camera")],
                  ["W A S D", at("تحريك الكاميرا (Pan)", "Pan camera")],
                  ["+ / −", at("تكبير وتصغير", "Zoom in / out")],
                  ["F", at("توسيط الجزء المحدد أو المجسم", "Frame selected / model")],
                  ["R", at("إعادة ضبط الزاوية الافتراضية", "Reset view")],
                  ["Esc", at("إلغاء التحديد", "Clear selection")],
                  ["?", at("فتح / إغلاق هذه القائمة", "Toggle this help")],
                ]}
              />

              <ShortcutGroup
                title={at("شاشات اللمس (Mobile / Tablet)", "Touch Gestures")}
                isLight={isLight}
                rows={[
                  [at("سحب بإصبع واحد", "1-finger drag"), at("دوران مع سلاسة القصور الذاتي", "Orbit with inertia")],
                  [at("قرص بإصبعين", "2-finger pinch"), at("تكبير حول منتصف الإصبعين", "Zoom around midpoint")],
                  [at("سحب بإصبعين معاً", "2-finger drag"), at("تحريك (Pan)", "Pan")],
                  [at("لمسة واحدة", "Single tap"), at("تحديد الجزء وعرض الشريط", "Select structure")],
                  [at("لمسة مزدوجة", "Double-tap"), at("تركيز أو إعادة ضبط", "Focus part / Reset")],
                  [at("ضغطة مطوّلة (500ms)", "Long-press"), at("قائمة عزل وإخفاء سريعة", "Isolate / Hide menu")],
                ]}
              />

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    clearSelection();
                    handleReset();
                    setShortcutsOpen(false);
                  }}
                  className="rounded-xl border border-[#3b4d71] bg-[#131c31] px-3 py-1.5 text-[10.5px] font-bold text-[#f1f5f9] transition hover:border-[#d98a96] hover:text-[#d98a96]"
                >
                  {at("إعادة ضبط العرض الآن", "Reset View Now")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ShortcutGroup({
  title,
  rows,
  isLight,
}: {
  title: string;
  rows: [string, string][];
  isLight: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-2.5 ${
        isLight ? "border-[#bae6fd] bg-sky-50/50" : "border-[#26324d] bg-[#0b1120]/70"
      }`}
    >
      <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-[#d98a96]">
        {title}
      </div>
      <div className="space-y-1">
        {rows.map(([keyLabel, action]) => (
          <div key={keyLabel} className="flex items-center justify-between gap-2">
            <kbd
              className={`rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                isLight
                  ? "border-[#bae6fd] bg-white text-[#0f172a]"
                  : "border-[#3b4d71] bg-[#131c31] text-[#f1f5f9]"
              }`}
            >
              {keyLabel}
            </kbd>
            <span className={isLight ? "text-[#334155]" : "text-[#94a3b8]"}>{action}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
