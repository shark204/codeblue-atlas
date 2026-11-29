'use client';

import { useEffect } from "react";
import { create } from "zustand";
import type { AnatomicalView } from "@/features/viewer/cameraViews";

export type AtlasBreakpoint = "mobile" | "tablet" | "desktop";
export type SidePanelState = "closed" | "open" | "collapsed";
export type MobileSheetSnap = "hidden" | "peek" | "half" | "full";
export type MobileSheetTab = "boneMap" | "info";

/**
 * Unified z-index scale (non-overlapping layers):
 * canvas (0) < floating controls (10) < docked panels (20) < bottom sheet (30) < modals (40)
 */
export const ATLAS_Z = {
  canvas: 0,
  floating: 10,
  panels: 20,
  bottomSheet: 30,
  modals: 40,
} as const;

/** Configurable layout dimensions & snap heights (easy to tweak in one place) */
export const ATLAS_LAYOUT_CONFIG = {
  breakpoints: {
    mobileMax: 767,
    tabletMax: 1199,
    landscapePhoneMaxHeight: 520,
    landscapePhoneMaxWidth: 960,
  },
  panelWidth: {
    desktopLeft: 340,
    desktopRight: 332,
    tablet: 320,
    collapsedRail: 40,
    landscapeSheetFraction: 0.45,
  },
  mobileSheet: {
    peekPx: 72,
    halfFraction: 0.5,
    fullFraction: 0.88,
  },
  topBarHeight: 44,
  bottomDockHeight: 68,
} as const;

const DESKTOP_STORAGE_KEY = "cb_atlas_layout_v2";
const HINT_STORAGE_KEY = "cb_atlas_hint_dismissed_v2";

interface PersistedDesktopPrefs {
  leftPanel: SidePanelState;
  rightPanel: SidePanelState;
}

function readDesktopPrefs(): PersistedDesktopPrefs | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DESKTOP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDesktopPrefs>;
    const valid = (v: unknown): v is SidePanelState =>
      v === "open" || v === "closed" || v === "collapsed";
    return {
      leftPanel: valid(parsed.leftPanel) ? parsed.leftPanel : "open",
      rightPanel: valid(parsed.rightPanel) ? parsed.rightPanel : "open",
    };
  } catch {
    return null;
  }
}

function writeDesktopPrefs(prefs: PersistedDesktopPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DESKTOP_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private-mode / quota errors
  }
}

export function detectBreakpoint(width: number, height: number): {
  breakpoint: AtlasBreakpoint;
  isLandscapePhone: boolean;
} {
  const isLandscapePhone =
    height > 0 &&
    height <= ATLAS_LAYOUT_CONFIG.breakpoints.landscapePhoneMaxHeight &&
    width > height &&
    width <= ATLAS_LAYOUT_CONFIG.breakpoints.landscapePhoneMaxWidth;

  if (width <= ATLAS_LAYOUT_CONFIG.breakpoints.mobileMax || isLandscapePhone) {
    return { breakpoint: "mobile", isLandscapePhone };
  }
  if (width <= ATLAS_LAYOUT_CONFIG.breakpoints.tabletMax) {
    return { breakpoint: "tablet", isLandscapePhone: false };
  }
  return { breakpoint: "desktop", isLandscapePhone: false };
}

export interface FreeViewportInsets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface AtlasLayoutStore {
  breakpoint: AtlasBreakpoint;
  isLandscapePhone: boolean;
  viewportWidth: number;
  viewportHeight: number;
  hasHydratedDesktopPrefs: boolean;

  leftPanel: SidePanelState;
  rightPanel: SidePanelState;
  mobileSheet: MobileSheetSnap;
  activeTab: MobileSheetTab;

  activePreset: AnatomicalView | null;
  shortcutsOpen: boolean;
  hintDismissed: boolean;

  syncViewport: (width: number, height: number) => void;
  setLeftPanel: (state: SidePanelState) => void;
  setRightPanel: (state: SidePanelState) => void;
  toggleLeftCollapse: () => void;
  toggleRightCollapse: () => void;
  setMobileSheet: (snap: MobileSheetSnap) => void;
  setActiveTab: (tab: MobileSheetTab) => void;
  toggleMobilePeekHalf: () => void;

  /** Called when a structure is selected from 3D viewport or Bone Map */
  onStructureSelected: (hasSelection: boolean) => void;
  setActivePreset: (preset: AnatomicalView | null) => void;
  clearActivePreset: () => void;
  setShortcutsOpen: (open: boolean) => void;
  toggleShortcuts: () => void;
  dismissHint: () => void;
  getFreeViewportInsets: (hasActivePanelContent: boolean) => FreeViewportInsets;
}

export const useAtlasLayout = create<AtlasLayoutStore>()((set, get) => ({
  breakpoint: "desktop",
  isLandscapePhone: false,
  viewportWidth: 1280,
  viewportHeight: 800,
  hasHydratedDesktopPrefs: false,

  leftPanel: "open",
  rightPanel: "open",
  mobileSheet: "hidden", // Never persisted across reloads
  activeTab: "boneMap",

  activePreset: null,
  shortcutsOpen: false,
  hintDismissed: true, // Hydrated to false on client if not previously dismissed

  syncViewport: (width, height) => {
    const prev = get();
    const { breakpoint, isLandscapePhone } = detectBreakpoint(width, height);
    let nextLeft = prev.leftPanel;
    let nextRight = prev.rightPanel;
    let nextHintDismissed = prev.hintDismissed;
    let hydrated = prev.hasHydratedDesktopPrefs;

    if (!hydrated && typeof window !== "undefined") {
      hydrated = true;
      try {
        nextHintDismissed = window.localStorage.getItem(HINT_STORAGE_KEY) === "1";
      } catch {
        nextHintDismissed = false;
      }
      if (breakpoint === "desktop") {
        const saved = readDesktopPrefs();
        if (saved) {
          nextLeft = saved.leftPanel;
          nextRight = saved.rightPanel;
        }
      }
    }

    // Tablet rule: at most ONE side panel open at a time
    if (breakpoint === "tablet" && nextLeft === "open" && nextRight === "open") {
      nextRight = "collapsed";
    }

    set({
      viewportWidth: width,
      viewportHeight: height,
      breakpoint,
      isLandscapePhone,
      leftPanel: nextLeft,
      rightPanel: nextRight,
      hasHydratedDesktopPrefs: hydrated,
      hintDismissed: nextHintDismissed,
    });
  },

  setLeftPanel: (nextState) => {
    const { breakpoint, rightPanel } = get();
    let nextRight = rightPanel;
    // Tablet: opening left auto-closes/collapses right
    if (breakpoint === "tablet" && nextState === "open" && rightPanel === "open") {
      nextRight = "closed";
    }
    set({ leftPanel: nextState, rightPanel: nextRight });
    if (breakpoint === "desktop") {
      writeDesktopPrefs({ leftPanel: nextState, rightPanel: nextRight });
    }
  },

  setRightPanel: (nextState) => {
    const { breakpoint, leftPanel } = get();
    let nextLeft = leftPanel;
    // Tablet: opening right auto-closes/collapses left
    if (breakpoint === "tablet" && nextState === "open" && leftPanel === "open") {
      nextLeft = "closed";
    }
    set({ rightPanel: nextState, leftPanel: nextLeft });
    if (breakpoint === "desktop") {
      writeDesktopPrefs({ leftPanel: nextLeft, rightPanel: nextState });
    }
  },

  toggleLeftCollapse: () => {
    const { leftPanel, setLeftPanel } = get();
    setLeftPanel(leftPanel === "open" ? "collapsed" : "open");
  },

  toggleRightCollapse: () => {
    const { rightPanel, setRightPanel } = get();
    setRightPanel(rightPanel === "open" ? "collapsed" : "open");
  },

  setMobileSheet: (mobileSheet) => set({ mobileSheet }),

  setActiveTab: (activeTab) => set({ activeTab }),

  toggleMobilePeekHalf: () =>
    set((s) => ({
      mobileSheet: s.mobileSheet === "peek" ? "half" : "peek",
    })),

  onStructureSelected: (hasSelection) => {
    const { breakpoint, mobileSheet, leftPanel, rightPanel } = get();
    if (breakpoint === "mobile") {
      if (hasSelection) {
        if (mobileSheet === "hidden") {
          set({ mobileSheet: "peek" });
        }
      } else {
        set({ mobileSheet: "hidden" });
      }
      return;
    }

    if (hasSelection) {
      if (breakpoint === "desktop") {
        // Restore closed panels to open if user clicks a new structure, while respecting collapsed icon rails
        if (leftPanel === "closed" && rightPanel === "closed") {
          set({ leftPanel: "open", rightPanel: "open" });
          writeDesktopPrefs({ leftPanel: "open", rightPanel: "open" });
        }
      } else if (breakpoint === "tablet") {
        if (leftPanel === "closed" && rightPanel === "closed") {
          set({ leftPanel: "open", rightPanel: "closed" });
        }
      }
    }
  },

  setActivePreset: (activePreset) => set({ activePreset }),
  clearActivePreset: () => {
    if (get().activePreset !== null) set({ activePreset: null });
  },

  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  toggleShortcuts: () => set((s) => ({ shortcutsOpen: !s.shortcutsOpen })),

  dismissHint: () => {
    set({ hintDismissed: true });
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(HINT_STORAGE_KEY, "1");
      } catch {}
    }
  },

  getFreeViewportInsets: (hasActivePanelContent) => {
    const {
      breakpoint,
      isLandscapePhone,
      viewportWidth,
      viewportHeight,
      leftPanel,
      rightPanel,
      mobileSheet,
    } = get();

    const top = 36;
    const baseBottom = ATLAS_LAYOUT_CONFIG.bottomDockHeight;

    if (!hasActivePanelContent) {
      return { left: 0, right: 0, top, bottom: baseBottom };
    }

    if (breakpoint === "mobile") {
      if (isLandscapePhone) {
        const right =
          mobileSheet === "hidden"
            ? 0
            : Math.round(viewportWidth * ATLAS_LAYOUT_CONFIG.panelWidth.landscapeSheetFraction);
        return { left: 0, right, top, bottom: baseBottom };
      }
      if (mobileSheet === "peek") {
        return {
          left: 0,
          right: 0,
          top,
          bottom: ATLAS_LAYOUT_CONFIG.mobileSheet.peekPx + baseBottom,
        };
      }
      if (mobileSheet === "half") {
        return {
          left: 0,
          right: 0,
          top,
          bottom: Math.round(viewportHeight * ATLAS_LAYOUT_CONFIG.mobileSheet.halfFraction),
        };
      }
      if (mobileSheet === "full") {
        return {
          left: 0,
          right: 0,
          top,
          bottom: Math.round(viewportHeight * ATLAS_LAYOUT_CONFIG.mobileSheet.fullFraction),
        };
      }
      return { left: 0, right: 0, top, bottom: baseBottom };
    }

    if (breakpoint === "tablet") {
      const left =
        leftPanel === "open"
          ? ATLAS_LAYOUT_CONFIG.panelWidth.tablet
          : leftPanel === "collapsed"
            ? ATLAS_LAYOUT_CONFIG.panelWidth.collapsedRail
            : 0;
      const right =
        rightPanel === "open"
          ? ATLAS_LAYOUT_CONFIG.panelWidth.tablet
          : rightPanel === "collapsed"
            ? ATLAS_LAYOUT_CONFIG.panelWidth.collapsedRail
            : 0;
      return { left, right, top, bottom: baseBottom };
    }

    // Desktop (>= 1200px)
    const left =
      leftPanel === "open"
        ? ATLAS_LAYOUT_CONFIG.panelWidth.desktopLeft
        : leftPanel === "collapsed"
          ? ATLAS_LAYOUT_CONFIG.panelWidth.collapsedRail
          : 0;
    const right =
      rightPanel === "open"
        ? ATLAS_LAYOUT_CONFIG.panelWidth.desktopRight
        : rightPanel === "collapsed"
          ? ATLAS_LAYOUT_CONFIG.panelWidth.collapsedRail
          : 0;
    return { left, right, top, bottom: baseBottom };
  },
}));

/**
 * Mount once inside AnatomyViewer to keep breakpoint & viewport dimensions synchronized
 * via a debounced ResizeObserver / window resize listener.
 */
export function useAtlasLayoutViewportListener(
  containerRef?: React.RefObject<HTMLElement | null>,
): void {
  const syncViewport = useAtlasLayout((s) => s.syncViewport);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const measure = () => {
      const el = containerRef?.current;
      const w = el && el.clientWidth > 0 ? el.clientWidth : window.innerWidth;
      const h = el && el.clientHeight > 0 ? el.clientHeight : window.innerHeight;
      syncViewport(w, h);
    };

    const debouncedMeasure = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(measure, 80);
    };

    measure();
    window.addEventListener("resize", debouncedMeasure, { passive: true });
    window.addEventListener("orientationchange", debouncedMeasure, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && containerRef?.current) {
      ro = new ResizeObserver(debouncedMeasure);
      ro.observe(containerRef.current);
    }

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", debouncedMeasure);
      window.removeEventListener("orientationchange", debouncedMeasure);
      ro?.disconnect();
    };
  }, [containerRef, syncViewport]);
}
