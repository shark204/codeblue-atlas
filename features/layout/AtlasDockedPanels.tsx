'use client';

import React from "react";
import {
  Activity,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  Users,
  X,
} from "lucide-react";
import { useAtlasLocale } from "@/lib/atlasI18n";
import {
  ATLAS_LAYOUT_CONFIG,
  ATLAS_Z,
  useAtlasLayout,
} from "@/stores/useAtlasLayout";

export interface AtlasDockedPanelsProps {
  isOpen: boolean;
  isInfoPanelOpen: boolean;
  headerTitle: string;
  isReproductiveSystemOpen: boolean;
  genderModel: "male" | "female";
  onSwitchReproductiveGender: () => void;
  isNervousSystemOpen: boolean;
  hasNervousBodyModel: boolean;
  onToggleNervousBodyContext: () => void;
  onBackToModel: () => void;
  boneMapContent: React.ReactNode;
  isolateHideRail: React.ReactNode;
  clinicalInfoContent: React.ReactNode;
}

/**
 * Desktop (>= 1200px) & Tablet (768-1199px) non-overlapping docked side panels.
 * - Left: Bone Map / Anatomy Map (340px desktop / 320px tablet, collapses to 40px icon rail)
 * - Right: Anatomical & Clinical Info (332px desktop / 320px tablet, collapses to 40px icon rail)
 * - Tablet auto-closes the opposite panel via useAtlasLayout.
 * - Internal scroll only; dir="auto" for Arabic/mixed blocks while preserving LTR panel positions.
 */
export function AtlasDockedPanels({
  isOpen,
  isInfoPanelOpen,
  headerTitle,
  isReproductiveSystemOpen,
  genderModel,
  onSwitchReproductiveGender,
  isNervousSystemOpen,
  hasNervousBodyModel,
  onToggleNervousBodyContext,
  onBackToModel,
  boneMapContent,
  isolateHideRail,
  clinicalInfoContent,
}: AtlasDockedPanelsProps) {
  const { at } = useAtlasLocale();
  const layoutBreakpoint = useAtlasLayout((s) => s.breakpoint);
  const layoutLeftPanel = useAtlasLayout((s) => s.leftPanel);
  const layoutRightPanel = useAtlasLayout((s) => s.rightPanel);
  const setLayoutLeftPanel = useAtlasLayout((s) => s.setLeftPanel);
  const setLayoutRightPanel = useAtlasLayout((s) => s.setRightPanel);
  const toggleLeftCollapse = useAtlasLayout((s) => s.toggleLeftCollapse);
  const toggleRightCollapse = useAtlasLayout((s) => s.toggleRightCollapse);

  const leftWidth =
    layoutBreakpoint === "tablet"
      ? ATLAS_LAYOUT_CONFIG.panelWidth.tablet
      : ATLAS_LAYOUT_CONFIG.panelWidth.desktopLeft;

  const rightWidth =
    layoutBreakpoint === "tablet"
      ? ATLAS_LAYOUT_CONFIG.panelWidth.tablet
      : ATLAS_LAYOUT_CONFIG.panelWidth.desktopRight;

  return (
    <>
      {/* LEFT COLLAPSED 40px ICON RAIL */}
      {isOpen && layoutLeftPanel === "collapsed" && (
        <aside
          role="complementary"
          aria-label={headerTitle}
          dir="ltr"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            zIndex: ATLAS_Z.panels,
            width: ATLAS_LAYOUT_CONFIG.panelWidth.collapsedRail,
          }}
          className="pointer-events-auto absolute left-2 top-11 flex flex-col items-center gap-2 rounded-2xl border border-[#26324d] bg-[#0f172a]/92 py-2.5 shadow-xl backdrop-blur-xl transition-transform duration-200"
        >
          <button
            type="button"
            onClick={() => setLayoutLeftPanel("open")}
            title={`${at("توسيع", "Expand")} ${headerTitle}`}
            aria-label={`Expand ${headerTitle}`}
            className="flex h-7 w-7 items-center justify-center rounded-xl border border-[#3b4d71] bg-[#131c31] text-[#d98a96] transition hover:border-[#d98a96] hover:bg-[#1e293b]"
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            onClick={() => setLayoutLeftPanel("open")}
            title={headerTitle}
            aria-label={headerTitle}
            className="flex h-7 w-7 items-center justify-center rounded-xl text-[#94a3b8] transition hover:text-[#f1f5f9]"
          >
            <Layers size={15} />
          </button>
          <span className="[writing-mode:vertical-rl] rotate-180 select-none text-[9px] font-black uppercase tracking-widest text-[#94a3b8]">
            {headerTitle}
          </span>
        </aside>
      )}

      {/* LEFT OPEN DOCKED PANEL */}
      {isOpen && layoutLeftPanel === "open" && (
        <aside
          role="complementary"
          aria-label={headerTitle}
          dir="ltr"
          onPointerDown={(e) => e.stopPropagation()}
          style={{ zIndex: ATLAS_Z.panels }}
          className="pointer-events-none touch-manipulation absolute left-2.5 top-11 flex items-start gap-0 transition-transform duration-200"
        >
          <div
            onWheel={(e) => e.stopPropagation()}
            style={{ width: leftWidth }}
            className="pointer-events-auto flex max-h-[calc(100dvh-132px)] flex-col overflow-hidden rounded-2xl sm:rounded-l-2xl sm:rounded-r-none sm:rounded-br-2xl border border-[#26324d] bg-[#0b1120]/96 text-left shadow-2xl backdrop-blur-xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-1 border-b border-[#26324d] bg-[#0f172a] px-2.5 py-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <button
                  type="button"
                  onClick={onBackToModel}
                  title={at("رجوع للمجسم (Back)", "Back to 3D Model")}
                  aria-label={at("رجوع للمجسم", "Back to 3D Model")}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#26324d] bg-cyan-500/20 text-[#f1f5f9] transition hover:bg-cyan-500/40"
                >
                  <ArrowLeft size={11} />
                </button>
                <span className="truncate text-[10px] font-black uppercase tracking-wide text-[#d98a96]">
                  {headerTitle}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {isReproductiveSystemOpen && (
                  <button
                    type="button"
                    onClick={onSwitchReproductiveGender}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[8.5px] font-black transition ${
                      genderModel === "female"
                        ? "border-pink-400/80 bg-pink-500/30 text-white"
                        : "border-sky-400/80 bg-sky-500/30 text-white"
                    }`}
                  >
                    <Users size={10} className="shrink-0" />
                    <span>
                      {genderModel === "male"
                        ? at("ذكري / أنثوي", "Male / Female")
                        : at("أنثوي / ذكري", "Female / Male")}
                    </span>
                  </button>
                )}
                {isNervousSystemOpen && (
                  <button
                    type="button"
                    onClick={onToggleNervousBodyContext}
                    className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[8.5px] font-black transition ${
                      hasNervousBodyModel
                        ? "border-[#26324d] bg-amber-500/25 text-[#f1f5f9]"
                        : "border-[#26324d] bg-[#1e293b] text-white"
                    }`}
                  >
                    {hasNervousBodyModel ? <Eye size={10} /> : <EyeOff size={10} />}
                    <span>{hasNervousBodyModel ? at("بمجسم", "Body") : at("لوحدها", "Alone")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleLeftCollapse}
                  title={at("طي لشريط أيقونات (40px)", "Collapse to icon rail")}
                  aria-label={at("طي اللوحة اليسرى", "Collapse left panel")}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#26324d] bg-[#1e293b] text-[#f1f5f9] transition hover:border-[#d98a96]"
                >
                  <ChevronLeft size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutLeftPanel("closed")}
                  title={at("إغلاق اللوحة", "Close panel")}
                  aria-label={at("إغلاق اللوحة اليسرى", "Close left panel")}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-rose-400/55 bg-rose-500/30 text-white transition hover:bg-rose-500/55"
                >
                  <X size={11} />
                </button>
              </div>
            </div>
            <div dir="auto" className="min-h-0 flex-1 flex flex-col overflow-hidden">
              {boneMapContent}
            </div>
          </div>
          {isolateHideRail}
        </aside>
      )}

      {/* RIGHT COLLAPSED 40px ICON RAIL */}
      {isInfoPanelOpen && layoutRightPanel === "collapsed" && (
        <aside
          role="complementary"
          aria-label="Anatomical & Clinical Info"
          dir="ltr"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            zIndex: ATLAS_Z.panels,
            width: ATLAS_LAYOUT_CONFIG.panelWidth.collapsedRail,
          }}
          className="pointer-events-auto absolute right-2 top-11 flex flex-col items-center gap-2 rounded-2xl border border-[#d98a96]/45 bg-[#131c31]/92 py-2.5 shadow-xl backdrop-blur-xl transition-transform duration-200"
        >
          <button
            type="button"
            onClick={() => setLayoutRightPanel("open")}
            title={at("توسيع المعلومات السريرية", "Expand Clinical Info")}
            aria-label={at("توسيع المعلومات السريرية", "Expand Clinical Info")}
            className="flex h-7 w-7 items-center justify-center rounded-xl border border-[#3b4d71] bg-[#0f172a] text-[#d98a96] transition hover:border-[#d98a96] hover:bg-[#1e293b]"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => setLayoutRightPanel("open")}
            title={at("المعلومات السريرية", "Clinical Info")}
            aria-label={at("المعلومات السريرية", "Clinical Info")}
            className="flex h-7 w-7 items-center justify-center rounded-xl text-[#d98a96] transition hover:text-white"
          >
            <Activity size={15} />
          </button>
          <span className="[writing-mode:vertical-rl] select-none text-[9px] font-black uppercase tracking-widest text-[#94a3b8]">
            {at("معلومات سريرية", "Clinical Info")}
          </span>
        </aside>
      )}

      {/* RIGHT OPEN DOCKED PANEL */}
      {isInfoPanelOpen && layoutRightPanel === "open" && (
        <aside
          role="complementary"
          aria-label="Anatomical & Clinical Info"
          dir="ltr"
          onPointerDown={(e) => e.stopPropagation()}
          style={{ zIndex: ATLAS_Z.panels, width: rightWidth }}
          className="pointer-events-auto touch-manipulation absolute right-2.5 top-11 flex max-h-[calc(100dvh-148px)] flex-col overflow-hidden rounded-2xl border border-[#d98a96]/45 bg-[#131c31]/96 text-left shadow-2xl backdrop-blur-xl transition-transform duration-200"
        >
          <div className="flex shrink-0 items-center justify-between gap-1 border-b border-[#26324d] bg-[#0f172a] px-2.5 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <Activity size={12} className="shrink-0 text-[#d98a96]" />
              <span className="truncate text-[10px] font-black uppercase tracking-wide text-[#d98a96]">
                {at("المعلومات والتشريح الجراحي", "Anatomical & Clinical Info")}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleRightCollapse}
                title={at("طي لشريط أيقونات (40px)", "Collapse to icon rail")}
                aria-label={at("طي لوحة المعلومات", "Collapse right panel")}
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#26324d] bg-[#1e293b] text-[#f1f5f9] transition hover:border-[#d98a96]"
              >
                <ChevronRight size={12} />
              </button>
              <button
                type="button"
                onClick={() => setLayoutRightPanel("closed")}
                title={at("إغلاق لوحة المعلومات", "Close Info Panel")}
                aria-label={at("إغلاق لوحة المعلومات", "Close right panel")}
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-rose-400/55 bg-rose-500/30 text-white transition hover:bg-rose-500/55"
              >
                <X size={11} />
              </button>
            </div>
          </div>
          <div dir="auto" className="min-h-0 flex-1 flex flex-col overflow-hidden">
            {clinicalInfoContent}
          </div>
        </aside>
      )}

      {/* QUICK RESTORE PILLS WHEN CLOSED */}
      {isOpen && layoutLeftPanel === "closed" && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setLayoutLeftPanel("open")}
          style={{ zIndex: ATLAS_Z.floating }}
          className="pointer-events-auto absolute left-2.5 top-12 inline-flex items-center gap-1.5 rounded-xl border border-[#3b4d71] bg-[#0f172a]/90 px-2.5 py-1.5 text-[10px] font-black text-[#d98a96] shadow-lg backdrop-blur-md transition hover:border-[#d98a96]"
        >
          <Layers size={12} />
          <span>{headerTitle}</span>
        </button>
      )}

      {isInfoPanelOpen && layoutRightPanel === "closed" && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setLayoutRightPanel("open")}
          style={{ zIndex: ATLAS_Z.floating }}
          className="pointer-events-auto absolute right-2.5 top-12 inline-flex items-center gap-1.5 rounded-xl border border-[#d98a96]/50 bg-[#0f172a]/90 px-2.5 py-1.5 text-[10px] font-black text-[#d98a96] shadow-lg backdrop-blur-md transition hover:border-[#d98a96]"
        >
          <Activity size={12} />
          <span>{at("المعلومات السريرية", "Clinical Info")}</span>
        </button>
      )}
    </>
  );
}
