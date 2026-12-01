#!/usr/bin/env node
/**
 * 补丁注册表体检 / patch registry check
 *
 *   node scripts/check-patches.mjs            只查注册表结构（不需要宿主）
 *   node scripts/check-patches.mjs --live     顺带对当前安装跑一次 patchStatus
 *   node scripts/check-patches.mjs --json     机器可读输出
 *
 * 退出码：0 = 通过；1 = 有结构错误；2 = 注册表可用但宿主上有待清洗补丁（仅 --live）。
 */

import * as core from "../lib/core.js";

const args = new Set(process.argv.slice(2));
const wantLive = args.has("--live");
const wantJson = args.has("--json");

const errors = [];
const warns = [];
const fail = (msg) => errors.push(msg);
const warn = (msg) => warns.push(msg);

const patches = core.ALL_PATCHES;
const entries = patches.length;

// ── id 唯一性 ────────────────────────────────────────────────
const idList = [];
for (const p of patches) {
  const ids = Array.isArray(p.id) ? p.id : [p.id];
  if (!ids.length) fail(`patch 缺 id: ${p.name || "(unnamed)"}`);
  for (const id of ids) {
    if (!Number.isInteger(id) || id <= 0) fail(`patch id 非法: ${p.name || "?"} → ${String(id)}`);
    idList.push(id);
  }
}
const dupIds = [...new Set(idList.filter((v, i, a) => a.indexOf(v) !== i))];
if (dupIds.length) fail(`id 重复: ${dupIds.join(",")}`);

// ── 规则完整性 ──────────────────────────────────────────────
for (const p of patches) {
  const label = `#${Array.isArray(p.id) ? p.id.join("/") : p.id} ${p.name || "(unnamed)"}`;
  const reps = Array.isArray(p.replacements) ? p.replacements : [];
  const pats = Array.isArray(p.patterns) ? p.patterns : [];
  if (!reps.length && !pats.length) {
    fail(`${label}: 既没有 replacements 也没有 patterns`);
    continue;
  }
  reps.forEach((r, i) => {
    // pattern 允许字符串或 RegExp（applyReplacementsToText 两种都吃），其余一律算错。
    const patOk = (typeof r?.pattern === "string" && r.pattern.length > 0) || r?.pattern instanceof RegExp;
    if (!patOk) fail(`${label}: replacements[${i}].pattern 既不是非空字符串也不是 RegExp`);
    if (typeof r?.replace !== "string" && typeof r?.replace !== "function") {
      fail(`${label}: replacements[${i}].replace 既不是字符串也不是函数`);
    }
  });
  pats.forEach((s, i) => {
    if (typeof s !== "string" || !s) fail(`${label}: patterns[${i}] 不是非空字符串`);
  });
  const markers = [].concat(p.markers || [], p.marker || []);
  if (!markers.length) warn(`${label}: 没有 markers/marker，状态页只能靠文本比对`);
  if (typeof p.replace === "string" && !pats.length && !reps.length) fail(`${label}: 只有 replace 没有 patterns`);
  if (!p.file) fail(`${label}: 没有 file（目标包名）`);
  if (!p.layer) warn(`${label}: 没有 layer，状态页会显示空层`);
  if (typeof p.name !== "string" || !/^[A-Z0-9_]+$/.test(p.name)) warn(`${label}: name 不是大写蛇形`);
}

// ── 展示分组引用的 id 必须在注册表里 ────────────────────────
for (const [group, ids] of Object.entries(core.PATCH_DISPLAY_GROUPS || {})) {
  for (const id of ids) {
    if (!idList.includes(id)) fail(`展示分组 ${group} 引用了不存在的 id ${id}`);
  }
}

// ── 按层统计 ────────────────────────────────────────────────
const byLayer = new Map();
for (const p of patches) {
  const key = `${p.layer || "?"}/${p.layer_en || "?"}`;
  byLayer.set(key, (byLayer.get(key) || 0) + 1);
}

const report = {
  ok: errors.length === 0,
  entries,
  ids: idList.length,
  byLayer: Object.fromEntries(byLayer),
  errors,
  warnings: warns,
};

// ── 可选：对当前安装跑一次真实状态 ──────────────────────────
let live = null;
if (wantLive) {
  try {
    const state = await core.gatherState();
    const pending = patches
      .filter((p) => state.patch_status[p.id] === "pending")
      .map((p) => p.id);
    live = {
      surface: state.surface,
      ai_base: state.ai_base || "",
      registry: patches.length,
      applicable: state.patches_total,
      applied: state.patches_applied,
      pending: state.patches_pending,
      pending_ids: pending,
      na: state.patches_na,
      shim: { applicable: state.shim_applicable, reason: state.shim_reason || "", dir: state.shim_dir || "" },
    };
  } catch (e) {
    live = { error: String(e && e.message ? e.message : e) };
    warn(`--live 失败: ${live.error}`);
  }
}
report.live = live;

if (wantJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`dsh-purge-safe 注册表体检 / registry check — ${report.ok ? "PASS" : "FAIL"}`);
  console.log(`  条目 ${entries} · id ${idList.length} · 分组 ${Object.keys(core.PATCH_DISPLAY_GROUPS || {}).length}`);
  for (const [layer, n] of byLayer) console.log(`  · ${layer.padEnd(28)} ${n}`);
  if (errors.length) {
    console.log("  错误 / errors:");
    for (const e of errors) console.log(`    ✗ ${e}`);
  }
  if (warns.length) {
    console.log("  提示 / warnings:");
    for (const w of warns) console.log(`    · ${w}`);
  }
  if (live) {
    console.log("  实机 / live:");
    if (live.error) console.log(`    ✗ ${live.error}`);
    else {
      console.log(`    ${live.surface} · ${live.ai_base}`);
      console.log(`    已清洗 ${live.applied}/${live.applicable} · 待清洗 ${live.pending} · n/a ${live.na}`);
      console.log(`    shim ${live.shim.applicable ? live.shim.dir : `n/a (${live.shim.reason})`}`);
      if (live.pending_ids.length) console.log(`    待清洗 id: ${live.pending_ids.join(",")}`);
    }
  }
}

if (!report.ok) process.exit(1);
if (live && !live.error && live.pending > 0) process.exit(2);
