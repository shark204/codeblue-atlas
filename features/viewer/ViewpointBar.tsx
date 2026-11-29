'use client';

import { useEffect } from "react";
import { useSceneStore } from "@/stores/sceneStore";
import { useAtlasLayout } from "@/stores/useAtlasLayout";
import { VIEW_FOR_KEY } from "./cameraViews";
import { viewportKey } from "./viewportKeys";

/**
 * Anatomical view letter shortcuts (A, P, L, S, I) stay active and sync with activePreset.
 * Camera zoom (+/-), fit (F), reset (R), orbit (Arrows), pan (WASD), and Esc are handled by CameraController.
 */
export function ViewpointBar() {
  const orientView = useSceneStore((s) => s.orientView);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = viewportKey(event);
      if (key === null) return;
      // 'r' is reserved for Reset View in CameraController
      if (key === "r") return;

      const view = VIEW_FOR_KEY[key];
      if (view === undefined) return;
      orientView(view);
      useAtlasLayout.getState().setActivePreset(view);
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [orientView]);

  return null;
}
