---
id: TASK-11
title: Renovate PR 驗證失敗時自動診斷並回覆
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-22T14:17:00Z'
updated_date: '2026-12-22T14:22:00Z'
labels: []
dependencies: []
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
原始規格讓 agent 在升版後協助判斷需要的調整，10 月精簡時連同自訂維護平台一起移除，只剩手動觸發、只讀失敗日誌、結果留在 Actions summary 的 Pi 診斷。相依套件更新失敗時，維護者得自己找出是哪個版本造成、要改什麼。使用者同意補上中間版本：自動診斷並把結果送回 PR，但不自動修復、不自動合併。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Renovate 分支的 PR 在 Starter CI 失敗後自動執行診斷，fork 與其他分支不會觸發
- [x] #2 診斷輸入包含 PR 說明、排除 lockfile 的版本差異與失敗日誌，結果以單一留言更新在該 PR
- [x] #3 模型憑證與 PR 寫入權限分屬不同 job，診斷仍停用工具與專案資源，不修改程式碼也不影響 CI 結果
- [x] #4 手動診斷與 session 接續維持可用，README 與 AGENTS.md 說明新的觸發方式與費用影響
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. `pi-diagnose.yml` 增加 `workflow_run` 觸發，條件限制為同一 repository、`renovate/` 分支、PR 事件且結論為失敗。
2. 診斷 job 以 gh 取得 PR 說明、排除 lockfile 的檔案差異與失敗日誌，全部視為不可信資料交給停用工具的 Pi，結果存成 artifact。
3. 另一個只有 `pull-requests: write` 的 job 下載結果並更新 PR 上的單一留言，不接觸模型憑證。
4. 以 actionlint（含 shellcheck）檢查，並在本機以替身指令執行輸入組裝與留言的 shell 邏輯。
5. 更新 README 與 AGENTS.md。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
實作：`pi-diagnose.yml` 增加 `workflow_run` 觸發。`diagnose` job 的條件為：`PI_DIAGNOSE_ENABLED`、預設分支、Starter CI 結論為 failure、事件為 pull_request、head repository 等於本 repository、分支以 `renovate/` 開頭且有對應 PR。輸入由 gh 取得 PR 標題與說明、排除 `pnpm-lock.yaml` 的檔案差異（各取前 30000 bytes）與失敗日誌最後 100000 bytes。新增 `report` job，權限只有 `actions: read` 與 `pull-requests: write`，以 `gh pr comment --edit-last --create-if-none` 更新單一留言。

PASS：actionlint 1.7.12（容器內含 shellcheck）無問題。PASS（模擬）：在 ubuntu:24.04 容器以 `bash -eo pipefail` 執行三段實際的 step 指令，gh、pnpm、timeout 以替身取代。模型收到的輸入依序為 PR 說明、差異、日誌；`--no-tools` 仍在參數內；留言含標題、CI run 連結與診斷，`@` 之後插入 U+200B（od 顯示 342 200 213），留言指令參數正確。Pi 1.5.2 的 `--help` 確認 workflow 使用的旗標都存在。`pnpm verify` 通過。

NOT RUN：GitHub 上的 `workflow_run` 觸發條件、fork 排除、真實模型呼叫與實際 PR 留言。這些需要 workflow 合併到預設分支、設定 `PI_DIAGNOSE_ENABLED` 與模型憑證，並出現一個失敗的 Renovate PR 才能驗證，因此 AC #1 尚未勾選。
<!-- SECTION:NOTES:END -->
