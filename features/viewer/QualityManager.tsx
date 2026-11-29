'use client';

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { useQualityStore } from "@/lib/deviceTier";
import { useAtlasPerfStore } from "@/lib/atlasPerf";

const REFINE_DELAY_MS = 300;
const LOW_FPS_THRESHOLD = 40;
const STATS_POLL_INTERVAL_S = 0.5;

/**
 * Adaptive QualityManager (replaces static QualityGovernorDriver):
 * - Caps pixel ratio cleanly per device tier (up to 2.0 at rest for sharp phone screens).
 * - Lowers DPR during active orbit/zoom/pan, then 300ms after interaction stops
 *   bumps back to crisp full DPR and renders one refined frame (progressive refinement).
 * - Monitors frame time; steps DPR down if avg FPS drops below 40.
 * - Handles `webglcontextlost` and `webglcontextrestored` gracefully.
 * - Publishes throttled `renderer.info` stats to `useAtlasPerfStore` for `?debug=1`.
 */
export function QualityManager() {
  const { gl, invalidate } = useThree();
  const hydrate = useQualityStore((s) => s.hydrate);
  const budget = useQualityStore((s) => s.budget);

  const currentDprRef = useRef(1);
  const isInteractingRef = useRef(false);
  const refineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frameCountRef = useRef(0);
  const frameTimeAccumRef = useRef(0);
  const lastStatsAtRef = useRef(0);
  const firstFrameMarkedRef = useRef(false);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Apply crisp idle DPR whenever budget changes
  useEffect(() => {
    const target = budget.idleDpr;
    if (Math.abs(gl.getPixelRatio() - target) > 0.02) {
      gl.setPixelRatio(target);
      currentDprRef.current = target;
      useAtlasPerfStore.getState().updateStats({ dpr: Number(target.toFixed(2)) });
      invalidate();
    }
  }, [gl, budget.idleDpr, invalidate]);

  // Listen for pointer/wheel interactions on canvas to drive progressive refinement
  useEffect(() => {
    const dom = gl.domElement;
    if (!dom) return;

    const enterInteractive = () => {
      if (refineTimerRef.current) {
        clearTimeout(refineTimerRef.current);
        refineTimerRef.current = null;
      }
      if (!isInteractingRef.current) {
        isInteractingRef.current = true;
        const lowDpr = useQualityStore.getState().budget.interactingDpr;
        if (currentDprRef.current > lowDpr + 0.05) {
          gl.setPixelRatio(lowDpr);
          currentDprRef.current = lowDpr;
          useAtlasPerfStore.getState().updateStats({ dpr: Number(lowDpr.toFixed(2)) });
        }
      }
    };

    const scheduleRefine = () => {
      if (refineTimerRef.current) clearTimeout(refineTimerRef.current);
      refineTimerRef.current = setTimeout(() => {
        isInteractingRef.current = false;
        const crispDpr = useQualityStore.getState().budget.idleDpr;
        if (Math.abs(currentDprRef.current - crispDpr) > 0.02) {
          gl.setPixelRatio(crispDpr);
          currentDprRef.current = crispDpr;
          useAtlasPerfStore.getState().updateStats({ dpr: Number(crispDpr.toFixed(2)) });
          invalidate(); // Render one razor-sharp refined frame at rest
        }
      }, REFINE_DELAY_MS);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      useAtlasPerfStore.getState().setContextLost(true);
    };

    const onContextRestored = () => {
      useAtlasPerfStore.getState().setContextLost(false);
      const crispDpr = useQualityStore.getState().budget.idleDpr;
      gl.setPixelRatio(crispDpr);
      currentDprRef.current = crispDpr;
      invalidate();
    };

    dom.addEventListener("pointerdown", enterInteractive, { passive: true });
    dom.addEventListener("wheel", enterInteractive, { passive: true });
    dom.addEventListener("pointerup", scheduleRefine, { passive: true });
    dom.addEventListener("pointercancel", scheduleRefine, { passive: true });
    dom.addEventListener("wheel", scheduleRefine, { passive: true });
    dom.addEventListener("webglcontextlost", onContextLost, false);
    dom.addEventListener("webglcontextrestored", onContextRestored, false);

    return () => {
      if (refineTimerRef.current) clearTimeout(refineTimerRef.current);
      dom.removeEventListener("pointerdown", enterInteractive);
      dom.removeEventListener("wheel", enterInteractive);
      dom.removeEventListener("pointerup", scheduleRefine);
      dom.removeEventListener("pointercancel", scheduleRefine);
      dom.removeEventListener("wheel", scheduleRefine);
      dom.removeEventListener("webglcontextlost", onContextLost);
      dom.removeEventListener("webglcontextrestored", onContextRestored);
    };
  }, [gl, invalidate]);

  // Monitor FPS & renderer.info (throttled, zero per-frame React state updates)
  useFrame(({ clock }, delta) => {
    if (!firstFrameMarkedRef.current && gl.info.render.triangles > 0) {
      firstFrameMarkedRef.current = true;
      const perf = useAtlasPerfStore.getState();
      perf.mark("atlas:lod0-visible");
      perf.mark("atlas:interactive");
      perf.setStage("ready");
    }

    const safeDelta = Math.min(delta, 0.25);
    frameCountRef.current += 1;
    frameTimeAccumRef.current += safeDelta;

    const now = clock.getElapsedTime();
    if (now - lastStatsAtRef.current >= STATS_POLL_INTERVAL_S) {
      const avgFps =
        frameTimeAccumRef.current > 0
          ? Math.min(120, Math.round(frameCountRef.current / frameTimeAccumRef.current))
          : 60;

      // Dynamic resolution step-down if avg FPS < 40 during active rendering
      if (isInteractingRef.current && avgFps < LOW_FPS_THRESHOLD) {
        const minDpr = useQualityStore.getState().budget.minAdaptiveDpr;
        if (currentDprRef.current > minDpr + 0.05) {
          const nextDpr = Math.max(minDpr, Number((currentDprRef.current - 0.15).toFixed(2)));
          gl.setPixelRatio(nextDpr);
          currentDprRef.current = nextDpr;
        }
      }

      useAtlasPerfStore.getState().updateStats({
        fps: avgFps,
        dpr: Number(currentDprRef.current.toFixed(2)),
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      });

      frameCountRef.current = 0;
      frameTimeAccumRef.current = 0;
      lastStatsAtRef.current = now;
    }
  });

  return null;
}
