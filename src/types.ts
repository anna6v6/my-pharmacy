/** Core domain types for the pharmacy training simulation. */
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

/** Drug stocked in a package and used by a dispensing task. */
export type DrugItem = MedicineDefinition

// Prescription line item with the requested dispensing instructions.
export interface PrescriptionItem {
  drugId: string
  drugName: string
  requiredCategory: MedicineCategory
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

export interface TeachingPackage {
  id: string
  code: string
  title: string
  stockList: DrugItem[]
  prescriptions: Prescription[]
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

export const DEFAULT_PACKAGES: TeachingPackage[] = [
  {
    id: 'pkg-pharm-101', code: 'PHARM-101', title: '基礎感冒與止痛用藥練習',
    stockList: [
      { id: 'p101-a', name: '普拿疼膜衣錠 500mg', category: 'OTC', quantity: 10, color: '#36a3a5' },
      { id: 'p101-b', name: '綜合感冒膠囊', category: 'OTC', quantity: 8, color: '#e7a74c' },
      { id: 'p101-c', name: '阿莫西林膠囊 250mg', category: 'RX', quantity: 6, color: '#6d7dc4' },
    ],
    prescriptions: [
      { id: 'rx-p101-001', patientName: '林同學', patientAge: 22, diagnosis: '上呼吸道感染', items: [
        { drugId: 'p101-a', drugName: '普拿疼膜衣錠 500mg', requiredCategory: 'OTC', dosageInstruction: '1 tab TID x 3 days', requiredQuantity: 3 },
        { drugId: 'p101-c', drugName: '阿莫西林膠囊 250mg', requiredCategory: 'RX', dosageInstruction: '1 cap TID x 3 days', requiredQuantity: 9 },
      ] },
    ],
  },
  {
    id: 'pkg-cold-2026', code: 'COLD-2026', title: '呼吸道照護與處方調劑',
    stockList: [
      { id: 'c2026-a', name: '止咳化痰糖漿', category: 'OTC', quantity: 5, color: '#54a879' },
      { id: 'c2026-b', name: '抗組織胺錠 10mg', category: 'OTC', quantity: 9, color: '#de7e67' },
      { id: 'c2026-c', name: '支氣管擴張錠 4mg', category: 'RX', quantity: 8, color: '#8173bd' },
    ],
    prescriptions: [
      { id: 'rx-cold-001', patientName: '陳先生', patientAge: 35, diagnosis: '咳嗽與支氣管不適', items: [
        { drugId: 'c2026-a', drugName: '止咳化痰糖漿', requiredCategory: 'OTC', dosageInstruction: '10 mL TID x 5 days', requiredQuantity: 2 },
        { drugId: 'c2026-c', drugName: '支氣管擴張錠 4mg', requiredCategory: 'RX', dosageInstruction: '1 tab BID x 4 days', requiredQuantity: 8 },
      ] },
    ],
  },
]

export function createShelves(): PharmacyShelf[] {
  return [1, 2, 3, 4].map((n) => ({ id: `OTC-${String(n).padStart(2, '0')}`, label: `OTC-${String(n).padStart(2, '0')}`, category: 'OTC', stock: [] }))
    .concat([1, 2, 3, 4, 5].map((n) => ({ id: `RX-${String(n).padStart(2, '0')}`, label: `RX-${String(n).padStart(2, '0')}`, category: 'RX', stock: [] })))
}

