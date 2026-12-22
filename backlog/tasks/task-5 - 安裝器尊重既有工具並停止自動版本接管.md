---
id: TASK-5
title: 安裝器尊重既有工具並停止自動版本接管
status: Done
assignee:
  - '@codex'
created_date: '2026-10-15 12:04'
updated_date: '2026-10-15 12:24'
labels: []
dependencies: []
type: enhancement
ordinal: 5000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
使用者以既有版本管理工具控制環境，專案的 pnpm 自動切版與安裝器建立 .toolchain 會形成多層管理，已出現 ENOEXEC -8。使用者明確要求安裝器只檢查與提示，符合需求才安裝專案依賴，不替使用者安裝或切換 Node/pnpm。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 移除安裝器的 Node/pnpm 安裝、symlink 與 PATH 覆寫；保留使用者工具，不寫入或清除全域設定與快取。
- [x] #2 讀取範本版本需求並在建立目的地前檢查目前 Node/pnpm；缺少、版本不符、不可執行與探測失敗有明確且去敏的提示。
- [x] #3 doctor 只檢查主機且不下載範本或建立檔案；探測與安裝停用支援工具的自動下載/切版，版本要求保留精確版本。
- [x] #4 同步移除專案自動 runtime 下載設定與過時文件，CI 明確準備版本；補齊缺漏與切版回歸、實際 npx 和完整驗收。
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 將精確 Node/pnpm 需求改為純驗證宣告；保留 packageManager 並在子行程範圍抑制 Corepack/pnpm 自動下載與版本切換。
2. 安裝器以啟動目錄的使用者 PATH 解析工具，區分找不到、ENOEXEC/EACCES、非零退出/逾時；先比較版本再建立目的地，doctor 不下載範本。
3. 安裝依賴前在目標目錄重新確認工具未被 manager 切換；使用已驗證的 pnpm 路徑執行 frozen install 與 Backlog，不安裝工具、不改 PATH。
4. 更新 README、AGENTS 與 CI 明確環境設定，更新 lockfile，補齊真實 CLI/打包與環境副作用測試並完整驗收，建立本機 commit。
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
實作：移除安裝器 npm 安裝工具、symlink 與 PATH 覆寫；從使用者 PATH 解析工具並保留 shim 路徑。來源 engines.node 與 packageManager 維持精確版本，原專案改為 engines.node=24.21.0、engines.pnpm=12.8.2，移除 devEngines.runtime 與 lockfile runtime 下載。
子行程限制：Corepack 禁止下載、project spec 切換、自動 pin；pnpm10 停用自動切版；探測時只讀實際版本，安裝時版本與 runtime 不符直接 error。覆寫僅限必要子行程環境鍵，不改 PATH 或全域設定。
專案兼容設定：pnpm12 用 workspace pmOnFail/error 與 runtimeOnFail/error；pnpm10 用專案 .npmrc 停止切版及嚴格版本檢查。pnpm12 拒絕 workspace 中的 legacy settings，因此舊版策略使用 .npmrc。來源 .npmrc 仍排除；產生的新設定只有兩個固定安全欄位。
PASS：原專案與真實 npx 產生的新專案皆 pnpm verify 通過：24 Vitest tests、1 Playwright production test、build、format/lint、strict TypeScript/checkJs、production audit，0/7 cache hit。
PASS：缺少工具、Node/pnpm 版本差異、ENOEXEC/-8、EACCES、probe 非零且錯誤去敏、doctor 無下載、同版本安裝不改 PATH、不安裝工具、管理器因目錄換版時停止、npx offline tarball。
PASS：實際使用者 mise pnpm10.33.2，doctor 可顯示實際版本；npx tarball 遇到範本需要12.8.2時清楚提示，目的地未建立，沒有全域cache的-8。裸 pnpm10 在新版專案直接回報版本不符。
PASS：既有 Node24.21.0/pnpm12.8.2 環境下，npx tarball 完成依賴與 Backlog 初始化，未建立 .toolchain，node_modules/.bin/node 不存在。mise config 與原故障cache的 SHA256 比對不變。
PASS：actionlint v1.7.12 驗證兩個workflow（shellcheck未執行）；CI以既有pnpm/setup明確runtime=node@24.21.0準備runner，使用runner.temp目錄。
Artifact：artifacts/create-sid-starter-0.1.0.tgz，SHA256 4f5ae616ac5764d11384e4a7fa42653f5275b17bfb6d0f1a50027d8153d6ab40。
NOT RUN：GitHub Actions遠端執行、Linux真機、npm registry發布；未改使用者全域環境或清除既有工具。新版範本需先更新遠端來源，舊devEngines.runtime範本會明確拒絕。

最後的 Vite+ smoke trace 顯示 vp create 先將 pnpm PATH 指向 Vite+ 自己的 package_manager cache。安裝器本身未安裝工具，但此外層入口會有獨立的工具選擇；在完成前需釐清或移除安裝器對此外層入口的依賴及保證。

最終調整：Vite+ create smoke trace 確認外層會先將 pnpm 換成 Vite+ cache，因此撤下 create.templates 註冊及 vp create 使用範例；保留 Vite+ 既有 build/check/test orchestration，安裝入口以 npx/直接CLI為主，不改 Vite+ 全域模式。
最終原專案 pnpm verify 再次通過（24+1 tests、audit、0/7 cache）；獨立打包/npx回歸也通過。程式邏輯與已完成的真實 npx 安裝一致，此次另移除 Vite+ create 註冊與更新文件。
最終 tarball SHA256 更新為 2d02ec32da37d5b35aa7115a5b509f4be1bc7c25c6e4e42fbb07f0caba8337e7。
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
安裝器改為尊重使用者目前的工具環境，版本符合才安裝專案依賴；缺少、版本差異、不可執行與權限錯誤有清楚提示。移除 Node/pnpm 接管與 runtime 下載，更新文件、AGENTS、CI、lockfile，撤下會另選工具環境的 Vite+ create 入口。原專案與 npx 建立的新專案完整驗收通過，實際 mise pnpm10 差異提示與全域設定/故障快取雜湊驗證通過。
<!-- SECTION:FINAL_SUMMARY:END -->
