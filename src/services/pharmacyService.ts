import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_PACKAGES, createShelves, UNLIMITED_QUANTITY, type AssessmentRecord, type AuditViolation, type AssessmentReport, type DrugSpec, type PharmacyShelf, type Prescription, type PrescriptionItem, type StockEntry, type TeachingPackage, type UserMode } from '../types/pharmacy'

export type PharmacyDataMode = 'local' | 'supabase'

export interface PharmacyWorkspaceSnapshot {
  packages: TeachingPackage[]
  mode: UserMode
  room: 'pharmacy' | 'warehouse'
  isAnyModalOpen: boolean
  examEndsAt: number | null
  examStartedAt: number | null
  examSubmitted: boolean
  activePackageId: string | null
  activePrescriptionId: string | null
  wrongShelfPolicy: 'block' | 'allow'
  errorCount: number
  violations: AuditViolation[]
  assessmentReport: AssessmentReport | null
  assessmentRecords: AssessmentRecord[]
  masterDrugs: StockEntry[]
  catalogDrugs: StockEntry[]
  staging: StockEntry[]
  basket: StockEntry[]
  shelves: PharmacyShelf[]
}

const CACHE_KEY = 'pharmalab-workspace-v1'
const STORAGE_BUCKET = 'drug-photos'
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
let client: SupabaseClient | null = null

export function getPharmacyDataMode(): PharmacyDataMode {
  return supabaseUrl ? 'supabase' : 'local'
}

function getClient(): SupabaseClient {
  if (!supabaseUrl) throw new Error('未設定 VITE_SUPABASE_URL，雲端資料庫目前未啟用。')
  if (!supabaseAnonKey) throw new Error('已設定 VITE_SUPABASE_URL，但缺少 VITE_SUPABASE_ANON_KEY。請補齊 .env.local 設定。')
  if (!client) client = createClient(supabaseUrl, supabaseAnonKey)
  return client
}

function localRead(): PharmacyWorkspaceSnapshot | null {
  const stored = window.localStorage.getItem(CACHE_KEY)
  if (!stored) return null
  const legacy = JSON.parse(stored) as Partial<PharmacyWorkspaceSnapshot> & { drugCatalog?: StockEntry[] }
  const shelves = (legacy.shelves ?? createShelves()).map((shelf) => {
    const stock = shelf.stock.map((item, index) => ({ ...item, quantity: UNLIMITED_QUANTITY, slotIndex: item.slotIndex ?? index }))
    return { ...shelf, stock, slots: Array.from({ length: 12 }, (_, index) => ({ index, itemId: stock.find((item) => item.slotIndex === index)?.id ?? null })) }
  })
  const catalogDrugs = (legacy.catalogDrugs ?? legacy.staging ?? []).map((item) => ({ ...item, quantity: UNLIMITED_QUANTITY }))
  const staging = catalogDrugs
  const masterSource = [
    ...(legacy.masterDrugs ?? []), ...(legacy.drugCatalog ?? []), ...(legacy.packages ?? []).flatMap((pkg) => pkg.stockList),
    ...catalogDrugs, ...shelves.flatMap((shelf) => shelf.stock), ...(legacy.basket ?? []),
  ]
  const masterDrugs = Array.from(new Map(masterSource.map((drug) => [drug.id, { ...drug, quantity: UNLIMITED_QUANTITY }])).values())
  return { ...legacy, packages: legacy.packages ?? DEFAULT_PACKAGES, masterDrugs, catalogDrugs, staging, shelves } as PharmacyWorkspaceSnapshot
}

function localWrite(snapshot: PharmacyWorkspaceSnapshot): void {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot))
}

function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(`Supabase 同步失敗：${error.message}`)
}

function drugFromRow(row: Record<string, unknown>): DrugSpec {
  return {
    id: String(row.id), genericName: String(row.generic_name), dosage: String(row.dosage), dosageForm: String(row.dosage_form),
    pharmacologicalClass: row.pharmacological_class ? String(row.pharmacological_class) : undefined,
    brandName: row.brand_name ? String(row.brand_name) : undefined,
    indications: row.indications ? String(row.indications) : undefined,
    photoUrl: row.photo_url ? String(row.photo_url) : undefined,
    category: row.category === 'RX' ? 'RX' : 'OTC',
    quantity: Number(row.quantity ?? 0),
    boxColor: row.box_color ? String(row.box_color) : undefined,
  }
}

export const pharmacyService = {
  get mode(): PharmacyDataMode { return getPharmacyDataMode() },

  async loadWorkspace(): Promise<PharmacyWorkspaceSnapshot | null> {
    if (getPharmacyDataMode() === 'local') return localRead()
    const supabase = getClient()
    const [workspaceResult, packagesResult, drugsResult, stockResult, prescriptionsResult, itemsResult, recordsResult] = await Promise.all([
      supabase.from('pharmacy_workspaces').select('snapshot').eq('id', 'default').maybeSingle(),
      supabase.from('teaching_packages').select('id,code,title').order('created_at'),
      supabase.from('drug_specs').select('id,generic_name,dosage,dosage_form,pharmacological_class,brand_name,indications,photo_url,category,quantity,box_color'),
      supabase.from('package_stock').select('package_id,drug_id,quantity,sort_order').order('sort_order'),
      supabase.from('prescriptions').select('id,package_id,patient_name,patient_age,diagnosis,time_limit_seconds,sort_order').order('sort_order'),
      supabase.from('prescription_items').select('id,prescription_id,drug_id,drug_name,required_generic_name,required_dosage,required_dosage_form,required_category,dosage_instruction,required_quantity,sort_order').order('sort_order'),
      supabase.from('assessment_records').select('record').eq('workspace_id', 'default').order('created_at', { ascending: false }),
    ])
    for (const result of [workspaceResult, packagesResult, drugsResult, stockResult, prescriptionsResult, itemsResult, recordsResult]) throwIfError(result.error)
    const drugs = new Map<string, DrugSpec>((drugsResult.data ?? []).map((row) => [String(row.id), drugFromRow(row as Record<string, unknown>)] as const))
    const stockByPackage = new Map<string, DrugSpec[]>()
    for (const row of stockResult.data ?? []) {
      const drug = drugs.get(String(row.drug_id))
      if (!drug) continue
      const packageId = String(row.package_id)
      stockByPackage.set(packageId, [...(stockByPackage.get(packageId) ?? []), { ...drug, quantity: Number(row.quantity) }])
    }
    const itemsByPrescription = new Map<string, PrescriptionItem[]>()
    for (const row of itemsResult.data ?? []) {
      const prescriptionId = String(row.prescription_id)
      const linkedDrug = drugs.get(String(row.drug_id))
      itemsByPrescription.set(prescriptionId, [...(itemsByPrescription.get(prescriptionId) ?? []), {
        drugId: String(row.drug_id), drugName: String(row.drug_name), requiredGenericName: String(row.required_generic_name || linkedDrug?.genericName || row.drug_name),
        requiredDosage: String(row.required_dosage || linkedDrug?.dosage || ''), requiredDosageForm: String(row.required_dosage_form || linkedDrug?.dosageForm || '一般錠劑'), requiredCategory: row.required_category === 'RX' ? 'RX' : 'OTC',
        dosageInstruction: String(row.dosage_instruction), requiredQuantity: Number(row.required_quantity),
      }])
    }
    const prescriptionsByPackage = new Map<string, Prescription[]>()
    for (const row of prescriptionsResult.data ?? []) {
      const packageId = String(row.package_id)
      prescriptionsByPackage.set(packageId, [...(prescriptionsByPackage.get(packageId) ?? []), {
        id: String(row.id), patientName: String(row.patient_name), patientAge: Number(row.patient_age),
        diagnosis: String(row.diagnosis), timeLimitSeconds: Number(row.time_limit_seconds ?? 180), items: itemsByPrescription.get(String(row.id)) ?? [],
      }])
    }
    const packages: TeachingPackage[] = (packagesResult.data ?? []).map((row) => ({
      id: String(row.id), code: String(row.code), title: String(row.title),
      stockList: stockByPackage.get(String(row.id)) ?? [], prescriptions: prescriptionsByPackage.get(String(row.id)) ?? [],
    }))
    const raw = workspaceResult.data?.snapshot as (Partial<PharmacyWorkspaceSnapshot> & { drugCatalog?: StockEntry[] }) | undefined
    if (!raw && packages.length === 0) return null
    const shelves = (raw?.shelves ?? createShelves()).map((shelf) => {
      const stock = shelf.stock.map((item, index) => ({ ...item, quantity: UNLIMITED_QUANTITY, slotIndex: Number.isInteger(item.slotIndex) && item.slotIndex! >= 0 && item.slotIndex! < 12 ? item.slotIndex : index }))
      return { ...shelf, stock, slots: Array.from({ length: 12 }, (_, index) => ({ index, itemId: stock.find((item) => item.slotIndex === index)?.id ?? null })) }
    })
    const catalogDrugs = (raw?.catalogDrugs ?? raw?.staging ?? []).map((drug) => ({ ...drug, quantity: UNLIMITED_QUANTITY }))
    const staging = catalogDrugs
    const masterSource = [
      ...(raw?.masterDrugs ?? []), ...(raw?.drugCatalog ?? []), ...packages.flatMap((pkg) => pkg.stockList),
      ...catalogDrugs, ...shelves.flatMap((shelf) => shelf.stock), ...(raw?.basket ?? []),
    ]
    const masterDrugs = Array.from(new Map(masterSource.map((drug) => [drug.id, { ...drug, quantity: UNLIMITED_QUANTITY }])).values())
    return {
      packages: raw ? packages : packages.length ? packages : DEFAULT_PACKAGES,
      mode: raw?.mode ?? 'management',
      room: raw?.room ?? 'pharmacy',
      isAnyModalOpen: Boolean(raw?.isAnyModalOpen || raw?.room === 'warehouse' || raw?.assessmentReport),
      examEndsAt: raw?.examEndsAt ?? null,
      examStartedAt: raw?.examStartedAt ?? null,
      examSubmitted: raw?.examSubmitted ?? false,
      activePackageId: raw?.activePackageId ?? null,
      activePrescriptionId: raw?.activePrescriptionId ?? null,
      wrongShelfPolicy: raw?.wrongShelfPolicy ?? 'block',
      errorCount: raw?.errorCount ?? 0,
      violations: raw?.violations ?? [],
      assessmentReport: raw?.assessmentReport ?? null,
      assessmentRecords: raw?.assessmentRecords ?? (recordsResult.data ?? []).map((row) => row.record as AssessmentRecord),
      masterDrugs,
      catalogDrugs,
      staging,
      basket: raw?.basket ?? [],
      shelves,
    }
  },

  async saveWorkspace(snapshot: PharmacyWorkspaceSnapshot): Promise<void> {
    if (getPharmacyDataMode() === 'local') { localWrite(snapshot); return }
    const supabase = getClient()
    const allDrugs = [
      ...snapshot.packages.flatMap((pkg) => pkg.stockList),
      ...snapshot.masterDrugs,
      ...snapshot.catalogDrugs,
      ...snapshot.shelves.flatMap((shelf) => shelf.stock),
      ...snapshot.staging,
      ...snapshot.basket,
    ]
    const uniqueDrugs = [...new Map(allDrugs.map((drug) => [drug.id, drug])).values()]
    const drugRows = uniqueDrugs.map((drug) => ({
      id: drug.id,
      generic_name: drug.genericName,
      dosage: drug.dosage,
      dosage_form: drug.dosageForm,
      pharmacological_class: drug.pharmacologicalClass ?? null,
      brand_name: drug.brandName ?? null,
      indications: drug.indications ?? null,
      photo_url: drug.photoUrl ?? null,
      category: drug.category,
      quantity: Math.max(0, drug.quantity),
      box_color: drug.boxColor ?? null,
    }))
    if (drugRows.length) {
      const result = await supabase.from('drug_specs').upsert(drugRows)
      throwIfError(result.error)
    }
    const packageRows = snapshot.packages.map((pkg) => ({
      id: pkg.id,
      code: pkg.code,
      title: pkg.title,
    }))
    if (packageRows.length) {
      const result = await supabase.from('teaching_packages').upsert(packageRows)
      throwIfError(result.error)
    }
    const deleteItems = await supabase.from('prescription_items').delete().neq('id', '')
    throwIfError(deleteItems.error)
    const deletePrescriptions = await supabase.from('prescriptions').delete().neq('id', '')
    throwIfError(deletePrescriptions.error)
    const deleteStock = await supabase.from('package_stock').delete().neq('package_id', '')
    throwIfError(deleteStock.error)
    const existingPackageIds = snapshot.packages.map((pkg) => `"${pkg.id}"`).join(',')
    const stalePackages = snapshot.packages.length
      ? await supabase.from('teaching_packages').delete().not('id', 'in', `(${existingPackageIds})`)
      : await supabase.from('teaching_packages').delete().neq('id', '')
    throwIfError(stalePackages.error)
    const packageStockRows = snapshot.packages.flatMap((pkg) => pkg.stockList.map((drug, sort_order) => ({ package_id: pkg.id, drug_id: drug.id, quantity: Math.max(0, drug.quantity), sort_order })))
    if (packageStockRows.length) {
      const result = await supabase.from('package_stock').insert(packageStockRows)
      throwIfError(result.error)
    }
    const prescriptionRows = snapshot.packages.flatMap((pkg) => pkg.prescriptions.map((rx, sort_order) => ({
      id: rx.id, package_id: pkg.id, patient_name: rx.patientName, patient_age: rx.patientAge, diagnosis: rx.diagnosis, time_limit_seconds: rx.timeLimitSeconds, sort_order,
    })))
    if (prescriptionRows.length) {
      const result = await supabase.from('prescriptions').insert(prescriptionRows)
      throwIfError(result.error)
    }
    const prescriptionItemRows = snapshot.packages.flatMap((pkg) => pkg.prescriptions.flatMap((rx) => rx.items.map((line, sort_order) => ({
      id: `${rx.id}:${line.drugId}:${sort_order}`, prescription_id: rx.id, drug_id: line.drugId, drug_name: line.drugName,
      required_generic_name: line.requiredGenericName, required_dosage: line.requiredDosage, required_dosage_form: line.requiredDosageForm,
      required_category: line.requiredCategory, dosage_instruction: line.dosageInstruction, required_quantity: line.requiredQuantity, sort_order,
    }))))
    if (prescriptionItemRows.length) {
      const result = await supabase.from('prescription_items').insert(prescriptionItemRows)
      throwIfError(result.error)
    }
    const state = {
      mode: snapshot.mode,
      room: snapshot.room,
      isAnyModalOpen: snapshot.room === 'warehouse' || Boolean(snapshot.assessmentReport),
      examEndsAt: snapshot.examEndsAt,
      examStartedAt: snapshot.examStartedAt,
      examSubmitted: snapshot.examSubmitted,
      activePackageId: snapshot.activePackageId,
      activePrescriptionId: snapshot.activePrescriptionId,
      wrongShelfPolicy: snapshot.wrongShelfPolicy,
      errorCount: snapshot.errorCount,
      violations: snapshot.violations,
      assessmentReport: snapshot.assessmentReport,
      assessmentRecords: snapshot.assessmentRecords,
      staging: snapshot.staging,
      catalogDrugs: snapshot.catalogDrugs,
      basket: snapshot.basket,
      shelves: snapshot.shelves,
    }
    const workspaceResult = await supabase.from('pharmacy_workspaces').upsert({ id: 'default', snapshot: state, updated_at: new Date().toISOString() })
    throwIfError(workspaceResult.error)
    if (snapshot.assessmentRecords.length) {
      const recordsResult = await supabase.from('assessment_records').upsert(snapshot.assessmentRecords.map((record) => ({
        id: record.id, workspace_id: 'default', package_code: record.packageCode, package_title: record.packageTitle,
        prescription_id: record.prescriptionId, patient_name: record.patientName, total_score: record.totalScore,
        record, created_at: new Date(record.completedAt ?? Date.now()).toISOString(),
      })))
      throwIfError(recordsResult.error)
    }
    const clearViolations = await supabase.from('audit_violations').delete().eq('workspace_id', 'default')
    throwIfError(clearViolations.error)
    if (snapshot.violations.length) {
      const violationResult = await supabase.from('audit_violations').upsert(snapshot.violations.map((v) => ({
        id: v.id, workspace_id: 'default', timestamp: new Date(v.timestamp).toISOString(), type: v.type,
        drug_name: v.drugName, shelf_id: v.shelfId, deduction: v.deduction, is_resolved: v.isResolved,
      })))
      throwIfError(violationResult.error)
    }
    const clearReports = await supabase.from('assessment_reports').delete().eq('workspace_id', 'default')
    throwIfError(clearReports.error)
    if (snapshot.assessmentReport) {
      const reportResult = await supabase.from('assessment_reports').upsert({
        id: 'latest-default', workspace_id: 'default', total_score: snapshot.assessmentReport.totalScore,
        breakdown: snapshot.assessmentReport.breakdown, violations: snapshot.assessmentReport.violations,
        dispensing_errors: snapshot.assessmentReport.dispensingErrors,
      })
      throwIfError(reportResult.error)
    }
  },

  async uploadDrugPhoto(file: File): Promise<string> {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('圖片格式請使用 PNG、JPG、WebP 或 GIF。')
    if (file.size > 5 * 1024 * 1024) throw new Error('圖片大小需小於 5 MB。')
    if (getPharmacyDataMode() === 'local') {
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('讀取圖片失敗。'))
        reader.onerror = () => reject(new Error('讀取圖片失敗。'))
        reader.readAsDataURL(file)
      })
    }
    const supabase = getClient()
    const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'img'
    const path = `${Date.now()}-${crypto.randomUUID()}.${extension}`
    const { data, error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type })
    throwIfError(error)
    if (!data) throw new Error('Supabase Storage 沒有回傳檔案路徑。')
    const { data: urlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(data.path)
    return urlData.publicUrl
  },
}
