# PulseTrade — 免 API Key 即時台美股與台指期夜盤監控 PWA

一個零 API Key、支援手機安裝（PWA）、開箱即部署至 Vercel 的台股、美股與台灣期交所日/夜盤即時監控看盤系統。

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fccduckcc%2Fpulsetrade)

## 核心功能

- **免 API Key 即時報價整合**
  - **台灣證交所 TWSE / 櫃買中心 TPEx**（`mis.twse.com.tw`）：上市/上櫃台股即時成交價、買賣五檔最佳價與成交量。
  - **台灣期交所 TAIFEX 日盤 / 夜盤**（`mis.taifex.com.tw`）：台指期（`TXF:NIGHT` / `TXF:DAY`）、小台指（`MXF`）、微台指（`TMF`）、電子期（`EXF`）即時報價與 1 分 K 歷史逐分鐘聚合。
  - **Yahoo Finance 公開端點**（`query1.finance.yahoo.com`）：美股（含盤前/盤後）、全球指數（加權、那斯達克、費城半導體、標普 500）與各週期 K 線資料。
- **互動式專業 K 線與技術指標**
  - 採用 TradingView `lightweight-charts`，支援 `1分 / 5分 / 15分 / 30分 / 60分 / 日K / 週K` 切換。
  - 支援 **MA（MA5 / MA20 / MA60）**、**布林通道（20, 2）**、**成交量**、**RSI(14)**、**MACD(12, 26, 9)** 同步縮放與十字游標即時數值。
  - 內建一鍵切換 **台股紅漲綠跌** / **美股綠漲紅跌** 配色。
- **多因子買賣判斷建議**
  - 即時計算均線趨勢、RSI 動能、MACD 交叉、布林通道位置與量能配合，輸出 `-100 ~ +100` 綜合評分、多空建議與支撐 / 壓力 / ATR 停損參考位。
- **到價警示系統**
  - 支援價格高於（≥）、低於（≤）或單日漲跌幅超過（±%）警示，觸發時提供介面提醒、Web Audio 提示音與瀏覽器推播通知。
- **持股與期貨損益追蹤**
  - 同時管理台股（TWD）、美股（USD，可自訂匯率折合台幣）與台指期多空口數（自動套用大台 200 / 小台 50 / 微台 10 點值），資料儲存在本機並支援 JSON 備份匯出/匯入。
- **PWA 離線殼層與手機安裝**
  - 內建 `manifest.json` 與 `sw.js`，支援 iOS Safari / Android Chrome 加入主畫面。

## 本機開發

```bash
npm install
npm run dev
```

Vite 開發伺服器會透過 `vite.config.js` 自動掛載與 Vercel 相同的 `/api/quote`、`/api/history`、`/api/search` 端點。

## Vercel 一鍵部署

1. 將此儲存庫匯入 [Vercel](https://vercel.com/new)。
2. Framework Preset 選擇 **Vite**（已由 `vercel.json` 自動設定 `npm run build` 與 `dist`）。
3. 無需設定任何環境變數或 API Key，直接點擊 **Deploy** 即可上線。

## 免責聲明

本專案所有報價資料皆來自證交所、期交所及 Yahoo Finance 公開端點，技術指標與買賣判斷建議僅供個人研究與技術分析參考，不構成任何投資建議。
