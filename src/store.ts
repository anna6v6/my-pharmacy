import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createShelves, DEFAULT_PACKAGES, drugDisplayName, UNLIMITED_QUANTITY, type AssessmentRecord, type AssessmentReport, type AuditViolation, type DrugSpec, type MedicineDefinition, type PharmacyShelf, type StockEntry, type TeachingPackage, type UserMode } from './types/pharmacy'
import { evaluatePerformance } from './utils/scoringEngine'

type DrugEdit = Pick<DrugSpec, 'genericName' | 'dosage' | 'dosageForm'> & Partial<Pick<DrugSpec, 'pharmacologicalClass' | 'brandName' | 'indications' | 'photoUrl' | 'boxColor'>>

interface PharmacyStore {
  packages: TeachingPackage[]
  mode: UserMode
  room: 'pharmacy' | 'warehouse'
  selectedShelfId: string | null
  activePackageId: string | null
  activePrescriptionId: string | null
  showTeacherPanel: boolean
  showCart: boolean
  isAnyModalOpen: boolean
  examEndsAt: number | null
  examStartedAt: number | null
  examSubmitted: boolean
  wrongShelfPolicy: 'block' | 'allow'
  errorCount: number
  violations: AuditViolation[]
  assessmentReport: AssessmentReport | null
  assessmentRecords: AssessmentRecord[]
  staging: StockEntry[]
  /** Warehouse stock unlocked for shelf placement; source of truth for shelf choices. */
  catalogDrugs: DrugSpec[]
  masterDrugs: DrugSpec[]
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
  renameShelf: (id: string, label: string) => void
  importPackage: (code: string) => boolean
  addManualStock: (item: MedicineDefinition) => void
  updateDrugInfo: (medicineId: string, updates: DrugEdit) => void
  updateDrugPhoto: (medicineId: string, photoUrl: string | undefined) => void
  stockShelf: (shelfId: string, medicineId: string, slotIndex: number) => 'ok' | 'wrong-category-blocked' | 'missing-stock' | 'slot-occupied'
  takeFromShelf: (shelfId: string, medicineId: string, quantity: number) => void
  clearShelfSlot: (shelfId: string, slotIndex: number) => void
  returnFromBasket: (medicineId: string, quantity: number) => void
  setActivePrescription: (id: string) => void
  completeAssessment: (timedOut?: boolean) => AssessmentReport
  clearAssessment: () => void
}

function addQuantity(entries: StockEntry[], item: StockEntry): StockEntry[] {
  const found = entries.find((entry) => entry.id === item.id)
  return found
    ? entries.map((entry) => entry.id === item.id ? { ...entry, quantity: entry.quantity + item.quantity } : entry)
    : [...entries, item]
}

function drugKey(drug: Pick<DrugSpec, 'genericName' | 'dosage' | 'dosageForm'>): string {
  return `${drug.genericName.trim().toLowerCase()}|${drug.dosage.trim().toLowerCase()}|${drug.dosageForm.trim().toLowerCase()}`
}

function upsertMasterDrugs(entries: DrugSpec[], incoming: DrugSpec[]): DrugSpec[] {
  const result = [...entries]
  for (const drug of incoming) {
    const index = result.findIndex((entry) => entry.id === drug.id || drugKey(entry) === drugKey(drug))
    if (index < 0) result.push({ ...drug, quantity: UNLIMITED_QUANTITY })
    else result[index] = { ...result[index], ...drug, id: result[index].id, quantity: UNLIMITED_QUANTITY }
  }
  return result
}

function availableEntries(entries: StockEntry[], incoming: DrugSpec[]): StockEntry[] {
  const result = [...entries]
  for (const drug of incoming) {
    const index = result.findIndex((entry) => entry.id === drug.id || drugKey(entry) === drugKey(drug))
    const available = { ...drug, id: index < 0 ? drug.id : result[index].id, quantity: UNLIMITED_QUANTITY }
    if (index < 0) result.push(available)
    else result[index] = { ...result[index], ...available }
  }
  return result
}

function normalizeDrug(value: unknown, index: number): DrugSpec {
  const drug = (value ?? {}) as Partial<DrugSpec> & { name?: string; color?: string }
  const legacyForm = drug.dosageForm ?? ''
  const dosageForm = legacyForm === '膠囊' ? '膠囊' : legacyForm === '口服懸液劑' || legacyForm === '口服液劑' ? '口服液劑' : '一般錠劑'
  return {
    id: drug.id ?? `migrated-${index}`,
    genericName: drug.genericName ?? drug.name ?? '未命名藥品',
    dosage: drug.dosage ?? '未標示', dosageForm,
    pharmacologicalClass: drug.pharmacologicalClass,
    brandName: drug.brandName ?? drug.name,
    indications: drug.indications, photoUrl: drug.photoUrl,
    category: drug.category ?? 'OTC', quantity: drug.quantity ?? 0,
    boxColor: drug.boxColor ?? drug.color,
  }
}

export const usePharmacyStore = create<PharmacyStore>()(persist((set, get) => ({
  packages: DEFAULT_PACKAGES,
  mode: 'management', room: 'pharmacy', selectedShelfId: null, activePackageId: null, activePrescriptionId: null,
  showTeacherPanel: false, showCart: false, isAnyModalOpen: false,
  examEndsAt: null, examStartedAt: null, examSubmitted: false,
  wrongShelfPolicy: 'block', errorCount: 0, violations: [], assessmentReport: null, assessmentRecords: [],
  staging: [], catalogDrugs: [], masterDrugs: upsertMasterDrugs([], DEFAULT_PACKAGES.flatMap((pkg) => pkg.stockList)), basket: [], shelves: createShelves(),
  setMode: (mode) => set((state) => ({
    mode,
    showTeacherPanel: mode === 'management' && state.showTeacherPanel,
    showCart: mode === 'management' ? false : state.showCart,
    isAnyModalOpen: state.room === 'warehouse' || (mode === 'management' && state.showTeacherPanel) || Boolean(state.selectedShelfId),
    examEndsAt: mode === 'exam' ? state.examEndsAt : null,
    examStartedAt: mode === 'exam' ? state.examStartedAt : null,
  })),
  toggleMode: () => get().setMode(get().mode === 'management' ? 'exam' : 'management'),
  setRoom: (room) => set((state) => ({ room, selectedShelfId: null, isAnyModalOpen: room === 'warehouse' || state.showTeacherPanel || state.showCart || Boolean(state.assessmentReport) })),
  setSelectedShelf: (selectedShelfId) => set((state) => ({ selectedShelfId, isAnyModalOpen: state.room === 'warehouse' || Boolean(selectedShelfId) || state.showTeacherPanel || state.showCart || Boolean(state.assessmentReport) })),
  setTeacherPanel: (showTeacherPanel) => set((state) => ({ showTeacherPanel, isAnyModalOpen: state.room === 'warehouse' || showTeacherPanel || Boolean(state.selectedShelfId) || state.showCart || Boolean(state.assessmentReport) })),
  setCart: (showCart) => set((state) => ({ showCart, isAnyModalOpen: state.room === 'warehouse' || showCart || Boolean(state.selectedShelfId) || state.showTeacherPanel || Boolean(state.assessmentReport) })),
  setWrongShelfPolicy: (wrongShelfPolicy) => set({ wrongShelfPolicy }),
  addPackage: (pkg) => set((state) => ({ packages: [...state.packages, pkg], masterDrugs: upsertMasterDrugs(state.masterDrugs, pkg.stockList) })),
  updatePackage: (pkg) => set((state) => ({ packages: state.packages.map((item) => item.id === pkg.id ? pkg : item), masterDrugs: upsertMasterDrugs(state.masterDrugs, pkg.stockList) })),
  removePackage: (id) => set((state) => ({ packages: state.packages.filter((item) => item.id !== id), activePackageId: state.activePackageId === id ? null : state.activePackageId, activePrescriptionId: state.activePackageId === id ? null : state.activePrescriptionId })),
  renameShelf: (id, label) => set((state) => ({ shelves: state.shelves.map((shelf) => shelf.id === id ? { ...shelf, label: label.trim() || shelf.id } : shelf) })),
  importPackage: (code) => {
    const pkg = get().packages.find((item) => item.code.trim().toUpperCase() === code.trim().toUpperCase())
    if (!pkg) return false
    const state = get()
    const firstPrescription = pkg.prescriptions[0]
    const startsExam = state.mode === 'exam' && Boolean(firstPrescription)
    set((current) => ({
      masterDrugs: upsertMasterDrugs(current.masterDrugs, pkg.stockList),
      catalogDrugs: availableEntries(current.catalogDrugs, pkg.stockList),
      staging: availableEntries(current.catalogDrugs, pkg.stockList),
      shelves: startsExam ? createShelves() : current.shelves,
      basket: startsExam ? [] : current.basket,
      room: 'warehouse', activePackageId: pkg.id, activePrescriptionId: firstPrescription?.id ?? null,
      violations: startsExam ? [] : current.violations, errorCount: startsExam ? 0 : current.errorCount,
      assessmentReport: null, examSubmitted: false,
      examStartedAt: startsExam ? Date.now() : null,
      examEndsAt: startsExam ? Date.now() + firstPrescription!.timeLimitSeconds * 1000 : null,
    }))
    return true
  },
  addManualStock: (item) => set((state) => {
    if (state.examSubmitted) return state
    const masterDrugs = upsertMasterDrugs(state.masterDrugs, [item])
    const canonical = masterDrugs.find((drug) => drug.id === item.id || drugKey(drug) === drugKey(item))!
    const catalogDrugs = availableEntries(state.catalogDrugs, [canonical])
    return { masterDrugs, catalogDrugs, staging: catalogDrugs }
  }),
  updateDrugInfo: (medicineId, updates) => set((state) => {
    const target = state.masterDrugs.find((drug) => drug.id === medicineId)
      ?? [...state.catalogDrugs, ...state.shelves.flatMap((shelf) => shelf.stock), ...state.basket].find((drug) => drug.id === medicineId)
    const matchesDrug = (drug: DrugSpec) => drug.id === medicineId || Boolean(target && drugKey(drug) === drugKey(target))
    const updateDrug = (drug: StockEntry): StockEntry => matchesDrug(drug) ? { ...drug, ...updates } : drug
    return {
      packages: state.packages.map((pkg) => ({ ...pkg, stockList: pkg.stockList.map((drug) => matchesDrug(drug) ? { ...drug, ...updates } : drug) })),
      masterDrugs: state.masterDrugs.map((drug) => matchesDrug(drug) ? { ...drug, ...updates } : drug),
      shelves: state.shelves.map((shelf) => ({ ...shelf, stock: shelf.stock.map(updateDrug) })),
      catalogDrugs: state.catalogDrugs.map(updateDrug), staging: state.catalogDrugs.map(updateDrug), basket: state.basket.map(updateDrug),
    }
  }),
  updateDrugPhoto: (medicineId, photoUrl) => {
    const drug = [...get().staging, ...get().shelves.flatMap((shelf) => shelf.stock)].find((item) => item.id === medicineId)
    if (!drug) return
    get().updateDrugInfo(medicineId, { genericName: drug.genericName, dosage: drug.dosage, dosageForm: drug.dosageForm, photoUrl })
  },
  stockShelf: (shelfId, medicineId, requestedSlot) => {
    const state = get()
    if (state.examSubmitted) return 'missing-stock'
    const shelf = state.shelves.find((item) => item.id === shelfId)
    const item = state.catalogDrugs.find((entry) => entry.id === medicineId)
    if (!shelf || !item || requestedSlot < 0 || requestedSlot > 11) return 'missing-stock'
    const existingSlot = shelf.stock.find((entry) => entry.slotIndex === requestedSlot)
    if (existingSlot?.id === medicineId) return 'ok'
    if (existingSlot) return 'slot-occupied'
    const misplaced = shelf.category !== item.category && state.mode === 'exam'
    const violation: AuditViolation | null = misplaced ? {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(), type: item.category === 'RX' ? 'MISPLACEMENT_RX_IN_OTC' : 'MISPLACEMENT_OTC_IN_RX',
      drugName: drugDisplayName(item), shelfId, deduction: 5, isResolved: false,
    } : null
    set((current) => ({
      shelves: current.shelves.map((entry) => entry.id === shelfId ? { ...entry, stock: [...entry.stock, { ...item, slotIndex: requestedSlot, quantity: UNLIMITED_QUANTITY }], slots: (entry.slots ?? Array.from({ length: 12 }, (_, index) => ({ index, itemId: null }))).map((slot) => slot.index === requestedSlot ? { ...slot, itemId: medicineId } : slot) } : entry),
      errorCount: misplaced ? current.errorCount + 1 : current.errorCount,
      violations: violation ? [...current.violations, violation] : current.violations,
    }))
    return 'ok'
  },
  takeFromShelf: (shelfId, medicineId, quantity) => set((state) => {
    if (state.examSubmitted) return state
    const shelf = state.shelves.find((entry) => entry.id === shelfId)
    const item = shelf?.stock.find((entry) => entry.id === medicineId)
    if (!shelf || !item || !Number.isFinite(quantity) || quantity < 1) return state
    return {
      basket: addQuantity(state.basket, { ...item, quantity }),
      violations: state.violations,
    }
  }),
  clearShelfSlot: (shelfId, slotIndex) => set((state) => {
    if (state.mode !== 'management') return state
    return { shelves: state.shelves.map((shelf) => shelf.id === shelfId ? { ...shelf, stock: shelf.stock.filter((entry) => entry.slotIndex !== slotIndex), slots: shelf.slots.map((slot) => slot.index === slotIndex ? { ...slot, itemId: null } : slot) } : shelf) }
  }),
  returnFromBasket: (medicineId, quantity) => set((state) => {
    if (state.examSubmitted) return state
    return {
      basket: state.basket.map((entry) => entry.id === medicineId ? { ...entry, quantity: entry.quantity - quantity } : entry).filter((entry) => entry.quantity > 0),
      staging: state.staging,
    }
  }),
  setActivePrescription: (activePrescriptionId) => set((state) => {
    if (state.examSubmitted) return state
    const pkg = state.packages.find((item) => item.id === state.activePackageId)
    const prescription = pkg?.prescriptions.find((item) => item.id === activePrescriptionId)
    const now = Date.now()
    return { activePrescriptionId, assessmentReport: null, examSubmitted: false,
      examStartedAt: state.mode === 'exam' && prescription ? now : null,
      examEndsAt: state.mode === 'exam' && prescription ? now + prescription.timeLimitSeconds * 1000 : null }
  }),
  completeAssessment: (timedOut = false) => {
    const state = get()
    if (state.assessmentReport) return state.assessmentReport
    const pkg = state.packages.find((item) => item.id === state.activePackageId)
    const prescription = pkg?.prescriptions.find((item) => item.id === state.activePrescriptionId)
    const elapsedSeconds = state.examStartedAt ? Math.max(0, Math.round((Date.now() - state.examStartedAt) / 1000)) : 0
    const report = evaluatePerformance({ teachingPackage: pkg, prescription, staging: state.staging, shelves: state.shelves,
      basket: state.basket, violations: state.violations, timedOut, elapsedSeconds })
    const record: AssessmentRecord = { ...report, id: `assessment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      packageCode: pkg?.code ?? '', packageTitle: pkg?.title ?? '', prescriptionId: prescription?.id ?? '', patientName: prescription?.patientName ?? '' }
    set((current) => ({ assessmentReport: report, assessmentRecords: [record, ...current.assessmentRecords], examSubmitted: true, examEndsAt: null, isAnyModalOpen: true }))
    return report
  },
  clearAssessment: () => set((state) => ({ assessmentReport: null, isAnyModalOpen: state.room === 'warehouse' || Boolean(state.selectedShelfId) || state.showTeacherPanel || state.showCart })),
}), {
  name: 'pharmalab-state',
  version: 7,
  migrate: (persisted, _version) => {
    const old = persisted as Omit<Partial<PharmacyStore>, 'packages'> & { mode?: string; drugCatalog?: DrugSpec[]; packages?: Array<Partial<TeachingPackage> & { name?: string; medicines?: unknown[] }> }
    const sourcePackages: Array<Partial<TeachingPackage> & { name?: string; medicines?: unknown[] }> = old.packages ?? DEFAULT_PACKAGES
    const packages: TeachingPackage[] = sourcePackages.map((pkg, pkgIndex) => {
      const defaultPkg = DEFAULT_PACKAGES.find((entry) => entry.code === pkg.code)
      const stockList = (pkg.stockList ?? pkg.medicines ?? defaultPkg?.stockList ?? []).map((drug, index) => normalizeDrug(drug, pkgIndex * 100 + index))
      const prescriptions = (pkg.prescriptions ?? defaultPkg?.prescriptions ?? []).map((rx) => ({
        ...rx, timeLimitSeconds: rx.timeLimitSeconds ?? 180,
        items: rx.items.map((line) => {
          const stock = stockList.find((drug) => drug.id === line.drugId)
          return { ...line, requiredGenericName: line.requiredGenericName ?? stock?.genericName ?? line.drugName,
            requiredDosage: line.requiredDosage ?? stock?.dosage ?? '', requiredDosageForm: line.requiredDosageForm ?? stock?.dosageForm ?? '一般錠劑' }
        }),
      }))
      return { id: pkg.id ?? `migrated-package-${pkgIndex}`, code: pkg.code ?? `LESSON-${pkgIndex + 1}`, title: pkg.title ?? pkg.name ?? '未命名教材', stockList, prescriptions }
    })
    const normalizeStock = (items?: StockEntry[]) => (items ?? []).map((drug, index) => normalizeDrug(drug, index))
    const legacyMode: UserMode = old.mode === 'exam' ? 'exam' : 'management'
    const masterDrugs = upsertMasterDrugs([], [
      ...((old.masterDrugs ?? old.drugCatalog ?? []) as DrugSpec[]),
      ...packages.flatMap((pkg) => pkg.stockList),
      ...(old.staging ?? []), ...(old.basket ?? []), ...((old.shelves ?? []).flatMap((shelf) => shelf.stock ?? [])),
    ].map((drug, index) => normalizeDrug(drug, 5000 + index)))
    const catalogDrugs = availableEntries([], normalizeStock((old as typeof old & { catalogDrugs?: StockEntry[] }).catalogDrugs ?? old.staging))
    const staging = catalogDrugs
    return {
      ...old, mode: legacyMode, packages,
      shelves: (old.shelves ?? createShelves()).map((shelf) => {
        const stock: StockEntry[] = normalizeStock(shelf.stock).map((entry, index) => ({ ...entry, slotIndex: (shelf.stock[index] as StockEntry | undefined)?.slotIndex ?? index }))
        return { ...shelf, stock, slots: Array.from({ length: 12 }, (_, index) => ({ index, itemId: stock.find((entry) => entry.slotIndex === index)?.id ?? null })) }
      }),
      staging, catalogDrugs, basket: normalizeStock(old.basket), masterDrugs,
      violations: old.violations ?? [], assessmentReport: old.assessmentReport ?? null,
      assessmentRecords: old.assessmentRecords ?? [], activePackageId: old.activePackageId ?? null,
      activePrescriptionId: old.activePrescriptionId ?? null, examEndsAt: null, examStartedAt: null,
      examSubmitted: false, isAnyModalOpen: old.room === 'warehouse' || Boolean(old.selectedShelfId || old.showCart || old.showTeacherPanel),
    } as PharmacyStore
  },
}))
