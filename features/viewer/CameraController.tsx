'use client';

import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  useSceneStore,
  type FocusRequest,
  type ViewpointRequest,
} from "@/stores/sceneStore";
import { useHeartStore } from "@/stores/heartStore";
import { useBreathStore } from "@/stores/breathStore";
import { useScanStore } from "@/stores/scanStore";
import { useAtlasLayout } from "@/stores/useAtlasLayout";
import { framingDistance, scanStance, viewDirection, DOLLY_IN, DOLLY_OUT } from "./cameraViews";
import { studyEnvelope } from "./supply";
import { useInspector3DStore } from "./anatomySceneTypes";

/** Exported camera tuning constants (easy to tweak) */
export const CAMERA_LIMITS = {
  minDistance: 0.22,
  maxDistance: 3.2,
  minPolarAngle: 0.14, // ~8 deg from top pole (prevents flipping)
  maxPolarAngle: Math.PI - 0.14, // ~172 deg (prevents flipping)
  dampingFactor: 0.08,
  presetTweenDurationS: 0.5, // ~500ms smooth preset view transition
  focusTweenDurationS: 0.6, // ~600ms smooth double-click/select focus-zoom
  viewOffsetDurationS: 0.25, // ~250ms smooth free-area re-centering when panels toggle
  flingFriction: 5.5, // exponential decay rate for mobile 1-finger fling inertia
} as const;

function useSafeStore<S, T>(
  store: { getState: () => S; subscribe: (listener: (state: S) => void) => () => void },
  selector: (state: S) => T,
): T {
  const selRef = useRef(selector);
  selRef.current = selector;
  const [val, setVal] = useState<T>(() => selRef.current(store.getState()));
  useEffect(() => {
    setVal((prev) => {
      const next = selRef.current(store.getState());
      return Object.is(prev, next) ? prev : next;
    });
    return store.subscribe((st) => {
      setVal((prev) => {
        const next = selRef.current(st);
        return Object.is(prev, next) ? prev : next;
      });
    });
  }, [store]);
  return val;
}

export interface CameraControllerProps {
  focusRequest: FocusRequest | null;
  viewpoint: ViewpointRequest | null;
  centres: Map<string, THREE.Vector3>;
  offsets: Map<string, THREE.Vector3>;
  boxes: React.RefObject<Map<string, THREE.Box3>>;
  isolatedOrganIds: string[] | null;
  foregroundOrganIds: string[];
  hasGhostSkeleton: boolean;
  leftSign: 1 | -1;
  bounds: THREE.Box3 | null;
  finestDetail: number;
}

/**
 * Pro-grade 3D Anatomy CameraController (Complete Anatomy / Visible Body style).
 * - Desktop: Left-drag orbit (damping 0.08), Right/Middle/Shift+Left pan, Wheel zoom toward cursor,
 *   Double-click focus/reset, Keyboard (Arrows/WASD/+/-/F/R/Esc/?).
 * - Mobile: Unified Pointer Events with Map tracking, 1-finger orbit + fling inertia,
 *   2-finger pinch midpoint zoom & parallel drag pan, double-tap focus/reset.
 * - Layout-aware: Smooth ~250ms setViewOffset centering in the *free* unobstructed viewport area
 *   without ever resetting camera orientation or zoom when panels/sheets toggle.
 * - Performance: All per-frame camera state lives in refs (60fps, zero React re-renders).
 */
export function CameraController({
  focusRequest,
  viewpoint,
  centres,
  offsets,
  boxes,
  isolatedOrganIds,
  foregroundOrganIds,
  hasGhostSkeleton,
  leftSign,
  bounds,
  finestDetail,
}: CameraControllerProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, gl, size, invalidate } = useThree();

  const heartEnabled = useSafeStore(useHeartStore, (s) => s.enabled);
  const breathEnabled = useSafeStore(useBreathStore, (s) => s.enabled);
  const scanEnabled = useSafeStore(useScanStore, (s) => s.enabled);
  const isSoundMode = heartEnabled || breathEnabled;

  const selectedOrganIds = useSafeStore(useSceneStore, (s) => s.selectedOrganIds);
  const hiddenSystems = useSafeStore(useSceneStore, (s) => s.hiddenSystems);
  const inspectorPanelOpen = useSafeStore(useInspector3DStore, (s) => s.inspectorPanelOpen);

  // Layout store subscriptions (only trigger viewOffset target updates, never reset camera)
  const breakpoint = useSafeStore(useAtlasLayout, (s) => s.breakpoint);
  const isLandscapePhone = useSafeStore(useAtlasLayout, (s) => s.isLandscapePhone);
  const leftPanel = useSafeStore(useAtlasLayout, (s) => s.leftPanel);
  const rightPanel = useSafeStore(useAtlasLayout, (s) => s.rightPanel);
  const mobileSheet = useSafeStore(useAtlasLayout, (s) => s.mobileSheet);
  const isMobileCanvas = breakpoint === "mobile";

  const hasActivePanelContent =
    !isSoundMode &&
    !scanEnabled &&
    (selectedOrganIds.length > 0 ||
      inspectorPanelOpen ||
      !hiddenSystems.includes("reproductive") ||
      !hiddenSystems.includes("renal") ||
      !hiddenSystems.includes("lymphatic"));

  // ── Refs for 60fps zero-re-render camera animations ──────────────────────
  const desiredTarget = useRef(new THREE.Vector3());
  const desiredPosition = useRef(new THREE.Vector3());
  const tweenState = useRef<{
    active: boolean;
    mode: "target" | "both";
    elapsed: number;
    duration: number;
    startTarget: THREE.Vector3;
    startPos: THREE.Vector3;
  }>({
    active: false,
    mode: "both",
    elapsed: 0,
    duration: CAMERA_LIMITS.focusTweenDurationS,
    startTarget: new THREE.Vector3(),
    startPos: new THREE.Vector3(),
  });

  const orientOrbit = useRef<{
    active: boolean;
    elapsed: number;
    duration: number;
    startRadius: number;
    endRadius: number;
    startPhi: number;
    endPhi: number;
    startTheta: number;
    deltaTheta: number;
    target: THREE.Vector3;
  }>({
    active: false,
    elapsed: 0,
    duration: CAMERA_LIMITS.presetTweenDurationS,
    startRadius: 1.5,
    endRadius: 1.5,
    startPhi: Math.PI * 0.5,
    endPhi: Math.PI * 0.5,
    startTheta: 0,
    deltaTheta: 0,
    target: new THREE.Vector3(),
  });

  // Smooth ~250ms setViewOffset animation state (in pixels)
  const viewOffsetAnim = useRef<{
    currentX: number;
    currentY: number;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    elapsed: number;
    active: boolean;
  }>({
    currentX: 0,
    currentY: 0,
    startX: 0,
    startY: 0,
    targetX: 0,
    targetY: 0,
    elapsed: 0,
    active: false,
  });

  // Mobile 1-finger fling inertia angular velocity (rad/s)
  const flingVelocity = useRef<{ dTheta: number; dPhi: number }>({ dTheta: 0, dPhi: 0 });
  const shiftHeldRef = useRef(false);

  const lastSeq = useRef(-1);
  const lastViewpointSeq = useRef(-1);
  const framedRadius = useRef(0);
  const lastZoomScale = useRef(0.86);
  const lastScaleCheckAt = useRef(0);

  const canonicalFullBodyBox = useMemo(
    () => new THREE.Box3(new THREE.Vector3(-0.28, 0.0, -0.16), new THREE.Vector3(0.28, 1.73, 0.16)),
    [],
  );

  // ── Compute target setViewOffset whenever panels or viewport change ──────
  useEffect(() => {
    if (size.width <= 0 || size.height <= 0) return;

    let nextOffsetX = 0;
    let nextOffsetY = 0;

    if (scanEnabled) {
      nextOffsetX = 0;
      nextOffsetY = 0;
    } else if (isSoundMode) {
      nextOffsetX = -size.width * 0.24;
      nextOffsetY = 0;
    } else {
      const insets = useAtlasLayout.getState().getFreeViewportInsets(hasActivePanelContent);
      // Shift model horizontally into center of [insets.left .. width - insets.right]
      const rawX = (insets.right - insets.left) * 0.5;
      // Shift model vertically into center of [insets.top .. height - insets.bottom]
      const rawY = (insets.bottom - insets.top) * 0.5;

      // Clamp to <= 32% of viewport dimension so model stays comfortably visible
      nextOffsetX = THREE.MathUtils.clamp(rawX, -size.width * 0.32, size.width * 0.32);
      nextOffsetY = THREE.MathUtils.clamp(rawY, -size.height * 0.30, size.height * 0.32);
    }

    const anim = viewOffsetAnim.current;
    if (
      Math.abs(anim.targetX - nextOffsetX) > 0.5 ||
      Math.abs(anim.targetY - nextOffsetY) > 0.5
    ) {
      anim.startX = anim.currentX;
      anim.startY = anim.currentY;
      anim.targetX = nextOffsetX;
      anim.targetY = nextOffsetY;
      anim.elapsed = 0;
      anim.active = true;
      invalidate();
    }
  }, [
    isSoundMode,
    scanEnabled,
    hasActivePanelContent,
    breakpoint,
    isLandscapePhone,
    leftPanel,
    rightPanel,
    mobileSheet,
    size.width,
    size.height,
    invalidate,
  ]);

  // Clear projection offset cleanly on unmount
  useEffect(() => {
    const perspective = camera as THREE.PerspectiveCamera;
    return () => {
      perspective.clearViewOffset();
      perspective.updateProjectionMatrix();
    };
  }, [camera]);

  // Helper to start a smooth cubic-eased camera tween
  const startTween = useCallback(
    (mode: "target" | "both", durationS: number) => {
      const orbit = controls.current;
      if (!orbit) return;
      orientOrbit.current.active = false;
      flingVelocity.current.dTheta = 0;
      flingVelocity.current.dPhi = 0;
      tweenState.current = {
        active: true,
        mode,
        elapsed: 0,
        duration: durationS,
        startTarget: orbit.target.clone(),
        startPos: camera.position.clone(),
      };
      invalidate();
    },
    [camera, invalidate],
  );

  // ── Initial full-body framing ────────────────────────────────────────────
  useEffect(() => {
    if (!bounds || bounds.isEmpty()) {
      framedRadius.current = 0;
      return;
    }
    if (useScanStore.getState().enabled || (isolatedOrganIds && isolatedOrganIds.length > 0)) {
      return;
    }
    const activeBox = bounds.max.y - bounds.min.y > 1.2 ? bounds : canonicalFullBodyBox;
    const centre = activeBox.getCenter(new THREE.Vector3());
    const boxSize = activeBox.getSize(new THREE.Vector3());
    const radius = Math.max(boxSize.x, boxSize.y, boxSize.z, 1.7) * 0.48;
    if (framedRadius.current > 0 && radius <= framedRadius.current * 1.25) return;

    const isFirstFrame = framedRadius.current === 0;
    framedRadius.current = radius;

    const perspective = camera as THREE.PerspectiveCamera;
    const aspect =
      size.width > 0 && size.height > 0 ? size.width / size.height : perspective.aspect || 1;
    const distance = framingDistance(radius, perspective.fov, Math.max(aspect, 0.55));
    const initTopBarOffset = 0.0;

    desiredTarget.current.set(centre.x, centre.y + initTopBarOffset, centre.z);
    desiredPosition.current.set(centre.x, centre.y + initTopBarOffset, centre.z + distance * 1.12);

    if (isFirstFrame) {
      camera.position.copy(desiredPosition.current);
    } else {
      startTween("both", 0.55);
    }

    perspective.near = 0.015;
    perspective.far = Math.max(distance * 8, 14);
    perspective.updateProjectionMatrix();

    const orbit = controls.current;
    if (orbit) {
      if (isFirstFrame) orbit.target.copy(desiredTarget.current);
      orbit.minDistance = Math.max(finestDetail * 2.0, CAMERA_LIMITS.minDistance);
      orbit.maxDistance = Math.min(Math.max(distance * 1.3, 2.5), CAMERA_LIMITS.maxDistance);
      orbit.update();
    }
    invalidate();
  }, [
    bounds,
    camera,
    finestDetail,
    size.width,
    size.height,
    isolatedOrganIds,
    canonicalFullBodyBox,
    startTween,
    invalidate,
  ]);

  // ── Focus-zoom on structure (~600ms smooth transition into free area) ───
  useEffect(() => {
    if (!focusRequest || focusRequest.seq === lastSeq.current) return;
    const orbit = controls.current;
    const centre = centres.get(focusRequest.organId);
    if (!centre || !orbit) return;
    lastSeq.current = focusRequest.seq;

    desiredTarget.current.copy(centre);
    const offset = offsets.get(focusRequest.organId);
    if (offset) desiredTarget.current.add(offset);

    // If organ has a known bounding box, compute a comfortable focus distance
    const organBox = boxes.current.get(focusRequest.organId);
    if (organBox && !organBox.isEmpty()) {
      const bSize = organBox.getSize(new THREE.Vector3());
      const radius = Math.max(bSize.x, bSize.y, bSize.z, 0.08) * 0.85;
      const perspective = camera as THREE.PerspectiveCamera;
      const insets = useAtlasLayout.getState().getFreeViewportInsets(true);
      const freeW = Math.max(size.width - insets.left - insets.right, 160);
      const freeH = Math.max(size.height - insets.top - insets.bottom, 160);
      const freeAspect = freeW / freeH;
      const idealDist = THREE.MathUtils.clamp(
        framingDistance(radius, perspective.fov, freeAspect) * 1.35,
        orbit.minDistance * 1.15,
        Math.min(orbit.maxDistance, 1.85),
      );
      const curDir = camera.position.clone().sub(orbit.target);
      const curDist = curDir.length();
      if (curDist > 1e-4) {
        curDir.normalize();
      } else {
        curDir.set(0, 0.08, 1).normalize();
      }
      // Only zoom closer if currently further than ideal focus distance
      const nextDist = Math.min(curDist, idealDist);
      desiredPosition.current.copy(desiredTarget.current).addScaledVector(curDir, nextDist);
      startTween("both", CAMERA_LIMITS.focusTweenDurationS);
    } else {
      startTween("target", CAMERA_LIMITS.focusTweenDurationS);
    }
  }, [focusRequest, centres, offsets, boxes, camera, size.width, size.height, startTween]);

  // ── Viewpoint requests: Dolly, Preset Orient (~500ms), Frame/Fit ────────
  useEffect(() => {
    const orbit = controls.current;
    if (!viewpoint || !orbit || viewpoint.seq === lastViewpointSeq.current) return;
    lastViewpointSeq.current = viewpoint.seq;

    const perspective = camera as THREE.PerspectiveCamera;
    const offsetFrom = camera.position.clone().sub(orbit.target);
    const distance = offsetFrom.length();

    if (viewpoint.kind === "dolly") {
      const next = THREE.MathUtils.clamp(
        distance * viewpoint.factor,
        orbit.minDistance,
        orbit.maxDistance,
      );
      desiredTarget.current.copy(orbit.target);
      desiredPosition.current
        .copy(orbit.target)
        .add(offsetFrom.normalize().multiplyScalar(next));
      startTween("both", 0.24);
    } else if (viewpoint.kind === "orient" || viewpoint.kind === "scan") {
      // Smooth ~500ms spherical tween preserving target & zoom
      const safeDist = Math.max(distance, 0.25);
      const startSph = new THREE.Spherical().setFromVector3(
        offsetFrom.lengthSq() > 1e-6 ? offsetFrom : new THREE.Vector3(0, 0, safeDist),
      );
      const targetDir = (
        viewpoint.kind === "scan"
          ? scanStance()
          : viewDirection(viewpoint.view, leftSign)
      )
        .clone()
        .normalize();
      const endSph = new THREE.Spherical().setFromVector3(targetDir.multiplyScalar(safeDist));
      endSph.phi = THREE.MathUtils.clamp(
        endSph.phi,
        CAMERA_LIMITS.minPolarAngle,
        CAMERA_LIMITS.maxPolarAngle,
      );

      let dTheta = endSph.theta - startSph.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      if (Math.abs(Math.abs(dTheta) - Math.PI) < 0.08) {
        dTheta = Math.PI;
      }

      tweenState.current.active = false;
      flingVelocity.current.dTheta = 0;
      flingVelocity.current.dPhi = 0;
      orientOrbit.current = {
        active: true,
        elapsed: 0,
        duration: CAMERA_LIMITS.presetTweenDurationS,
        startRadius: startSph.radius,
        endRadius: endSph.radius,
        startPhi: startSph.phi,
        endPhi: endSph.phi,
        startTheta: startSph.theta,
        deltaTheta: dTheta,
        target: orbit.target.clone(),
      };
      invalidate();
    } else {
      // Frame / Fit selected structure, region, or whole model into the FREE unobstructed area
      orientOrbit.current.active = false;
      const curState = useSceneStore.getState();
      const curRegion = curState.mobileBodyRegion;
      const curSel = curState.selectedOrganIds;
      const hasIsolated =
        Boolean(isolatedOrganIds && isolatedOrganIds.length > 0) || curRegion !== "all";
      const fullBodyRef =
        bounds && !bounds.isEmpty() && bounds.max.y - bounds.min.y > 1.2
          ? bounds
          : canonicalFullBodyBox;

      let framing: THREE.Box3 | null = null;
      if (!scanEnabled && !heartEnabled && curSel.length > 0 && curRegion === "all" && !isolatedOrganIds) {
        framing = studyEnvelope(curSel, boxes.current);
      }
      if (!framing) {
        const hasOuterBodyNow = !curState.hiddenSystems.includes("skeletal");
        const targetIds =
          isolatedOrganIds ??
          (!hasOuterBodyNow && foregroundOrganIds.length > 0
            ? foregroundOrganIds
            : boxes.current.keys());
        framing =
          !hasIsolated && hasOuterBodyNow
            ? fullBodyRef.clone()
            : (studyEnvelope(targetIds, boxes.current) ?? fullBodyRef.clone());
      } else {
        framing = framing.clone();
      }

      if (curRegion === "head_neck" && !scanEnabled && !heartEnabled) {
        framing.min.y = Math.max(framing.min.y, 1.385);
        framing.min.x = Math.max(framing.min.x, -0.145);
        framing.max.x = Math.min(framing.max.x, 0.145);
      } else if (curRegion === "trunk" && !scanEnabled && !heartEnabled) {
        framing.max.y = Math.min(framing.max.y, 1.445);
        framing.min.y = Math.max(framing.min.y, 0.80);
      }

      const centre = framing.getCenter(new THREE.Vector3());
      const boxSize = framing.getSize(new THREE.Vector3());
      const insets = useAtlasLayout.getState().getFreeViewportInsets(hasActivePanelContent);
      const freeW = Math.max(size.width - insets.left - insets.right, 160);
      const freeH = Math.max(size.height - insets.top - insets.bottom, 160);
      const freeAspect = freeW / freeH;

      // Scale distance gently to account for reduced free area fraction
      const widthFrac = size.width > 0 ? Math.max(freeW / size.width, 0.45) : 1;
      const heightFrac = size.height > 0 ? Math.max(freeH / size.height, 0.45) : 1;
      const areaComp = 1 / Math.min(widthFrac, heightFrac);
      const safeAreaComp = THREE.MathUtils.clamp(areaComp, 1.0, 1.45);

      const radius =
        Math.max(boxSize.x, boxSize.y, boxSize.z, 0.12) *
        (heartEnabled ? 0.68 : 0.48);

      const scanScale = scanEnabled ? (isMobileCanvas ? 1.18 : 1.12) : heartEnabled ? 1.38 : 1.05;
      const targetDist = THREE.MathUtils.clamp(
        framingDistance(radius, perspective.fov, freeAspect) * scanScale,
        orbit.minDistance,
        orbit.maxDistance,
      );

      desiredTarget.current.copy(centre);
      const dir = scanEnabled
        ? new THREE.Vector3(0.22, 0.25, 0.94).normalize()
        : isSoundMode
          ? new THREE.Vector3(0, 0.04, 1).normalize()
          : offsetFrom.lengthSq() > 1e-6
            ? offsetFrom.normalize()
            : new THREE.Vector3(0, 0.06, 1).normalize();

      desiredPosition.current.copy(centre).addScaledVector(dir, targetDist);
      if (scanEnabled || isSoundMode) {
        orbit.target.copy(centre);
        camera.position.copy(desiredPosition.current);
        orbit.update();
        invalidate();
      } else {
        startTween("both", CAMERA_LIMITS.presetTweenDurationS);
      }
    }
  }, [
    viewpoint,
    camera,
    isolatedOrganIds,
    foregroundOrganIds,
    hasGhostSkeleton,
    leftSign,
    boxes,
    bounds,
    canonicalFullBodyBox,
    scanEnabled,
    heartEnabled,
    isSoundMode,
    isMobileCanvas,
    hasActivePanelContent,
    size.width,
    size.height,
    startTween,
    invalidate,
  ]);

  // Atomic Reset (Anterior + Full Model) & Fit listener for ViewportControls buttons and R/F keys
  useEffect(() => {
    const onCameraAction = (ev: Event) => {
      const action = (ev as CustomEvent<{ action?: "fit" | "reset" }>).detail?.action;
      const orbit = controls.current;
      if (!action || !orbit || !("fov" in camera)) return;
      const perspective = camera as THREE.PerspectiveCamera;
      orientOrbit.current.active = false;
      flingVelocity.current.dTheta = 0; flingVelocity.current.dPhi = 0;
      const curState = useSceneStore.getState();
      const curRegion = curState.mobileBodyRegion;
      const curSel = curState.selectedOrganIds;
      const fullBodyRef = bounds && !bounds.isEmpty() && bounds.max.y - bounds.min.y > 1.2 ? bounds : canonicalFullBodyBox;
      let framing: THREE.Box3 | null = action === "fit" && curSel.length > 0 && !scanEnabled && !heartEnabled ? studyEnvelope(curSel, boxes.current) : null;
      if (!framing) {
        if (isolatedOrganIds && isolatedOrganIds.length > 0) framing = studyEnvelope(isolatedOrganIds, boxes.current) ?? fullBodyRef.clone();
        else if (curRegion !== "all") framing = studyEnvelope(foregroundOrganIds.length > 0 ? foregroundOrganIds : boxes.current.keys(), boxes.current) ?? fullBodyRef.clone();
        else framing = fullBodyRef.clone();
      } else { framing = framing.clone(); }
      const centre = framing.getCenter(new THREE.Vector3());
      const boxSize = framing.getSize(new THREE.Vector3());
      const insets = useAtlasLayout.getState().getFreeViewportInsets(hasActivePanelContent);
      const freeAspect = Math.max(size.width - insets.left - insets.right, 160) / Math.max(size.height - insets.top - insets.bottom, 160);
      const isSingleSel = action === "fit" && curSel.length > 0;
      const radius = Math.max(boxSize.x, boxSize.y, boxSize.z, isSingleSel ? 0.06 : 0.14) * (isSingleSel ? 0.62 : 0.50);
      const targetDist = THREE.MathUtils.clamp(framingDistance(radius, perspective.fov, freeAspect) * 1.06, orbit.minDistance, orbit.maxDistance);
      const offsetFrom = camera.position.clone().sub(orbit.target);
      const dir = action === "reset" ? new THREE.Vector3(0, 0.04, 1).normalize() : offsetFrom.lengthSq() > 1e-6 ? offsetFrom.normalize() : new THREE.Vector3(0, 0.04, 1).normalize();
      desiredTarget.current.copy(centre);
      desiredPosition.current.copy(centre).addScaledVector(dir, targetDist);
      startTween("both", CAMERA_LIMITS.presetTweenDurationS);
    };
    window.addEventListener("atlas-camera-action", onCameraAction);
    return () => window.removeEventListener("atlas-camera-action", onCameraAction);
  }, [camera, bounds, boxes, canonicalFullBodyBox, isolatedOrganIds, foregroundOrganIds, scanEnabled, heartEnabled, hasActivePanelContent, size.width, size.height, startTween]);

  // ── Unified Pointer Events (Mobile fling inertia + Shift+Left Pan) ───────
  useEffect(() => {
    const dom = gl.domElement;
    if (!dom) return;

    const pointers = new Map<number, { x: number; y: number; t: number; vx: number; vy: number }>();

    const onPointerDown = (e: PointerEvent) => {
      if (isSoundMode || scanEnabled) return;
      flingVelocity.current.dTheta = 0;
      flingVelocity.current.dPhi = 0;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0 });
    };

    const onPointerMove = (e: PointerEvent) => {
      const rec = pointers.get(e.pointerId);
      if (!rec) return;
      const now = performance.now();
      const dt = Math.max(now - rec.t, 8);
      const vx = (e.clientX - rec.x) / dt;
      const vy = (e.clientY - rec.y) / dt;
      rec.x = e.clientX;
      rec.y = e.clientY;
      rec.t = now;
      rec.vx = rec.vx * 0.4 + vx * 0.6;
      rec.vy = rec.vy * 0.4 + vy * 0.6;
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      const rec = pointers.get(e.pointerId);
      const wasSingleTouch = pointers.size === 1 && e.pointerType === "touch";
      pointers.delete(e.pointerId);

      // Apply subtle fling inertia on 1-finger touch release
      if (wasSingleTouch && rec && !isSoundMode && !scanEnabled) {
        const speed = Math.hypot(rec.vx, rec.vy);
        if (speed > 0.22 && performance.now() - rec.t < 90) {
          flingVelocity.current.dTheta = THREE.MathUtils.clamp(-rec.vx * 2.4, -3.5, 3.5);
          flingVelocity.current.dPhi = THREE.MathUtils.clamp(-rec.vy * 1.8, -2.5, 2.5);
          invalidate();
        }
      }
    };

    // Prevent browser native pinch-zoom / scroll on 2-finger canvas gestures
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    // Shift + Left-drag = Pan on desktop
    const onKeyDownShift = (e: KeyboardEvent) => {
      if (e.key === "Shift" && !shiftHeldRef.current) {
        shiftHeldRef.current = true;
        if (controls.current) {
          controls.current.mouseButtons.LEFT = THREE.MOUSE.PAN;
        }
      }
    };
    const onKeyUpShift = (e: KeyboardEvent) => {
      if (e.key === "Shift" && shiftHeldRef.current) {
        shiftHeldRef.current = false;
        if (controls.current) {
          controls.current.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
        }
      }
    };

    dom.addEventListener("pointerdown", onPointerDown, { passive: true });
    dom.addEventListener("pointermove", onPointerMove, { passive: true });
    dom.addEventListener("pointerup", onPointerUpOrCancel, { passive: true });
    dom.addEventListener("pointercancel", onPointerUpOrCancel, { passive: true });
    dom.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("keydown", onKeyDownShift);
    window.addEventListener("keyup", onKeyUpShift);

    return () => {
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUpOrCancel);
      dom.removeEventListener("pointercancel", onPointerUpOrCancel);
      dom.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKeyDownShift);
      window.removeEventListener("keyup", onKeyUpShift);
    };
  }, [gl, isSoundMode, scanEnabled, invalidate]);

  // ── Keyboard Controls (Arrows=orbit, WASD=pan, +/-=zoom, F=fit, R=reset, Esc=clear, ?=help) ──
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isSoundMode || scanEnabled) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const orbit = controls.current;
      if (!orbit) return;

      // ? -> Toggle keyboard shortcuts popover
      if (e.key === "?") {
        useAtlasLayout.getState().toggleShortcuts();
        e.preventDefault();
        return;
      }

      // Esc -> Clear selection & hide mobile sheet
      if (e.key === "Escape") {
        if (useAtlasLayout.getState().shortcutsOpen) {
          useAtlasLayout.getState().setShortcutsOpen(false);
        } else {
          useSceneStore.getState().clearSelection();
          useAtlasLayout.getState().setMobileSheet("hidden");
        }
        return;
      }

      const lower = e.key.toLowerCase();

      // R -> Reset view (Anterior + full body fit atomically)
      if (lower === "r") {
        window.dispatchEvent(new CustomEvent("atlas-camera-action", { detail: { action: "reset" } }));
        useAtlasLayout.getState().setActivePreset("anterior");
        e.preventDefault();
        return;
      }

      // F -> Frame selected or whole model
      if (lower === "f") {
        window.dispatchEvent(new CustomEvent("atlas-camera-action", { detail: { action: "fit" } }));
        e.preventDefault();
        return;
      }

      // + / - -> Zoom
      if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd") {
        useSceneStore.getState().dollyView(DOLLY_IN);
        e.preventDefault();
        return;
      }
      if (e.key === "-" || e.key === "_" || e.code === "NumpadSubtract") {
        useSceneStore.getState().dollyView(DOLLY_OUT);
        e.preventDefault();
        return;
      }

      // Arrow keys -> Smooth incremental orbit
      if (
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight" ||
        e.key === "ArrowUp" ||
        e.key === "ArrowDown"
      ) {
        e.preventDefault();
        const step = 0.14;
        const offset = camera.position.clone().sub(orbit.target);
        const sph = new THREE.Spherical().setFromVector3(offset);
        if (e.key === "ArrowLeft") sph.theta -= step;
        if (e.key === "ArrowRight") sph.theta += step;
        if (e.key === "ArrowUp") sph.phi = Math.max(CAMERA_LIMITS.minPolarAngle, sph.phi - step);
        if (e.key === "ArrowDown") sph.phi = Math.min(CAMERA_LIMITS.maxPolarAngle, sph.phi + step);
        sph.makeSafe();
        camera.position.setFromSpherical(sph).add(orbit.target);
        orbit.update();
        useAtlasLayout.getState().clearActivePreset();
        invalidate();
        return;
      }

      // W / A / S / D -> Screen-space Pan
      if (lower === "w" || lower === "a" || lower === "s" || lower === "d") {
        e.preventDefault();
        const dist = camera.position.distanceTo(orbit.target);
        const panStep = Math.max(dist * 0.06, 0.03);
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
        const delta = new THREE.Vector3();
        if (lower === "a") delta.addScaledVector(right, -panStep);
        if (lower === "d") delta.addScaledVector(right, panStep);
        if (lower === "w") delta.addScaledVector(up, panStep);
        if (lower === "s") delta.addScaledVector(up, -panStep);
        orbit.target.add(delta);
        camera.position.add(delta);
        orbit.update();
        invalidate();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [camera, isSoundMode, scanEnabled, invalidate]);

  // ── Soft Pan Target Clamping ─────────────────────────────────────────────
  const clampOrbitTarget = useCallback(
    (orbit: OrbitControlsImpl) => {
      if (!orbit || !orbit.target || !camera || scanEnabled || heartEnabled) return;
      const hasIso = Boolean(isolatedOrganIds && isolatedOrganIds.length > 0);
      const activeBox = hasIso
        ? (studyEnvelope(isolatedOrganIds!, boxes.current) ?? bounds ?? canonicalFullBodyBox)
        : bounds && !bounds.isEmpty() && bounds.max.y - bounds.min.y > 1.2
          ? bounds
          : canonicalFullBodyBox;
      const bCentre = activeBox.getCenter(new THREE.Vector3());
      const bSize = activeBox.getSize(new THREE.Vector3());

      const maxX = Math.max(bSize.x * 0.75, 0.45);
      const maxY = Math.max(bSize.y * 0.60, 0.55);
      const maxZ = Math.max(bSize.z * 0.75, 0.45);

      const cx = THREE.MathUtils.clamp(orbit.target.x, bCentre.x - maxX, bCentre.x + maxX);
      const cy = THREE.MathUtils.clamp(orbit.target.y, bCentre.y - maxY, bCentre.y + maxY);
      const cz = THREE.MathUtils.clamp(orbit.target.z, bCentre.z - maxZ, bCentre.z + maxZ);

      if (
        Math.abs(cx - orbit.target.x) > 1e-5 ||
        Math.abs(cy - orbit.target.y) > 1e-5 ||
        Math.abs(cz - orbit.target.z) > 1e-5
      ) {
        const dx = cx - orbit.target.x;
        const dy = cy - orbit.target.y;
        const dz = cz - orbit.target.z;
        orbit.target.set(cx, cy, cz);
        camera.position.x += dx;
        camera.position.y += dy;
        camera.position.z += dz;
      }
    },
    [bounds, boxes, canonicalFullBodyBox, isolatedOrganIds, scanEnabled, heartEnabled, camera],
  );

  // ── 60fps Frame Loop (all state in refs, zero React re-renders) ──────────
  useFrame(({ clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const orbit = controls.current;
    if (!orbit) return;

    // 1. Animate setViewOffset smoothly (~250ms cubic ease-out)
    const vo = viewOffsetAnim.current;
    if (vo.active && size.width > 0 && size.height > 0) {
      vo.elapsed += delta;
      const t = Math.min(1, vo.elapsed / CAMERA_LIMITS.viewOffsetDurationS);
      const easeOut = 1 - Math.pow(1 - t, 3);
      vo.currentX = THREE.MathUtils.lerp(vo.startX, vo.targetX, easeOut);
      vo.currentY = THREE.MathUtils.lerp(vo.startY, vo.targetY, easeOut);

      const perspective = camera as THREE.PerspectiveCamera;
      if (Math.abs(vo.currentX) < 0.25 && Math.abs(vo.currentY) < 0.25 && t >= 1) {
        vo.currentX = 0;
        vo.currentY = 0;
        perspective.clearViewOffset();
      } else {
        perspective.setViewOffset(
          size.width,
          size.height,
          vo.currentX,
          vo.currentY,
          size.width,
          size.height,
        );
      }
      perspective.updateProjectionMatrix();

      if (t >= 1) {
        vo.active = false;
      } else {
        invalidate();
      }
    }

    // 2. Apply mobile 1-finger fling inertia decay
    const fv = flingVelocity.current;
    if (Math.abs(fv.dTheta) > 0.004 || Math.abs(fv.dPhi) > 0.004) {
      const offset = camera.position.clone().sub(orbit.target);
      const sph = new THREE.Spherical().setFromVector3(offset);
      sph.theta += fv.dTheta * delta;
      sph.phi = THREE.MathUtils.clamp(
        sph.phi + fv.dPhi * delta,
        CAMERA_LIMITS.minPolarAngle,
        CAMERA_LIMITS.maxPolarAngle,
      );
      sph.makeSafe();
      camera.position.setFromSpherical(sph).add(orbit.target);
      orbit.update();

      const decay = Math.exp(-CAMERA_LIMITS.flingFriction * delta);
      fv.dTheta *= decay;
      fv.dPhi *= decay;
      if (Math.abs(fv.dTheta) <= 0.004 && Math.abs(fv.dPhi) <= 0.004) {
        fv.dTheta = 0;
        fv.dPhi = 0;
      } else {
        invalidate();
      }
    }

    clampOrbitTarget(orbit);

    // 3. Throttled zoom scale readout for 3D callout labels
    const now = clock.getElapsedTime();
    if (now - lastScaleCheckAt.current >= 0.22) {
      lastScaleCheckAt.current = now;
      if (!isMobileCanvas) {
        if (lastZoomScale.current !== 1) {
          lastZoomScale.current = 1;
          useInspector3DStore.getState().setPanelZoomScale(1);
        }
      } else {
        const d = camera.position.distanceTo(orbit.target);
        const norm = THREE.MathUtils.clamp((d - 0.32) / 1.15, 0, 1);
        const nextScale = Number((0.66 + norm * 0.24).toFixed(2));
        if (Math.abs(nextScale - lastZoomScale.current) >= 0.03) {
          lastZoomScale.current = nextScale;
          useInspector3DStore.getState().setPanelZoomScale(nextScale);
        }
      }
    }

    // 4. Spherical preset view tween (~500ms)
    if (orientOrbit.current.active) {
      const st = orientOrbit.current;
      st.elapsed += delta;
      const u = Math.min(1, st.elapsed / st.duration);
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const sph = new THREE.Spherical(
        THREE.MathUtils.lerp(st.startRadius, st.endRadius, ease),
        THREE.MathUtils.lerp(st.startPhi, st.endPhi, ease),
        st.startTheta + st.deltaTheta * ease,
      );
      sph.makeSafe();
      orbit.target.copy(st.target);
      camera.position.setFromSpherical(sph).add(st.target);
      orbit.update();
      if (u >= 1) {
        st.active = false;
      } else {
        invalidate();
      }
      return;
    }

    // 5. Smooth focus / frame / dolly tween (~600ms / ~500ms)
    if (tweenState.current.active) {
      const tw = tweenState.current;
      tw.elapsed += delta;
      const u = Math.min(1, tw.elapsed / tw.duration);
      const ease = 1 - Math.pow(1 - u, 3);
      orbit.target.lerpVectors(tw.startTarget, desiredTarget.current, ease);
      if (tw.mode === "both") {
        camera.position.lerpVectors(tw.startPos, desiredPosition.current, ease);
      }
      clampOrbitTarget(orbit);
      orbit.update();
      if (u >= 1) {
        orbit.target.copy(desiredTarget.current);
        if (tw.mode === "both") camera.position.copy(desiredPosition.current);
        orbit.update();
        tw.active = false;
      } else {
        invalidate();
      }
    }
  });

  return (
    <OrbitControls
      ref={controls}
      camera={camera}
      enabled={!isSoundMode && !scanEnabled}
      mouseButtons={{
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.PAN,
      }}
      touches={{
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      enableDamping
      dampingFactor={CAMERA_LIMITS.dampingFactor}
      rotateSpeed={isMobileCanvas ? 0.65 : 0.85}
      zoomSpeed={isMobileCanvas ? 1.0 : 1.05}
      panSpeed={0.85}
      minDistance={CAMERA_LIMITS.minDistance}
      maxDistance={CAMERA_LIMITS.maxDistance}
      minPolarAngle={CAMERA_LIMITS.minPolarAngle}
      maxPolarAngle={CAMERA_LIMITS.maxPolarAngle}
      zoomToCursor={false}
      screenSpacePanning
      enablePan
      makeDefault
      onChange={() => {
        if (controls.current) clampOrbitTarget(controls.current);
      }}
      onStart={() => {
        tweenState.current.active = false;
        orientOrbit.current.active = false;
        flingVelocity.current.dTheta = 0;
        flingVelocity.current.dPhi = 0;
        useAtlasLayout.getState().clearActivePreset();
      }}
    />
  );
}
