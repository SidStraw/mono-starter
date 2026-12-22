---
id: TASK-6
title: 同步 starter 相依套件升級
status: Done
assignee:
  - '@claude'
created_date: '2026-11-19T15:06:00Z'
updated_date: '2026-12-22T13:42:00Z'
labels: []
dependencies: []
type: chore
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
依 35pay cdec01d 交接更新 starter 相依套件，重新確認發布滿三天的版本，保留 starter 命名與使用者管理工具版本的現行政策。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 版本符合三天發布限制，Node 與 types/node 維持 24.x，Vite+ 工具鏈及 peer rules 一致
- [x] #2 lockfile 與 Backlog 指引完成更新，pnpm peers check 通過
- [x] #3 pnpm verify 完整通過且保留 starter 專屬設定
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 從 npm 與 GitHub 查證發布時間、工具鏈相依與 Action SHA。
2. 更新版本宣告、CI runtime 與 peer rules，保留既有 starter 政策。
3. 環境版本符合後更新 lockfile、重新產生 Backlog 指引並檢查 peers。
4. 排除 port 4173 衝突後執行 pnpm verify，完成驗收再提交。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
已查核 npm 發布時間（2026-11-19；截止 2026-11-16T15:07Z），符合限制的版本仍與交接相同：vite-plus/core 1.6.0、vitest/mocker 5.1.0、pnpm 12.21.0、Node 24.22.3、types/node 24.19.2、TypeScript 7.0.2、Pi 1.5.2、Playwright 1.65.1、Backlog 1.55.3。vite-plus 1.7.0 與 pnpm 12.22.0 均於 11/17 發布，尚未滿三天。已更新 package.json、workspace catalog/overrides/peer rules、兩份 CI workflow 的 Node 與 Action SHA。保留 engines、pmOnFail/runtimeOnFail 與 starter 命名，未套用舊 .toolchain 流程。git diff --check 通過。待使用者啟用 Node 24.22.3 / pnpm 12.21.0：目前為 Node 22.23.5 / pnpm 10.33.2，依 AGENTS.md 禁止自行安裝、切換版本或修改 PATH，故尚未更新 lockfile、重新產生 AGENTS.md、安裝依賴或執行 peers/verify。port 4173 仍由 PID 40154 占用。尚未提交。

2026-12-22 由 @claude 接手。原本的阻礙是精確版本鎖定要求 Node 24.22.3 / pnpm 12.21.0，而本機只有 Node 24.21.0 / pnpm 12.8.2；TASK-7 將版本需求改為範圍後，以本機既有版本完成 lockfile 更新，沒有安裝或切換任何工具。

PASS：pnpm 12.8.2 的 `pnpm install` 通過 supply-chain policies（`minimumReleaseAge` 4320 分鐘、strict），`pnpm peers check` 無問題；CI 鎖定的 pnpm 12.21.0 以 `--frozen-lockfile` 接受同一份 lockfile。AGENTS.md 的 Backlog 指引區塊更新為 1.55.3。`pnpm verify` 通過：27 個 Vitest 測試、1 個 Playwright 測試、production audit 無弱點。port 4173 已無占用。

變更：lockfile 開頭原有 pnpm 12.8.2 的 boot document（`packageManagerDependencies`），`pmOnFail: ignore` 後 pnpm 不再維護該區段也不會移除，已手動移除並以 `pnpm install --frozen-lockfile` 驗證。NOT RUN：GitHub Actions 遠端執行（Node 24.22.3 本機未安裝）。
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
相依套件升級至已滿三天的版本（Vite+ 1.6.0、Vitest 5.1.0、Playwright 1.65.1、Pi 1.5.2、Backlog 1.55.3、@types/node 24.19.2），CI 的 Node 與 pnpm 鎖定版本及 Action SHA 同步更新，lockfile 與 AGENTS.md 指引完成更新。原先因精確版本鎖定而無法在本機完成，改由 TASK-7 的範圍政策解除。本機 `pnpm verify` 通過；遠端 CI 尚未執行。
<!-- SECTION:FINAL_SUMMARY:END -->
