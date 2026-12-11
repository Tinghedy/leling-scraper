# 交接：React 重構還沒做完的部分

給接手的 Claude：請用**繁體中文**回覆。先把這份讀完，再讀下面「開始前先讀」列的檔案，才動手。

## 專案是什麼

台南樂齡（高齡者）課程搜尋網站。使用者是長輩和家屬，所以介面要字大、按鈕大、步驟少。

資料流程：爬蟲和 Gemini 抽課程的 Python 腳本在本機跑 → `data/courses.json` → 網站唯讀顯示。

## 目前狀態（2026-12-02）

- 分支：`feat/react-web`（從 `feat/current-courses` 分出來），最新 commit `6a59f29`，還沒 push。
- 正在把 Streamlit 單體（`app.py`）重構成 **React + Vite + Tailwind 前端**，之後接 **Supabase**。
- 討論後決定**不做 FastAPI**，原因有三：
  - 網站是唯讀的。
  - 使用者操作時不會呼叫 AI。
  - 爬蟲（`run_daily.py`）要用使用者 Mac 上已登入的 Facebook，不會搬上雲端。
  - 以後如果要加「一句話查課」，再單獨加一支 API（FastAPI 或 Supabase Edge Function）藏 Gemini 金鑰。

### 已完成

| 項目 | 位置 |
|---|---|
| 路徑 A「依興趣找課」：首頁兩個大按鈕 → 選主題卡片 → 主題結果頁（區名按鈕＋SVG 行政區地圖＋課程列表＋左邊滑出的篩選抽屜） | `web/src/pages/` |
| 篩選條件和選的區放在網址 query 上，瀏覽器「上一頁」可以用 | `web/src/lib/useFilters.ts` |
| 課程邏輯（status、matches、排序、日期文字），從 `app.py` 一對一翻過來，附 12 個 vitest 測試 | `web/src/lib/courseLogic.ts` |
| 讀資料（現在讀靜態 JSON；換 Supabase 只改這個檔） | `web/src/lib/data.ts` |
| 相鄰行政區 `NEIGHBORS`、`norm_venue`、`merge_courses`，從 `app.py` 抽出來兩邊共用 | `course_data.py` |
| 產生前端資料：`courses.json`（合併後 919 門）、`meta.json`（更新日期、相鄰區）、`tainan_map.json` | `export_web_data.py` → `web/public/data/` |

已驗證：各主題課數、健康運動 12 門／7 區、區名排序都和 Streamlit 版一致。

Streamlit 版 `app.py` 還留著，可以當對照組。路徑 B「依地區找課」目前只有它有。

### 開始前先讀

1. `web/README.md`
2. `web/src/` 底下全部檔案
3. `app.py` 裡路徑 B 的段落：搜尋 `# ── 路徑 B`，往下就是原本的地圖頁

## 接下來要做

照順序做。**每做完一項先給使用者看，等確認了再做下一項。**

### 1. 路徑 B「依地區找課」

用它取代 `web/src/App.tsx` 裡的 `AreaComingSoon`。

- **流程**：選我住的區 → 地圖顯示住的區＋相鄰區，旁邊是課程列表。
- **地圖配色**：深黃＝住的區（`primary`）、淡黃＝相鄰區（`soft`）、灰＝其他；區名下標課數。點一區只看那區，再點一次取消。
- **列表**：分段顯示「住的區／鄰近區／其他區」；另外有「看全台南的課」開關。
- **篩選**：一樣放在左邊抽屜（`FilterDrawer`），主題篩選也放進抽屜。
- **查無結果**：列出「只放寬一個條件，各有幾門」的按鈕，參考 `app.py` 裡 `relax_` 那段。
- **邏輯以 `app.py` 為準**。做完要和 Streamlit 版對照數字是否一致。
- `DistrictMap` 現在只有「有課／沒課」兩種顏色，要擴充成三層（住的區、相鄰、其他）。

### 2. 接 Supabase

- **開始前先問使用者要用哪個 Supabase 專案。**
- 建 `courses` 資料表＋RLS，設成只能讀；schema 放 `supabase/migrations/`。
- `export_web_data.py` 改成上傳腳本，或另寫一支 `upload.py`，用 service role key 上傳。
- 前端只改 `web/src/lib/data.ts`，改用 supabase-js＋anon key。

### 3. 把 pipeline 腳本整理到 `pipeline/` 資料夾

之後再說，**先不要動**。

## 規則

- **無障礙**：
  - 內文至少 20px。
  - 可點元件至少 48px（Tailwind 的 `min-h-tap`）。
  - 黃色底上一律用墨色字。
  - 選中狀態不能只靠顏色，要加 ✓（參考 `ui.tsx` 的 `Pill`）。
  - 顏色只用 `web/src/index.css` 的 `@theme` token，不要寫死色碼。
- **手機優先**：每次改完都要截圖檢查，用 iPhone 尺寸（playwright 的 `devices['iPhone 13']`）和桌機 1280px 各一張。**截圖存在你的 scratchpad，不要存進 `web/` 資料夾。**
- **時區**：「今天」一律用台北時間（`courseLogic.ts` 的 `todayTpe`），不用裝置時區。
- **個資**：
  - 只能上傳 `courses.json` 裡那些已去識別化的欄位。
  - FB 原文、發文者代號、`images/`、`raw/` 都不能進 git 或資料庫。
  - Supabase service role key 和 `GEMINI_API_KEY` 只能留在本機，前端只放 anon key。
- **已知的坑**：React 的 `useEffect` 箭頭函式不要隱式回傳值，要寫成 `() => { ... }`。不然 StrictMode 下整頁會當掉（"destroy is not a function"）。
- **Git**：
  - 使用者沒叫你就不要 commit，也不要 push。
  - 不要動 `deidentify.py`、`run_daily.py`、`requirements.txt`，那是使用者自己還沒 commit 的修改。

## 常用指令

```bash
# 資料有更新時重新產生前端資料（專案根目錄）
venv/bin/python export_web_data.py
# 「問問這堂課」用的貼文（FB 原文，只在本機、不進 git）
venv/bin/python export_posts.py

# React
cd web
npm run dev        # http://localhost:5173（server.host 已開，同 Wi-Fi 手機也能連）
npm test           # 課程邏輯單元測試
npm run build      # 型別檢查＋打包

# Streamlit 對照組（看路徑 B 的數字）
venv/bin/streamlit run app.py

# iOS 模擬器打開
xcrun simctl openurl booted http://localhost:5173
```

---

## 資料更新進度（2026-12-03 上午暫停）

### 已完成
- **教育部**：11 月補讀 11 則＋12 月 20 則，全部判讀完（`leling-courses/output/moe_json/`、`data/moe_columns.json` 新增 17 筆欄位對應）。
- **FB 第一輪（12/2）**：21 間中心抓完；10/15 之後的新貼文 73 則已由 Claude 讀完，寫進 `leling-courses/vision_results.jsonl`（model 標「claude-opus-5-5（人工判讀）」）。
- **網站資料已更新**：`data/courses.json` 1447 列 → `web/public/data/` 合併成 1098 門。
- **影片貼文**：30 支已自動截圖判讀，結果在 `output/影片貼文截圖.md`（沒有回寫網站）。

### 進度（2026-12-03 中午）
- 12/3 抓了 10 間（今天的額度用完）：柳營、白河、大內環湖、關廟、山上、楠西、新市、北門、鹽水、下營。山上、楠西、北門、鹽水、下營顯示 11/2 之後 0 則貼文（可能真的沒發文，也可能解析失敗，下次留意）。
- 新貼文 19 則已讀完寫進 `vision_results.jsonl`（只有永康 2 堂志工課，其他是公告／宣傳／成果展）。網站資料更新為 1449 列 → 合併 1100 門。
- `--refetch-images --since 2026-11-01`：0 則需要下載圖片。
- **還沒抓**：玉井、龍崎、新營、示範中心、北區鎮北（下次一批）。柳營、白河、大內環湖的 last_success 一直是空的（範圍沒抓完整），會一直排第一個，建議改用 `--only <區名>` 指定要抓的中心。
- 注意：FB 重抓後同一則貼文的 pfbid 連結會變，判斷「讀過沒」要用「中心＋發文時間」比對，不能只比連結。

### 繼續的步驟
1. `agentic-facebook status` 確認登入；12/2 曾經連跑多批後被 FB 撤銷登入，**一天只跑一批（10 間）**，不要連跑。
2. `caffeinate -di venv/bin/python run_daily.py`（抓一批）→ `run_daily.py --refetch-images --since 2026-11-01`（下載像課表的貼文圖片）。
3. 讀新貼文：列出 `vision_results.jsonl` 還沒有的課程貼文，照之前的格式寫入；有圖片就用 leling-read-images skill（`image_queue.py`）。
4. `leling-courses`：`export_excel.py`、`export_review.py` → 本專案：`import_courses.py`、`export_web_data.py` → `cd web && npm test && npm run build`。

### 還沒 commit
- 本專案：網站資料、`web/` 的課程卡片（沒資訊的欄位不顯示、「建議打電話向中心確認」）、依地區頁上方精簡、HANDOFF.md。
- `leling-courses`：`data/moe_columns.json`、`vision_results.jsonl`（output/ 不 commit）。
- 人工複查清單變成 79 門（原本 49），還沒看原因：`leling-courses/output/review`。

### 進度（2026-12-10）
- 用新的安全模式抓完剩下 5 間：玉井、龍崎、新營、示範中心、北區鎮北。指令是 `run_daily.py --safe --only 玉井,龍崎,新營,示範,鎮北`，FB 沒有跳安全檢查。
  - `--safe` 做的事：粉專開看得到的瀏覽器慢慢捲（passive＋headed）、社團請求間隔 3–6 秒、一次只抓 30 則、中心之間等 5–10 分鐘、開抓前先確認登入。
  - `--only` 可以用逗號一次指定多間。
- 新貼文 37 則已讀完寫進 `vision_results.jsonl`，共 11 門課：新營成果展的 5 堂體驗課、鎮北 5 筆上課紀錄、示範中心明年一月的烘焙新班。
  - 玉井 25 則是 115 年課程的成果報告，課名和拓點都有，但沒有日期，記成沒有課程。之後做「興趣地圖」時可以回頭用。
- 網站資料：1460 列 → 合併成 1110 門。測試 27 個通過，build 成功。
- 以後抓 FB 建議都加 `--safe`，一天只跑一批。
