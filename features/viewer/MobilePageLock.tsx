'use client';

import { useEffect } from "react";
import { useAtlasLayout } from "@/stores/useAtlasLayout";

/**
 * Mobile Page Lock & Gesture Guard (mounted inside AtlasScreen):
 * - Prevents pull-to-refresh and iOS rubber-banding via non-passive touchmove guard
 *   while keeping `.scrollable` / `.atlas-scrollbar` containers scrolling smoothly.
 * - Stops scrollTop === 0 downward drag from bubbling into browser refresh.
 * - Blocks iOS Safari `gesturestart` / `gesturechange` / `gestureend` page pinch-zoom.
 * - Syncs `--vh` CSS variable from `window.visualViewport` (ignoring < 2px jitter).
 * - Pushes a history state when the mobile BottomSheet expands so Back / swipe-back
 *   collapses the sheet first instead of accidentally exiting the page.
 */
export function MobilePageLock() {
  const breakpoint = useAtlasLayout((s) => s.breakpoint);
  const mobileSheet = useAtlasLayout((s) => s.mobileSheet);

  // 1. Touchmove / pull-to-refresh / iOS pinch-zoom / visualViewport lock
  useEffect(() => {
    if (typeof window === "undefined") return;

    let startX = 0;
    let startY = 0;
    let activeScrollEl: HTMLElement | null = null;
    let activeHorizEl: HTMLElement | null = null;

    const findScrollable = (target: EventTarget | null): HTMLElement | null => {
      let el = target as HTMLElement | null;
      while (el && el !== document.body) {
        if (
          el.classList?.contains("scrollable") ||
          el.classList?.contains("atlas-scrollbar")
        ) {
          return el;
        }
        el = el.parentElement;
      }
      return null;
    };

    const findHorizScrollable = (target: EventTarget | null): HTMLElement | null => {
      let el = target as HTMLElement | null;
      while (el && el !== document.body) {
        if (
          el.classList?.contains("overflow-x-auto") ||
          el.classList?.contains("scrollable-x")
        ) {
          return el;
        }
        el = el.parentElement;
      }
      return null;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        startX = e.touches[0]!.clientX;
        startY = e.touches[0]!.clientY;
        activeScrollEl = findScrollable(e.target);
        activeHorizEl = findHorizScrollable(e.target);
      } else {
        activeScrollEl = null;
        activeHorizEl = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      // Allow horizontal swiping inside region chips & systems dock (.overflow-x-auto)
      if (e.touches.length === 1 && activeHorizEl) {
        const dx = Math.abs(e.touches[0]!.clientX - startX);
        const dy = Math.abs(e.touches[0]!.clientY - startY);
        if (dx >= dy) return;
      }
      // Allow single-finger vertical scroll strictly inside `.scrollable` / `.atlas-scrollbar`
      if (e.touches.length === 1 && activeScrollEl) {
        const curY = e.touches[0]!.clientY;
        const dy = curY - startY;
        const atTop = activeScrollEl.scrollTop <= 0;
        const atBottom =
          activeScrollEl.scrollTop + activeScrollEl.clientHeight >=
          activeScrollEl.scrollHeight - 1;

        // Block overscroll bounce / pull-to-refresh at scroll boundaries
        if ((atTop && dy > 0) || (atBottom && dy < 0)) {
          e.preventDefault();
        }
        return;
      }

      // Allow range sliders (e.g. Explode slider) to drag normally
      const tgt = e.target as HTMLElement | null;
      if (tgt && tgt.tagName === "INPUT") return;

      // Everywhere else (canvas, headers, empty areas): block pull-to-refresh & page scroll
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const blockGesture = (e: Event) => {
      if (e.cancelable) e.preventDefault();
    };

    // Sync --vh from visualViewport (debounced, ignoring < 2px jitter)
    let lastVh = 0;
    let vhTimer: ReturnType<typeof setTimeout> | null = null;
    const syncVh = () => {
      const h = window.visualViewport?.height || window.innerHeight;
      if (Math.abs(h - lastVh) < 2) return;
      lastVh = h;
      document.documentElement.style.setProperty("--vh", `${(h * 0.01).toFixed(4)}px`);
    };
    const onVvResize = () => {
      if (vhTimer) clearTimeout(vhTimer);
      vhTimer = setTimeout(syncVh, 60);
    };
    syncVh();

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("gesturestart", blockGesture, { passive: false });
    document.addEventListener("gesturechange", blockGesture, { passive: false });
    document.addEventListener("gestureend", blockGesture, { passive: false });
    window.visualViewport?.addEventListener("resize", onVvResize);

    return () => {
      if (vhTimer) clearTimeout(vhTimer);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("gesturestart", blockGesture);
      document.removeEventListener("gesturechange", blockGesture);
      document.removeEventListener("gestureend", blockGesture);
      window.visualViewport?.removeEventListener("resize", onVvResize);
    };
  }, []);

  // 2. Back / swipe-back guard: collapse mobile sheet before leaving page
  useEffect(() => {
    if (typeof window === "undefined" || breakpoint !== "mobile") return;
    const isExpanded = mobileSheet === "half" || mobileSheet === "full";
    if (!isExpanded) return;

    const marker = { __atlasSheetGuard: true };
    try {
      if (!window.history.state?.__atlasSheetGuard) {
        window.history.pushState(marker, "");
      }
    } catch {}

    const onPopState = () => {
      const st = useAtlasLayout.getState();
      if (st.mobileSheet === "full") {
        st.setMobileSheet("peek");
      } else if (st.mobileSheet === "half") {
        st.setMobileSheet("peek");
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [breakpoint, mobileSheet]);

  return null;
}
