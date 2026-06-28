# Physics Quiz Tracker

普通物理實驗自我測驗網站。專案使用 Vite、React、TypeScript 與 Recharts，目標是整理成可長期維護、可公開部署到 GitHub Pages 的複習工具。

## 功能

- 隨機 50 題測驗與各章節練習。
- 單選、多選、自行核對題、計時、交卷評分與章節統計。
- 錯題追蹤、錯題練習與本機學習紀錄。
- Answer Key Review：在瀏覽器中補答案、切換 single/multiple/self_check、編輯官方答案文字、匯入/匯出答案 key。
- Quick Review：考前速讀重點。
- Public-safe 題庫：公開版只包含乾淨題卡 PNG 與 `questions.json`，不包含 iLearn 原始 HTML/PDF/zip。

## 資料來源政策

正式資料來源只使用根目錄兩個 zip：

- `作答回顧 _ iLearn_files.zip`：正式題庫來源。腳本會從 HTML review 產生乾淨題卡 PNG 與 `public/questions.json`。
- `kirchhoff_review_site.zip`：UI/UX 與已整理資料的參考來源，不作為公開原始素材輸出。

`統籌考.zip` 視為舊截圖資料，不納入正式重建流程。

目前題庫狀態：

- 總題數：171
- 可自動評分：116
- 官方答案自行核對：39
- 真正待補官方答案：16
- 章節數：13

## 本機開發

```bash
npm install
npm.cmd run dev -- --host 127.0.0.1
```

開啟：

```text
http://127.0.0.1:5173/physics-quiz-tracker/
```

檢查 build 後的 GitHub Pages 靜態輸出：

```bash
npm.cmd run build
npm.cmd run serve:dist -- --port 4180
```

靜態預覽網址：

```text
http://127.0.0.1:4180/physics-quiz-tracker/
```

## 題庫重建

兩個 zip 放在專案根目錄後執行：

```bash
npm.cmd run ingest
npm.cmd run generate
npm.cmd run validate-data
```

流程說明：

- `ingest`：安全解壓 `作答回顧 _ iLearn_files.zip` 到 `private_source/`。
- `generate`：解析 iLearn HTML，輸出 `public/questions.json` 與 `public/questions/<chapterId>/*.png`。
- `validate-data`：確認 JSON schema、圖片路徑、答案選項與 report 一致。

生成規則：

- Moodle `multichoice` 題若能穩定對應選項，會寫入 `answer`、`isAutoGradable: true`，並納入正式計分。
- 非選擇題若能從 `All_Lab_Q&A.zip` 的 ANS 區塊抽出官方答案，會保留 `officialAnswerText` 並標為 `self_check`，交卷後自行核對，不納入分數。
- 只有官方 ANS 空白、無法解析、低信心或來源衝突時，才保留 `needsAnswerReview: true`。
- 題目圖片為重新生成的乾淨題卡，不保留 iLearn 原始頁面、連結、attempt、cmid、sesskey 或帳號資訊。

## Build 與驗證

```bash
npm.cmd run validate-data
npm.cmd run privacy-scan
npm.cmd run build
```

`privacy-scan` 會掃描公開候選檔案，避免以下資訊外洩：

- email、學號或帳號格式
- iLearn/Moodle URL、attempt、cmid、course id、sesskey
- 本機絕對路徑
- `private_source/`、raw source、zip 或舊來源資料

## GitHub Pages

`vite.config.ts` 已設定：

```ts
base: "/physics-quiz-tracker/"
```

如果 GitHub repo 名稱不是 `physics-quiz-tracker`，請同步修改 `base`。

專案已包含 `.github/workflows/pages.yml`。推到 `main` 後，GitHub Actions 會依序執行：

```text
npm ci
npm run validate-data
npm run privacy-scan
npm run build
```

接著把 `dist/` 發佈到 GitHub Pages。

公開 repo 應包含：

- `src/`
- `public/questions.json`
- `public/questions/`
- `scripts/`
- `package.json`
- `package-lock.json`
- `vite.config.ts`
- README 與 TypeScript 設定

公開 repo 不應包含：

- `*.zip`
- `private_source/`
- iLearn HTML/PDF 原始檔
- `node_modules/`
- `dist/`
- logs、cache、個人作答紀錄

## Answer Key 工作流

1. 開啟網站的 Answer Key Review。
2. 逐題確認圖片、題型與答案。
3. 選擇 A、B、C...，或將非選擇題確認為 `self_check` 並編輯 `officialAnswerText`。
4. 匯出 `answer_key.json` 或 `questions.corrected.json`。
5. 人工確認後再套回正式題庫。

自行核對題會顯示官方答案但不納入分數；真正待補答案題仍可看題與流程測試。
