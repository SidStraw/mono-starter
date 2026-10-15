---
id: TASK-4
title: 提供獨立 npx 安裝器與環境檢查
status: Done
assignee:
  - '@codex'
created_date: '2026-10-15 07:39'
updated_date: '2026-10-15 07:51'
labels: []
dependencies: []
type: feature
ordinal: 4000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
使用者要從任意新專案直接執行安裝，不需要事先 clone 本 repository。前一版只有 checkout 入口及 root tarball workaround，未提供獨立可發布套件，也沒有在安裝前完整指出缺少工具及版本差異。需要沿用範本版本宣告並可接入 Vite+ 原生 create。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 獨立 create-sid-starter 套件可打包，從空目錄經 npx 執行，套件不包含 monorepo 開發依賴、歷史或秘密。
- [x] #2 安裝前檢查執行環境與 Git/npm，列出缺漏及修復指引；全域 pnpm 缺少或版本不同有清楚提示且不必預先安裝。
- [x] #3 讀取範本的 devEngines.runtime 與 packageManager，安裝並驗證精確的本機 Node/pnpm 版本；不修改全域設定。
- [x] #4 提供 Vite+ 原生 create 接入與使用文件；封裝後 npx、Vite+ 接入及 pnpm verify 有可追溯驗證，發布狀態明確。
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 將 packages/create-starter 改為零 runtime 相依、獨立可發布 create-sid-starter 套件，root 保留開發入口；新增 Node 20+ bootstrap 提示。
2. 在 clone 前檢查 Git/npm 與可選 pnpm，新增 doctor；取得範本後驗證 Node/pnpm 宣告，顯示主機與目標版本並驗證安裝結果。
3. 透過原生 create.templates 將同一安裝器接入 Vite+，文件以 npx 為主要入口並區分未發布狀態。
4. 以實際 npm pack 產物從空目錄驗證 npx、Vite+ 本機接入與完整新專案驗收，執行 pnpm verify 後本機 commit；不直接發布。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
獨立套件 create-sid-starter@0.1.0：只包含 package.json、README.md、bin/create-starter.cjs、bin/create-starter.mjs，無 runtime/dev dependencies；root 維持 private 並移除 tarball workaround bin。
環境：CJS bootstrap 在 Node <20 顯示升級與官方安裝網址；clone 前檢查 Git/npm、可選 pnpm、OS/arch。doctor 不建立專案。從範本精確版本宣告安裝本機工具，驗證實際 Node/pnpm；不修改全域版本。
PASS：原專案最終 pnpm verify，19 Vitest tests、1 Playwright production test、build、格式/lint、strict checkJs/TypeScript、production audit，0/7 cache hit。
PASS：真實 pnpm pack 產物經 offline npx 從空目錄執行的回歸測試。
PASS：實際 Node 18.20.8 顯示可操作的 Node 20+ 錯誤並 exit 1。實際 Node 20.19.0、PATH 無 pnpm，從 /private/tmp 經 npx tarball 建立 verified-project，成功安裝並驗證 Node 24.21.0、pnpm 12.8.2；該新專案 pnpm verify 同樣 19+1 tests 全通過。
修正：真實 Node 20 測試揭露 node --version 的 v 前綴造成辨識失敗，已修正並重新打包、完整重跑 npx 與新專案驗收。
PASS：新專案原生 vp create sid-starter 透過 create.templates 執行同一 CJS bin 並建立 sibling 範本（--no-install）。在 monorepo 中 --no-git 不被 Vite+ 接受，測試依官方介面移除該參數；文件未要求此旗標。
待發布檔案：artifacts/create-sid-starter-0.1.0.tgz（ignored），SHA256 40c4fa5b054699b6ba35ec9343e87a2618dbf6c51517e801a6abbdd33a3bebdc。
NOT RUN：npm registry 發布、registry @latest 與 registry vp create、Linux 真機、GitHub Actions。唯讀 npm view 回404；npm whoami 回401，需使用者重新登入 npm。發布仍需明確授權；完成實作與驗證不代表已發布。
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
已提供獨立可發布 npx 安裝器、doctor/缺漏提示、範本版本管理與驗證，以及 Vite+ 原生 create 接入。原專案及從 Node20 無 pnpm 環境建立的新專案完整驗收通過。tarball 已備妥，npm 身分驗證401；registry 發布仍待使用者登入與明確授權。
<!-- SECTION:FINAL_SUMMARY:END -->
