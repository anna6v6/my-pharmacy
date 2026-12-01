# PharmaLab｜3D 模擬藥局教學系統

以 React、TypeScript、Vite、React Three Fiber、Drei 與 Zustand 建立的互動式藥局教學原型。教材包、待上架庫存、藥架與調劑籃會保存於瀏覽器 `localStorage`（key：`pharmalab-state`）。

## 系統架構

```text
src/
├── App.tsx             # 教師／學生 UI、教材管理、倉庫、藥架與調劑籃流程
├── PharmacyScene.tsx   # R3F 藥局與倉庫、貨架模型、標籤、漫遊控制器
├── store.ts            # Zustand domain actions 與 localStorage persist
├── types.ts            # 藥品、教材包、藥架與互動狀態型別
├── main.tsx            # React entry
└── styles.css          # 明亮醫療風格 HUD、表單與操作面板
```

### 狀態資料結構（TypeScript）

```ts
export type MedicineCategory = 'OTC' | 'RX'
export type UserMode = 'teacher' | 'student'
export type Room = 'pharmacy' | 'warehouse'

export interface MedicineDefinition {
  id: string
  name: string
  category: MedicineCategory
  quantity: number
  color: string
}

export type DrugItem = MedicineDefinition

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

export interface StockEntry extends Omit<MedicineDefinition, 'quantity'> {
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

## 功能

- 明亮現代藥局場景：入口、四座 OTC 藥架、調劑櫃檯、五座 RX 藥架、倉庫門與倉庫貨架。
- OrbitControls 滑鼠視角與 WASD／方向鍵漫遊；底部提供入口、OTC、處方區與倉庫快速視角。
- 教師模式：兩組預設教材包與處方、代碼查詢、建立教材／病患處方、加入有分類／數量／顏色的藥品、刪除教材包、設定錯架規則。
- 學生模式：輸入代碼整批進貨或手動進貨；管理待上架推車、架上庫存與調劑籃。
- 點選藥架開啟操作面板；錯誤分類會阻擋或記錄，架上藥品可拿取，3D 藥盒有懸停藥名提示。
- 處方任務可核對病患、診斷、用法與藥品數量；提交後依進貨、上架、藥品與數量正確度結算 100 分制報告，並列出錯架稽核與修正狀態。
- 教材包與所有教學庫存使用 Zustand persist 保存於瀏覽器。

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

首次在本機執行前需安裝 `package.json` 列出的依賴。教材資料目前保存在各瀏覽器本機，尚未同步至伺服器或跨學生帳號共享。

