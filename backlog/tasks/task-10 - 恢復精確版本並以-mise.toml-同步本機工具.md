---
id: TASK-10
title: 恢復精確版本並以 mise.toml 同步本機工具
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T14:02:00Z'
updated_date: '2026-12-22T14:07:00Z'
labels: []
dependencies: []
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
TASK-7 把 Node 與 pnpm 需求改成範圍來避開本機衝突，使用者明確否決：精確版本才是期望的行為，搭配 Renovate 自動更新才有意義，範圍會讓環境變成浮動。衝突的原因是版本更新後本機沒有跟上，不是版本被鎖定；需要的是讓本機版本管理工具讀到同一份精確版本，並在版本缺少時有明確的補齊方式。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `engines`、`packageManager`、workflow 與 `mise.toml` 宣告同一組精確版本，版本不符時 pnpm 停止並顯示需要的版本
- [x] #2 Renovate 會更新所有宣告位置，同一工具的版本落在同一個 PR
- [x] #3 安裝器恢復精確比對，測試不依賴執行當下的 pnpm 版本
- [x] #4 README、安裝器 README 與 AGENTS.md 說明精確版本政策與版本更新後的本機步驟
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. `engines`、`mise.toml` 改回精確版本，`pmOnFail: error`、`.npmrc` 恢復 TASK-5 的設定。
2. 安裝器與其測試還原為精確比對，保留封裝測試不依賴特定 pnpm 版本的修正。
3. `renovate.json` 移除 `engines` 與 mise 的停用規則，以 dry-run 確認各宣告位置同批更新。
4. 文件改寫為精確版本政策；以 pnpm 12.21.0 執行完整驗證。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
實作：`engines` 改回 `node: 24.22.3`、`pnpm: 12.21.0`，`pmOnFail: error` 與 `.npmrc` 恢復 TASK-5 的設定，`mise.toml` 宣告同一組精確版本。安裝器、其 README 與測試還原為 b8bb5ea 的精確比對；封裝測試改以執行當下的 pnpm 版本建立精確 fixture（Vite+ 會在 `vp run` 內提供鎖定版本的 pnpm，原本寫死 12.8.2 會失敗）。lockfile 的 pnpm boot document 由 pnpm 12.21.0 重新寫入。

PASS：pnpm 12.21.0（Vite+ 快取內的鎖定版本）搭配 Node 24.21.0 執行 `pnpm verify` 通過：24 個 Vitest、1 個 Playwright、audit 無弱點，`pnpm peers check` 無問題。pnpm 12.8.2 顯示 `ERR_PNPM_BAD_PM_VERSION ... configured to use 12.21.0`，pnpm 10.33.2 顯示同樣需求，兩者都沒有下載任何 pnpm。

PASS：Renovate 45.43.6 驗證工具與本機 dry-run。Node 的四處宣告（兩個 workflow、`mise.toml`、`engines.node`）與 `@types/node` 同在 `renovate/node-24.x`；pnpm 的 `packageManager`、`engines.pnpm`、`mise.toml` 同在 `renovate/pnpm-12.x`。另修正既有問題：Renovate 會把已發布安裝器的 `engines.node: ">=20"` 改成精確版本，已對該檔停用。

NOT RUN：本機沒有 Node 24.22.3，pnpm 對 Node 不符只顯示警告（`engineStrict` 未啟用，與 TASK-5 相同），完整的精確組合需由 CI 或使用者執行 `mise install` 後驗證。`mise trust` 與 `mise install` 未代為執行。
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
依使用者指示撤回範圍政策，恢復精確版本：`engines`、`packageManager`、`mise.toml` 與 workflow 宣告同一組版本，由 Renovate 在同一個 PR 更新；pnpm 版本不符時停止且不自行下載。本機衝突改由 `mise.toml` 解決，版本更新後執行 `mise install` 即可跟上。以鎖定的 pnpm 12.21.0 完成本機驗證；Node 24.22.3 本機未安裝，Node 的精確組合尚待 CI 或 `mise install` 後確認。
<!-- SECTION:FINAL_SUMMARY:END -->
