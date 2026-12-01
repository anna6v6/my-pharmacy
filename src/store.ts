import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createShelves, DEFAULT_PACKAGES, drugDisplayName, type AssessmentReport, type AuditViolation, type DrugSpec, type MedicineDefinition, type PharmacyShelf, type StockEntry, type TeachingPackage, type UserMode } from './types/pharmacy'

interface PharmacyStore {
  packages: TeachingPackage[]
  mode: UserMode
  room: 'pharmacy' | 'warehouse'
  selectedShelfId: string | null
  activePackageId: string | null
  activePrescriptionId: string | null
  showTeacherPanel: boolean
  showCart: boolean
  wrongShelfPolicy: 'block' | 'allow'
  errorCount: number
  violations: AuditViolation[]
  assessmentReport: AssessmentReport | null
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
  updateDrugPhoto: (medicineId: string, photoUrl: string | undefined) => void
  stockShelf: (shelfId: string, medicineId: string, quantity: number) => 'ok' | 'wrong-category-blocked' | 'missing-stock'
  takeFromShelf: (shelfId: string, medicineId: string, quantity: number) => void
  returnFromBasket: (medicineId: string, quantity: number) => void
  setActivePrescription: (id: string) => void
  completeAssessment: () => AssessmentReport
  clearAssessment: () => void
}

function addQuantity(entries: StockEntry[], item: StockEntry): StockEntry[] {
  const found = entries.find((entry) => entry.id === item.id)
  return found
    ? entries.map((entry) => entry.id === item.id ? { ...entry, quantity: entry.quantity + item.quantity } : entry)
    : [...entries, item]
}

export const usePharmacyStore = create<PharmacyStore>()(persist((set, get) => ({
  packages: DEFAULT_PACKAGES,
  mode: 'student', room: 'pharmacy', selectedShelfId: null, activePackageId: null, activePrescriptionId: null,
  showTeacherPanel: false, showCart: false, wrongShelfPolicy: 'block', errorCount: 0, violations: [], assessmentReport: null,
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
    set((state) => ({ staging: pkg.stockList.reduce((all, item) => addQuantity(all, { ...item }), state.staging), room: 'warehouse', activePackageId: pkg.id, activePrescriptionId: pkg.prescriptions[0]?.id ?? null, assessmentReport: null }))
    return true
  },
  addManualStock: (item) => set((state) => ({ staging: addQuantity(state.staging, { ...item }) })),
  updateDrugPhoto: (medicineId, photoUrl) => set((state) => {
    const updateDrug = (drug: StockEntry): StockEntry => drug.id === medicineId ? { ...drug, photoUrl } : drug
    return {
      packages: state.packages.map((pkg) => ({ ...pkg, stockList: pkg.stockList.map(updateDrug) })),
      shelves: state.shelves.map((shelf) => ({ ...shelf, stock: shelf.stock.map(updateDrug) })),
      staging: state.staging.map(updateDrug),
      basket: state.basket.map(updateDrug),
    }
  }),
  stockShelf: (shelfId, medicineId, quantity) => {
    const state = get()
    const shelf = state.shelves.find((item) => item.id === shelfId)
    const item = state.staging.find((entry) => entry.id === medicineId)
    if (!shelf || !item || quantity < 1 || quantity > item.quantity) return 'missing-stock'
    if (shelf.category !== item.category && state.wrongShelfPolicy === 'block') return 'wrong-category-blocked'
    const misplaced = shelf.category !== item.category
    const violation: AuditViolation | null = misplaced ? {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      type: item.category === 'RX' ? 'MISPLACEMENT_RX_IN_OTC' : 'MISPLACEMENT_OTC_IN_RX',
      drugName: drugDisplayName(item), shelfId, deduction: 5, isResolved: false,
    } : null
    set((current) => ({
      staging: current.staging.map((entry) => entry.id === medicineId ? { ...entry, quantity: entry.quantity - quantity } : entry).filter((entry) => entry.quantity > 0),
      shelves: current.shelves.map((entry) => entry.id === shelfId ? { ...entry, stock: addQuantity(entry.stock, { ...item, quantity }) } : entry),
      errorCount: misplaced ? current.errorCount + 1 : current.errorCount,
      violations: violation ? [...current.violations, violation] : current.violations,
    }))
    return 'ok'
  },
  takeFromShelf: (shelfId, medicineId, quantity) => set((state) => {
    const shelf = state.shelves.find((entry) => entry.id === shelfId)
    const item = shelf?.stock.find((entry) => entry.id === medicineId)
    if (!shelf || !item || quantity < 1 || quantity > item.quantity) return state
    const remaining = item.quantity - quantity
    return {
      shelves: state.shelves.map((entry) => entry.id === shelfId ? { ...entry, stock: entry.stock.map((stock) => stock.id === medicineId ? { ...stock, quantity: stock.quantity - quantity } : stock).filter((stock) => stock.quantity > 0) } : entry),
      basket: addQuantity(state.basket, { ...item, quantity }),
      violations: remaining === 0 ? state.violations.map((violation) => violation.shelfId === shelfId && violation.drugName === drugDisplayName(item) ? { ...violation, isResolved: true } : violation) : state.violations,
    }
  }),
  returnFromBasket: (medicineId, quantity) => set((state) => ({
    basket: state.basket.map((entry) => entry.id === medicineId ? { ...entry, quantity: entry.quantity - quantity } : entry).filter((entry) => entry.quantity > 0),
    staging: (() => { const item = state.basket.find((entry) => entry.id === medicineId); return item ? addQuantity(state.staging, { ...item, quantity }) : state.staging })(),
  })),
  setActivePrescription: (activePrescriptionId) => set({ activePrescriptionId, assessmentReport: null }),
  completeAssessment: () => {
    const state = get()
    const pkg = state.packages.find((item) => item.id === state.activePackageId)
    const prescription = pkg?.prescriptions.find((item) => item.id === state.activePrescriptionId)
    const errors: string[] = []
    const lines = prescription?.items ?? []
    let correctDrugs = 0
    let correctQuantities = 0
    for (const line of lines) {
      const actual = state.basket.filter((item) => item.id === line.drugId || drugDisplayName(item) === line.drugName)
      const actualQuantity = actual.reduce((total, item) => total + item.quantity, 0)
      const categoryMatches = actual.some((item) => item.category === line.requiredCategory)
      if (actual.length > 0 && categoryMatches) correctDrugs += 1
      else errors.push(`${line.drugName}（${line.requiredCategory}）未依處方調劑。`)
      if (actualQuantity === line.requiredQuantity) correctQuantities += 1
      else errors.push(`${line.drugName}應拿 ${line.requiredQuantity} 件，實際拿取 ${actualQuantity} 件。`)
    }
    const requiredIds = new Set(lines.map((item) => item.drugId))
    const extras = state.basket.filter((item) => !requiredIds.has(item.id) && !lines.some((line) => line.drugName === drugDisplayName(item)))
    extras.forEach((item) => errors.push(`${drugDisplayName(item)}不在此張處方內，實際多拿 ${item.quantity} 件。`))
    const lineCount = Math.max(1, lines.length)
    const unresolved = state.violations.filter((violation) => !violation.isResolved)
    const report: AssessmentReport = {
      totalScore: 0,
      breakdown: {
        stockingScore: pkg ? 20 : 0,
        shelvingScore: Math.max(0, 20 - unresolved.reduce((total, violation) => total + violation.deduction, 0)),
        dispensingAccuracyScore: Math.max(0, Math.round((correctDrugs / lineCount) * 35) - extras.length * 5),
        quantityAccuracyScore: Math.round((correctQuantities / lineCount) * 25),
      },
      violations: state.violations.map((violation) => ({ ...violation })),
      dispensingErrors: errors,
    }
    report.totalScore = Math.max(0, Math.min(100, Object.values(report.breakdown).reduce((total, score) => total + score, 0)))
    set({ assessmentReport: report })
    return report
  },
  clearAssessment: () => set({ assessmentReport: null }),
}), {
  name: 'pharmalab-state',
  version: 3,
  migrate: (persisted, version) => {
    const old = persisted as Partial<PharmacyStore>
    if (version >= 3) return old as PharmacyStore
    const normalizeDrug = (value: unknown): DrugSpec => {
      const drug = (value ?? {}) as Partial<DrugSpec> & { name?: string; color?: string }
      return {
        id: drug.id ?? `${Date.now()}-migrated`,
        genericName: drug.genericName ?? drug.name ?? '未命名藥品',
        dosage: drug.dosage ?? '未標示',
        dosageForm: drug.dosageForm ?? '未標示',
        brandName: drug.brandName ?? drug.name,
        indications: drug.indications,
        photoUrl: drug.photoUrl,
        category: drug.category ?? 'OTC',
        quantity: drug.quantity ?? 0,
        boxColor: drug.boxColor ?? drug.color,
      }
    }
    const packages = (old.packages ?? DEFAULT_PACKAGES).map((pkg) => {
      const legacy = pkg as TeachingPackage & { name?: string; medicines?: MedicineDefinition[] }
      const defaults = DEFAULT_PACKAGES.find((item) => item.code === legacy.code)
      return {
        id: legacy.id,
        code: legacy.code,
        title: legacy.title ?? legacy.name ?? defaults?.title ?? '未命名教材',
        stockList: (legacy.stockList ?? legacy.medicines ?? defaults?.stockList ?? []).map(normalizeDrug),
        prescriptions: legacy.prescriptions ?? defaults?.prescriptions ?? [],
      }
    })
    const normalizeStock = (items?: StockEntry[]) => (items ?? []).map(normalizeDrug)
    return {
      ...old,
      packages,
      shelves: (old.shelves ?? createShelves()).map((shelf) => ({ ...shelf, stock: normalizeStock(shelf.stock) })),
      staging: normalizeStock(old.staging),
      basket: normalizeStock(old.basket),
      violations: old.violations ?? [], assessmentReport: old.assessmentReport ?? null,
      activePackageId: old.activePackageId ?? null,
      activePrescriptionId: old.activePrescriptionId ?? packages[0]?.prescriptions[0]?.id ?? null,
    } as PharmacyStore
  },
}))

