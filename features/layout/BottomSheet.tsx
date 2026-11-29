'use client';

import React, { useMemo } from "react";
import { motion, type PanInfo } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Layers,
  X,
} from "lucide-react";
import { useAtlasLocale } from "@/lib/atlasI18n";
import { useSceneStore } from "@/stores/sceneStore";
import { useUIStore } from "@/stores/uiStore";
import {
  ATLAS_LAYOUT_CONFIG,
  ATLAS_Z,
  useAtlasLayout,
  type MobileSheetSnap,
} from "@/stores/useAtlasLayout";

export interface BottomSheetProps {
  /** Whether there is active structure/system content to show */
  visible: boolean;
  /** Title for the Bone Map / Anatomy Map tab */
  mapTitle: string;
  /** Selected structure primary title shown in the peek bar */
  structureTitle: string;
  /** Optional Arabic subtitle shown in the peek bar */
  structureSubtitleAr?: string | null;
  /** Content rendered when the Bone Map tab is active */
  boneMapContent: React.ReactNode;
  /** Content rendered when the Clinical Info tab is active */
  clinicalInfoContent: React.ReactNode;
  /** Called when the user dismisses the sheet completely */
  onClose: () => void;
}

const SHEET_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 38,
  mass: 0.9,
};

/**
 * Mobile (< 768px) unified BottomSheet with two tabs (Bone Map / Clinical Info),
 * snap points (hidden | peek | half | full), velocity-aware drag handle,
 * safe-area padding, and automatic landscape-phone right side-sheet mode (~45% width).
 */
export function BottomSheet({
  visible,
  mapTitle,
  structureTitle,
  structureSubtitleAr,
  boneMapContent,
  clinicalInfoContent,
  onClose,
}: BottomSheetProps) {
  const { isAr, at } = useAtlasLocale();
  const background = useSceneStore((s) => s.background);
  const siteTheme = useUIStore((s) => s.theme);
  const isLight = background === "light" || siteTheme === "light";

  const breakpoint = useAtlasLayout((s) => s.breakpoint);
  const isLandscapePhone = useAtlasLayout((s) => s.isLandscapePhone);
  const viewportHeight = useAtlasLayout((s) => s.viewportHeight);
  const mobileSheet = useAtlasLayout((s) => s.mobileSheet);
  const setMobileSheet = useAtlasLayout((s) => s.setMobileSheet);
  const activeTab = useAtlasLayout((s) => s.activeTab);
  const setActiveTab = useAtlasLayout((s) => s.setActiveTab);
  const toggleMobilePeekHalf = useAtlasLayout((s) => s.toggleMobilePeekHalf);

  const snapHeights = useMemo(() => {
    const h = Math.max(viewportHeight, 480);
    const full = Math.round(h * ATLAS_LAYOUT_CONFIG.mobileSheet.fullFraction);
    const half = Math.round(h * ATLAS_LAYOUT_CONFIG.mobileSheet.halfFraction);
    const peek = ATLAS_LAYOUT_CONFIG.mobileSheet.peekPx;
    return { full, half, peek };
  }, [viewportHeight]);

  // Only render on mobile breakpoint (portrait or landscape phone)
  if (breakpoint !== "mobile" || !visible || mobileSheet === "hidden") {
    return null;
  }

  const surfaceCls = isLight
    ? "border-[#bae6fd] bg-white/95 text-[#0f172a]"
    : "border-[#26324d] bg-[#0b1120]/96 text-[#f1f5f9]";

  const headerCls = isLight
    ? "border-[#bae6fd] bg-sky-50/90 text-[#0f172a]"
    : "border-[#26324d] bg-[#0f172a]/95 text-[#f1f5f9]";

  // ── Landscape Phone Mode: Right Side Sheet (~45% width) ─────────────────
  if (isLandscapePhone) {
    return (
      <motion.aside
        role="dialog"
        aria-label={at("لوحة التشريح والمعلومات", "Anatomy & Clinical Info Sheet")}
        dir="ltr"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={SHEET_SPRING}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        style={{
          zIndex: ATLAS_Z.bottomSheet,
          width: `${Math.round(ATLAS_LAYOUT_CONFIG.panelWidth.landscapeSheetFraction * 100)}vw`,
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
        className={`pointer-events-auto fixed bottom-0 right-0 top-11 flex flex-col overflow-hidden border-l shadow-2xl backdrop-blur-xl ${surfaceCls}`}
      >
        <div className={`flex shrink-0 items-center justify-between gap-1 border-b px-2.5 py-1.5 ${headerCls}`}>
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <SheetTabButton
              active={activeTab === "boneMap"}
              isLight={isLight}
              onClick={() => setActiveTab("boneMap")}
              icon={<Layers size={11} className="shrink-0" />}
              label={mapTitle}
            />
            <SheetTabButton
              active={activeTab === "info"}
              isLight={isLight}
              onClick={() => setActiveTab("info")}
              icon={<Activity size={11} className="shrink-0" />}
              label={at("المعلومات", "Clinical Info")}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileSheet("hidden");
              onClose();
            }}
            aria-label={at("إغلاق", "Close")}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-rose-400/50 bg-rose-500/20 text-[#f1f5f9] transition hover:bg-rose-500/40"
          >
            <X size={12} />
          </button>
        </div>

        <div
          dir="auto"
          onWheel={(e) => e.stopPropagation()}
          className="atlas-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5"
        >
          {activeTab === "boneMap" ? boneMapContent : clinicalInfoContent}
        </div>
      </motion.aside>
    );
  }

  // ── Portrait Mobile Mode: Transform-based Bottom Sheet ──────────────────
  // Sheet has fixed height = snapHeights.full, and we translateY to reveal peek / half / full
  // (pure GPU transform, zero width/height frame thrashing!)
  const yForSnap: Record<Exclude<MobileSheetSnap, "hidden">, number> = {
    full: 0,
    half: Math.max(0, snapHeights.full - snapHeights.half),
    peek: Math.max(0, snapHeights.full - snapHeights.peek),
  };

  const currentY = yForSnap[mobileSheet];

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const velocityY = info.velocity.y;
    const offsetY = info.offset.y;
    const projectedY = currentY + offsetY;

    // Fast upward swipe
    if (velocityY < -380) {
      if (mobileSheet === "peek") setMobileSheet("half");
      else setMobileSheet("full");
      return;
    }

    // Fast downward swipe
    if (velocityY > 380) {
      if (mobileSheet === "full") setMobileSheet("half");
      else if (mobileSheet === "half") setMobileSheet("peek");
      else {
        setMobileSheet("hidden");
        onClose();
      }
      return;
    }

    // Dismiss if dragged well below peek
    if (projectedY > yForSnap.peek + 52) {
      setMobileSheet("hidden");
      onClose();
      return;
    }

    // Snap to nearest point (full / half / peek)
    const distFull = Math.abs(projectedY - yForSnap.full);
    const distHalf = Math.abs(projectedY - yForSnap.half);
    const distPeek = Math.abs(projectedY - yForSnap.peek);

    if (distFull <= distHalf && distFull <= distPeek) {
      setMobileSheet("full");
    } else if (distHalf <= distPeek) {
      setMobileSheet("half");
    } else {
      setMobileSheet("peek");
    }
  };

  const isFull = mobileSheet === "full";
  const isPeek = mobileSheet === "peek";

  return (
    <>
      {/* Dimmed backdrop when sheet is expanded to full */}
      {isFull && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => setMobileSheet("peek")}
          onPointerDown={(e) => e.stopPropagation()}
          style={{ zIndex: ATLAS_Z.bottomSheet - 1 }}
          className="pointer-events-auto fixed inset-0 bg-[#0b1120]/65 backdrop-blur-[2px]"
          aria-hidden="true"
        />
      )}

      {/* Draggable Bottom Sheet */}
      <motion.section
        role="dialog"
        aria-modal={isFull}
        aria-label={at("خريطة التشريح والمعلومات السريرية", "Bone Map & Clinical Info")}
        dir="ltr"
        initial={{ y: snapHeights.full }}
        animate={{ y: currentY }}
        exit={{ y: snapHeights.full }}
        transition={SHEET_SPRING}
        drag="y"
        dragConstraints={{ top: 0, bottom: snapHeights.full }}
        dragElastic={0.08}
        dragMomentum={false}
        onDragEnd={handleDragEnd}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          zIndex: ATLAS_Z.bottomSheet,
          height: snapHeights.full,
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
        className={`pointer-events-auto fixed bottom-0 left-0 right-0 flex flex-col overflow-hidden rounded-t-3xl border-t shadow-[0_-16px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl will-change-transform ${surfaceCls}`}
      >
        {/* Drag Handle + Peek Header Bar */}
        <div
          className={`flex shrink-0 flex-col border-b px-3 pb-2 pt-1.5 ${headerCls}`}
        >
          {/* Tap handle toggles peek ⇄ half */}
          <button
            type="button"
            onClick={toggleMobilePeekHalf}
            aria-label={
              isPeek
                ? at("توسيع اللوحة للنصف", "Expand sheet to half")
                : at("تصغير اللوحة للشريط السفلي", "Collapse sheet to peek")
            }
            className="mx-auto mb-1.5 flex h-5 w-16 cursor-grab items-center justify-center active:cursor-grabbing"
          >
            <span
              className={`h-1 w-10 rounded-full ${
                isLight ? "bg-slate-400/70" : "bg-slate-500/80"
              }`}
            />
          </button>

          {/* Compact Peek Row: Title + Back to model (when full) + Expand/Close */}
          <div className="flex items-center justify-between gap-2">
            <div
              onClick={() => {
                if (isPeek) setMobileSheet("half");
              }}
              className="min-w-0 flex-1 cursor-pointer"
              dir="auto"
            >
              <div className="truncate text-xs font-black leading-tight text-[#d98a96]">
                {structureTitle || mapTitle}
              </div>
              {isAr && structureSubtitleAr && (
                <div className="truncate text-[10px] font-semibold text-[#94a3b8]">
                  {structureSubtitleAr}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isFull && (
                <button
                  type="button"
                  onClick={() => setMobileSheet("peek")}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#d98a96]/60 bg-[#d98a96]/15 px-2.5 py-1 text-[10px] font-black text-[#d98a96] transition hover:bg-[#d98a96] hover:text-[#0b1120]"
                >
                  <ArrowLeft size={11} />
                  <span>{at("العودة للمجسم", "Back to model")}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setMobileSheet(isPeek ? "half" : isFull ? "half" : "full")
                }
                aria-label={
                  isFull
                    ? at("تصغير للنصف", "Resize to half")
                    : at("توسيع", "Expand")
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-xl border border-[#26324d] bg-[#131c31] text-[#f1f5f9]"
              >
                {isFull ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileSheet("hidden");
                  onClose();
                }}
                aria-label={at("إغلاق اللوحة", "Close sheet")}
                className="inline-flex h-7 w-7 items-center justify-center rounded-xl border border-rose-400/50 bg-rose-500/25 text-white"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {/* Two Tabs: Bone Map | Clinical Info (shown in half & full) */}
          {!isPeek && (
            <div className="mt-2 flex items-center gap-1.5">
              <SheetTabButton
                active={activeTab === "boneMap"}
                isLight={isLight}
                onClick={() => setActiveTab("boneMap")}
                icon={<Layers size={12} className="shrink-0" />}
                label={mapTitle}
              />
              <SheetTabButton
                active={activeTab === "info"}
                isLight={isLight}
                onClick={() => setActiveTab("info")}
                icon={<Activity size={12} className="shrink-0" />}
                label={at("المعلومات والتشريح الجراحي", "Clinical Info")}
              />
            </div>
          )}
        </div>

        {/* Scrollable Content Area (never steals canvas gestures) */}
        {!isPeek && (
          <div
            dir="auto"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="atlas-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-3"
          >
            {activeTab === "boneMap" ? boneMapContent : clinicalInfoContent}
          </div>
        )}
      </motion.section>
    </>
  );
}

function SheetTabButton({
  active,
  isLight,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  isLight: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[10.5px] font-black transition ${
        active
          ? isLight
            ? "border-[#be123c] bg-sky-100 text-[#0f172a]"
            : "border-[#d98a96] bg-[#1e293b] text-[#f1f5f9] shadow-[0_0_10px_rgba(217,138,150,0.22)]"
          : isLight
            ? "border-[#bae6fd] bg-white/80 text-[#475569]"
            : "border-[#26324d] bg-[#131c31] text-[#94a3b8]"
      }`}
    >
      <span className={active ? "text-[#d98a96]" : ""}>{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}
