---
id: TASK-7
title: 版本需求改為範圍檢查，避免與本機環境衝突
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T13:32:00Z'
updated_date: '2026-12-22T14:02:00Z'
labels: []
dependencies: []
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
專案把 Node 與 pnpm 鎖在精確版本，版本不符時 pnpm 直接拒絕執行。每次相依套件升版都會讓本機環境失效，TASK-6 因此停擺一個月。本機同時存在 mise、Homebrew、nvm、獨立 pnpm 等多層工具，agent 的非互動 shell 不會隨目錄切換版本，問題更容易發生。使用者要求 starter 不再與裝置既有環境衝突，同時維持不自動安裝或切換工具的原則。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `engines` 以範圍宣告 Node 與 pnpm，本機已安裝的 Node 24.x 與 pnpm 12.x 不需重新安裝即可執行 `pnpm install` 與 `pnpm verify`
- [x] #2 專案提供 `mise.toml` 宣告主版本線，pnpm 不下載或切換自身版本與 runtime
- [x] #3 安裝器以範圍比對範本需求，範圍外仍在建立目的地前停止並提示，測試涵蓋範圍內、範圍外與不支援的語法
- [x] #4 README、安裝器 README 與 AGENTS.md 的版本政策說明與實際行為一致
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. `package.json` 的 `engines.node`、`engines.pnpm` 改為範圍，`packageManager` 保留精確版本供 CI 與 Renovate 使用。
2. `pnpm-workspace.yaml` 將 `pmOnFail` 設為 `ignore`（pnpm 官方對 mise 等外部版本管理工具的建議），由 `engines.pnpm` 範圍把關；`runtimeOnFail` 維持 `error`。
3. 新增 `mise.toml` 宣告 Node 24、pnpm 12 主版本線。
4. 安裝器改用範圍比對，子行程不再要求精確 pnpm 版本。
5. 以本機已安裝的版本更新 lockfile 並執行 `pnpm verify`，更新測試與文件。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
根因：`pmOnFail: error` 加上精確 `packageManager`，pnpm 版本只要不同就拒絕所有指令；Renovate 每次更新鎖定版本都會讓本機失效。本機另有 Homebrew Node 26.7.0、nvm、獨立 pnpm 10.12.4、Vite+ 自有的 pnpm 快取，agent 的非互動 shell 不會隨目錄切換版本。

決策：`engines.node` 取相依套件宣告的交集 `^22.19.0 || ^24.11.0 || >=26.0.0`（vite-plus 1.6.0 與 pi-coding-agent 1.5.2），`engines.pnpm` 為 `>=12.8.2 <13.0.0`。`packageManager` 保留精確版本供 CI 與 Renovate 使用。`pmOnFail: ignore` 是 pnpm 與 Vite+ 文件對 mise 等外部版本管理工具的建議設定。`.npmrc` 移除 `package-manager-strict-version`，pnpm 10 改由 `engines.pnpm` 回報接受範圍。未採用 `devEngines.runtime`，避免引入 pnpm 的 runtime 管理。

PASS：`pnpm verify` 在 Node 22.23.5、24.21.0、26.7.0 搭配 pnpm 12.8.2 全數通過（27 個 Vitest、1 個 Playwright、audit）。pnpm 12.21.0 以 frozen lockfile 安裝通過。預設環境的 pnpm 10.33.2 顯示 `Expected version: >=12.8.2 <13.0.0 Got: 10.33.2`，未下載任何 pnpm。mise 以指令範圍的信任設定解析 `mise.toml` 為 Node 24.21.0、pnpm 12.8.2，沒有待安裝項目；`mise exec -- pnpm verify` 在非互動 shell 通過。

安裝器：新增範圍比對（`>=`、`>`、`<`、`<=`、`=`、`^`、`~`、x-range、`||`），連字號範圍與 prerelease 拒絕；`engines.pnpm` 必須涵蓋 `packageManager`。新增 3 個測試（14 組範圍案例、不支援語法、未宣告 `engines.pnpm`）。封裝測試改用執行當下的 pnpm 版本建立 fixture，不再依賴特定版本。

限制：`mise.toml` 需要使用者執行一次 `mise trust`，未代為執行。Vite+ 的 `vp run` 仍會把 `packageManager` 指定的 pnpm 下載到 `~/.local/share/vite-plus`，這是 Vite+ 內建行為，本機 CLI 沒有找到關閉設定，已在 README 說明。Node 22 與 26 只有本機驗證，CI 僅驗證鎖定的 Node 24。

PASS（端對端）：`pnpm pack` 產生的 tarball 經 npx 從空目錄建立 demo-app（來源為本機分支 `feat/range-engines-auto-release`），依賴安裝與 Backlog 初始化完成，新專案 `pnpm verify` 通過（27 + 1 測試、audit）。預設環境（Node 22.23.5 / pnpm 10.33.2）執行同一安裝器時顯示 `pnpm: current 10.33.2, required >=12.8.2 <13.0.0`，目的地未建立。

2026-12-22 使用者否決範圍政策：期望精確版本搭配自動更新。本任務的版本政策由 TASK-10 取代；`mise.toml` 與封裝測試的修正保留。
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
版本需求由精確鎖定改為範圍：`engines.node` 為 `^22.19.0 || ^24.11.0 || >=26.0.0`，`engines.pnpm` 為 `>=12.8.2 <13.0.0`，`packageManager` 保留為 CI 的精確版本。`pmOnFail: ignore` 讓 pnpm 不下載也不切換自身版本，新增 `mise.toml` 宣告主版本線，安裝器改以範圍比對並補上測試，README、安裝器 README 與 AGENTS.md 同步更新。本機既有的 Node 24.21.0 / pnpm 12.8.2 不需安裝任何工具即可通過 `pnpm verify`，Node 22.23.5 與 26.7.0 也通過。待使用者處理：執行一次 `mise trust`。風險：Node 22、26 與 pnpm 12.8.2 沒有 CI 覆蓋；Vite+ 仍會自行快取鎖定版本的 pnpm。
<!-- SECTION:FINAL_SUMMARY:END -->
