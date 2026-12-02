# 台南樂齡課程搜尋（React 版）

React + Vite + Tailwind 的前端，正在從 Streamlit 版（上一層的 `app.py`）搬過來。目前做好「依興趣找課」。

## 開發

```bash
# 1. 產生前端要讀的資料（在專案根目錄）
python3 export_web_data.py        # → web/public/data/

# 2. 啟動
cd web
npm install
npm run dev                        # http://localhost:5173（同 Wi-Fi 的手機、iOS 模擬器也能開）
npm test                           # 課程邏輯的單元測試
```

## 結構

- `src/lib/courseLogic.ts`：課程狀態、篩選、排序、日期文字（從 app.py 一對一翻過來，有測試）
- `src/lib/data.ts`：讀資料。現在讀靜態 JSON，之後換 Supabase 只改這個檔
- `src/lib/useFilters.ts`：篩選條件和選的區放在網址上，瀏覽器「上一頁」可以用
- `src/pages/`：首頁、選主題、主題結果
- `src/components/`：課程卡片、行政區地圖、篩選抽屜、共用小元件
- 色票和無障礙規則（內文 20px、可點元件至少 48px）在 `src/index.css` 的 `@theme`
