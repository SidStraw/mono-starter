---
id: TASK-13
title: Pi 的模型憑證改由 proxy 持有，並支援任意內建 provider
status: Done
assignee:
  - '@claude'
created_date: '2026-12-23T02:49:00Z'
updated_date: '2026-12-23T03:06:00Z'
labels: []
dependencies: []
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi 啟用檔案工具後讀得到自己行程的環境變數與啟動參數，模型 API key 可能被夾帶指示的內容誘導外洩。維護者要求改為 Pi 行程完全不持有 key，並且 provider、模型與 key 的設定要通用，例如改用 Claude API key 而不是 OpenCode Go。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Pi 行程的環境變數、啟動參數與可讀檔案都不含模型 API key，key 只存在於 Pi 使用者讀不到的 proxy 行程
- [x] #2 proxy 存活期間不執行任何 Pi 寫入的內容，Pi 結束後 proxy 一定被停止
- [x] #3 只設定 PI_PROVIDER、PI_MODEL 與 PI_API_KEY 就能使用 Pi 內建的任一 API key 型 provider，README 以 Anthropic 為主要範例
- [x] #4 proxy 的轉送與憑證替換有自動化測試，並以真實的 Pi 經由 proxy 完成一次含檔案修改的執行
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## 實作
- `.github/pi-proxy.mjs`：`serve` 由 stdin 讀入 key，把 Pi 送出的占位字串在 header 與 URL 中換成 key 後轉送；`upstream` 從 Pi 內建目錄查出 provider/model 的 API 位址。
- `.github/workflows/pi-diagnose.yml`：新增啟動與停止 proxy 的步驟；Pi 改以沒有 sudo 的系統使用者 `pi-agent` 執行，環境只含 PATH、HOME、agent 目錄；啟動前檢查 pi-agent 不能 sudo、讀不到 proxy；修正模式工具縮為 read、ls、edit、write。
- provider、模型與 key 由 `PI_PROVIDER`、`PI_MODEL`、`PI_API_KEY` 決定，`PI_BASE_URL` 可選；README 以 Anthropic 為主要範例。

## 驗證
- PASS `pnpm verify`（28 個 Vitest，含 4 個 proxy 測試；1 個 Playwright；audit 無已知弱點）
- PASS actionlint 1.7.12
- PASS Linux 容器（node:24.22.3-bookworm-slim、非 root 且有 NOPASSWD sudo 的 runner 使用者、真實 Pi 1.5.2、執行 workflow 實際的步驟指令、上游為本機替身）21 項：Pi 以 pi-agent 執行並寫入檔案、上游收到真正的 key、pi-agent 不能 sudo 且讀不到 proxy 的環境與記憶體、Pi 可及的檔案皆不含 key、proxy 被停止且檔案歸還、pi-agent 有 sudo 時 Pi 不啟動
- PASS macOS 真實 Pi 經 proxy：Anthropic 格式（含 write 工具）與 OpenAI 相容格式（opencode-go/glm-5.3）各一次，上游皆為本機替身
- NOT RUN GitHub hosted runner 上的執行、真實模型呼叫（沒有可用的 key）
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Pi 的模型 API key 改由憑證 proxy（`.github/pi-proxy.mjs`）持有：key 經 stdin 進入 proxy，Pi 以沒有 sudo 的系統使用者 `pi-agent` 執行，只拿到 proxy 的本機位址與占位字串；proxy 在處理 Pi 寫過的檔案之前停止。provider、模型與 key 由 `PI_PROVIDER`、`PI_MODEL`、`PI_API_KEY` 決定，README 以 Claude API 為主要範例。

驗證：`pnpm verify`、actionlint、Linux 容器中以真實 Pi 執行 workflow 步驟的 21 項檢查、macOS 上 Anthropic 與 OpenAI 相容格式各一次，皆通過；PR #3 兩平台 CI 通過並合併（0b814d3）。

尚未驗證：GitHub hosted runner 上的實際執行與真實模型呼叫，需等設定 `PI_API_KEY` 後由失敗的 Renovate PR 或手動診斷驗證（與 TASK-11、TASK-12 的未勾項目一起）。
<!-- SECTION:FINAL_SUMMARY:END -->
