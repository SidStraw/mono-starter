---
id: TASK-3
title: 提供最新版 starter 安裝 CLI
status: Done
assignee:
  - '@codex'
created_date: '2026-10-15 07:01'
updated_date: '2026-10-15 07:10'
labels: []
dependencies: []
type: feature
ordinal: 3000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
建立新專案目前需要手動複製、排除舊資料並逐步建立本機工具，容易漏掉設定。需要可重複執行的單一 CLI 入口，從來源預設分支取得最新範本並沿用原生本機工具流程。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 CLI 預設重新取得來源預設分支，可指定來源與 ref，支援說明及只產生檔案模式。
- [x] #2 新專案套用目錄名稱，排除原 Git 與 Backlog 歷史、秘密與產物，拒絕覆寫既有目的地。
- [x] #3 預設使用範本指定版本建立 project-local pnpm 與 Node，安裝依賴並初始化隔離的 Backlog；失敗回傳非零並提供可恢復的訊息。
- [x] #4 文件提供本機與遠端入口及前置需求；CLI 行為測試和 pnpm verify 通過，遠端未發布限制明確記錄。
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 以零相依 Node CLI 提供 npm bin 與本機入口，透過 fresh Git clone 取得來源與 ref。
2. 只複製 Git 追蹤的範本檔案並排除歷史與秘密；依既有 README 建立本機工具與 Backlog。
3. 使用本機 Git fixture 驗證 fresh clone、ref、排除規則、覆寫與失敗；執行真實新專案初始化及 pnpm verify。
4. 更新 README 與 Backlog 證據，完成本機 Conventional Commit；不 push 或發布。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
實作：零相依 Node CLI 位於 packages/create-starter，root bin 與 pnpm create:project 提供入口。每次 fresh shallow clone，支援 repo/ref/no-install；只複製 tracked files，拒絕既有目的地與 symlink，排除歷史及常見秘密；沿用 README 的 npm/pnpm bootstrap 並初始化 filesystem-only Backlog。
修正：實際新專案驗收發現 Backlog init 改寫 AGENTS.md 造成格式失敗，已於初始化後執行原生 vp fmt AGENTS.md。CLI 的 strict checkJs 由 pnpm verify 的 tsc 任務執行。
PASS：原專案 pnpm verify（14 Vitest tests、1 Playwright production test、build、format/lint/type check、production audit；0/7 cache hit）。
PASS：本機 Git fixture 測試 latest/ref、排除規則、覆寫保護、clone 失敗去敏、symlink 拒絕、安裝失敗保留、help/invalid args。
PASS：預設 GitHub 來源唯讀取得 c6d6f32854f6a8fd9f5d6cd4076475e4e9170af0。
PASS：npx 本機 tarball 完整安裝至 /private/tmp/sid-starter-cli-qa/run-MoyQXO/e2e-project；Node v24.21.0、pnpm 12.8.2；Backlog 無舊任務、filesystem_only=true、remote_operations=false、auto_commit=false、auto_open_browser=false；該新專案 pnpm verify 全部通過（14+1 tests、audit）。
NOT RUN：GitHub 遠端 tarball 的新版 CLI 入口、Linux 真機及 GitHub Actions；新版 CLI 尚未 push/發布，README 明示遠端入口需變更先進入 main。
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
提供可取得最新範本並安裝 project-local 工具與 Backlog 的 CLI。原專案與 npx tarball 建立的新專案均完整驗收通過；預設遠端來源讀取通過。README 附本機、固定 ref 與未發布的遠端入口說明。
<!-- SECTION:FINAL_SUMMARY:END -->
