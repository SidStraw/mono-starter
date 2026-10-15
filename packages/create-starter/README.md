# create-sid-starter

從任意工作目錄建立新專案，不必先 clone 範本 repository：

```sh
npx create-sid-starter@latest my-project
```

同一個安裝器也支援 npm create 與已安裝的 Vite+：

```sh
npm create sid-starter@latest my-project
vp create create-sid-starter -- my-project
```

安裝器每次取得 `SidStraw/mono-starter` 預設分支的最新 commit。`@latest` 選擇 npm 上最新版安裝器；專案依賴依範本 lockfile 安裝。

執行安裝器需要 Node.js 20+、npm、Git 與網路，支援 macOS/Linux 的 arm64、x64。不需要預先安裝 pnpm。安裝前會列出主機環境與缺少工具，提供修復指引；安裝後會確認專案本機 Node/pnpm 版本符合範本宣告。

若電腦完全沒有 Node/npm，`npx` 本身無法啟動。先安裝 [Node.js LTS（包含 npm/npx）](https://nodejs.org/en/download)。缺少 Git 時，安裝 [Git](https://git-scm.com/downloads) 後重新執行。

```sh
# 只檢查主機，不產生檔案或下載範本
npx create-sid-starter@latest --doctor

# 只產生檔案，稍後安裝
npx create-sid-starter@latest my-project --no-install

# 固定範本 branch/tag；來源可使用 Git URL 或本機 Git repository
npx create-sid-starter@latest my-project --ref v1.0.0

npx create-sid-starter@latest --help
```

目的地必須尚未存在；目錄名稱使用小寫英文字母、數字、`-`、`_`，並作為 root package 名稱。只複製 Git 追蹤的範本檔案，排除原 Git/Backlog 歷史、工具、產物及常見秘密檔；保留共用套件 scope。

Node 版本取自 `devEngines.runtime`，pnpm 版本取自 `packageManager`，兩者都需要精確版本。工具安裝於新專案 `.toolchain` 與 `node_modules`，不更動全域版本。安裝器會安裝依賴、初始化獨立的 Backlog，最後驗證本機版本；安裝失敗時保留專案檔案並提示恢復方式。

完成後：

```sh
cd my-project
export PATH="$PWD/.toolchain/bin:$PATH"
pnpm dev
```

完整驗證另需 Chromium：

```sh
pnpm exec playwright install chromium
pnpm verify
```

Vite+ 的 npm 範本與參數轉交方式見[官方文件](https://viteplus.dev/guide/create)。
