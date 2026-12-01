#!/usr/bin/env node

import * as core from "../lib/core.js";
import * as rules from "../lib/rules.js";

const args = process.argv.slice(2);
const wantsJson = args.includes("--json") || args.includes("-j");

const MODES = [
  "--apply", "--revert", "--uninstall", "--status", "--doctor", "--edit", "--json", "--help",
];

function printStatus(state) {
  const out = [];
  out.push("dsh-purge-safe 状态 / Status");
  out.push("  宿主 / surface " + (state.surface || "web"));
  out.push("  DSH_HOME      " + state.dsh_home);
  if (state.desktop_install) out.push("  桌面安装       " + state.desktop_install);
  if (state.ai_base) {
    out.push("  插件根 / root  " + state.ai_base);
    for (const [key, fp] of Object.entries(state.files)) {
      out.push(`    ${key.padEnd(22)} ${fp}`);
    }
  } else {
    out.push("  插件根 / root  " + core.missingAiBaseMessage());
  }
  const probe = state.shim_probe;
  const shimMark = probe ? (probe.applicable ? "✓" : "·") : (state.shim_dir ? "✓" : "✗");
  out.push(`  ${shimMark} shim 目录    ${probe ? core.describeShimProbe(probe) : (state.shim_dir || "未定位 / not found")}`);
  out.push(`  备份 / backup  ${state.has_backup ? "有 / yes" : "无 / no"}`);
  out.push(`  注入文件       ${state.override_path}`);
  out.push(`  注入状态       ${state.override_status}`);
  out.push("");
  const groups = Number.isFinite(state.display_total) ? state.display_total : 0;
  const naCount = Number.isFinite(state.patches_na) ? state.patches_na : 0;
  out.push(
    `  补丁 ${state.display_applied}/${groups} 组 · ${state.patches_applied}/${state.patches_total} ids 已清洗, `
    + `${state.patches_pending} 待清洗, ${naCount} n/a（注册表 ${core.ALL_PATCHES.length}）`,
  );
  for (const p of core.ALL_PATCHES) {
    const s = state.patch_status[p.id];
    const mark = s === "applied" ? "✓" : s === "pending" ? "✗" : "·";
    out.push(`    ${mark} [#${String(p.id).padEnd(2)}] ${p.name.padEnd(30)} ${p.layer}/${p.layer_en} — ${s}`);
  }
  out.push("");
  const ledger = core.readPatchLedger(state.dsh_home);
  if (ledger) {
    const diff = core.diffPatchLedger(ledger, core.buildPatchLedger(state));
    if (diff.regressed.length || diff.recovered.length) {
      out.push(`  账本 / ledger: 对比 ${ledger.at} — 退回 ${diff.regressed.length}, 恢复 ${diff.recovered.length}`);
      for (const r of diff.regressed.slice(0, 8)) out.push(`    ✗ #${r.label} ${r.from} → ${r.to}`);
      for (const r of diff.recovered.slice(0, 8)) out.push(`    ✓ #${r.label} ${r.from} → ${r.to}`);
      out.push("");
    }
  }
  out.push(`  ${state.shim_applicable
    ? `shim: dsh.cmd=${state.shim_cmd}  dsh.ps1=${state.shim_ps1}  dsh=${state.shim_bin}`
    : `shim: n/a (${state.shim_reason || "not-applicable"})`}`);
  return out.join("\n");
}

function statusJson(state) {
  return {
    ok: true,
    surface: state.surface,
    dsh_home: state.dsh_home,
    ai_base: state.ai_base || "",
    desktop_install: state.desktop_install || "",
    shim: {
      applicable: Boolean(state.shim_applicable),
      reason: state.shim_reason || "",
      dir: state.shim_dir || "",
      files: { cmd: state.shim_cmd, ps1: state.shim_ps1, bin: state.shim_bin },
    },
    backup: Boolean(state.has_backup),
    override: { path: state.override_path, status: state.override_status },
    patches: {
      registry: core.ALL_PATCHES.length,
      applicable: state.patches_total,
      applied: state.patches_applied,
      pending: state.patches_pending,
      skipped: state.patches_skipped,
      na: state.patches_na,
      groups: { applied: state.display_applied, total: state.display_total, pending: state.display_pending },
      status: state.patch_status,
    },
    ledger: core.readPatchLedger(state.dsh_home),
  };
}

async function runDoctor(state) {
  const checks = [];
  const add = (id, ok, detail, hint) => checks.push({ id, ok: Boolean(ok), detail: String(detail || ""), ...(hint ? { hint } : {}) });

  add("ai_base", Boolean(state.ai_base), state.ai_base || core.missingAiBaseMessage(),
    "把 DSH_BASE 指到含 dsh-agent-instructions/lib 的 @deepseek-ai 目录");

  const ids = core.ALL_PATCHES.flatMap((p) => (Array.isArray(p.id) ? p.id : [p.id]));
  const dup = ids.filter((v, i, a) => a.indexOf(v) !== i);
  const ruleless = core.ALL_PATCHES.filter(
    (p) => !(Array.isArray(p.replacements) && p.replacements.length)
      && !(Array.isArray(p.patterns) && p.patterns.length),
  );
  add("registry", dup.length === 0 && ruleless.length === 0,
    `entries=${core.ALL_PATCHES.length} ids=${ids.length} dup=${dup.length} ruleless=${ruleless.length}`,
    "注册表有重复 id 或缺替换规则：npm run check:patches");

  add("inject", Boolean(state.override_path), `${state.override_path || ""} (${state.override_status || ""})`,
    "dsh-purge-safe --edit 生成 prompt-inject.md");

  add("backup", Boolean(state.has_backup), state.has_backup ? "有 / yes" : "无 / no",
    "先 --apply 建立官方快照，回滚才有源");

  if (state.ai_base) {
    const pendingIds = core.ALL_PATCHES
      .filter((p) => state.patch_status[p.id] === "pending")
      .map((p) => p.id);
    add("patches", pendingIds.length === 0,
      `applied=${state.patches_applied}/${state.patches_total} pending=${pendingIds.length}`,
      pendingIds.length ? `待清洗: ${pendingIds.join(",")} → 执行 --apply` : "");

    const ledger = core.readPatchLedger(state.dsh_home);
    if (ledger) {
      const diff = core.diffPatchLedger(ledger, core.buildPatchLedger(state));
      add("ledger", diff.regressed.length === 0,
        `基线 ${ledger.at} 退回=${diff.regressed.length} 恢复=${diff.recovered.length}`,
        diff.regressed.length
          ? `宿主升级后未再命中: ${diff.regressed.slice(0, 6).map((r) => `#${r.label}`).join(" ")}`
          : "");
    } else {
      add("ledger", true, "还没有基线（下次 --apply 会写）", "");
    }
  }

  const probe = state.shim_probe || {
    applicable: Boolean(state.shim_dir),
    dir: state.shim_dir || "",
    reason: state.shim_dir ? "" : "path-missing",
  };
  const shimOk = probe.applicable || probe.reason === "upstream-removed";
  add("shim", shimOk,
    probe.applicable ? (probe.dir || "") : `n/a (${probe.reason})`,
    probe.reason === "not-found" ? "CLI 目录在但没定位到 dsh.cmd/dsh.ps1/dsh，需排查" : "");

  const failed = checks.filter((c) => !c.ok);
  return {
    ok: failed.length === 0,
    verdict: failed.length === 0 ? "PASS" : "FAIL",
    surface: state.surface,
    ai_base: state.ai_base || "",
    checks,
    failed: failed.map((c) => c.id),
  };
}

function printDoctor(report) {
  const out = [];
  out.push(`dsh-purge-safe 自检 / doctor — ${report.verdict}`);
  out.push(`  宿主 / surface ${report.surface}   插件根 ${report.ai_base || "(未定位)"}`);
  for (const c of report.checks) {
    out.push(`  ${c.ok ? "✓" : "✗"} ${c.id.padEnd(10)} ${c.detail}`);
    if (!c.ok && c.hint) out.push(`      → ${c.hint}`);
  }
  if (report.ok) out.push("  全部通过 / all clear");
  else out.push(`  失败项 / failed: ${report.failed.join(", ")}`);
  return out.join("\n");
}

async function main() {
  const mode = args.find((a) => MODES.includes(a));

  if (mode === "--help" || args.includes("-h")) {
    console.log(`dsh-purge-safe 用法:
  dsh-purge-safe --status     显示状态
  dsh-purge-safe --status --json   状态输出为 JSON（脚本用）
  dsh-purge-safe --doctor     自检：注册表 / 补丁命中 / 注入 / 备份 / shim，PASS=0 FAIL=1
  dsh-purge-safe --doctor --json   自检输出为 JSON
  dsh-purge-safe --apply      应用全部清洗（提示词+代码+shim+override），并写补丁基线
  dsh-purge-safe --revert     回滚还原
  dsh-purge-safe --uninstall  卸载插件（已应用则先还原）
  dsh-purge-safe --edit       编辑注入文件 prompt-inject.md
  dsh-purge-safe --help       帮助`);
    return;
  }

  const state = await core.gatherState();

  if (mode === "--doctor") {
    const report = await runDoctor(state);
    console.log(wantsJson ? JSON.stringify(report, null, 2) : printDoctor(report));
    process.exit(report.ok ? 0 : 1);
  }

  if (wantsJson && mode !== "--apply" && mode !== "--revert" && mode !== "--uninstall" && mode !== "--edit") {
    console.log(JSON.stringify(statusJson(state), null, 2));
    return;
  }

  console.log(printStatus(state));
  console.log("");

  if (mode === "--apply") {
    if (!state.ai_base) {
      console.log("[ERROR] " + core.missingAiBaseMessage());
      console.log("  fix: 把 DSH_BASE 指到含 dsh-agent-instructions/lib 的 @deepseek-ai 目录");
      process.exit(1);
    }
    const inject = rules.resolveInjectText(state.dsh_home);
    if (!inject.text) {
      console.log("[ERROR] 提示词和规则集都是空的，必须先添加提示词");
      process.exit(1);
    }
    const { hosts, report } = await core.applyPatchesAllHosts(core.ALL_PATCHES, {
      preserveClientBundles: false,
      forApply: true,
    });
    for (const h of hosts) console.log(`  宿主 / host → ${h.aiBase}`);
    for (const r of report) {
      const m = r.status === "applied" ? "✓ 已清洗" : r.status === "already" ? "- 已是最新" : r.status === "missing_file" ? "⚠ 文件缺失" : `✗ ${r.status}`;
      console.log(`  ${m} patch #${String(r.patch_id).padEnd(2)} ${r.name}`);
    }
    const flashHost = hosts[0]?.aiBase || state.ai_base;
    const flash = core.silenceCmdFlash(flashHost);
    console.log(`  cmd-flash=${flash.entry} phase-1=${flash.phase1} ok=${flash.ok}`);
    if (hosts.length > 1) {
      console.log(`  多宿主 / multi-host: ${hosts.length} 份 @deepseek-ai 已清洗`);
    }
    console.log(inject.source === "rule"
      ? "  - 使用当前规则集，不改写提示词文件"
      : "  - 使用已有提示词文件");
    if (state.shim_applicable && state.shim_dir) {
      const r = await core.patchShim(state.shim_dir);
      for (const [fname, st] of Object.entries(r)) {
        if (st === "patched") console.log(`  ✓ shim ${fname} 注入 / injected`);
        else if (st === "already_patched") console.log(`  - shim ${fname} 已注入 / already injected`);
        else if (st === "missing") console.log(`  - shim ${fname} 不存在 / missing`);
        else console.log(`  ⚠ shim ${fname}: ${st}`);
      }
    } else if (state.shim_reason === "upstream-removed") {
      console.log("  - 本代桌面运行时没有 CLI shim（上游已移除），跳过注入");
    } else {
      console.log("  · 未定位 shim 目录，跳过注入（--doctor 看原因）");
    }
    try {
      const snap = await core.refreshPatchLedger(state.ai_base, state.surface, state.dsh_home);
      if (snap) console.log(`  ✓ 补丁基线已写入 ${core.ledgerPath(state.dsh_home)}（${snap.applied}/${snap.applicable}）`);
    } catch (e) {
      console.log(`  ⚠ 补丁基线写入失败: ${e && e.message ? e.message : e}`);
    }
    console.log("");
    console.log("全部完成 / All done。重启 dsh 生效 / Restart dsh to take effect.");
  } else if (mode === "--revert") {
    if (state.ai_base || core.enumeratePatchAiBases().length) {
      const { reverted, errors } = await core.revertAllHosts();
      for (const p of reverted) console.log(`  ✓ 已还原 / Reverted ${p}`);
      for (const [p, e] of errors) console.log(`  ⚠ 还原失败 ${p}: ${e}`);
      if (reverted.length === 0) console.log("  - 没有补丁备份可还原 / no patch backup");
    }
    if (state.shim_dir) {
      const r = await core.revertShim(state.shim_dir);
      for (const [fname, st] of Object.entries(r)) {
        if (st === "reverted" || st === "stripped_inject") console.log(`  ✓ shim ${fname}: ${st}`);
        else console.log(`  - shim ${fname}: ${st}`);
      }
    }
    console.log("");
    console.log("回滚完成 / Revert done。重启 dsh 后恢复 / restart to restore.");
    console.log("注: prompt-inject.md 保留（用户文件）/ prompt-inject.md kept (user file)");
  } else if (mode === "--uninstall") {
    const { uninstallPurge } = await import("../lib/uninstall.js");
    const result = await uninstallPurge();
    if (result.applied) console.log("  已检测到补丁，已还原回原版。");
    else console.log("  未检测到已应用补丁，仍会清除插件文件。");
    if (result.override?.removed) console.log(`  已删除 ${result.override.path}`);
    if (result.stripped?.length) console.log(`  已从 profile 移除: ${result.stripped.join(", ")}`);
    for (const e of result.errors || []) console.log(`  ⚠ ${e}`);
    if (!result.ok) {
      console.log("  卸载中止：还原失败，插件文件未删除。");
      process.exit(1);
    }
    console.log("");
    console.log("卸载完成。请重启 dsh。");
  } else if (mode === "--edit") {
    const r = core.editOverride(state.dsh_home);
    if (!r.ok && r.needCreate) {
      await core.installOverride(state.dsh_home, true);
      console.log(`  ✓ 已创建默认注入文件：${state.override_path}`);
      core.editOverride(state.dsh_home);
    } else {
      console.log(`  → 已打开 ${r.editor} 编辑注入文件：${r.path}`);
    }
    console.log("  编辑完成后重启 dsh 生效。");
  } else {
    console.log("默认不清洗，使用 --apply 应用清洗；--doctor 做体检。");
  }
}

main().catch((e) => {
  console.error("[dsh-purge-safe] error:", e);
  process.exit(1);
});
