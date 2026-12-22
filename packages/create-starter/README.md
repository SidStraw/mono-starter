# create-sid-starter

使用你既有的 Node/pnpm 環境建立專案，不限定版本管理工具：

```sh
npx create-sid-starter@latest my-project
npm create sid-starter@latest my-project
```

安裝器需要 Node.js 20+ 才能啟動，支援 macOS/Linux 的 arm64、x64。專案版本需求取自來源 `package.json` 的 `engines.node` 與 `engines.pnpm` 範圍，範圍內的版本都可以使用。`packageManager` 需要精確版本，供 CI 使用，且必須落在 `engines.pnpm` 範圍內；未宣告 `engines.pnpm` 時只接受該精確版本。範本依賴仍依 lockfile 安裝。

請先使用自己的版本管理工具啟用範圍內的 Node/pnpm，並確保 Git 可以執行。安裝器不安裝或切換工具、不建立 `.toolchain`、不覆寫 PATH、不修改或清除全域設定與工具快取。

缺少工具、版本超出範圍、執行格式錯誤（ENOEXEC/-8）、權限不足與版本探測失敗會分別提示，附目前版本、接受範圍與工具路徑。範圍支援 `>=`、`>`、`<`、`<=`、`^`、`~`、`24.x` 與 `||`；連字號範圍與 prerelease 標記會被拒絕。環境不符時停止，目的地尚未建立。npm 僅用於 npx 入口；直接使用 CLI 時可以沒有 npm。

```sh
# 只檢查主機工具，不下載範本或建立專案
npx create-sid-starter@latest --doctor

# 仍檢查環境與版本，只略過依賴安裝及 Backlog 初始化
npx create-sid-starter@latest my-project --no-install

# 指定 Git URL 或本機 repository，以及固定 branch/tag
npx create-sid-starter@latest my-project --repo /path/to/template --ref v1.0.0

npx create-sid-starter@latest --help
```

`--doctor` 檢查工具是否可用，範本版本會在建立專案時比對。工具探測與安裝的子行程禁止 Corepack 自動下載／寫入版本宣告，並停用 pnpm 自動切版與 runtime 下載。第三方 shim 因管理器未啟用或禁止下載而失敗時，請透過自己的管理工具處理；安裝器不嘗試繞過或修復它。

目的地必須尚未存在，目錄名稱使用小寫英文字母、數字、`-`、`_`。只複製 Git 追蹤檔案，排除舊 Git/Backlog 歷史、工具與常見秘密，保留共用套件 scope。來源 `.npmrc` 不會被複製，會產生只含 pnpm 10 停止切版的專案設定。

版本落在範圍內才安裝專案依賴並初始化 Backlog；進入目的地後會再次驗證工具選擇。範本附帶的 `mise.toml` 會一併複製，使用 mise 時進入新專案後執行一次 `mise trust`。安裝失敗保留專案檔案，請依產生的 README 恢復。完成後使用原本的環境：

```sh
cd my-project
pnpm dev

# 完整驗收需要 Chromium
pnpm exec playwright install chromium
pnpm verify
```

完全沒有 Node/npm 時，npx 無法啟動；請先透過既有管理工具或 [Node.js 官方安裝方式](https://nodejs.org/en/download) 準備。Vite+ 的 create 入口可能先選擇自己的工具環境，因此本安裝器提供 npx／直接 CLI 入口；不保證能透過 vp create 保留原本的工具選擇。
