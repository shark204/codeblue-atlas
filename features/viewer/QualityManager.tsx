'use client';

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { useQualityStore } from "@/lib/deviceTier";
import { useAtlasPerfStore } from "@/lib/atlasPerf";
import { useSceneStore } from "@/stores/sceneStore";
import { useAtlasLayout } from "@/stores/useAtlasLayout";

const STATS_POLL_INTERVAL_S = 0.6;

/**
 * Stable QualityManager (zero drawing-buffer flicker):
 * - Sets a stable crisp DPR once per device tier (never calls gl.setPixelRatio on pointerdown/up,
 *   which would clear the WebGL drawing buffer under frameloop="demand" and cause blink/disappear).
 * - Calls invalidate() cleanly on selection, sheet/tab/panel changes, visibilitychange, resize, and context restore.
 * - Handles webglcontextlost / webglcontextrestored gracefully.
 */
export function QualityManager() {
  const { gl, invalidate } = useThree();
  const hydrate = useQualityStore((s) => s.hydrate);
  const budget = useQualityStore((s) => s.budget);

  const frameCountRef = useRef(0);
  const frameTimeAccumRef = useRef(0);
  const lastStatsAtRef = useRef(0);
  const firstFrameMarkedRef = useRef(false);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Set stable crisp DPR only when device tier budget changes (never during touch/drag!)
  useEffect(() => {
    const target = budget.idleDpr;
    if (Math.abs(gl.getPixelRatio() - target) > 0.02) {
      gl.setPixelRatio(target);
      useAtlasPerfStore.getState().updateStats({ dpr: Number(target.toFixed(2)) });
      invalidate();
    }
  }, [gl, budget.idleDpr, invalidate]);

  // Force crisp re-render on selection, sheet/tab/panel state, visibilitychange, resize & context restore
  useEffect(() => {
    const dom = gl.domElement;
    const unsubScene = useSceneStore.subscribe((st, prev) => {
      if (
        st.selectedOrganIds !== prev.selectedOrganIds ||
        st.hiddenSystems !== prev.hiddenSystems ||
        st.isolatedOrganIds !== prev.isolatedOrganIds ||
        st.explode !== prev.explode
      ) {
        invalidate();
      }
    });
    const unsubLayout = useAtlasLayout.subscribe((st, prev) => {
      if (
        st.mobileSheet !== prev.mobileSheet ||
        st.activeTab !== prev.activeTab ||
        st.leftPanel !== prev.leftPanel ||
        st.rightPanel !== prev.rightPanel
      ) {
        invalidate();
      }
    });

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        invalidate();
      }
    };
    const onResize = () => invalidate();
    const onContextLost = (e: Event) => {
      e.preventDefault();
      useAtlasPerfStore.getState().setContextLost(true);
    };
    const onContextRestored = () => {
      useAtlasPerfStore.getState().setContextLost(false);
      invalidate();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize, { passive: true });
    dom?.addEventListener("webglcontextlost", onContextLost, false);
    dom?.addEventListener("webglcontextrestored", onContextRestored, false);

    return () => {
      unsubScene();
      unsubLayout();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      dom?.removeEventListener("webglcontextlost", onContextLost);
      dom?.removeEventListener("webglcontextrestored", onContextRestored);
    };
  }, [gl, invalidate]);

  // Throttled renderer.info stats for ?debug=1
  useFrame(({ clock }, delta) => {
    if (!firstFrameMarkedRef.current && gl.info.render.triangles > 0) {
      firstFrameMarkedRef.current = true;
      const perf = useAtlasPerfStore.getState();
      perf.mark("atlas:lod0-visible");
      perf.mark("atlas:interactive");
      perf.setStage("ready");
    }

    frameCountRef.current += 1;
    frameTimeAccumRef.current += Math.min(delta, 0.25);

    const now = clock.getElapsedTime();
    if (now - lastStatsAtRef.current >= STATS_POLL_INTERVAL_S) {
      const avgFps =
        frameTimeAccumRef.current > 0
          ? Math.min(120, Math.round(frameCountRef.current / frameTimeAccumRef.current))
          : 60;

      useAtlasPerfStore.getState().updateStats({
        fps: avgFps,
        dpr: Number(gl.getPixelRatio().toFixed(2)),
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
