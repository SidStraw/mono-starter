---
id: TASK-9
title: 建立自動發布流程
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T13:32:00Z'
updated_date: '2026-12-22T13:54:00Z'
labels: []
dependencies: []
ordinal: 9000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
專案沒有版本標籤、GitHub Release 或 npm 發布流程，安裝器 `create-sid-starter` 仍未發布。使用者希望 starter 的變更與相依套件更新合併後能自動釋出新版，作為未來專案的參考。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 main 通過兩個平台驗證後才執行發布，PR 驗證維持唯讀權限且不接觸發布憑證
- [x] #2 版本號由 Conventional Commits 決定，相依套件更新會產生 patch 版本
- [x] #3 發布流程於本機以 dry-run 驗證版本計算與 npm 封裝內容
- [x] #4 README 說明首次發布所需的遠端設定
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 評估 semantic-release 在本專案 supply-chain 設定下能否安裝，以 Conventional Commits 計算版本，`chore(deps)` 產生 patch 版本。
2. 在 `ci.yml` 新增 `release` job：`needs: verify`、只在 main push 且 `RELEASE_ENABLED` 為 `true` 時執行，權限限於該 job，PR 驗證維持唯讀。
3. 發布內容為 Git 標籤、GitHub Release 與 npm 套件 `create-sid-starter`（OIDC trusted publishing，不存放 token）。
4. 以本機 bare repository 執行 dry-run 驗證版本計算與 release notes，並檢查 npm 封裝內容。
5. README 說明首次發布與遠端設定。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
決策：採用 semantic-release，合併到 main 即自動發布，不需要 release PR，也不需要額外的 token（`GITHUB_TOKEN` 與 npm OIDC trusted publishing）。release-please 需要合併 release PR，且以 `GITHUB_TOKEN` 建立的 PR 不會觸發 CI，因此未採用。版本只存在於標籤與 npm，流程不推送 commit。

版本限制：semantic-release 26 與其外掛要求 Node >=26.13，專案 CI 為 Node 24，故使用 25.0.9（@semantic-release/npm 13.2.0，內含 npm 11.21.3，支援 trusted publishing）。conventionalcommits preset 10 需要 changelog writer 9，與 semantic-release 25 內含的 writer 8 不相容，dry-run 時實際失敗，改用 9.3.1。兩者在 `renovate.json` 以 `allowedVersions` 保留，與 Node 主版本一起調整。

PASS（dry-run）：在暫存的本機 clone 與 bare repository 執行 `semantic-release --dry-run --no-ci`，使用實際的 analyzer 與 notes 設定（移除需要遠端憑證的 npm、GitHub 外掛）。現有 10 個 commit 算出首版 1.0.0 並產生 Features / Bug Fixes 內容；模擬已有 v1.0.0 後，`chore` 與 `docs` 不發布，`chore(deps)` 產生 1.0.1 並列在 Dependencies。以外掛內建的 npm 執行 `npm version` 與 `npm pack --dry-run`，封裝內容為 README.md、bin/create-starter.cjs、bin/create-starter.mjs、package.json。

PASS：actionlint 1.7.12 檢查兩個 workflow 無問題。`release` job 設定為 `needs: verify`、只在 main push 且 `RELEASE_ENABLED` 為 `true` 時執行，`contents: write` 與 `id-token: write` 僅限該 job；workflow 層級維持 `contents: read`。concurrency 改為只取消被取代的 PR 執行，避免 main 的發布中途被取消。加入 semantic-release 後 `pnpm verify` 仍通過，production audit 無弱點；開發相依增加約 250 個套件。

NOT RUN：GitHub Actions 上的實際發布、npm 與 GitHub 外掛的 verifyConditions、trusted publishing。首次發布需使用者手動發布一次套件、設定 npm trusted publisher 並新增 `RELEASE_ENABLED`。
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
新增自動發布：`ci.yml` 的 `release` job 在 main 的兩個平台驗證通過後執行 semantic-release，依 Conventional Commits 建立 `vX.Y.Z` 標籤與 GitHub Release，並以 OIDC trusted publishing 發布 `create-sid-starter`；Renovate 的 `chore(deps)` 產生 patch 版本。發布預設關閉，由 `RELEASE_ENABLED` 啟用，PR 驗證維持唯讀。版本計算、release notes 與封裝內容已於本機 dry-run 驗證；遠端實際發布尚未執行，需要使用者完成 README 所列的首次發布設定。
<!-- SECTION:FINAL_SUMMARY:END -->
