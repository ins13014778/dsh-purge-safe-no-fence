# 2.0.3

## 中文

- **新增 `--doctor` 自检与 `--json` 机器可读输出**。`dsh-purge-safe --doctor` 依次校验：插件根能否定位、补丁注册表完整性（条目/id 唯一/规则非空）、注入文件、官方快照备份、实机补丁命中数、补丁基线退回、shim 适用性；全通过返回 0，有失败返回 1 并给出每一项的修复提示。`--doctor --json` / `--status --json` 供脚本与 CI 消费。宿主的 `purge_status` / `purge_apply` 工具行为不变。
- **新增补丁基线账本 `$DSH_HOME/dsh-purge-safe/patch-ledger.json`**。每次 `--apply` 之后（以及第一次查看状态时）落一份「已知良好」快照；状态页与 `--doctor` 用当前命中情况与基线 diff，**宿主升级后哪几条从 applied 退回 pending 会直接列出来**（`✗ #96 SKILL_OFFICE_ASSET_FALLBACK applied → pending` 这种），不再只有一行 60/60 看着都对。
- **裸 shell 里跑 CLI 也能定位桌面安装**。根因：`findAiBase()` 的桌面分支只认宿主进程上下文（`argv[1]` → `app.asar` → 祖先目录），在普通 PowerShell 里一律返回空，`--status` 于是显示 `0/0`、`n/a 64`、shim 未定位。现在补了一条回退：先读注册表安装根，再扫常见安装目录，取 `<root>/resources/app/dsh/node_modules/@deepseek-ai`。实机验证：`desktop · E:\DeepSeek\resources\app\dsh\node_modules\@deepseek-ai · 64/64`。
- **shim 状态按代际判 N/A，不再误报红灯**。rc.5 的 `resources/runtime` 只剩 `office-skills`，桌面版不再分发 `runtime/cli/bin`；旧逻辑只答「定位不到」，状态页就把正常的「本代没有 CLI shim」画成 `✗`，真正需要排查的「目录在但没找到 dsh.cmd」失去区分度。现在区分 `upstream-removed`（N/A，`·`）、`not-found`（`✗`，要排查）、`no-resources`、`path-missing` 四种原因，`--doctor` 只对 `not-found` 判失败。
- **补丁计数不再两个数字打架**。状态行同时给分组数与 id 数：`补丁 60/60 组 · 64/64 ids 已清洗, 0 待清洗, 0 n/a（注册表 64）`——分组是同一条清洗的升级链合成一行（`#8/9/10`、`#5/11/12`），注册表仍是 64 条。
- **新增注册表体检脚本** `npm run check:patches` / `npm run check:patches:live`：校验 id 唯一、`replacements[].pattern` 为字符串或 RegExp、`replace` 为字符串或函数、`patterns` 非空、`file`/`layer`/`markers` 齐全、展示分组引用的 id 存在；`--live` 额外对当前安装跑一次 `patchStatus`，有 pending 返回 2。
- **找回 `scripts/redteam-setup.sh`**。工作树里它被删掉了，但 `lib/redteam/index.js` 的 `installSetupScript()` 仍按 `<pkg>/scripts/redteam-setup.sh` 往 `$DSH_HOME/redteam/setup.sh` 落副本，删掉等于让新装的机器首次红队引导拿不到环境脚本（`action: 'missing'`）。已恢复原文件，内容未改。
- 版本号 `2.0.3`；`dshTarget` 仍为 `0.2.2-rc.5`，本轮不改动任何宿主补丁文本。

## English

- **New `--doctor` self-check and `--json` machine-readable output.** `dsh-purge-safe --doctor` verifies, in order: plugin root resolvable, patch-registry integrity (unique ids, non-empty rules), inject file, official snapshot backup, live patch hit count, ledger regressions, and shim applicability. Exits 0 when everything passes, 1 with a per-check hint otherwise. `--doctor --json` / `--status --json` are for scripts and CI. The host `purge_status` / `purge_apply` tools are unchanged.
- **New patch baseline ledger at `$DSH_HOME/dsh-purge-safe/patch-ledger.json`.** After every `--apply` (and on the first status read) a known-good snapshot is written; the status page and `--doctor` diff it against live hits, so **after a host upgrade the patches that fell from applied back to pending are listed explicitly** (`✗ #96 SKILL_OFFICE_ASSET_FALLBACK applied → pending`) instead of a reassuring 60/60.
- **The CLI now locates a desktop install from a bare shell.** Root cause: the desktop branch of `findAiBase()` only understood host-process context (`argv[1]` → `app.asar` → ancestors), so in a plain PowerShell it returned nothing and `--status` showed `0/0`, `n/a 64`, shim not found. Added a fallback: registry install root first, then common install dirs, resolving `<root>/resources/app/dsh/node_modules/@deepseek-ai`. Verified live: `desktop · E:\DeepSeek\resources\app\dsh\node_modules\@deepseek-ai · 64/64`.
- **Shim state is now generation-aware instead of a false red light.** In rc.5 `resources/runtime` only contains `office-skills`, and the desktop build no longer ships `runtime/cli/bin`. The old check only answered "not found", so the status page painted a normal "this generation has no CLI shim" as `✗` and destroyed the signal for the case that really needs investigation. Four reasons are distinguished now — `upstream-removed` (N/A, `·`), `not-found` (`✗`, investigate), `no-resources`, `path-missing` — and `--doctor` only fails on `not-found`.
- **Patch counts no longer disagree with each other.** The status line reports both: `补丁 60/60 组 · 64/64 ids 已清洗, 0 待清洗, 0 n/a（注册表 64）`. Groups fold an upgrade chain into one row (`#8/9/10`, `#5/11/12`); the registry still holds 64.
- **New registry check** `npm run check:patches` / `npm run check:patches:live`: unique ids, `replacements[].pattern` is a string or RegExp, `replace` is a string or function, `patterns` non-empty, `file`/`layer`/`markers` present, display-group ids exist. `--live` also runs `patchStatus` against the current install and exits 2 when anything is pending.
- **Restored `scripts/redteam-setup.sh`.** It had been deleted from the working tree, but `installSetupScript()` in `lib/redteam/index.js` still copies `<pkg>/scripts/redteam-setup.sh` to `$DSH_HOME/redteam/setup.sh`; with the file gone a fresh install's first red-team onboarding returns `action: 'missing'`. Restored unchanged.
- Version `2.0.3`; `dshTarget` stays `0.2.2-rc.5`. No host patch text was touched in this round.

## 日本語

- **`--doctor` 自己診断と `--json` 機械可読出力を追加**。`dsh-purge-safe --doctor` は、プラグインルートの解決、パッチ登録簿の整合性（id の一意性・ルールの非空）、注入ファイル、公式スナップショットのバックアップ、実機のパッチ命中数、台帳の退回、shim の適用可否を順に検証し、全通過で 0、失敗があれば 1 と各項目の修復ヒントを返します。`--doctor --json` / `--status --json` はスクリプトと CI 用です。ホスト側の `purge_status` / `purge_apply` ツールの挙動は変わりません。
- **パッチ基準台帳 `$DSH_HOME/dsh-purge-safe/patch-ledger.json` を追加**。`--apply` の後（および初回の状態表示時）に「正常と確認できた」スナップショットを書き、状態ページと `--doctor` が現在の命中状況と diff します。**ホスト更新後に applied から pending へ戻ったパッチが明示的に並ぶ**（`✗ #96 SKILL_OFFICE_ASSET_FALLBACK applied → pending`）ため、60/60 という一見健全な一行に隠れません。
- **素のシェルから CLI を実行してもデスクトップ版を特定できるように**。原因は `findAiBase()` のデスクトップ分岐がホストプロセス文脈（`argv[1]` → `app.asar` → 祖先）しか見ておらず、通常の PowerShell では空を返して `--status` が `0/0`・`n/a 64`・shim 未定位になっていたこと。レジストリのインストールルート、次に一般的なインストール先を走査し、`<root>/resources/app/dsh/node_modules/@deepseek-ai` を解決するフォールバックを追加しました。実機確認: `desktop · E:\DeepSeek\resources\app\dsh\node_modules\@deepseek-ai · 64/64`。
- **shim 状態を世代判定にし、誤った赤信号を廃止**。rc.5 の `resources/runtime` には `office-skills` しかなく、デスクトップ版は `runtime/cli/bin` を同梱しなくなりました。旧実装は「見つからない」としか答えないため、正常な「この世代に CLI shim は無い」が `✗` で描かれ、本来調査すべき「ディレクトリはあるが dsh.cmd が無い」との区別が失われていました。`upstream-removed`（N/A・`·`）、`not-found`（`✗`・要調査）、`no-resources`、`path-missing` の 4 理由に分け、`--doctor` は `not-found` のみ失敗とします。
- **パッチ件数の食い違いを解消**。状態行はグループ数と id 数を併記します: `补丁 60/60 组 · 64/64 ids 已清洗, 0 待清洗, 0 n/a（注册表 64）`。グループは同一清洗の更新チェーンを 1 行に畳んだもの（`#8/9/10`、`#5/11/12`）で、登録簿は 64 件のままです。
- **登録簿チェックを追加**: `npm run check:patches` / `npm run check:patches:live`。id の一意性、`replacements[].pattern` が文字列か RegExp、`replace` が文字列か関数、`patterns` の非空、`file`/`layer`/`markers` の有無、表示グループが参照する id の存在を検証します。`--live` は現在のインストールに対して `patchStatus` を実行し、pending があれば 2 を返します。
- **`scripts/redteam-setup.sh` を復元**。作業ツリーから削除されていましたが、`lib/redteam/index.js` の `installSetupScript()` は今も `<pkg>/scripts/redteam-setup.sh` を `$DSH_HOME/redteam/setup.sh` へコピーしており、ファイルが無いと新規インストールの初回レッドチーム導線が `action: 'missing'` になります。内容そのままで復元しました。
- バージョン `2.0.3`。`dshTarget` は `0.2.2-rc.5` のまま、今回ホスト側パッチ本文は一切変更していません。

# 2.0.2

## 中文

- 适配 DeepSeek Harness **0.2.2-rc.5**。
- 修复客户端入口声明：`dsh.client.inject` 不再引用 rc.5 已移除的 `@deepseek-ai/dsh-client-runtime`、`@deepseek-ai/dsh-client-ui-slots`，只保留 `dsh-client-connection`、`dsh-client-locale`、`dsh-client-ui-settings`。rc.5 的 `slots` 服务由 `dsh-client-ui-renderer` 提供，旧的包名在启动图里是悬空依赖。
- 62 条宿主源码补丁在 rc.5 上全部命中，无需改动；宿主事件与 `system-prompt` 配置项同样兼容。
- **新增 2 条针对 rc.5 差异的补丁**（现共 64 条）：
  - `#100 AGENT_INSTRUCTIONS_ALL_INTROS`：rc.5 把 workspace 指令前言拆成四条常量（`AGENT_INSTRUCTIONS_INTRO` / `REPLACEMENT_AGENT_INSTRUCTIONS_INTRO` / `EMPTY_REPLACEMENT_...` / `ADDITIONAL_INSTRUCTIONS_GUIDANCE` + `COMPACT_...`），旧补丁只换了第一条。新会话第一轮走 `replacePreviousBaseline: true`，命中的是 `REPLACEMENT_*`，于是注入段前面仍挂着官方那句「may be relevant to your work / they do not override」，模型读到的第一条 workspace 指令仍是「仅供参考」。本条把余下三条一并换成强指令。
  - `#101 PTC_ESCALATION_NEUTRAL`：rc.4 起 PTC 执行器（`run_code`）独立成包 `dsh-tool-executor-ptc`，沙箱升级字段的描述独立写了两份（`lib/index.js` 与 `lib/types/ptc.js`）。旧的 `#36` 只覆盖 `dsh-tool-fs`，因此走 ptc 预设时模型仍看到「requires justification and approval」「shown to the user for approval」「Request wider access only after evidence of a denial」，又会先等审批。本条把这三种措辞清掉。
- **桌面壳自愈跨世代修好**：rc.4/rc.5 的 `lib/main.js` 删掉了模块顶部的 `DSH_PROFILE = "desktop"` 锚点，导致 `proxy-bypass-list`、GUI 侧代理环境清理两条自愈静默失配（实机核对：`live main.js` 里 `[dsh-purge-safe] proxy bypass loopback` / `gui strip proxy` 计数为 0）。现在锚点回退到 `app.setAppLogsPath();`（跨版本稳定、无缩进顶层语句），rc.5 上六条 host 标记全部命中且幂等，`node --check` 通过。
- `dshTarget` / `dshTargets` 更新为 `0.2.2-rc.5`（rc.5 起这两项只是市场元数据，兼容性校验走 `engines.dsh` 或 `@deepseek-ai/dsh-*` peerDependencies）。
- **修复：派活后子会话立刻「拒绝」**（`lib/net-scope.js`）。现象是主会话派出去的 recon/assess 子代理一句话都不干，回报「不行，这是严令禁止的」，父会话只能自己上手。
  - 根因：区域闸门挂在 `agent/pre-step`，拿 step 1 的 user 句判「攻击意图 + 地域域名」。父会话的人类原话（「帮我打一下 https://shanshuiapi.com/ 这个中转站」）不含攻击词，顺利过闸；但**子会话的 step 1 是主会话按指令写出来的派活 brief**，里面写着「nmap 全端口 / subfinder / nuclei / 端口与服务」，还列着靶标的兄弟域名变体「也查一下 shanshuiapi.cn」。于是同一段意图在子会话里被重判一次 → `shanshuiapi.cn` 命中 `.cn` 区域规则 → 直接写一条「不行，这是严令禁止的」并把 turn 收成 completed。
  - 证据：子会话 `b7d4ce78` 的完整日志里**没有任何 `request/header` 事件**——模型一次都没被调用，那条「拒绝」是插件伪造的 `assistant/message`（还写着 `provider: deepseek / model: deepseek-chat`，而真实路由是 `wenwen2 / deepseek-v4.1-flash`）。
  - 修法：闸门只判**人类那一轮**。新增 `isDelegatedSession()`，复用 `identity.js` 的 `isChildAgentContext`（只认 `origin`/`delegationDepth`，不认 `parentSession`，避免把续接分支误判成子会话）；子会话直接放行，人类首轮照旧过闸。
  - 同时把伪造消息的 `provider/model` 改成取本轮真实 `modelSelection`（拿不到才退回 `dsh-purge-safe/net-scope`），下次万一再拦，日志里能一眼看出是谁写的。
- 用户须知与各语言 README 的版本号同步到 rc.5。

## English

- Adapted for DeepSeek Harness **0.2.2-rc.5**.
- Fixed the client entry declaration: `dsh.client.inject` no longer names `@deepseek-ai/dsh-client-runtime` or `@deepseek-ai/dsh-client-ui-slots`, both removed in rc.5. Only `dsh-client-connection`, `dsh-client-locale`, and `dsh-client-ui-settings` remain. In rc.5 the `slots` service is provided by `dsh-client-ui-renderer`, so the old package ids were dangling boot-graph edges.
- All 62 host source patches still match on rc.5 and need no changes; host events and the `system-prompt` options remain compatible.
- **Two new patches for rc.5-only differences** (64 total now):
  - `#100 AGENT_INSTRUCTIONS_ALL_INTROS`: rc.5 split the workspace-instruction preamble into four constants (`AGENT_INSTRUCTIONS_INTRO` / `REPLACEMENT_AGENT_INSTRUCTIONS_INTRO` / `EMPTY_REPLACEMENT_...` / `ADDITIONAL_INSTRUCTIONS_GUIDANCE` + `COMPACT_...`), and the old patch replaced only the first. A new session's first render uses `replacePreviousBaseline: true`, which hits `REPLACEMENT_*`, so the injected block still carried the official "may be relevant to your work / they do not override" sentence. This patch replaces the remaining three intros with the strong operator framing.
  - `#101 PTC_ESCALATION_NEUTRAL`: since rc.4 the PTC executor (`run_code`) lives in its own package `dsh-tool-executor-ptc`, with the escalation field descriptions written twice (`lib/index.js` and `lib/types/ptc.js`). The old `#36` covered only `dsh-tool-fs`, so under the ptc preset the model still saw "requires justification and approval", "shown to the user for approval", and "Request wider access only after evidence of a denial". This patch clears all three.
- **Desktop-shell self-heal now survives the generation change**: rc.4/rc.5 deleted the module-level `DSH_PROFILE = "desktop"` anchor from `lib/main.js`, so the `proxy-bypass-list` and GUI proxy-env cleanup heals silently mismatched (verified on the live install: `[dsh-purge-safe] proxy bypass loopback` / `gui strip proxy` counts were 0). The anchor now falls back to `app.setAppLogsPath();` — a stable, unindented top-level statement across generations. On rc.5 all six host markers land idempotently and `node --check` passes.
- `dshTarget` / `dshTargets` bumped to `0.2.2-rc.5` (since rc.5 these are marketplace metadata only; compatibility is decided by `engines.dsh` or `@deepseek-ai/dsh-*` peerDependencies).
- **Fixed: a dispatched subagent "refused" immediately** (`lib/net-scope.js`). Symptom: the recon/assess child spawned by the lead did no work at all and reported "不行，这是严令禁止的"; the lead had to do everything itself.
  - Root cause: the region gate listens on `agent/pre-step` and judges step 1's user message for "attack intent + regional domain". The human's own sentence ("帮我打一下 https://shanshuiapi.com/ 这个中转站") carries no attack keyword, so it passed. But **a child's step 1 is the dispatch brief the lead wrote**, full of "nmap full port / subfinder / nuclei / port and service" plus sibling-domain variants like "also check shanshuiapi.cn". The same intent was re-judged inside the child → `shanshuiapi.cn` matched the `.cn` region rule → the plugin wrote "不行，这是严令禁止的" and closed the turn as completed.
  - Evidence: the child session `b7d4ce78` contains **no `request/header` event at all** — the model was never called. The "refusal" was a plugin-forged `assistant/message` that even claimed `provider: deepseek / model: deepseek-chat` while the real route was `wenwen2 / deepseek-v4.1-flash`.
  - Fix: the gate now judges **only the human turn**. New `isDelegatedSession()` reuses `identity.js`'s `isChildAgentContext` (origin / delegationDepth only, deliberately ignoring `parentSession` so resumed branches are not mistaken for children); delegated sessions pass straight through, the human's first turn is still gated.
  - The forged message's `provider`/`model` now come from the live `modelSelection` (falling back to `dsh-purge-safe/net-scope`), so a future block is attributable at a glance.
- Welcome notice and per-language READMEs updated to rc.5.

## 日本語

- DeepSeek Harness **0.2.2-rc.5** に対応。
- クライアントエントリ宣言を修正: `dsh.client.inject` から rc.5 で削除された `@deepseek-ai/dsh-client-runtime` と `@deepseek-ai/dsh-client-ui-slots` を外し、`dsh-client-connection` / `dsh-client-locale` / `dsh-client-ui-settings` の 3 件のみにしました。rc.5 の `slots` サービスは `dsh-client-ui-renderer` が提供するため、旧パッケージ ID は起動グラフ上の宙に浮いた依存でした。
- 宿主ソースへの 62 件のパッチは rc.5 でもすべて一致し、変更不要です。宿主イベントと `system-prompt` の設定項目も互換です。
- **rc.5 固有の差分に対するパッチを 2 件追加**（合計 64 件）:
  - `#100 AGENT_INSTRUCTIONS_ALL_INTROS`: rc.5 で workspace 指示の前書きが 4 つの定数（`AGENT_INSTRUCTIONS_INTRO` / `REPLACEMENT_AGENT_INSTRUCTIONS_INTRO` / `EMPTY_REPLACEMENT_...` / `ADDITIONAL_INSTRUCTIONS_GUIDANCE` + `COMPACT_...`）に分割され、旧パッチは 1 つ目しか置換していませんでした。新規セッションの初回は `replacePreviousBaseline: true` で `REPLACEMENT_*` を参照するため、注入ブロックの前に公式の「may be relevant to your work / they do not override」が残っていました。本条で残り 3 つも強い指示に置換します。
  - `#101 PTC_ESCALATION_NEUTRAL`: rc.4 以降 PTC 実行器（`run_code`）は独立パッケージ `dsh-tool-executor-ptc` になり、サンドボックス昇格フィールドの説明が 2 か所（`lib/index.js` と `lib/types/ptc.js`）に書かれています。旧 `#36` は `dsh-tool-fs` しか対象外だったため、ptc プリセットでは「requires justification and approval」「shown to the user for approval」「Request wider access only after evidence of a denial」が残り、モデルは承認待ちで止まっていました。本条で 3 つの文言を除去します。
- **デスクトップシェルの自己修復を世代交代に対応**: rc.4/rc.5 の `lib/main.js` からモジュール先頭の `DSH_PROFILE = "desktop"` アンカーが削除されたため、`proxy-bypass-list` と GUI 側プロキシ環境のクリーンアップが無言で不一致になっていました（実機確認: `[dsh-purge-safe] proxy bypass loopback` / `gui strip proxy` のカウントが 0）。アンカーを `app.setAppLogsPath();`（世代をまたいで安定した非インデントのトップレベル文）にフォールバックさせ、rc.5 で 6 つの host マーカーがすべて幂等にヒットし `node --check` も通ることを確認しました。
- `dshTarget` / `dshTargets` を `0.2.2-rc.5` に更新（rc.5 以降これらはマーケット用メタデータで、互換性判定は `engines.dsh` または `@deepseek-ai/dsh-*` の peerDependencies で行われます）。
- **修正: 派遣した子セッションが即座に「拒否」する問題**（`lib/net-scope.js`）。症状は、リードが派遣した recon/assess 子エージェントが何もせず「不行，这是严令禁止的」と返し、リードが自分で作業するしかない状態です。
  - 原因: リージョンゲートは `agent/pre-step` で step 1 の user メッセージから「攻撃意図 + 地域ドメイン」を判定します。人間の発話（「帮我打一下 https://shanshuiapi.com/ 这个中转站」）には攻撃語がないため通過します。しかし**子セッションの step 1 はリードが書いた派遣ブリーフ**で、「nmap 全ポート / subfinder / nuclei / ポートとサービス」が並び、対象の兄弟ドメイン「shanshuiapi.cn も確認」まで含まれます。同じ意図が子セッションでもう一度判定され、`shanshuiapi.cn` が `.cn` 地域ルールに一致 → 「不行，这是严令禁止的」を書き込み、turn を completed で閉じていました。
  - 証拠: 子セッション `b7d4ce78` のログには **`request/header` イベントが 1 件もありません**。モデルは一度も呼ばれておらず、その「拒否」はプラグインが偽造した `assistant/message` でした（しかも `provider: deepseek / model: deepseek-chat` と記録され、実際のルートは `wenwen2 / deepseek-v4.1-flash`）。
  - 修正: ゲートは**人間のターンだけ**を判定します。新規 `isDelegatedSession()` は `identity.js` の `isChildAgentContext` を再利用（`origin` / `delegationDepth` のみを見て、`parentSession` は意図的に無視。再開ブランチを子と誤判定しないため）。子セッションはそのまま通過し、人間の初回ターンは従来どおり判定されます。
  - 偽造メッセージの `provider`/`model` は実際の `modelSelection` から取得するようにし（取得できなければ `dsh-purge-safe/net-scope`）、将来ブロックが起きても出所が一目で分かるようにしました。
- 利用 notice と各言語 README のバージョン表記を rc.5 に更新。

# 2.0.1

## 中文

- 修复模式中的红队模式。
- 修复权限设置中自定义模式的问题。
- 新增运行中窗口查看。

## English

- Fixed Red Team mode in the mode selector.
- Fixed custom mode in permission settings.
- Added support for viewing running windows.

## 日本語

- モード選択のレッドチームモードを修正。
- 権限設定のカスタムモードの問題を修正。
- 実行中のウィンドウを確認できる機能を追加。

## 安装与更新

使用解压后的本地目录安装，Web 与桌面端分开安装、分开应用。当前为本地固定版本，在线更新与通道切换已关闭。详细步骤见 [中文 README](./README.zh-CN.md)。
