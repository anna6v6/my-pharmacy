# PharmaLab｜3D 模擬藥局教學系統

以 React、TypeScript、Vite、Tailwind CSS、React Three Fiber、Drei、Zustand 與 Supabase 建立的互動式藥局教學系統。未設定雲端環境變數時，自動使用 `localStorage`；圖片在本機模式以 Base64 保存。

## 系統架構

```text
src/
├── App.tsx             # 教師／學生 UI、教材管理、倉庫、藥架與調劑籃流程
├── PharmacyScene.tsx   # R3F 藥局與倉庫、貨架模型、標籤、漫遊控制器
├── DrugBox3D.tsx       # 藥盒正反面照片／Canvas 文字貼圖與快取
├── store.ts            # Zustand domain actions 與 localStorage persist
├── types/pharmacy.ts   # 藥品、處方、教材包、稽核與成績資料型別
├── api/pharmacyService.ts # Supabase／localStorage 雙模式資料服務
├── main.tsx            # React entry
├── tailwind.css        # Tailwind layers
└── styles.css          # 明亮醫療風格 HUD、表單與操作面板
tailwind.config.js       # Tailwind content/theme 設定
postcss.config.js        # Tailwind 與 Autoprefixer
supabase_schema.sql      # PostgreSQL 資料表、RLS 與 Storage bucket
.env.example             # Supabase 環境變數範本
```

### 狀態資料結構（TypeScript）

```ts
export type MedicineCategory = 'OTC' | 'RX'
export type UserMode = 'teacher' | 'student'
export type Room = 'pharmacy' | 'warehouse'

export interface DrugSpec {
  id: string
  genericName: string
  dosage: string
  dosageForm: string
  brandName?: string
  indications?: string
  photoUrl?: string
  category: MedicineCategory
  quantity: number
  boxColor?: string
}

export type DrugItem = DrugSpec

export interface TeachingPackage {
  id: string
  code: string
  title: string
  stockList: DrugItem[]
  prescriptions: Prescription[]
}

export interface PrescriptionItem {
  drugId: string
  drugName: string
  requiredCategory: 'OTC' | 'RX'
  dosageInstruction: string
  requiredQuantity: number
}

export interface Prescription {
  id: string
  patientName: string
  patientAge: number
  diagnosis: string
  items: PrescriptionItem[]
}

export interface AuditViolation {
  id: string
  timestamp: number
  type: 'MISPLACEMENT_RX_IN_OTC' | 'MISPLACEMENT_OTC_IN_RX'
  drugName: string
  shelfId: string
  deduction: number
  isResolved: boolean
}

export interface AssessmentReport {
  totalScore: number
  breakdown: {
    stockingScore: number
    shelvingScore: number
    dispensingAccuracyScore: number
    quantityAccuracyScore: number
  }
  violations: AuditViolation[]
  dispensingErrors: string[]
}

export interface StockEntry extends Omit<DrugSpec, 'quantity'> {
  quantity: number
}

export interface PharmacyShelf {
  id: string
  label: string
  category: MedicineCategory
  stock: StockEntry[]
}

export interface InteractionState {
  selectedShelfId: string | null
  room: Room
  mode: UserMode
  showTeacherPanel: boolean
  showCart: boolean
  activePackageId: string | null
  activePrescriptionId: string | null
  wrongShelfPolicy: 'block' | 'allow'
  errorCount: number
  violations: AuditViolation[]
  assessmentReport: AssessmentReport | null
  staging: StockEntry[]
  basket: StockEntry[]
  shelves: PharmacyShelf[]
}
```

`InteractionState` 是 UI／領域狀態的文件化形狀；`PharmacyStore` 在 [src/store.ts](src/store.ts) 擴充套件包集合和領域操作。上架／拿取採用藥品 ID 合併數量，藥架分類錯誤則依 `wrongShelfPolicy` 阻擋或允許並累計錯誤。

雲端資料存取集中於 [src/api/pharmacyService.ts](src/api/pharmacyService.ts)。Supabase 模式將教材包、藥品規格、工作區庫存、稽核與最新成績同步至 PostgreSQL，圖片上傳至 `drug-photos` bucket；本機模式透過同一服務介面保存 JSON 與 Base64 圖片。

## 功能

- 明亮現代藥局場景：入口、四座 OTC 藥架、調劑櫃檯、五座 RX 藥架、倉庫門與倉庫貨架。
- OrbitControls 滑鼠視角與 WASD／方向鍵漫遊；底部提供入口、OTC、處方區與倉庫快速視角。
- 教師模式：兩組預設教材包與處方、代碼查詢、建立教材／病患處方、加入有分類／數量／顏色的藥品、刪除教材包、設定錯架規則。
- 學生模式：輸入代碼整批進貨或手動進貨；管理待上架推車、架上庫存與調劑籃。
- 點選藥架開啟操作面板；錯誤分類會阻擋或記錄，架上藥品可拿取，3D 藥盒有懸停藥名提示。
- 3D 藥盒優先載入藥品照片貼圖，失敗時回退至 512×512 Canvas 學名／劑量／劑型標籤；同一標籤與照片共用貼圖快取。藥品資訊卡更換照片後會即時更新場景。
- 處方任務可核對病患、診斷、用法與藥品數量；提交後依進貨、上架、藥品與數量正確度結算 100 分制報告，並列出錯架稽核與修正狀態。
- 教材包與所有教學庫存使用 Zustand persist 保存於瀏覽器。
- 藥品學名、劑量、劑型為必填；商品名、適應症、圖片與盒色可選填。雲端模式會將圖片上傳至 Supabase Storage。

## 安裝與啟動

```bash
npm install
npm run dev
```

產生正式版：

```bash
npm run build
npm run preview
```

首次在本機執行前需安裝 `package.json` 列出的依賴。未提供 Supabase 設定時，資料保存在本機瀏覽器。

## Supabase 雲端模式

1. 建立 Supabase 專案，將 `.env.example` 複製為 `.env.local`，填入 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`。
2. 在 Supabase SQL Editor 執行根目錄的 `supabase_schema.sql`。
3. 執行 `npm run dev`。設定 `VITE_SUPABASE_URL` 後應用程式會使用雲端資料庫與 Storage；未設定時使用本機模式。

SQL 目前包含免登入教室展示用的 anon 讀寫政策，方便快速試用。正式公開部署前，請改用 Supabase Auth、教師／學生角色與 workspace 權限政策，避免匿名使用者修改共用資料。

