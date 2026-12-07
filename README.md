# PulseTrade — 免 API Key 即時台美股與台指期夜盤監控（Web PWA + Android APK）

一個零 API Key、同時支援 **Web PWA** 與 **Android 原生 APK**、開箱即部署至 Vercel 的台股、美股與台灣期交所日/夜盤即時監控看盤系統。

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fccduckcc%2Fpulsetrade)

## 核心功能

- **免 API Key 即時報價與中文全市場搜尋**
  - **證交所 TWSE / 櫃買 TPEx**：上市/上櫃 2,400+ 檔中文股名與代碼搜尋、即時成交價、**最佳五檔委買/委賣深度**與單筆成交量。
  - **期交所 TAIFEX 日盤 / 夜盤**：台指期（`TXF:NIGHT` / `TXF:DAY`）、小台指、微台指、電子期即時報價、五檔與逐分鐘 K 線。
  - **Yahoo Finance 公開端點**：美股（含盤前/盤後）、全球指數與多週期歷史 K 線。
- **專業 K 線、五檔模式與漲幅走勢**
  - **📈 K 線圖表**：支援 `1分 / 5分 / 15分 / 30分 / 60分 / 日K / 週K`、MA5/20/60、布林通道、成交量、RSI(14)、MACD(12, 26, 9)，並可一鍵開啟底部即時 **五檔模式**。
  - **📋 五檔與量能異常警告**：即時顯示最佳五檔深度條、買賣力道百分比、內外盤與大單標記；自動偵測 K 棒爆量（可自訂均量門檻）、單筆大單、五檔極端失衡並主動彈窗/音效/推播警告。
  - **🏦 分點籌碼**：提供台灣上市櫃個股 `近 1 / 5 / 10 / 20 日` 買賣超 TOP 15 券商分點、主力平均買賣超成本、外資/官股/隔日沖標記與證交所官方三大法人買賣超。
  - **📊 漲幅走勢**：`當日即時（1分）/ 5日 / 10日 / 30日` 互動百分比漲幅折線圖（0% 基準線）。
- **🎯 多因子買賣判斷、🎙️ 法說會重點整理、📰 新聞與重大事件**
  - 自動彙整最新個股新聞連結、法說會五大主題重點整理，並自動標示急漲急跌、爆量與利多/利空/除權息等重大事件。
- **🔔 到價警示、💼 持股損益與狀態記憶**
  - 支援台股（TWD）、美股（USD 匯率折算）與台指期多空口數損益計算；自動記住所有看盤設定（個股、週期、指標、分頁、分類），更新或重開不重來。

## Android APK 下載與安裝

1. 在 Android 手機瀏覽器打開 **[GitHub Releases 最新版](https://github.com/ccduckcc/pulsetrade/releases/latest)**。
2. 點擊下載 **`PulseTrade.apk`** 並安裝（若提示「未知來源應用程式」，點允許即可）。
3. 首次打開 App 時貼上你的 Vercel 部署網址（例如 `https://pulsetrade-xxx.vercel.app`）按下儲存即完成連線（只需設定一次，後續可在右上角 `⚙️ 伺服器` 隨時修改）。

> **自動預設網址（選填）**：若想讓每次自動打包出的 APK 預設就綁定你的 Vercel 網址，只需到 GitHub 儲存庫 `Settings → Secrets and variables → Actions → Variables` 新增變數 `VERCEL_URL` 並填入你的 Vercel 網址即可。

## 本機開發

```bash
npm install
npm run dev
```

## Vercel 一鍵部署

1. 將此儲存庫匯入 [Vercel](https://vercel.com/new)。
2. Framework Preset 選擇 **Vite**（已由 `vercel.json` 自動設定 `npm run build` 與 `dist`）。
3. 無需設定任何 API Key，直接點擊 **Deploy** 即可上線。

## 免責聲明

本專案報價、分點、法說與新聞資料皆來自公開端點，技術指標與買賣判斷建議僅供個人研究參考，不構成任何投資建議。
