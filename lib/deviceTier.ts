'use client';

import { create } from "zustand";

export type DeviceTier = "low" | "medium" | "high";
export type QualityPreference = "auto" | "low" | "high";

export interface NetworkInfo {
  saveData: boolean;
  effectiveType: string;
  isSlowConnection: boolean;
}

export interface TierBudget {
  tier: DeviceTier;
  idleDpr: number;
  interactingDpr: number;
  minAdaptiveDpr: number;
  maxAnisotropy: number;
  enableContactShadows: boolean;
  maxResidentSystems: number;
  allowIdlePrefetch: boolean;
  maxTextureSize: number;
  preferLod0Only: boolean;
}

const QUALITY_PREF_KEY = "cb_atlas_quality_pref_v1";

export function readNetworkInfo(): NetworkInfo {
  if (typeof navigator === "undefined") {
    return { saveData: false, effectiveType: "4g", isSlowConnection: false };
  }
  const conn = (navigator as unknown as {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  const saveData = Boolean(conn?.saveData);
  const effectiveType = conn?.effectiveType ?? "4g";
  const isSlowConnection =
    saveData || effectiveType === "slow-2g" || effectiveType === "2g" || effectiveType === "3g";
  return { saveData, effectiveType, isSlowConnection };
}

export function detectHardwareTier(): DeviceTier {
  if (typeof window === "undefined") return "medium";

  const width = window.innerWidth || 1024;
  const dpr = window.devicePixelRatio || 1;
  const isMobileScreen = width < 768;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  const cores = navigator.hardwareConcurrency || 4;
  const net = readNetworkInfo();

  if (net.saveData || net.effectiveType === "slow-2g" || net.effectiveType === "2g") {
    return "low";
  }

  if (isMobileScreen) {
    if ((mem !== undefined && mem <= 4) || cores <= 4) return "low";
    return "medium";
  }

  if ((mem !== undefined && mem <= 4) || cores <= 4) {
    return "medium";
  }

  if (width >= 1200 && cores >= 6 && (mem === undefined || mem >= 8) && dpr >= 1) {
    return "high";
  }

  return "medium";
}

export function getTierBudget(
  preference: QualityPreference,
  detectedTier: DeviceTier,
  forceHd = false,
): TierBudget {
  const net = readNetworkInfo();
  const effectiveTier: DeviceTier =
    preference === "low" ? "low" : preference === "high" ? "high" : detectedTier;

  const rawDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

  if (effectiveTier === "low") {
    return {
      tier: "low",
      idleDpr: Math.min(rawDpr, 1.75),
      interactingDpr: Math.min(rawDpr, 1.0),
      minAdaptiveDpr: 0.85,
      maxAnisotropy: 2,
      enableContactShadows: false,
      maxResidentSystems: 2,
      allowIdlePrefetch: false,
      maxTextureSize: 1024,
      preferLod0Only: !forceHd && net.isSlowConnection,
    };
  }

  if (effectiveTier === "medium") {
    return {
      tier: "medium",
      idleDpr: Math.min(rawDpr, 2.0),
      interactingDpr: Math.min(rawDpr, 1.25),
      minAdaptiveDpr: 1.0,
      maxAnisotropy: 4,
      enableContactShadows: false,
      maxResidentSystems: 4,
      allowIdlePrefetch: !net.saveData && net.effectiveType === "4g",
      maxTextureSize: 1024,
      preferLod0Only: !forceHd && net.isSlowConnection,
    };
  }

  return {
    tier: "high",
    idleDpr: Math.min(rawDpr, 2.0),
    interactingDpr: Math.min(rawDpr, 1.5),
    minAdaptiveDpr: 1.25,
    maxAnisotropy: 4,
    enableContactShadows: true,
    maxResidentSystems: 12,
    allowIdlePrefetch: !net.saveData && net.effectiveType === "4g",
    maxTextureSize: 2048,
    preferLod0Only: false,
  };
}

function readSavedPreference(): QualityPreference {
  if (typeof window === "undefined") return "auto";
  try {
    const raw = window.localStorage.getItem(QUALITY_PREF_KEY);
    if (raw === "low" || raw === "high" || raw === "auto") return raw;
  } catch {}
  return "auto";
}

export interface QualityStore {
  preference: QualityPreference;
  detectedTier: DeviceTier;
  forceHd: boolean;
  network: NetworkInfo;
  budget: TierBudget;
  hydrated: boolean;

  hydrate: () => void;
  setPreference: (pref: QualityPreference) => void;
  enableHdOverride: () => void;
}

export const useQualityStore = create<QualityStore>()((set, get) => ({
  preference: "auto",
  detectedTier: "medium",
  forceHd: false,
  network: { saveData: false, effectiveType: "4g", isSlowConnection: false },
  budget: getTierBudget("auto", "medium", false),
  hydrated: false,

  hydrate: () => {
    if (get().hydrated || typeof window === "undefined") return;
    const preference = readSavedPreference();
    const detectedTier = detectHardwareTier();
    const network = readNetworkInfo();
    const budget = getTierBudget(preference, detectedTier, get().forceHd);
    set({ preference, detectedTier, network, budget, hydrated: true });
  },

  setPreference: (preference) => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(QUALITY_PREF_KEY, preference);
      } catch {}
    }
    const { detectedTier, forceHd } = get();
    set({
      preference,
      budget: getTierBudget(preference, detectedTier, forceHd),
    });
  },

  enableHdOverride: () => {
    const { preference, detectedTier } = get();
    set({
      forceHd: true,
      budget: getTierBudget(preference, detectedTier, true),
    });
  },
}));
