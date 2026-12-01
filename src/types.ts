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

export interface TeachingPackage {
  id: string
  code: string
  name: string
  medicines: MedicineDefinition[]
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
  wrongShelfPolicy: 'block' | 'allow'
  errorCount: number
  staging: StockEntry[]
  basket: StockEntry[]
  shelves: PharmacyShelf[]
}

export const DEFAULT_PACKAGES: TeachingPackage[] = [
  {
    id: 'pkg-pharm-101', code: 'PHARM-101', name: '基礎感冒與止痛用藥練習',
    medicines: [
      { id: 'p101-a', name: '普拿疼膜衣錠 500mg', category: 'OTC', quantity: 10, color: '#36a3a5' },
      { id: 'p101-b', name: '綜合感冒膠囊', category: 'OTC', quantity: 8, color: '#e7a74c' },
      { id: 'p101-c', name: '阿莫西林膠囊 250mg', category: 'RX', quantity: 6, color: '#6d7dc4' },
    ],
  },
  {
    id: 'pkg-cold-2026', code: 'COLD-2026', name: '呼吸道照護與處方調劑',
    medicines: [
      { id: 'c2026-a', name: '止咳化痰糖漿', category: 'OTC', quantity: 5, color: '#54a879' },
      { id: 'c2026-b', name: '抗組織胺錠 10mg', category: 'OTC', quantity: 9, color: '#de7e67' },
      { id: 'c2026-c', name: '支氣管擴張錠 4mg', category: 'RX', quantity: 8, color: '#8173bd' },
    ],
  },
]

export function createShelves(): PharmacyShelf[] {
  return [1, 2, 3, 4].map((n) => ({ id: `OTC-${String(n).padStart(2, '0')}`, label: `OTC-${String(n).padStart(2, '0')}`, category: 'OTC', stock: [] }))
    .concat([1, 2, 3, 4, 5].map((n) => ({ id: `RX-${String(n).padStart(2, '0')}`, label: `RX-${String(n).padStart(2, '0')}`, category: 'RX', stock: [] })))
}

