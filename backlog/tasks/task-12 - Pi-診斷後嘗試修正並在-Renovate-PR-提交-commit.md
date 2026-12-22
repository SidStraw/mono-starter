---
id: TASK-12
title: Pi 診斷後嘗試修正並在 Renovate PR 提交 commit
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-22T14:44:00Z'
updated_date: '2026-12-22T14:54:00Z'
labels: []
dependencies: []
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Renovate PR 的 Starter CI 失敗後，Pi 目前只留下診斷。維護者希望 Pi 接著嘗試修正，把修正直接提交到該 PR，並且能分辨哪些 commit 出自 Pi；修正是否有效由新 commit 的 CI 判斷，合併仍由人決定。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 啟用 PI_REPAIR_ENABLED 後，Pi 以檔案工具檢視 PR 內容並提出修正，修正以可辨識為 Pi 的 commit 推送到該 PR 分支
- [ ] #2 修正 commit 推送後 Starter CI 會在新 commit 上執行，每個 PR 最多 2 個 Pi 修正 commit
- [x] #3 模型憑證只存在於不能執行指令的 Pi 步驟，寫入由不接觸模型憑證的 job 執行，且不接受改動 .github/ 或 pnpm-lock.yaml 的修正
- [x] #4 未啟用 PI_REPAIR_ENABLED 時維持只診斷的行為，README 與 AGENTS.md 說明修正流程、限制與風險
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
實作：`pi-diagnose.yml` 的 diagnose job 以分支與 commit 找出 PR，計算含 `Pi-Repair-Run:` 的 commit 數。`PI_REPAIR_ENABLED` 為 true 且少於 2 個時進入修正：另外 checkout PR、以 `--ignore-scripts` 安裝相依套件、Pi 改用 `--tools read,grep,find,ls,edit,write --no-mcp --no-session`，在 PR 目錄執行。憑證步驟內不執行 git；Pi 程式檔在執行期間唯讀；報告、session 或 PR 目錄出現憑證原文時作廢。patch 在沒有憑證的後續步驟產生。report job（actions、contents、pull-requests 寫入，無模型憑證）套用 patch、檢查路徑與檔案型態、以 `Pi <pi@ci.invalid>` 提交、非強制推送、用 `gh workflow run ci.yml --ref` 啟動 CI，再更新留言。

PASS：actionlint 1.7.12 無問題。PASS（模擬）：在 ubuntu:24.04 容器以非 root 使用者、真實 git 與 jq 執行 workflow 內的四段 step 指令，gh、pnpm、pi 為替身；九種情境共 31 項檢查全數通過：修正推送與 commit 內容、憑證出現在檔案時作廢、改動 `.github/`、lockfile、symlink 被拒、Pi 未修改、已達 2 次上限、未啟用修正、分支已更新、失敗的 run 不是 PR 最新 commit、無法啟動 CI。`pnpm verify` 通過。

NOT RUN：真實模型呼叫（本機 Pi 沒有 opencode-go 認證）、Pi 1.5.2 在 `--print` 搭配檔案工具的實際行為、GitHub 上以 workflow token 推送與 `workflow_dispatch` 啟動 CI、該 CI 完成後是否再次觸發本 workflow、PR 目錄的 `pnpm install`。AC #1、#2 需要合併後在失敗的 Renovate PR 上驗證，因此未勾選。
<!-- SECTION:NOTES:END -->
