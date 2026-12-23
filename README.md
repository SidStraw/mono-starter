# Vite+ monorepo starter

框架中立的 TypeScript 起點。`apps/web` 透過公開 API 使用 `packages/core`；Vite+ 負責開發、檢查、測試與建置。Renovate 提出依賴更新，GitHub Actions 執行驗證並在通過後自動發布，Pi 可按需協助分析 CI 失敗。

## 開始使用

需要 Git、網路，以及與 `package.json` 的 `engines.node`、`engines.pnpm`、`packageManager` 完全相同的 Node.js 與 pnpm。版本是精確鎖定的，由 Renovate 提出更新；專案只檢查版本，不安裝或切換 Node/pnpm，不修改 PATH 或全域設定。

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm dev
```

Linux 缺少瀏覽器函式庫時，可使用 `pnpm exec playwright install --with-deps chromium`。

### 工具版本

同一組精確版本宣告在四個地方，Renovate 會一起更新：

| 位置                           | 讀取者                  |
| ------------------------------ | ----------------------- |
| `engines.node`、`engines.pnpm` | pnpm 與安裝器的版本檢查 |
| `packageManager`               | CI 的 pnpm/setup、Vite+ |
| `mise.toml`                    | 本機的 mise             |
| workflow 的 `runtime: node@…`  | CI 的 Node              |

使用 mise 時，第一次進入專案先執行 `mise trust`，再執行 `mise install`。之後每當版本更新合併進來，再執行一次 `mise install`；mise 會把新版本裝在自己的目錄，不影響其他專案與全域預設。其他版本管理工具請啟用相同版本。腳本與 AI agent 的非互動 shell 不會隨目錄切換版本，請改用 `mise exec -- pnpm verify` 這類寫法。

pnpm 版本不同時會直接停止並顯示需要的版本，不會自行下載或切換（`pnpm-workspace.yaml` 的 `pmOnFail: error`、`runtimeOnFail: error`）。Vite+ 的 `vp run` 會把 `packageManager` 指定的 pnpm 下載到自己的資料目錄（macOS、Linux 為 `~/.local/share/vite-plus`）供任務內部使用，PATH 上的 pnpm 不受影響。

| 指令               | 用途                                                    |
| ------------------ | ------------------------------------------------------- |
| `pnpm dev`         | 啟動 web，並監看、重新建置 core                         |
| `pnpm check`       | 格式、lint、嚴格 TypeScript 型別檢查                    |
| `pnpm test`        | 單元測試、公開套件介面測試、Playwright production 測試  |
| `pnpm build`       | 依相依性順序建置 packages 與 apps                       |
| `pnpm verify`      | 不使用任務快取的完整建置、檢查、測試與 production audit |
| `pnpm tasks`       | 專案本機 Backlog CLI                                    |
| `pnpm tasks:board` | 終端機看板                                              |
| `pnpm tasks:web`   | localhost 看板，不自動開啟瀏覽器                        |

測試需要 Chromium 與 localhost 監聽權限；audit 需要網路，查詢失敗會使驗收失敗。

## 專案結構

- `apps/web`：最小網頁範例。
- `packages/core`：共用邏輯、單元測試與公開 exports，建置後輸出 JavaScript 和型別宣告。
- `tests`：套件使用端測試與瀏覽器測試。
- `.github/workflows`：一般 CI 與自動發布、選用的 Pi 失敗診斷。
- `backlog`：使用 Backlog CLI 管理的任務。

跨 package 使用套件名稱與 `workspace:*`，透過 `dist` 的公開 exports 匯入。新增 package 時，沿用嚴格 TypeScript 設定，以 Vite+ 的 `dependsOn` 宣告建置順序；避免 TS paths、來源 alias、反向匯入 app 與循環相依。

## CI 與依賴更新

[Starter CI](.github/workflows/ci.yml) 在 PR、main push 或手動觸發時執行。官方 [pnpm/setup](https://github.com/pnpm/setup) 讀取 `package.json` 的 pnpm 版本，並以 workflow 明確宣告的 Node 版本準備 runner，再以 frozen lockfile 安裝；兩個平台都直接執行 `pnpm verify`。PR job 僅有讀取權限，不使用模型憑證。

自動更新由 Renovate 提出 PR。先在 GitHub 為目標 repository 安裝 [Renovate App](https://docs.renovatebot.com/getting-started/installing-onboarding/)；未安裝時不會有任何更新 PR。安裝後它依 [renovate.json](renovate.json) 管理：

- `package.json` 的相依套件與 `packageManager`，`pnpm-workspace.yaml` 的 catalog 與 overrides。
- workflow 的 Action（鎖定 commit SHA）、`runtime: node@…` 與 runner 版本。
- 每週一次的 lockfile 更新。

`engines`、`packageManager`、`mise.toml` 與 workflow 內的同一個工具版本會在同一個 PR 更新。Node 維持在 24.x；semantic-release 26 與 conventionalcommits preset 10 需要 Node 26.13+，暫時保留在前一個主版本，與 Node 主版本一起調整。Node 或 pnpm 的更新合併後，本機執行 `mise install` 取得新版本。

預設由維護者審查合併；若要開啟 automerge，先將 `starter/linux-x64`、`starter/macos-arm64` 設為必要檢查，並要求分支與 main 同步。

共用開發依賴的版本放在 `pnpm-workspace.yaml` 的 catalog。Vite+ 的 Vite alias 與 Vitest override 依[官方安裝方式](https://github.com/voidzero-dev/vite-plus/tree/main/packages/cli#installation) 保持與其內含版本一致。vite-plus 自 1.7 起，`@voidzero-dev/vite-plus-core` 改用跟隨 Vite 的版號，Renovate 因此把 vite-plus、Vite alias 與 Vitest override 放在同一個 PR，不拆分主版本。若升版需要調整設定，使用 `pnpm exec vp migrate` 協助遷移，再執行完整驗證。安裝腳本由 pnpm 的 `allowBuilds` 管理，新增允許項目需要審查。

## 自動發布

main 的兩個平台驗證通過後，`release` job 以 [semantic-release](https://semantic-release.gitbook.io/semantic-release/) 依 Conventional Commits 決定版本：

| Commit                              | 版本   |
| ----------------------------------- | ------ |
| `feat`                              | minor  |
| `fix`、`perf`、`chore(deps)`        | patch  |
| 含 `BREAKING CHANGE` 或 `!`         | major  |
| 其他（`docs`、`chore`、`refactor`） | 不發布 |

Renovate 的更新使用 `chore(deps)`，合併後會產生 patch 版本。使用 squash merge 時，PR 標題就是判斷依據。每次發布會建立 `vX.Y.Z` 標籤與 GitHub Release，並把 `packages/create-starter` 以同一版本發布到 npm。版本只存在於標籤與 npm，流程不推送 commit，`package.json` 的 `version` 不隨發布變動。

發布預設關閉，啟用步驟：

1. 維護者手動發布一次 `create-sid-starter`。npm 的 trusted publisher 只能設定在已存在的套件上。
2. 在 npmjs.com 的套件設定加入 trusted publisher：GitHub Actions、repository `SidStraw/mono-starter`、workflow 檔名 `ci.yml`。
3. 到 repository 的 **Settings → Secrets and variables → Actions** 新增 Variable `RELEASE_ENABLED`，值為 `true`。

release job 只在 main 的 push 執行，以 `contents: write` 建立標籤與 Release，以 `id-token: write` 向 npm 換取短期憑證，不存放 npm token。PR 驗證維持唯讀。

從本範本建立的專案沒有 `RELEASE_ENABLED`，不會發布。啟用前先依專案調整 [.releaserc.json](.releaserc.json) 的 npm 設定，或移除該外掛。

## Pi 協助診斷 CI

[Pi CI diagnosis](.github/workflows/pi-diagnose.yml) 使用 Pi 原生 CLI，有兩種觸發方式：

- **自動**：Renovate 的更新 PR（`renovate/` 分支）在 Starter CI 失敗後自動執行。Pi 讀取 PR 說明中的 release notes、排除 lockfile 的檔案差異，以及失敗日誌的最後 100,000 bytes，判斷是哪個更新造成失敗、本專案需要調整什麼、該執行哪些測試，並把結果更新在該 PR 的單一留言。fork 與其他分支的 PR 不會觸發。
- **手動**：維護者在預設分支選擇任何失敗的 Actions run ID，Pi 只讀取失敗日誌，結果寫入該次診斷的 Actions summary。

每次自動診斷都會呼叫一次模型；同一個 PR 有新的 CI 結果時，進行中的診斷會被取代。通過驗證的更新不會觸發診斷。預設只診斷；設定 `PI_REPAIR_ENABLED` 後，Pi 會接著嘗試修正並把 commit 推送到該 PR，見[自動修正](#自動修正)。Pi 不決定 CI 結果，也不合併。

到 repository 的 **Settings → Secrets and variables → Actions** 設定。provider、模型與 key 是各自獨立的值，換服務只需要改這三項：

| 類型     | 名稱                  | 值                                                  |
| -------- | --------------------- | --------------------------------------------------- |
| Variable | `PI_DIAGNOSE_ENABLED` | `true`                                              |
| Variable | `PI_PROVIDER`         | Pi 的 provider 名稱                                 |
| Variable | `PI_MODEL`            | 該 provider 的模型 ID                               |
| Secret   | `PI_API_KEY`          | 該 provider 的 API key                              |
| Variable | `PI_REPAIR_ENABLED`   | `true`（選用，啟用自動修正）                        |
| Variable | `PI_BASE_URL`         | 選用：改送到自己的 gateway，取代 Pi 內建的 API 位址 |

| 服務        | `PI_PROVIDER` | `PI_MODEL`        | `PI_API_KEY`                                                     |
| ----------- | ------------- | ----------------- | ---------------------------------------------------------------- |
| Claude API  | `anthropic`   | `claude-opus-5-5` | 在 [Claude Console](https://platform.claude.com/) 建立的 API key |
| OpenCode Go | `opencode-go` | `glm-5.3`         | OpenCode Console 中已訂閱 Go 的 API key                          |

適用於 Pi 內建、以單一 API key 認證的 provider；以 OAuth 訂閱登入，或像 AWS Bedrock、Google Vertex 以其他方式簽署請求的 provider 不適用。模型 ID 以已安裝的 Pi 版本內建的目錄為準，可能比供應商最新的模型晚一些。下列指令會印出該模型的 API 位址，ID 不存在時會報錯：

```sh
pnpm exec node .github/pi-proxy.mjs upstream anthropic claude-opus-5-5
```

日誌片段、PR 說明與差異，以及修正時 Pi 讀取的檔案內容會送往所選的 provider，用量與費用依該 provider 計算。使用 OpenCode Go 時，`Use balance` 開啟後超出 Go 用量可能改扣 Zen 餘額。

workflow 使用 `pi --print --session <檔案>`，每次執行完成就退出，不開啟互動介面。一次性執行與 session 保存是分開的功能。診斷時 Pi 的工具、擴充功能與專案設定都停用；它提供建議，實際測試結果以 CI 為準。

### 模型憑證的保護

- `PI_API_KEY` 只交給一個 proxy 行程（[pi-proxy.mjs](.github/pi-proxy.mjs)），由 stdin 傳入；Pi 執行期間，它不在任何行程的啟動參數或環境變數中。
- Pi 以另一個系統使用者 `pi-agent` 執行，該使用者沒有 sudo。Pi 拿到的只有 proxy 的本機位址與一個占位字串，proxy 轉送時才把占位字串換成真正的 key。
- 所以 Pi 的行程、它讀得到的檔案與它的輸出都不含 key；輸入內容即使夾帶給模型的指示，也沒有 key 可以取得。
- 啟動 Pi 之前，workflow 會實際檢查 `pi-agent` 不能使用 sudo、也讀不到 proxy；任一項不成立就不啟動。Pi 結束後先停止 proxy，才處理 Pi 寫過的檔案。
- 寫入 repository 與 PR 的是另一個 job，它不接觸 key，留言中的 `@` 會被中和，避免模型輸出通知任何帳號。PR 說明、差異、日誌與 repository 檔案都以不可信資料處理。

### 自動修正

`PI_REPAIR_ENABLED` 為 `true` 時，Renovate PR 的自動診斷會多做修正：

1. Pi 取得檔案工具（`read`、`ls`、`edit`、`write`），在該 PR 的 checkout 中檢視原始碼並直接修改需要調整的檔案。這些工具都在 Pi 的行程內執行；shell、`grep` 與 `find` 會啟動其他程式，所以不提供，Pi 也就不能執行指令或測試。PR 的相依套件以 `--ignore-scripts` 安裝供 Pi 閱讀；更新 Node 或 pnpm 版本的 PR 無法用該 job 的工具安裝，Pi 就只讀 repository 的原始碼。
2. 不接觸模型憑證的 job 把修改套用成一個 commit，推送到該 Renovate 分支，並在新 commit 啟動 Starter CI。以 workflow token 推送不會觸發 `pull_request` 事件，所以這次 CI 由 `workflow_dispatch` 啟動，檢查結果同樣掛在該 commit。
3. 新的 CI 仍失敗時再試一次。每個 PR 最多 2 個 Pi 修正 commit，之後只留診斷。

Pi 的 commit 作者是 `Pi <pi@ci.invalid>`，標題為 `fix(deps): apply Pi repair after failed verification`，訊息結尾的 `Pi-Repair-Run:` 指向產生它的 workflow run。`git log --author='^Pi <'` 可以列出這些 commit。

修正在推送前沒有測試過，是否有效只看新 commit 的 CI；合併仍由維護者決定，審查時請確認測試沒有被改弱。下列修正不會套用，原因會寫在 PR 留言：

- 改動 `.github/` 或 `pnpm-lock.yaml`。需要更新 lockfile 的修正（例如新增相依套件）仍由人處理。
- 加入 symlink 或 submodule，或 patch 超過 200,000 bytes。
- 分支在診斷期間已經更新。

Renovate 看到分支上有其他作者的 commit 後，會停止自動 rebase 該 PR，Pi 的修正因此不會被覆蓋。要讓 Renovate 重新產生分支時，勾選 PR 說明中的 rebase 核取方塊，Pi 的 commit 會被捨棄。

啟用前要知道的事：修正時 Pi 可以讀寫 PR checkout 中的檔案，而 release notes、日誌與相依套件的內容都可能夾帶給模型的指示，所以它提出的修改不一定是你要的；這由上面的套用限制、每個 PR 的次數上限與人工審查把關。模型憑證不在 Pi 能接觸的範圍內。被誘導的 Pi 仍然可以在時間上限內透過 proxy 呼叫模型，所以建議替 CI 準備專用且有用量上限的 key。

失敗與接續方式：

- [原生 Pi 設定](.github/pi-settings.json) 將 HTTP 無回應逾時設為 90 秒，暫時性錯誤最多自動重試 2 次。認證錯誤、額度用盡等非暫時性錯誤會失敗，需要先處理原因。
- 單次 Pi 行程診斷時最多執行 6 分鐘、修正時最多 10 分鐘，整個 job 最多 20 分鐘；失敗或空白結果不算成功。這些是時間與重試限制，不是費用上限。
- session 以 `pi-session-<CI run ID>` artifact 保存 7 天，包含對話與日誌片段，不上傳 Pi 的認證檔。其可見範圍依 repository 的 Actions artifact 存取權限。自動修正每次都從 PR 的檔案重新開始，不保存也不接續 session。
- 同一次 Pi workflow 選 **Re-run failed jobs** 時，會先下載既有 session，再接續診斷。若第一次失敗在建立 session 之前，會重新建立診斷。
- 若要另開 workflow 接續，`run_id` 填原本失敗的 **CI run ID**，`resume_run_id` 填先前的 **Pi diagnosis run ID**。指定的 artifact 不存在或下載失敗時，流程會失敗，不會默默改開新對話。

接續使用已落盤的對話歷史，不保證保留中斷瞬間尚未寫入的串流內容。runner 消失或 artifact 上傳失敗時，也無法保證復原該次新增紀錄；模型正常失敗及行程逾時後，workflow 會嘗試保存 session。

未啟用 `PI_DIAGNOSE_ENABLED` 時，Pi job 會跳過；啟用後缺少 provider、model 或 key，job 會失敗。一般 CI 不受 Pi 設定影響。自動與手動診斷都以預設分支上的 workflow 為準，必須先合併到預設分支才能執行。

本機可使用 `PI_CODING_AGENT_DIR="$PWD/.pi/agent" pnpm exec pi` 協助開發與執行測試，將設定及 session 留在已忽略的專案目錄。依 [Pi 文件](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/docs) 設定自己的模型認證，完成變更後執行 `pnpm verify`。

## 建立另一個專案

獨立 npm 安裝器 `create-sid-starter` 尚未發布。發布後可在任意工作目錄執行：

```sh
npx create-sid-starter@latest my-project
npm create sid-starter@latest my-project
```

安裝器需要 Node.js 20+ 才能啟動；建立專案時，啟動安裝器的 Node、PATH 選到的 Node/pnpm 都必須符合範本宣告的精確版本，並且 Git 可以執行。npm 僅用於 npx 入口，不是直接執行安裝器的必要工具。若完全沒有 Node/npm，需先透過既有管理工具或 [Node.js 官方安裝方式](https://nodejs.org/en/download) 準備啟動環境。

安裝器使用目前環境，讀取範本需求後才建立目的地。Vite+ 的 create 入口可能先選擇自己的工具環境，因此不再註冊安裝器的 vp create 入口；專案仍使用 Vite+ 建置與測試。缺少工具、版本不符、無法執行、權限不足與版本探測失敗會分別提示目前版本、需求及工具路徑；請使用既有版本管理工具修正後重新執行。安裝器不安裝 Node/pnpm、不清除工具快取、不變更 PATH 或全域設定。

```sh
# 只檢查目前工具能否執行，不下載範本或建立檔案
npx create-sid-starter@latest --doctor

# 環境仍需符合範本需求，只略過專案依賴與 Backlog 初始化
npx create-sid-starter@latest my-project --no-install

# 指定來源與 branch/tag，本機來源只取已 commit 的內容
npx create-sid-starter@latest my-project --repo /path/to/template --ref v1.0.0

# 本 repository 的開發入口
pnpm create:project ../my-project
```

`@latest` 指 npm 上最新版安裝器；範本每次從來源分支取得最新 commit，專案依賴仍依 lockfile 安裝。目的地必須尚未存在，目錄名稱使用小寫英文字母、數字、`-`、`_`，並作為 root package 名稱；共用套件保留 `@starter` scope。範本必須宣告 `engines.node` 與精確 `packageManager`，不接受帶有自動 runtime 管理的舊範本。

只複製 Git 追蹤的檔案，排除原 Git/Backlog 歷史、工具、產物與常見秘密檔，拒絕 symlink。來源 `.npmrc` 不會被複製；安裝器會產生只含停止 pnpm 10 自動切版、啟用版本檢查的專案 `.npmrc`。pnpm 12 的對應策略由 `pnpm-workspace.yaml` 的 `pmOnFail: error`、`runtimeOnFail: error` 宣告。

探測與安裝的子行程會禁止 Corepack 網路下載與自動寫入版本宣告，探測時停用 pnpm 自動切版，安裝時讓版本或 runtime 差異直接失敗。這些限制不修改使用者設定。第三方 shim 若因禁止下載或管理器尚未啟用而無法提供版本，安裝器會停止並請使用者處理；不會繞過 shim。

環境符合後，安裝器使用選到的 pnpm 安裝依賴並初始化獨立的 Backlog。新專案沿用範本的 `mise.toml`，使用 mise 時進入目錄後執行一次 `mise trust` 與 `mise install`。安裝前會在目的地再次檢查，避免管理器因目錄變化而換到其他工具。失敗時保留已產生的檔案，依本頁的開始使用步驟恢復，再按需初始化 Backlog：

```sh
pnpm exec backlog init my-project --defaults --no-git --integration-mode cli --agent-instructions agents --include-remote false --check-branches false --auto-open-browser false
pnpm exec backlog config set filesystemOnly true
pnpm exec vp fmt AGENTS.md
pnpm exec playwright install chromium
pnpm verify
```

`--doctor` 只檢查主機工具的可用性；範本的版本需求會在建立專案時檢查。它不下載範本，也不保證每一種第三方 shim 都沒有自己的外部行為。安裝器不呼叫任何版本管理工具的安裝／切版命令。

套件位於 `packages/create-starter`，root 維持 private。發布前執行 `pnpm verify`，再打包並從空目錄驗證：

```sh
pnpm --dir packages/create-starter pack --out /tmp/create-sid-starter-0.1.0.tgz
cd /tmp
npx --yes --package=/tmp/create-sid-starter-0.1.0.tgz create-sid-starter my-project
```

本機 commit 與打包不代表已發布 npm；首次發布需維護者明確授權並手動執行，之後的版本由[自動發布](#自動發布)處理。新 repository 需要自行啟用 Renovate、設定必要 CI 檢查；需要 Pi 診斷時才設定模型。更多用法見 [安裝器 README](packages/create-starter/README.md)。
