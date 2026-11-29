#!/usr/bin/env node
/**
 * Code Blue 3D Atlas — Asset Optimization & LOD Pipeline
 *
 * Generates three device tiers from source GLBs in `public/anatomy/`:
 *   1. `public/anatomy/lod0/*_lod0.glb`   — Ultra-fast first-render proxy (< 300 KB target)
 *   2. `public/anatomy/mobile/*.glb`      — Mobile-optimized tier (< 4 MB skeleton, < 3 MB per system)
 *   3. `public/anatomy/desktop/*.glb`     — Full HD compressed tier (meshopt + quantized)
 *
 * Prerequisites (install once on dev machine):
 *   npm i -D @gltf-transform/cli @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
 *   Optional (for KTX2 Basis Universal texture compression): install KTX-Software (`toktx` in PATH)
 *
 * Usage:
 *   node scripts/optimize-models.mjs
 *   node scripts/optimize-models.mjs --strict   (fails CI if any budget is exceeded)
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "public", "anatomy");
const OUT_LOD0 = path.join(SRC_DIR, "lod0");
const OUT_MOBILE = path.join(SRC_DIR, "mobile");
const OUT_DESKTOP = path.join(SRC_DIR, "desktop");
const STRICT = process.argv.includes("--strict");

/** Performance Budgets (bytes) — tweak here */
const BUDGETS = {
  lod0SkeletonBytes: 300 * 1024, // 300 KB
  mobileSkeletonBytes: 4 * 1024 * 1024, // 4 MB
  mobileOtherSystemBytes: 3 * 1024 * 1024, // 3 MB
};

function hasBinary(cmd) {
  try {
    execFileSync(cmd, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function runGltfTransform(args) {
  execFileSync("npx", ["--yes", "@gltf-transform/cli", ...args], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

function fmtSize(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function main() {
  if (!fs.existsSync(SRC_DIR)) {
    console.error(`Source directory not found: ${SRC_DIR}`);
    process.exit(1);
  }

  fs.mkdirSync(OUT_LOD0, { recursive: true });
  fs.mkdirSync(OUT_MOBILE, { recursive: true });
  fs.mkdirSync(OUT_DESKTOP, { recursive: true });

  const hasToktx = hasBinary("toktx");
  console.log(`\n=== Code Blue Atlas Asset Optimizer ===`);
  console.log(`KTX2 (toktx) available: ${hasToktx ? "YES (ETC1S/UASTC)" : "NO (WebP fallback)"}\n`);

  const glbs = fs
    .readdirSync(SRC_DIR)
    .filter((f) => f.endsWith(".glb") && fs.statSync(path.join(SRC_DIR, f)).isFile())
    .sort();

  const report = [];
  let budgetViolations = 0;

  for (const file of glbs) {
    const srcPath = path.join(SRC_DIR, file);
    const srcBytes = fs.statSync(srcPath).size;
    const isSkeleton = file.startsWith("skeletal_");

    // 1. Mobile Tier (error-bounded simplify 0.003 + quantize + meshopt + 1024px textures)
    const mobilePath = path.join(OUT_MOBILE, file);
    const mobileArgs = [
      "optimize",
      srcPath,
      mobilePath,
      "--compress",
      "meshopt",
      "--simplify",
      "true",
      "--simplify-ratio",
      isSkeleton ? "0.42" : "0.35",
      "--simplify-error",
      "0.003",
      "--texture-compress",
      hasToktx ? "ktx2" : "webp",
      "--texture-size",
      "1024",
    ];
    console.log(`[MOBILE] ${file} (${fmtSize(srcBytes)}) ...`);
    runGltfTransform(mobileArgs);
    const mobileBytes = fs.statSync(mobilePath).size;

    // 2. LOD0 Proxy (generated for skeleton first-render < 300 KB)
    let lod0Bytes = null;
    if (isSkeleton) {
      const lod0Name = file.replace(/\.glb$/i, "_lod0.glb");
      const lod0Path = path.join(OUT_LOD0, lod0Name);
      console.log(`[LOD0]   ${lod0Name} ...`);
      runGltfTransform([
        "optimize",
        srcPath,
        lod0Path,
        "--compress",
        "meshopt",
        "--simplify",
        "true",
        "--simplify-ratio",
        "0.12",
        "--simplify-error",
        "0.005",
        "--texture-compress",
        hasToktx ? "ktx2" : "webp",
        "--texture-size",
        "512",
      ]);
      lod0Bytes = fs.statSync(lod0Path).size;
      if (lod0Bytes > BUDGETS.lod0SkeletonBytes) {
        budgetViolations++;
        console.warn(`  ⚠ BUDGET EXCEEDED: ${lod0Name} is ${fmtSize(lod0Bytes)} > 300 KB`);
      }
    }

    // 3. Desktop Tier (meshopt + lossless quantize, 2048px textures)
    const desktopPath = path.join(OUT_DESKTOP, file);
    runGltfTransform([
      "optimize",
      srcPath,
      desktopPath,
      "--compress",
      "meshopt",
      "--simplify",
      "false",
      "--texture-compress",
      hasToktx ? "ktx2" : "webp",
      "--texture-size",
      "2048",
    ]);
    const desktopBytes = fs.statSync(desktopPath).size;

    const maxMobile = isSkeleton ? BUDGETS.mobileSkeletonBytes : BUDGETS.mobileOtherSystemBytes;
    if (mobileBytes > maxMobile) {
      budgetViolations++;
      console.warn(`  ⚠ BUDGET EXCEEDED: mobile/${file} is ${fmtSize(mobileBytes)} > ${fmtSize(maxMobile)}`);
    }

    report.push({
      file,
      before: fmtSize(srcBytes),
      lod0: lod0Bytes ? fmtSize(lod0Bytes) : "—",
      mobile: fmtSize(mobileBytes),
      desktop: fmtSize(desktopBytes),
      savedPct: `${Math.round((1 - mobileBytes / srcBytes) * 100)}%`,
    });
  }

  console.log("\n=== OPTIMIZATION SUMMARY ===");
  console.table(report);

  if (STRICT && budgetViolations > 0) {
    console.error(`\nFailed with ${budgetViolations} performance budget violation(s).`);
    process.exit(1);
  }
}

main();
