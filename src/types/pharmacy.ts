export type DrugCategory = 'OTC' | 'RX'
export type MedicineCategory = DrugCategory
export type UserMode = 'management' | 'exam'
export type Room = 'pharmacy' | 'warehouse'
/** -1 represents a reusable, unlimited stock/catalog item. Basket quantities stay finite. */
export const UNLIMITED_QUANTITY = -1

export const DOSAGE_FORMS = [
  '一般錠劑', '咀嚼錠', '口溶錠', '舌下錠', '發泡錠', '膠囊', '散劑（藥粉）', '口服液劑',
  '軟膏', '乳膏', '凝膠', '洗劑／擦劑', '貼片', '眼藥水', '眼藥膏', '點耳液', '鼻用噴液劑',
  '口腔噴液劑／漱口水', '栓劑', '灌腸劑', '乾粉吸入劑', '定量噴霧吸入劑', '霧化吸入液',
] as const
export type DosageForm = typeof DOSAGE_FORMS[number]

/** Drug specification used by teaching packages and all inventory locations. */
export interface DrugSpec {
  id: string
  genericName: string
  dosage: string
  dosageForm: DosageForm | string
  pharmacologicalClass?: string
  brandName?: string
  indications?: string
  photoUrl?: string
  category: DrugCategory
  quantity: number
  boxColor?: string
}

export type DrugItem = DrugSpec
export type MedicineDefinition = DrugSpec

export interface PrescriptionItem {
  drugId: string
  drugName: string
  requiredGenericName: string
  requiredDosage: string
  requiredDosageForm: DosageForm | string
  requiredCategory: DrugCategory
  dosageInstruction: string
  requiredQuantity: number
}

export interface Prescription {
  id: string
  patientName: string
  patientAge: number
  diagnosis: string
  timeLimitSeconds: number
  items: PrescriptionItem[]
}

export interface TeachingPackage {
  id: string
  code: string
  title: string
  stockList: DrugItem[]
  prescriptions: Prescription[]
}

export interface StockEntry extends Omit<DrugSpec, 'quantity'> {
  quantity: number
  /** Zero-based shelf position: row 1..4 from top, column 1..3 from left. */
  slotIndex?: number
}

export interface ShelfSlot {
  index: number
  itemId: string | null
}

export interface PharmacyShelf {
  id: string
  label: string
  category: DrugCategory
  stock: StockEntry[]
  slots: ShelfSlot[]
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
    timeScore: number
  }
  violations: AuditViolation[]
  dispensingErrors: string[]
  timedOut?: boolean
  elapsedSeconds?: number
  completedAt?: number
}

export type AssessmentRecord = AssessmentReport & {
  id: string
  packageCode: string
  packageTitle: string
  prescriptionId: string
  patientName: string
}

export interface InteractionState {
  selectedShelfId: string | null
  room: Room
  mode: UserMode
  isAnyModalOpen: boolean
  examEndsAt: number | null
  examStartedAt: number | null
  examSubmitted: boolean
  showTeacherPanel: boolean
  showCart: boolean
  activePackageId: string | null
  activePrescriptionId: string | null
  wrongShelfPolicy: 'block' | 'allow'
  errorCount: number
  violations: AuditViolation[]
  assessmentReport: AssessmentReport | null
  catalogDrugs: DrugSpec[]
  staging: StockEntry[]
  basket: StockEntry[]
  shelves: PharmacyShelf[]
}

export function drugDisplayName(drug: Pick<DrugSpec, 'genericName' | 'brandName' | 'dosage'>): string {
  return `${drug.genericName} ${drug.dosage}`.trim()
}

export function drugBrandSubtitle(drug: Pick<DrugSpec, 'brandName'>): string {
  return drug.brandName?.trim() ? `商品名：${drug.brandName.trim()}` : '未填寫商品名'
}

export function drugColor(drug: Pick<DrugSpec, 'boxColor' | 'category'>): string {
  return drug.boxColor || (drug.category === 'RX' ? '#687ab8' : '#59a99b')
}

export const DEFAULT_PACKAGES: TeachingPackage[] = [
  {
    id: 'pkg-pharm-101', code: 'PHARM-101', title: '基礎感冒與止痛用藥練習',
    stockList: [
      { id: 'p101-a', genericName: 'Acetaminophen', brandName: '普拿疼', dosage: '500mg', dosageForm: '一般錠劑', pharmacologicalClass: '解熱鎮痛劑', indications: '退燒、緩解疼痛', category: 'OTC', quantity: 10, boxColor: '#36a3a5' },
      { id: 'p101-b', genericName: 'Cold combination', brandName: '綜合感冒膠囊', dosage: '標準劑量', dosageForm: '膠囊', indications: '緩解感冒症狀', category: 'OTC', quantity: 8, boxColor: '#e7a74c' },
      { id: 'p101-c', genericName: 'Amoxicillin', brandName: '阿莫西林', dosage: '250mg', dosageForm: '膠囊', pharmacologicalClass: '廣效性抗生素', indications: '依醫囑使用', category: 'RX', quantity: 6, boxColor: '#6d7dc4' },
    ],
    prescriptions: [{ id: 'rx-p101-001', patientName: '林同學', patientAge: 22, diagnosis: '上呼吸道感染', timeLimitSeconds: 180, items: [
      { drugId: 'p101-a', drugName: '普拿疼 500mg', requiredGenericName: 'Acetaminophen', requiredDosage: '500mg', requiredDosageForm: '一般錠劑', requiredCategory: 'OTC', dosageInstruction: '1 tab TID x 3 days', requiredQuantity: 3 },
      { drugId: 'p101-c', drugName: '阿莫西林 250mg', requiredGenericName: 'Amoxicillin', requiredDosage: '250mg', requiredDosageForm: '膠囊', requiredCategory: 'RX', dosageInstruction: '1 cap TID x 3 days', requiredQuantity: 9 },
    ] }],
  },
  {
    id: 'pkg-cold-2026', code: 'COLD-2026', title: '呼吸道照護與處方調劑',
    stockList: [
      { id: 'c2026-a', genericName: 'Dextromethorphan', brandName: '止咳化痰糖漿', dosage: '15mg/5mL', dosageForm: '口服液劑', pharmacologicalClass: '鎮咳劑', indications: '緩解咳嗽', category: 'OTC', quantity: 5, boxColor: '#54a879' },
      { id: 'c2026-b', genericName: 'Loratadine', brandName: '抗組織胺錠', dosage: '10mg', dosageForm: '一般錠劑', pharmacologicalClass: '第二代抗組織胺', indications: '緩解過敏症狀', category: 'OTC', quantity: 9, boxColor: '#de7e67' },
      { id: 'c2026-c', genericName: 'Salbutamol', brandName: '支氣管擴張錠', dosage: '4mg', dosageForm: '一般錠劑', indications: '依醫囑使用', category: 'RX', quantity: 8, boxColor: '#8173bd' },
    ],
    prescriptions: [{ id: 'rx-cold-001', patientName: '陳先生', patientAge: 35, diagnosis: '咳嗽與支氣管不適', timeLimitSeconds: 240, items: [
      { drugId: 'c2026-a', drugName: '止咳化痰糖漿 15mg/5mL', requiredGenericName: 'Dextromethorphan', requiredDosage: '15mg/5mL', requiredDosageForm: '口服液劑', requiredCategory: 'OTC', dosageInstruction: '10 mL TID x 5 days', requiredQuantity: 2 },
      { drugId: 'c2026-c', drugName: '支氣管擴張錠 4mg', requiredGenericName: 'Salbutamol', requiredDosage: '4mg', requiredDosageForm: '一般錠劑', requiredCategory: 'RX', dosageInstruction: '1 tab BID x 4 days', requiredQuantity: 8 },
    ] }],
  },
]

export function createShelves(): PharmacyShelf[] {
  const makeShelf = (id: string, category: DrugCategory): PharmacyShelf => ({ id, label: id, category, stock: [], slots: Array.from({ length: 12 }, (_, index) => ({ index, itemId: null })) })
  const otcShelves: PharmacyShelf[] = [1, 2, 3, 4].map((n) => makeShelf(`OTC-${String(n).padStart(2, '0')}`, 'OTC'))
  const rxShelves: PharmacyShelf[] = [1, 2, 3, 4, 5].map((n) => makeShelf(`RX-${String(n).padStart(2, '0')}`, 'RX'))
  return [...otcShelves, ...rxShelves]
}
