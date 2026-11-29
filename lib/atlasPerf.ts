'use client';

import { create } from "zustand";

export type AtlasPerfStage =
  | "idle"
  | "loading-manifest"
  | "loading-skeleton"
  | "refining-detail"
  | "ready";

export interface RendererStatsSnapshot {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  fps: number;
  dpr: number;
  residentSystems: number;
}

export interface AtlasPerfStore {
  stage: AtlasPerfStage;
  bytesLoaded: number;
  bytesTotal: number;
  progress: number; // 0..1
  marks: Record<string, number>;
  stats: RendererStatsSnapshot;
  contextLost: boolean;

  mark: (name: "atlas:lod0-visible" | "atlas:interactive" | "atlas:hd-complete") => void;
  setStage: (stage: AtlasPerfStage) => void;
  reportBytes: (loaded: number, total: number) => void;
  updateStats: (partial: Partial<RendererStatsSnapshot>) => void;
  setContextLost: (lost: boolean) => void;
}

const navStart = typeof performance !== "undefined" ? performance.timeOrigin : 0;

export const useAtlasPerfStore = create<AtlasPerfStore>()((set, get) => ({
  stage: "idle",
  bytesLoaded: 0,
  bytesTotal: 0,
  progress: 0,
  marks: {},
  stats: {
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    fps: 60,
    dpr: 1,
    residentSystems: 0,
  },
  contextLost: false,

  mark: (name) => {
    if (get().marks[name] !== undefined) return;
    const ms = typeof performance !== "undefined" ? Math.round(performance.now()) : 0;
    try {
      performance.mark(name);
    } catch {}
    set((s) => ({
      marks: { ...s.marks, [name]: ms },
    }));
    if (typeof window !== "undefined" && window.location.search.includes("debug=1")) {
      console.info(`[AtlasPerf] ${name} @ ${ms}ms (origin=${Math.round(navStart)})`);
    }
  },

  setStage: (stage) => set({ stage }),

  reportBytes: (loaded, total) => {
    const safeTotal = Math.max(total, loaded, 1);
    const progress = Math.min(1, Math.max(0, loaded / safeTotal));
    set({ bytesLoaded: loaded, bytesTotal: total, progress });
  },

  updateStats: (partial) =>
    set((s) => ({
      stats: { ...s.stats, ...partial },
    })),

  setContextLost: (contextLost) => set({ contextLost }),
}));

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
