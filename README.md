# PharmaLab｜線上 3D 模擬藥局教學系統

React、TypeScript、Vite、Tailwind CSS、React Three Fiber、Drei、Zustand 與 Supabase 所建置的互動式藥局模擬。沒有設定 Supabase URL 時，服務會自動使用 `localStorage`，圖片以 Base64 暫存。

## 架構與資料模型

```text
src/
├── App.tsx                    # 模式切換、教師管理、倉庫、藥架、調劑籃與評核 UI
├── PharmacyScene.tsx          # 藥局／倉庫 3D 場景、WASD 漫遊與互動終端
├── DrugBox3D.tsx              # 藥盒照片或 Canvas 標籤材質、貼圖快取
├── store.ts                   # Zustand 狀態與 localStorage 持久化
├── types/pharmacy.ts          # 藥品、教材、處方、稽核、成績及 23 種劑型介面
├── services/pharmacyService.ts # 應用程式使用的資料服務抽象層
├── api/pharmacyService.ts     # Supabase／localStorage 雙模式實作
└── utils/scoringEngine.ts     # 限時調劑、藥品／數量準確度與錯架評分
supabase_schema.sql            # PostgreSQL schema、RLS 與 drug-photos bucket
.env.example                   # Supabase 環境變數範本
```

主要型別定義在 `src/types/pharmacy.ts`：`DrugSpec` 有必填學名、劑量與劑型，並包含藥理分類、商品名、適應症、照片、OTC/RX 分類與數量；`TeachingPackage` 持有進貨清單和 1～3 張處方；每張 `Prescription` 有自己的 `timeLimitSeconds`；`AssessmentReport` 記錄進貨、上架、藥品、數量及限時完成分數。`DOSAGE_FORMS` 提供藥品表單使用的 23 種劑型選項。

教材包、藥品、處方、工作區狀態與成績紀錄同步到 PostgreSQL；照片透過 `drug-photos` Supabase Storage bucket 儲存。未設定 `VITE_SUPABASE_URL` 時，`pharmacyService` 會改用瀏覽器儲存，開發時不需要雲端帳號。

## 操作流程

1. 在右上角開啟管理模式，新增教材包、藥品及 1～3 張含病患資料、答案明細和秒數限制的模擬處方；可自訂 4 座 OTC 與 5 座 RX 藥架名稱。
2. 切換至測驗模式，在倉庫輸入教材代碼或手動進貨。匯入教材包時開始該張處方倒數。
3. 將藥品放上對應類別藥架，依處方從藥架拿取至調劑籃，然後點擊櫃檯上的調劑終端交卷。倒數歸零會自動交卷並鎖定本次操作。
4. 每張處方各自計時，切換處方會開始該處方的限時作業；評核報告列出錯架、品項及數量回饋，成績紀錄可在管理模式檢視。

場景支援 WASD／方向鍵移動、滑鼠旋轉視角，以及底部的區域快捷視角。開啟藥架或管理視窗時會隱藏 3D 懸浮標籤，避免遮擋 2D 操作介面。

## 本機啟動

```bash
npm install
npm run dev
```

建立正式版：

```bash
npm run build
npm run preview
```

## 啟用 Supabase

1. 複製 `.env.example` 為 `.env.local`，填入 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`。
2. 在 Supabase SQL Editor 執行 `supabase_schema.sql`。
3. 重新啟動 Vite 開發伺服器。圖片上傳限制為 PNG、JPG、WebP 或 GIF，且小於 5 MB。

Schema 目前設定為單一共用教室示範，匿名角色可讀寫共享資料。公開部署前應接入 Supabase Auth，並以教師／學生角色及 workspace ownership policies 取代示範 RLS 政策。

