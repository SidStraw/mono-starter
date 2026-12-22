---
id: TASK-8
title: Renovate 設定補齊並於本機驗證自動更新
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T13:32:00Z'
updated_date: '2026-12-22T14:07:00Z'
labels: []
dependencies: []
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
遠端 repository 沒有任何 Renovate PR 或 Dependency Dashboard，自動更新從未實際運作。現有設定也無法更新 workflow 內的 Node 版本，且 `rangeStrategy: pin` 會把範圍宣告改回精確版本，重新造成本機環境衝突。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Renovate 官方驗證工具確認 `renovate.json` 有效
- [x] #2 本機 dry-run 顯示 catalog、overrides、`packageManager`、Actions 與 workflow 的 Node 版本都被偵測，`engines` 與 `mise.toml` 的範圍不被改寫
- [x] #3 README 列出啟用自動更新所需的遠端設定步驟
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. `renovate.json` 新增 regex custom manager 追蹤 workflow 內的 `runtime: node@<version>`，並停用 `engines` 與 `mise.toml` 的更新，避免範圍被改寫成精確版本。
2. `peerDependencyRules` 的鍵值移除版本號，Vite+ 工具鏈升版後不會留下過期規則。
3. 以 `renovate-config-validator` 驗證設定，再以 `--platform=local` dry-run 檢視實際偵測到的相依項目與更新。
4. README 補上啟用 Renovate App 的遠端設定步驟。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
遠端現況：`SidStraw/mono-starter` 沒有任何 PR、issue 或 Dependency Dashboard，最後一次 CI 是 2026-10-14；Renovate App 尚未安裝或未涵蓋此 repository，自動更新從未實際運作。

驗證工具：本機 Node 無法執行 Renovate 45（需要 Node ^24.22.3 || ^26.13.1），改用官方容器 `ghcr.io/renovatebot/renovate:45.43.6`（發布滿三天），repository 以唯讀掛載。PASS：`renovate-config-validator --strict` 通過。PASS：`renovate --platform=local` dry-run 偵測 10 個檔案、45 個相依項目。

dry-run 發現並修正：(1) Renovate 45 的 github-actions manager 已原生辨識 pnpm/setup 的 `runtime: node@…`，不需要 regex custom manager。(2) vite-plus 1.7 起 `@voidzero-dev/vite-plus-core` 改用跟隨 Vite 的版號（1.6.0 之後是 8.3.8000），原設定會把 alias 拆成獨立的 major PR，與 vite-plus 的 PR 互不一致；群組加上 `separateMajorMinor: false` 後三者落在同一個 `renovate/vite+-toolchain` 分支。(3) `engines` 與 `mise.toml` 以 packageRules 停用，dry-run 顯示為 disabled。(4) `peerDependencyRules` 的鍵值移除版本號。

PASS（模擬）：手動套用 Renovate 將提出的 Vite+ 更新（vite-plus 1.11.1、core 8.4.4001、vitest 5.1.2）後，`pnpm install`、`pnpm peers check`、`pnpm verify` 全數通過；模擬已還原，留給 Renovate 提出。dry-run 預計的分支：backlog.md 1.x 與 2.x、pi-coding-agent、node 24.x（workflow 與 @types/node）、playwright、pnpm 12.x、typescript 7.x、ubuntu 26.x、vite+-toolchain。

NOT VERIFIED：Action 版本（checkout、pnpm/setup、upload-artifact）已被偵測，但本機 dry-run 沒有提供 GitHub token，版本查詢被略過。lockfile maintenance 與實際 PR 建立需要 Renovate App 安裝後才能確認。

2026-12-22 TASK-10 之後，`engines` 與 `mise.toml` 恢復為精確版本並交由 Renovate 更新，本任務中停用這兩者的規則已移除。
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
修正 Renovate 設定，使其不會把 `engines` 與 `mise.toml` 的範圍改回精確版本，並讓 Vite+ 工具鏈的三個版本在同一個 PR 更新；`peerDependencyRules` 不再綁定版本號。設定以官方驗證工具與 Renovate 45.43.6 本機 dry-run 驗證，README 補上啟用步驟。自動更新仍需使用者在 GitHub 安裝 Renovate App 才會開始運作；Action 版本查詢與實際 PR 流程尚未在遠端驗證。
<!-- SECTION:FINAL_SUMMARY:END -->
