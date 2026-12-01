import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createShelves, DEFAULT_PACKAGES, type MedicineDefinition, type PharmacyShelf, type StockEntry, type TeachingPackage, type UserMode } from './types'

interface PharmacyStore {
  packages: TeachingPackage[]
  mode: UserMode
  room: 'pharmacy' | 'warehouse'
  selectedShelfId: string | null
  showTeacherPanel: boolean
  showCart: boolean
  wrongShelfPolicy: 'block' | 'allow'
  errorCount: number
  staging: StockEntry[]
  basket: StockEntry[]
  shelves: PharmacyShelf[]
  setMode: (mode: UserMode) => void
  toggleMode: () => void
  setRoom: (room: 'pharmacy' | 'warehouse') => void
  setSelectedShelf: (id: string | null) => void
  setTeacherPanel: (open: boolean) => void
  setCart: (open: boolean) => void
  setWrongShelfPolicy: (policy: 'block' | 'allow') => void
  addPackage: (pkg: TeachingPackage) => void
  updatePackage: (pkg: TeachingPackage) => void
  removePackage: (id: string) => void
  importPackage: (code: string) => boolean
  addManualStock: (item: MedicineDefinition) => void
  stockShelf: (shelfId: string, medicineId: string, quantity: number) => 'ok' | 'wrong-category-blocked' | 'missing-stock'
  takeFromShelf: (shelfId: string, medicineId: string, quantity: number) => void
  returnFromBasket: (medicineId: string, quantity: number) => void
}

function addQuantity(entries: StockEntry[], item: StockEntry): StockEntry[] {
  const found = entries.find((entry) => entry.id === item.id)
  return found
    ? entries.map((entry) => entry.id === item.id ? { ...entry, quantity: entry.quantity + item.quantity } : entry)
    : [...entries, item]
}

export const usePharmacyStore = create<PharmacyStore>()(persist((set, get) => ({
  packages: DEFAULT_PACKAGES,
  mode: 'student', room: 'pharmacy', selectedShelfId: null,
  showTeacherPanel: false, showCart: false, wrongShelfPolicy: 'block', errorCount: 0,
  staging: [], basket: [], shelves: createShelves(),
  setMode: (mode) => set({ mode, showTeacherPanel: mode === 'teacher' }),
  toggleMode: () => {
    const mode = get().mode === 'teacher' ? 'student' : 'teacher'
    set({ mode, showTeacherPanel: mode === 'teacher' })
  },
  setRoom: (room) => set({ room, selectedShelfId: null }),
  setSelectedShelf: (selectedShelfId) => set({ selectedShelfId }),
  setTeacherPanel: (showTeacherPanel) => set({ showTeacherPanel }),
  setCart: (showCart) => set({ showCart }),
  setWrongShelfPolicy: (wrongShelfPolicy) => set({ wrongShelfPolicy }),
  addPackage: (pkg) => set((state) => ({ packages: [...state.packages, pkg] })),
  updatePackage: (pkg) => set((state) => ({ packages: state.packages.map((item) => item.id === pkg.id ? pkg : item) })),
  removePackage: (id) => set((state) => ({ packages: state.packages.filter((item) => item.id !== id) })),
  importPackage: (code) => {
    const pkg = get().packages.find((item) => item.code.trim().toUpperCase() === code.trim().toUpperCase())
    if (!pkg) return false
    set((state) => ({ staging: pkg.medicines.reduce((all, item) => addQuantity(all, { ...item }), state.staging), room: 'warehouse' }))
    return true
  },
  addManualStock: (item) => set((state) => ({ staging: addQuantity(state.staging, { ...item }) })),
  stockShelf: (shelfId, medicineId, quantity) => {
    const state = get()
    const shelf = state.shelves.find((item) => item.id === shelfId)
    const item = state.staging.find((entry) => entry.id === medicineId)
    if (!shelf || !item || quantity < 1 || quantity > item.quantity) return 'missing-stock'
    if (shelf.category !== item.category && state.wrongShelfPolicy === 'block') return 'wrong-category-blocked'
    set((current) => ({
      staging: current.staging.map((entry) => entry.id === medicineId ? { ...entry, quantity: entry.quantity - quantity } : entry).filter((entry) => entry.quantity > 0),
      shelves: current.shelves.map((entry) => entry.id === shelfId ? { ...entry, stock: addQuantity(entry.stock, { ...item, quantity }) } : entry),
      errorCount: shelf.category !== item.category ? current.errorCount + 1 : current.errorCount,
    }))
    return 'ok'
  },
  takeFromShelf: (shelfId, medicineId, quantity) => set((state) => {
    const shelf = state.shelves.find((entry) => entry.id === shelfId)
    const item = shelf?.stock.find((entry) => entry.id === medicineId)
    if (!shelf || !item || quantity < 1 || quantity > item.quantity) return state
    return {
      shelves: state.shelves.map((entry) => entry.id === shelfId ? { ...entry, stock: entry.stock.map((stock) => stock.id === medicineId ? { ...stock, quantity: stock.quantity - quantity } : stock).filter((stock) => stock.quantity > 0) } : entry),
      basket: addQuantity(state.basket, { ...item, quantity }),
    }
  }),
  returnFromBasket: (medicineId, quantity) => set((state) => ({
    basket: state.basket.map((entry) => entry.id === medicineId ? { ...entry, quantity: entry.quantity - quantity } : entry).filter((entry) => entry.quantity > 0),
    staging: (() => { const item = state.basket.find((entry) => entry.id === medicineId); return item ? addQuantity(state.staging, { ...item, quantity }) : state.staging })(),
  })),
}), { name: 'pharmalab-state', version: 1 }))

