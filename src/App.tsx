import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import { Boxes, BriefcaseMedical, Check, ChevronDown, ClipboardList, DoorOpen, GraduationCap, PackagePlus, Pencil, Pill, Plus, RotateCcw, ShoppingBasket, Trash2, Truck, X } from 'lucide-react'
import PharmacyScene from './PharmacyScene'
import { usePharmacyStore } from './store'
import { DOSAGE_FORMS, drugColor, drugDisplayName, type AssessmentReport, type MedicineCategory, type MedicineDefinition, type Prescription, type PrescriptionItem, type StockEntry, type TeachingPackage } from './types/pharmacy'
import { pharmacyService, type PharmacyWorkspaceSnapshot } from './services/pharmacyService'

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

function CountdownTimer({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [])
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000))
  return <div className={`countdown ${remaining <= 30 ? 'urgent' : ''}`} aria-live="polite">
    <span>剩餘時間</span><strong>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</strong>
  </div>
}

function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return createPortal(<div className="scrim z-50" style={{ zIndex: 9999 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}><section className={`modal ${wide ? 'modal-wide' : ''}`}>
    <header className="modal-head"><div><div className="eyebrow">PHARMALAB TRAINING</div><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="關閉"><X size={19} /></button></header>
    <div className="modal-body">{children}</div>
  </section></div>, document.body)
}

function QtyControl({ value, onChange, max = 99 }: { value: number; onChange: (n: number) => void; max?: number }) {
  return <div className="qty"><button onClick={() => onChange(Math.max(1, value - 1))}>−</button><input type="number" min={1} max={max} value={value} onChange={(e) => onChange(Math.min(max, Math.max(1, Number(e.target.value) || 1)))} /><button onClick={() => onChange(Math.min(max, value + 1))}>＋</button></div>
}

function PackageManager({ onError }: { onError: (message: string) => void }) {
  const packages = usePharmacyStore((s) => s.packages)
  const addPackage = usePharmacyStore((s) => s.addPackage)
  const updatePackage = usePharmacyStore((s) => s.updatePackage)
  const removePackage = usePharmacyStore((s) => s.removePackage)
  const assessmentRecords = usePharmacyStore((s) => s.assessmentRecords)
  const wrongShelfPolicy = usePharmacyStore((s) => s.wrongShelfPolicy)
  const setWrongShelfPolicy = usePharmacyStore((s) => s.setWrongShelfPolicy)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [meds, setMeds] = useState<MedicineDefinition[]>([])
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
  const [patientName, setPatientName] = useState('')
  const [patientAge, setPatientAge] = useState(25)
  const [diagnosis, setDiagnosis] = useState('')
  const [prescriptionDrugId, setPrescriptionDrugId] = useState('')
  const [dosageInstruction, setDosageInstruction] = useState('')
  const [requiredQuantity, setRequiredQuantity] = useState(1)
  const [prescriptionItems, setPrescriptionItems] = useState<PrescriptionItem[]>([])
  const [timeLimitSeconds, setTimeLimitSeconds] = useState(180)
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null)
  const [genericName, setGenericName] = useState('')
  const [brandName, setBrandName] = useState('')
  const [pharmacologicalClass, setPharmacologicalClass] = useState('')
  const [dosage, setDosage] = useState('')
  const [dosageForm, setDosageForm] = useState('')
  const [indications, setIndications] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [category, setCategory] = useState<MedicineCategory>('OTC')
  const [quantity, setQuantity] = useState(10)
  const [color, setColor] = useState('#49a99d')
  const generateCode = () => setCode(`LESSON-${Math.random().toString(36).slice(2, 6).toUpperCase()}`)
  const addMedicine = () => {
    if (!genericName.trim() || !dosage.trim() || !dosageForm.trim()) return
    setMeds((items) => [...items, { id: newId(), genericName: genericName.trim(), dosage: dosage.trim(), dosageForm, pharmacologicalClass: pharmacologicalClass.trim() || undefined, brandName: brandName.trim() || undefined, indications: indications.trim() || undefined, photoUrl: photoUrl || undefined, category, quantity, boxColor: color }])
    setGenericName(''); setBrandName(''); setPharmacologicalClass(''); setDosage(''); setDosageForm(''); setIndications(''); setPhotoUrl('')
  }
  const addPrescriptionItem = () => {
    const drug = meds.find((item) => item.id === prescriptionDrugId)
    if (!drug || !dosageInstruction.trim()) return
    setPrescriptionItems((items) => [...items, { drugId: drug.id, drugName: drugDisplayName(drug), requiredGenericName: drug.genericName, requiredDosage: drug.dosage, requiredDosageForm: drug.dosageForm, requiredCategory: drug.category, dosageInstruction: dosageInstruction.trim(), requiredQuantity }])
    setDosageInstruction('')
  }
  const addPrescription = () => {
    if (!patientName.trim() || !diagnosis.trim() || !prescriptionItems.length) return
    if (prescriptions.length >= 3) return
    setPrescriptions((items) => [...items, { id: newId(), patientName: patientName.trim(), patientAge, diagnosis: diagnosis.trim(), timeLimitSeconds, items: prescriptionItems }])
    setPatientName(''); setDiagnosis(''); setPrescriptionItems([])
  }
  const savePackage = () => {
    if (!name.trim() || !code.trim() || !meds.length || prescriptions.length < 1 || prescriptions.length > 3) return
    if (packages.some((item) => item.id !== editingPackageId && item.code.toUpperCase() === code.trim().toUpperCase())) {
      onError('教材代碼已存在，請改用其他代碼。')
      return
    }
    const pkg: TeachingPackage = { id: editingPackageId ?? newId(), title: name.trim(), code: code.trim().toUpperCase(), stockList: meds, prescriptions }
    if (editingPackageId) updatePackage(pkg); else addPackage(pkg)
    setEditingPackageId(null); setName(''); setCode(''); setMeds([]); setPrescriptions([])
  }
  return <div className="manager-grid">
    <div className="manager-editor">
      <div className="section-title"><div><span className="step">01</span><h3>建立教材包</h3></div><span className="muted">1～3 張處方 · 自動同步保存</span></div>
      <div className="form-row"><label className="field grow">教材名稱<input value={name} onChange={(e) => setName(e.target.value)} placeholder="例：基礎感冒用藥練習" /></label></div>
      <div className="form-row"><label className="field grow">教材代碼<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="PHARM-101" /></label><button className="button button-light code-button" onClick={generateCode}><RotateCcw size={15} /> 隨機代碼</button></div>
      <div className="subcard"><div className="subcard-title"><strong>新增藥品</strong><span className="muted">{meds.length} 項已加入</span></div>
        <div className="form-row"><label className="field grow">藥品學名 *<input value={genericName} onChange={(e) => setGenericName(e.target.value)} placeholder="例如：Acetaminophen" /></label><label className="field category-field">分類<select value={category} onChange={(e) => setCategory(e.target.value as MedicineCategory)}><option value="OTC">OTC 成藥</option><option value="RX">RX 處方</option></select></label></div>
        <div className="form-row"><label className="field grow">劑量 *<input value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="500mg" /></label><label className="field grow">劑型 *<select value={dosageForm} onChange={(e) => setDosageForm(e.target.value)}><option value="">選擇劑型</option>{DOSAGE_FORMS.map((form) => <option key={form} value={form}>{form}</option>)}</select></label></div>
        <div className="form-row"><label className="field grow">藥理分類<input value={pharmacologicalClass} onChange={(e) => setPharmacologicalClass(e.target.value)} placeholder="選填，例如：廣效性抗生素" /></label></div>
        <div className="form-row"><label className="field grow">商品名<input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="選填" /></label><label className="field grow">適應症<input value={indications} onChange={(e) => setIndications(e.target.value)} placeholder="選填" /></label></div>
        <div className="form-row"><label className="field grow">外部圖片網址<input value={photoUrl.startsWith('data:') ? '' : photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://…（選填）" /></label></div>
        <div className="form-row align-end"><label className="field small-field">數量<input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))} /></label><label className="field color-field">盒色<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label><label className="field photo-field">商品圖片<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const file = e.target.files?.[0]; if (file) { setUploadingPhoto(true); void pharmacyService.uploadDrugPhoto(file).then(setPhotoUrl).catch((error: Error) => onError(error.message)).finally(() => setUploadingPhoto(false)) } }} /></label><button className="button button-light" disabled={!genericName.trim() || !dosage.trim() || !dosageForm.trim() || uploadingPhoto} onClick={addMedicine}><Plus size={16} />加入藥品</button></div>
        {uploadingPhoto && <p className="muted">正在上傳圖片…</p>}
        {photoUrl && <img className="drug-photo-preview" src={photoUrl} alt="商品照片預覽" />}
        {meds.length > 0 && <div className="draft-meds">{meds.map((m) => <div className="draft-med" key={m.id}><i style={{ background: drugColor(m) }} /><span>{drugDisplayName(m)} · {m.genericName}（{m.dosageForm}）</span><small>{m.category} · {m.quantity} 件</small><button className="text-button danger" onClick={() => setMeds((items) => items.filter((item) => item.id !== m.id))}><X size={14} /></button></div>)}</div>}
      </div>
      <div className="subcard prescription-editor"><div className="subcard-title"><strong>新增處方任務</strong><span className="muted">{prescriptions.length} 張已建立</span></div>
        <div className="form-row"><label className="field grow">病患姓名<input value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="姓名" /></label><label className="field small-field">年齡<input type="number" min={0} value={patientAge} onChange={(e) => setPatientAge(Math.max(0, Number(e.target.value)))} /></label></div>
        <div className="form-row"><label className="field grow">診斷<input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="例如：上呼吸道感染" /></label><label className="field small-field">限時（秒）<input type="number" min={30} max={7200} step={30} value={timeLimitSeconds} onChange={(e) => setTimeLimitSeconds(Math.max(30, Math.min(7200, Number(e.target.value) || 30)))} /></label></div>
        <div className="form-row"><label className="field grow">處方藥品<select value={prescriptionDrugId} onChange={(e) => setPrescriptionDrugId(e.target.value)}><option value="">選擇教材包中的藥品</option>{meds.map((drug) => <option key={drug.id} value={drug.id}>{drugDisplayName(drug)} · {drug.category}</option>)}</select></label></div>
        <div className="form-row"><label className="field grow">用法<input value={dosageInstruction} onChange={(e) => setDosageInstruction(e.target.value)} placeholder="1 tab TID x 3 days" /></label><label className="field small-field">應拿數量<input type="number" min={1} value={requiredQuantity} onChange={(e) => setRequiredQuantity(Math.max(1, Number(e.target.value)))} /></label></div>
        <div className="form-row"><button className="button button-light" disabled={!prescriptionDrugId || !dosageInstruction.trim()} onClick={addPrescriptionItem}><Plus size={15}/>加入處方明細</button><button className="button button-primary" disabled={!patientName.trim() || !diagnosis.trim() || !prescriptionItems.length || prescriptions.length >= 3} onClick={addPrescription}><ClipboardList size={15}/>{prescriptions.length >= 3 ? '最多 3 張處方' : '建立處方'}</button></div>
        {prescriptionItems.length > 0 && <div className="prescription-draft">{prescriptionItems.map((line, index) => <div key={`${line.drugId}-${index}`}><span>{line.drugName}</span><small>{line.dosageInstruction} · {line.requiredQuantity} 件</small></div>)}</div>}
        {prescriptions.map((rx) => <div className="prescription-saved" key={rx.id}><strong>{rx.patientName} · {rx.patientAge} 歲</strong><small>{rx.diagnosis} · {rx.items.length} 項藥品</small></div>)}
      </div>
      <div className="policy-row"><div><strong>錯誤區域上架</strong><small>學生把 OTC / RX 放錯藥架時</small></div><select value={wrongShelfPolicy} onChange={(e) => setWrongShelfPolicy(e.target.value as 'block' | 'allow')}><option value="block">阻擋並提醒</option><option value="allow">允許並記錄錯誤</option></select></div>
      <button className="button button-primary full-button" disabled={!name.trim() || !code.trim() || !meds.length || prescriptions.length < 1 || prescriptions.length > 3} onClick={savePackage}><Check size={16} />{editingPackageId ? '儲存教材包修改' : '儲存教材包'}</button>
    </div>
    <div className="package-list"><div className="section-title"><div><span className="step">02</span><h3>教材包清單</h3></div><span className="count-pill">{packages.length}</span></div>
      {packages.map((pkg) => <article className="package-card" key={pkg.id}><div className="package-card-top"><div><span className="code-tag">{pkg.code}</span><h4>{pkg.title}</h4></div><div className="package-card-actions"><button className="icon-button small-icon" onClick={() => { setEditingPackageId(pkg.id); setName(pkg.title); setCode(pkg.code); setMeds(pkg.stockList); setPrescriptions(pkg.prescriptions) }} aria-label="編輯教材"><Pencil size={15}/></button><button className="icon-button small-icon danger" onClick={() => removePackage(pkg.id)} aria-label="刪除教材"><Trash2 size={16} /></button></div></div><div className="package-summary">{pkg.stockList.map((m) => <div key={m.id}><i style={{ background: drugColor(m) }} /><span>{drugDisplayName(m)}</span><small>{m.category} × {m.quantity}</small></div>)}</div><div className="package-prescription-count"><ClipboardList size={13}/>{pkg.prescriptions.length} 張處方調劑任務</div></article>)}
      <div className="assessment-history"><div className="section-title"><div><span className="step">03</span><h3>測驗成績紀錄</h3></div><span className="count-pill">{assessmentRecords.length}</span></div>{assessmentRecords.length ? assessmentRecords.slice(0, 12).map((record) => <article className="assessment-history-row" key={record.id}><div><strong>{record.patientName || '學生'} · {record.packageCode}</strong><small>{record.packageTitle} · {record.timedOut ? '逾時自動交卷' : '正常交卷'}</small>{record.dispensingErrors.slice(0, 2).map((error, index) => <small className="history-error" key={index}>{error}</small>)}</div><b>{record.totalScore} 分</b></article>) : <p className="muted">尚無測驗紀錄。</p>}</div>
    </div>
  </div>
}

function WarehousePanel({ onError }: { onError: (message: string) => void }) {
  const packages = usePharmacyStore((s) => s.packages)
  const importPackage = usePharmacyStore((s) => s.importPackage)
  const addManualStock = usePharmacyStore((s) => s.addManualStock)
  const staging = usePharmacyStore((s) => s.staging)
  const drugCatalog = usePharmacyStore((s) => s.drugCatalog)
  const shelves = usePharmacyStore((s) => s.shelves)
  const basket = usePharmacyStore((s) => s.basket)
  const mode = usePharmacyStore((s) => s.mode)
  const setCart = usePharmacyStore((s) => s.setCart)
  const [tab, setTab] = useState<'code' | 'manual' | 'edit'>('code')
  const [code, setCode] = useState('')
  const [found, setFound] = useState<TeachingPackage | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | MedicineCategory>('all')
  const [editingDrugId, setEditingDrugId] = useState<string | null>(null)
  const [genericName, setGenericName] = useState('')
  const [dosage, setDosage] = useState('')
  const [dosageForm, setDosageForm] = useState('')
  const [pharmacologicalClass, setPharmacologicalClass] = useState('')
  const [brandName, setBrandName] = useState('')
  const [indications, setIndications] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [category, setCategory] = useState<MedicineCategory>('OTC')
  const [quantity, setQuantity] = useState(1)
  const [color, setColor] = useState('#e7a74c')
  const inventory = useMemo(() => {
    const grouped = new Map<string, { item: StockEntry; locations: Array<{ label: string; quantity: number }>; totalQuantity: number }>()
    const addLocation = (item: StockEntry, label: string) => {
      const row = grouped.get(item.id) ?? { item, locations: [], totalQuantity: 0 }
      row.locations.push({ label, quantity: item.quantity })
      row.totalQuantity += item.quantity
      grouped.set(item.id, row)
    }
    drugCatalog.forEach((item) => { if (!grouped.has(item.id)) grouped.set(item.id, { item: { ...item, quantity: 0 }, locations: [], totalQuantity: 0 }) })
    packages.forEach((pkg) => pkg.stockList.forEach((item) => { if (!grouped.has(item.id)) grouped.set(item.id, { item: { ...item, quantity: 0 }, locations: [], totalQuantity: 0 }) }))
    staging.forEach((item) => addLocation(item, '待上架推車'))
    shelves.forEach((shelf) => shelf.stock.forEach((item) => addLocation(item, shelf.label)))
    basket.forEach((item) => addLocation(item, '調劑籃'))
    return Array.from(grouped.values())
  }, [drugCatalog, packages, staging, shelves, basket])
  const visibleInventory = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return inventory.filter(({ item, locations }) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (!query) return true
      const searchable = [item.genericName, item.brandName, item.dosage, item.dosageForm, item.pharmacologicalClass, ...locations.map((location) => location.label)]
      return searchable.some((value) => value?.toLocaleLowerCase().includes(query))
    })
  }, [inventory, search, categoryFilter])
  const editingDrug = inventory.find(({ item }) => item.id === editingDrugId)?.item
  const lookup = () => {
    const pkg = packages.find((p) => p.code.toUpperCase() === code.trim().toUpperCase())
    setFound(pkg ?? null); setError(pkg ? '' : '找不到這組教材代碼，請確認輸入內容。')
  }
  const confirm = () => { if (found && importPackage(found.code)) { setFound(null); setCode(''); setError('教材包已加入待上架推車。'); if (mode === 'exam') setCart(true) } }
  const manualAdd = () => {
    if (!genericName.trim() || !dosage.trim() || !dosageForm.trim()) return
    addManualStock({ id: newId(), genericName: genericName.trim(), dosage: dosage.trim(), dosageForm, pharmacologicalClass: pharmacologicalClass.trim() || undefined, brandName: brandName.trim() || undefined, indications: indications.trim() || undefined, photoUrl: photoUrl || undefined, category, quantity, boxColor: color }); setGenericName(''); setDosage(''); setDosageForm(''); setPharmacologicalClass(''); setBrandName(''); setIndications(''); setPhotoUrl(''); setError('藥品已加入待上架推車。')
  }
  return <><div className="warehouse-panel">
    <div className="warehouse-intro"><div className="warehouse-icon"><Boxes size={21} /></div><div><h3>藥品倉庫</h3><p>輸入教材代碼整批備貨，或自行新增藥品到待上架推車。</p></div><div className="staging-badge"><Truck size={16} /> 推車 {staging.reduce((sum, m) => sum + m.quantity, 0)} 件</div></div>
    <div className="tabs"><button className={tab === 'code' ? 'active' : ''} onClick={() => { setTab('code'); setError('') }}><ClipboardList size={15} />教材代碼進貨</button><button className={tab === 'manual' ? 'active' : ''} onClick={() => { setTab('manual'); setError('') }}><PackagePlus size={15} />手動新增</button><button className={tab === 'edit' ? 'active' : ''} onClick={() => { setTab('edit'); setError('') }}><Pencil size={15} />編輯藥品資訊</button></div>
    {tab === 'code' ? <div className="tab-content"><label className="field">教材代碼<div className="inline-input"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && lookup()} placeholder="輸入 PHARM-101" /><button className="button button-primary" onClick={lookup}>查詢教材</button></div></label>
      {found && <div className="found-package"><div className="found-head"><div><span className="code-tag">{found.code}</span><h4>{found.title}</h4></div><span className="success-tag"><Check size={13} />教材有效</span></div>{found.stockList.map((m) => <div className="found-med" key={m.id}><i style={{ background: drugColor(m) }} /><span>{drugDisplayName(m)}</span><span className={`type-tag ${m.category.toLowerCase()}`}>{m.category}</span><strong>{m.quantity} 件</strong></div>)}<div className="package-prescription-count"><ClipboardList size={13}/>{found.prescriptions.length} 張處方任務會一併啟用</div><button className="button button-primary full-button" onClick={confirm}><Truck size={16} />確認整批進貨</button></div>}
      {error && <p className={found || error.includes('已加入') ? 'inline-success' : 'inline-error'}>{error}</p>}
      {!found && !error && <div className="hint-box">試試預設教材代碼：<button className="text-button" onClick={() => setCode('PHARM-101')}>PHARM-101</button><button className="text-button" onClick={() => setCode('COLD-2026')}>COLD-2026</button></div>}
    </div> : tab === 'manual' ? <div className="tab-content"><div className="form-row"><label className="field grow">藥品學名 *<input value={genericName} onChange={(e) => setGenericName(e.target.value)} placeholder="Acetaminophen" /></label><label className="field category-field">分類<select value={category} onChange={(e) => setCategory(e.target.value as MedicineCategory)}><option value="OTC">OTC 成藥</option><option value="RX">RX 處方</option></select></label></div><div className="form-row"><label className="field grow">劑量 *<input value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="500mg" /></label><label className="field grow">劑型 *<select value={dosageForm} onChange={(e) => setDosageForm(e.target.value)}><option value="">選擇劑型</option>{DOSAGE_FORMS.map((form) => <option key={form} value={form}>{form}</option>)}</select></label></div><div className="form-row"><label className="field grow">藥理分類<input value={pharmacologicalClass} onChange={(e) => setPharmacologicalClass(e.target.value)} placeholder="選填，例如：解熱鎮痛劑" /></label></div><div className="form-row"><label className="field grow">商品名<input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="選填" /></label><label className="field grow">適應症<input value={indications} onChange={(e) => setIndications(e.target.value)} placeholder="選填" /></label></div><div className="form-row"><label className="field grow">外部圖片網址<input value={photoUrl.startsWith('data:') ? '' : photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://…（選填）" /></label></div><div className="form-row align-end"><label className="field small-field">數量<input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))} /></label><label className="field color-field">盒色<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label><label className="field photo-field">上傳商品照片<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const file = e.target.files?.[0]; if (file) { setUploadingPhoto(true); void pharmacyService.uploadDrugPhoto(file).then(setPhotoUrl).catch((uploadError: Error) => onError(uploadError.message)).finally(() => setUploadingPhoto(false)) } }} /></label><button className="button button-primary" disabled={!genericName.trim() || !dosage.trim() || !dosageForm.trim() || uploadingPhoto} onClick={manualAdd}><Plus size={16} />新增進貨</button></div>{photoUrl && <img className="drug-photo-preview" src={photoUrl} alt="商品照片預覽"/>}{error && <p className="inline-success">{error}</p>}</div> : <div className="tab-content inventory-tab">
      <div className="inventory-tools"><label className="field grow">搜尋現有藥品<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="學名、商品名、劑量、藥架名稱…" /></label><label className="field inventory-category">分類篩選<select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value as 'all' | MedicineCategory)}><option value="all">全部分類</option><option value="OTC">OTC</option><option value="RX">RX</option></select></label></div>
      <div className="inventory-summary">共 {visibleInventory.length} 種藥品 · 推車、藥架與調劑籃庫存</div>
      {visibleInventory.length ? <div className="warehouse-inventory-list">{visibleInventory.map(({ item, locations, totalQuantity }) => <article className="warehouse-inventory-row" key={item.id}><i style={{ background: drugColor(item) }} /><div className="inventory-drug-name"><strong>{drugDisplayName(item)}</strong><small>{item.genericName} · {item.dosage} · {item.dosageForm} · {item.category}</small></div><div className="inventory-locations">{locations.map((location) => <span key={`${item.id}-${location.label}`}>{location.label} × {location.quantity}</span>)}</div><b className="inventory-total">共 {totalQuantity}</b><button className="button button-light inventory-edit-button" onClick={() => setEditingDrugId(item.id)}><Pencil size={14} />編輯</button></article>)}</div> : <div className="empty-state"><Pill size={22} /><span>目前沒有符合條件的現有藥品</span></div>}
    </div>}
  </div>{editingDrug && <DrugEditorModal item={editingDrug} onClose={() => setEditingDrugId(null)} />}</>
}

function StockRows({ items, selectedId, onSelect, kind }: { items: StockEntry[]; selectedId: string; onSelect: (id: string) => void; kind: string }) {
  if (!items.length) return <div className="empty-state"><Pill size={22} /><span>{kind}目前沒有藥品</span></div>
  return <div className="stock-rows">{items.map((item) => <button className={`stock-row ${selectedId === item.id ? 'selected' : ''}`} key={item.id} onClick={() => onSelect(item.id)}><i style={{ background: drugColor(item) }} /><span className="stock-name">{drugDisplayName(item)}<small>{item.genericName} · {item.dosageForm} · {item.category}</small></span><b>×{item.quantity}</b></button>)}</div>
}

function DrugEditorModal({ item, onClose }: { item: StockEntry; onClose: () => void }) {
  const updateDrugInfo = usePharmacyStore((s) => s.updateDrugInfo)
  const [genericName, setGenericName] = useState(item.genericName)
  const [dosage, setDosage] = useState(item.dosage)
  const [dosageForm, setDosageForm] = useState(item.dosageForm)
  const [pharmacologicalClass, setPharmacologicalClass] = useState(item.pharmacologicalClass ?? '')
  const [brandName, setBrandName] = useState(item.brandName ?? '')
  const [indications, setIndications] = useState(item.indications ?? '')
  const [photoUrl, setPhotoUrl] = useState(item.photoUrl ?? '')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const save = () => {
    if (!genericName.trim() || !dosage.trim() || !dosageForm.trim()) { setError('學名、劑量與劑型皆為必填。'); return }
    updateDrugInfo(item.id, { genericName: genericName.trim(), dosage: dosage.trim(), dosageForm, pharmacologicalClass: pharmacologicalClass.trim() || undefined, brandName: brandName.trim() || undefined, indications: indications.trim() || undefined, photoUrl: photoUrl || undefined })
    onClose()
  }
  return <Modal title="編輯藥品資訊" onClose={onClose}>
    <div className="drug-editor-grid"><label className="field">藥品學名 *<input value={genericName} onChange={(e) => setGenericName(e.target.value)} /></label>
      <div className="form-row"><label className="field grow">劑量 *<input value={dosage} onChange={(e) => setDosage(e.target.value)} /></label><label className="field grow">劑型 *<select value={dosageForm} onChange={(e) => setDosageForm(e.target.value)}>{DOSAGE_FORMS.map((form) => <option key={form} value={form}>{form}</option>)}</select></label></div>
      <label className="field">藥理分類<input value={pharmacologicalClass} onChange={(e) => setPharmacologicalClass(e.target.value)} placeholder="選填" /></label>
      <div className="form-row"><label className="field grow">商品名<input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="選填" /></label><label className="field grow">分類<input value={item.category} disabled /></label></div>
      <label className="field">適應症<input value={indications} onChange={(e) => setIndications(e.target.value)} placeholder="選填" /></label>
      <label className="field">照片網址<input value={photoUrl.startsWith('data:') ? '' : photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://…（選填）" /></label>
      <label className="field">上傳照片<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={uploading} onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; setUploading(true); setError(''); void pharmacyService.uploadDrugPhoto(file).then(setPhotoUrl).catch((uploadError: Error) => setError(uploadError.message)).finally(() => setUploading(false)) }} /></label>
      {photoUrl && <><img className="drug-photo-preview" src={photoUrl} alt="藥品照片預覽"/><button className="text-button danger" onClick={() => setPhotoUrl('')}>移除照片</button></>}{error && <p className="inline-error">{uploading ? '照片上傳中…' : error}</p>}
      <button className="button button-primary full-button" disabled={uploading || !genericName.trim() || !dosage.trim() || !dosageForm.trim()} onClick={save}><Check size={15}/>儲存並更新藥架藥盒</button>
    </div>
  </Modal>
}

function ShelfPanel() {
  const selectedShelfId = usePharmacyStore((s) => s.selectedShelfId)
  const shelves = usePharmacyStore((s) => s.shelves)
  const staging = usePharmacyStore((s) => s.staging)
  const shelf = shelves.find((s) => s.id === selectedShelfId)
  const setSelectedShelf = usePharmacyStore((s) => s.setSelectedShelf)
  const stockShelf = usePharmacyStore((s) => s.stockShelf)
  const takeFromShelf = usePharmacyStore((s) => s.takeFromShelf)
  const examSubmitted = usePharmacyStore((s) => s.examSubmitted)
  const mode = usePharmacyStore((s) => s.mode)
  const renameShelf = usePharmacyStore((s) => s.renameShelf)
  const [selectedSlot, setSelectedSlot] = useState(0)
  const [selected, setSelected] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [message, setMessage] = useState('')
  const [takeQuantity, setTakeQuantity] = useState(1)
  const [showDrugInfo, setShowDrugInfo] = useState(false)
  const [editingLabel, setEditingLabel] = useState(false)
  const [labelDraft, setLabelDraft] = useState('')
  const stagingChoice = staging.find((item) => item.id === selected)
  const slotItem = shelf?.stock.find((item) => item.slotIndex === selectedSlot)
  if (!shelf) return null
  return <><Modal title={`${shelf.label} 藥架管理`} onClose={() => setSelectedShelf(null)} wide>
    <div className="shelf-slot-layout"><section className="shelf-plan"><div className="column-head"><span className="section-dot" style={{ background: shelf.category === 'OTC' ? '#59a99b' : '#687ab8' }} /><div><h3>4 層 × 3 格儲位</h3><small>點選格子，再於右側操作</small></div></div><div className="shelf-grid">{[0,1,2,3].map((row) => <div className="shelf-grid-row" key={row}><span className="shelf-row-label">第{row + 1}層</span>{[0,1,2].map((col) => { const index = row * 3 + col; const item = shelf.stock.find((entry) => entry.slotIndex === index); return <button key={index} className={`shelf-slot ${selectedSlot === index ? 'active' : ''} ${item ? 'occupied' : 'empty'}`} onClick={() => { setSelectedSlot(index); setSelected(''); setMessage(''); setTakeQuantity(1) }}>{item ? <><i style={{ background: drugColor(item) }} /> <strong>{item.genericName}</strong><small>{item.dosage}</small><b>×{item.quantity}</b></> : <span>＋ 點擊選取空格</span>}</button> })}</div>)}</div></section>
      <section className="shelf-slot-actions"><div className="column-head"><div className="cart-symbol">{slotItem ? <Pill size={16}/> : <Truck size={16}/>}</div><div><h3>{slotItem ? '儲位藥品操作' : `第${Math.floor(selectedSlot / 3) + 1}層 · 第${selectedSlot % 3 + 1}格`}</h3><small>{slotItem ? `${drugDisplayName(slotItem)} · 現有 ${slotItem.quantity} 件` : '空儲位，從待上架推車選藥'}</small></div></div>
        {slotItem ? <><div className="slot-drug-detail"><i style={{ background: drugColor(slotItem) }}/><div><strong>{slotItem.genericName}</strong><small>{slotItem.dosage} · {slotItem.dosageForm} · {slotItem.category}</small></div><button className="text-button" onClick={() => setShowDrugInfo(true)}>編輯資訊</button></div><label className="field slot-select-label">從推車補貨<select value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">選擇同款藥品</option>{staging.filter((item) => item.id === slotItem.id).map((item) => <option key={item.id} value={item.id}>{drugDisplayName(item)}（{item.quantity} 件）</option>)}</select></label>{stagingChoice && <div className="action-strip"><QtyControl value={quantity} max={stagingChoice.quantity} onChange={setQuantity}/><button className="button button-primary" onClick={() => { const result = stockShelf(shelf.id, stagingChoice.id, quantity, selectedSlot); setMessage(result === 'ok' ? `已補貨 ${quantity} 件。` : '數量不足，請重新選擇。'); if (result === 'ok') setSelected('') }}><Boxes size={15}/>補充數量</button></div>}<div className="slot-take"><span>拿取至調劑籃</span><div className="action-strip"><QtyControl value={takeQuantity} max={slotItem.quantity} onChange={setTakeQuantity}/><button className="button button-light" disabled={examSubmitted} onClick={() => { takeFromShelf(shelf.id, slotItem.id, takeQuantity); setMessage(`已拿取 ${takeQuantity} 件至調劑籃。`) }}><ShoppingBasket size={15}/>拿取</button></div></div></> : <><label className="field slot-select-label">待上架推車<select value={selected} onChange={(event) => { setSelected(event.target.value); setQuantity(1) }}><option value="">選擇藥品</option>{staging.map((item) => <option key={item.id} value={item.id}>{drugDisplayName(item)} · {item.category}（{item.quantity} 件）</option>)}</select></label>{stagingChoice && <div className="action-strip"><QtyControl value={quantity} max={stagingChoice.quantity} onChange={setQuantity}/><button className="button button-primary" onClick={() => { const result = stockShelf(shelf.id, stagingChoice.id, quantity, selectedSlot); setMessage(result === 'ok' ? `已將 ${drugDisplayName(stagingChoice)} 放入第${Math.floor(selectedSlot / 3) + 1}層第${selectedSlot % 3 + 1}格。` : result === 'wrong-category-blocked' ? '分類不符：此藥品不能放在這座藥架。' : result === 'slot-occupied' ? '此格已有其他藥品，請選擇空格。' : '數量不足，請重新選擇。'); if (result === 'ok') setSelected('') }}><Boxes size={15}/>放入此格</button></div>}</>}
      </section></div>
    {message && <div className={message.includes('不能') || message.includes('不足') ? 'notice warning' : 'notice success'}>{message}</div>}
    {mode === 'management' && <div className="shelf-rename-row">{editingLabel ? <><input value={labelDraft} onChange={(e) => setLabelDraft(e.target.value)} aria-label="藥架顯示名稱"/><button className="button button-light" onClick={() => { renameShelf(shelf.id, labelDraft); setEditingLabel(false) }}>儲存名稱</button></> : <button className="text-button" onClick={() => { setLabelDraft(shelf.label); setEditingLabel(true) }}><Pencil size={13}/>編輯藥架名稱</button>}</div>}
    <div className="shelf-footnote"><span>教學規則</span>{shelf.category === 'OTC' ? '此架陳列 OTC 指示藥與成藥。' : '此架放置 RX 處方藥。'} {mode === 'exam' ? '錯誤分類會記錄違規並計入成績。' : '分類不符時依教師設定提醒或記錄錯誤。'}</div>
  </Modal>{showDrugInfo && slotItem && <DrugEditorModal item={slotItem} onClose={() => setShowDrugInfo(false)}/>}</>
}

function CartPanel() {
  const mode = usePharmacyStore((s) => s.mode)
  const staging = usePharmacyStore((s) => s.staging)
  const basket = usePharmacyStore((s) => s.basket)
  const packages = usePharmacyStore((s) => s.packages)
  const activePackageId = usePharmacyStore((s) => s.activePackageId)
  const activePrescriptionId = usePharmacyStore((s) => s.activePrescriptionId)
  const setActivePrescription = usePharmacyStore((s) => s.setActivePrescription)
  const completeAssessment = usePharmacyStore((s) => s.completeAssessment)
  const returnFromBasket = usePharmacyStore((s) => s.returnFromBasket)
  const setCart = usePharmacyStore((s) => s.setCart)
  const examEndsAt = usePharmacyStore((s) => s.examEndsAt)
  const examSubmitted = usePharmacyStore((s) => s.examSubmitted)
  const [selected, setSelected] = useState('')
  const [selectedStaging, setSelectedStaging] = useState('')
  const [editingStaging, setEditingStaging] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const item = basket.find((m) => m.id === selected)
  const stagingItem = staging.find((entry) => entry.id === selectedStaging)
  const activePackage = packages.find((pkg) => pkg.id === activePackageId)
  const activePrescription = activePackage?.prescriptions.find((rx) => rx.id === activePrescriptionId)
  return <><Modal title="隨身推車／調劑籃" onClose={() => setCart(false)} wide>
    {mode === 'exam' && <div className="prescription-task">
      <div className="task-heading"><div className="basket-symbol"><ClipboardList size={16}/></div><div><h3>處方調劑任務</h3><small>{activePackage ? `${activePackage.title} · ${activePackage.code}` : '請先到倉庫輸入教材代碼進貨'}</small></div></div>
      {examEndsAt && <CountdownTimer endsAt={examEndsAt}/>}
      {activePackage?.prescriptions.length ? <>
        <label className="field prescription-select">選擇模擬處方<select disabled={examSubmitted} value={activePrescriptionId ?? ''} onChange={(e) => setActivePrescription(e.target.value)}>{activePackage.prescriptions.map((rx) => <option key={rx.id} value={rx.id}>{rx.patientName} · {rx.diagnosis}</option>)}</select></label>
        {activePrescription && <div className="rx-detail"><div className="patient-line"><strong>{activePrescription.patientName}</strong><span>{activePrescription.patientAge} 歲</span><em>{activePrescription.diagnosis}</em></div><div className="rx-items">{activePrescription.items.map((line) => <div key={line.drugId}><span>{line.drugName}<small>{line.requiredCategory}</small></span><span className="dosage">{line.dosageInstruction}</span><b>應拿 {line.requiredQuantity} 件</b></div>)}</div></div>}
      </> : <div className="no-prescription">此教材包尚未建立處方任務。教師可在管理端新增病患處方。</div>}
    </div>}
    <div className="cart-layout"><div><div className="column-head"><div className="cart-symbol"><Truck size={16} /></div><div><h3>待上架推車</h3><small>前往藥架完成上架</small></div></div><StockRows items={staging} selectedId={selectedStaging} onSelect={setSelectedStaging} kind="推車"/>{stagingItem && <button className="text-button drug-info-link" onClick={() => setEditingStaging(true)}>編輯藥品資訊</button>}</div><div><div className="column-head"><div className="basket-symbol"><ShoppingBasket size={16} /></div><div><h3>調劑籃</h3><small>依處方從藥架拿取藥品</small></div></div><StockRows items={basket} selectedId={selected} onSelect={(id) => { setSelected(id); setQuantity(1) }} kind="調劑籃" />{item && <div className="action-strip"><QtyControl value={quantity} max={item.quantity} onChange={setQuantity}/><button className="button button-light" onClick={() => { returnFromBasket(item.id, quantity); setSelected('') }}><RotateCcw size={15}/>放回待上架推車</button></div>}</div></div>
    {activePrescription && mode === 'exam' && !examSubmitted && <button className="button button-primary assessment-button" onClick={() => completeAssessment()}><Check size={16}/>完成調劑並交付</button>}
  </Modal>{editingStaging && stagingItem && <DrugEditorModal item={stagingItem} onClose={() => setEditingStaging(false)}/>}</>
}

function AssessmentPanel({ report, onClose }: { report: AssessmentReport; onClose: () => void }) {
  const rows = [
    ['教材包進貨', report.breakdown.stockingScore, 20],
    ['藥架上架與稽核', report.breakdown.shelvingScore, 20],
    ['藥品調劑正確度', report.breakdown.dispensingAccuracyScore, 30],
    ['數量正確度', report.breakdown.quantityAccuracyScore, 25],
    ['限時完成', report.breakdown.timeScore, 5],
  ] as const
  return <Modal title="處方調劑成績單" onClose={onClose}>
    <div className="score-summary"><strong>{report.totalScore}</strong><span>/ 100</span><small>{report.totalScore >= 90 ? '優良，調劑正確' : report.totalScore >= 70 ? '合格，請留意錯誤回饋' : '請依處方內容重新練習'}</small></div>
    <div className="score-breakdown">{rows.map(([label, score, max]) => <div key={label}><span>{label}</span><div className="score-track"><i style={{ width: `${(score / max) * 100}%` }}/></div><b>{score}<small>/{max}</small></b></div>)}</div>
    {report.dispensingErrors.length > 0 ? <div className="feedback-box"><h3>調劑回饋</h3>{report.dispensingErrors.map((error, i) => <p key={i}>• {error}</p>)}</div> : <div className="notice success">處方藥品與數量均正確。</div>}
    <div className="audit-list"><h3>錯架稽核紀錄 <span>{report.violations.filter((v) => !v.isResolved).length} 項未修正</span></h3>{report.violations.length ? report.violations.map((violation) => <div className="audit-row" key={violation.id}><span className={violation.isResolved ? 'audit-state resolved' : 'audit-state'}>{violation.isResolved ? '已修正' : '未修正'}</span><span>{violation.drugName} 放錯至 {violation.shelfId}</span><b>-{violation.deduction} 分</b></div>) : <p className="muted">沒有錯架紀錄。</p>}</div>
  </Modal>
}

function workspaceSnapshot(state: ReturnType<typeof usePharmacyStore.getState>): PharmacyWorkspaceSnapshot {
  return {
    packages: state.packages,
    mode: state.mode,
    room: state.room,
    isAnyModalOpen: state.isAnyModalOpen,
    examEndsAt: state.examEndsAt,
    examStartedAt: state.examStartedAt,
    examSubmitted: state.examSubmitted,
    activePackageId: state.activePackageId,
    activePrescriptionId: state.activePrescriptionId,
    wrongShelfPolicy: state.wrongShelfPolicy,
    errorCount: state.errorCount,
    violations: state.violations,
    assessmentReport: state.assessmentReport,
    assessmentRecords: state.assessmentRecords,
    drugCatalog: state.drugCatalog,
    staging: state.staging,
    basket: state.basket,
    shelves: state.shelves,
  }
}

export default function App() {
  const mode = usePharmacyStore((s) => s.mode)
  const room = usePharmacyStore((s) => s.room)
  const selectedShelfId = usePharmacyStore((s) => s.selectedShelfId)
  const showTeacherPanel = usePharmacyStore((s) => s.showTeacherPanel)
  const showCart = usePharmacyStore((s) => s.showCart)
  const assessmentReport = usePharmacyStore((s) => s.assessmentReport)
  const examEndsAt = usePharmacyStore((s) => s.examEndsAt)
  const examSubmitted = usePharmacyStore((s) => s.examSubmitted)
  const completeAssessment = usePharmacyStore((s) => s.completeAssessment)
  const clearAssessment = usePharmacyStore((s) => s.clearAssessment)
  const staging = usePharmacyStore((s) => s.staging)
  const basket = usePharmacyStore((s) => s.basket)
  const errorCount = usePharmacyStore((s) => s.errorCount)
  const setMode = usePharmacyStore((s) => s.setMode)
  const setRoom = usePharmacyStore((s) => s.setRoom)
  const setCart = usePharmacyStore((s) => s.setCart)
  const setTeacherPanel = usePharmacyStore((s) => s.setTeacherPanel)
  const [teleport, setTeleport] = useState<[number, number, number] | null>(null)
  const [serviceNotice, setServiceNotice] = useState('')
  const [syncReady, setSyncReady] = useState(false)
  const totalStaging = useMemo(() => staging.reduce((sum, item) => sum + item.quantity, 0), [staging])
  useEffect(() => {
    let ready = false
    let timer = 0
    let mounted = true
    let saveChain = Promise.resolve()
    void pharmacyService.loadWorkspace().then(async (snapshot) => {
      if (!mounted) return
      if (snapshot) usePharmacyStore.setState(snapshot)
      ready = true
      setSyncReady(true)
      if (!snapshot && pharmacyService.mode === 'supabase') await pharmacyService.saveWorkspace(workspaceSnapshot(usePharmacyStore.getState()))
    }).catch((error: Error) => {
      if (!mounted) return
      ready = true
      setSyncReady(true)
      setServiceNotice(error.message)
    })
    const unsubscribe = usePharmacyStore.subscribe((state) => {
      if (!ready) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const snapshot = workspaceSnapshot(state)
        saveChain = saveChain.then(() => pharmacyService.saveWorkspace(snapshot)).then(() => setServiceNotice('')).catch((error: Error) => setServiceNotice(error.message))
      }, 500)
    })
    return () => { mounted = false; window.clearTimeout(timer); unsubscribe() }
  }, [])
  useEffect(() => {
    if (mode !== 'exam' || !examEndsAt || examSubmitted) return
    const timer = window.setInterval(() => {
      if (Date.now() >= examEndsAt) {
        window.clearInterval(timer)
        completeAssessment(true)
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [mode, examEndsAt, examSubmitted, completeAssessment])
  const jump = (point: [number, number, number]) => { if (room === 'warehouse' && point[0] !== 14) setRoom('pharmacy'); setTeleport(point) }
  return <main className="app-shell">
    <div className="scene-layer"><PharmacyScene teleport={teleport}/></div>
    <div className="topbar"><div className="brand"><div className="brand-mark"><BriefcaseMedical size={19}/></div><div><strong>Pharma<span>Lab</span></strong><small>3D 模擬藥局教學系統</small></div></div>
      <div className="topbar-right"><div className={`role-indicator ${mode}`}><span/>{mode === 'management' ? '管理藥局模式' : '測驗模式'}</div>{mode === 'management' && <button className="button role-button" onClick={() => setTeacherPanel(true)}><Pencil size={15}/>教材與藥架設定</button>}<button className="button role-button" onClick={() => { const next = mode === 'management' ? 'exam' : 'management'; setMode(next); setTeacherPanel(next === 'management'); if (next === 'exam') setRoom('warehouse'); else setRoom('pharmacy') }}>{mode === 'management' ? <GraduationCap size={16}/> : <BriefcaseMedical size={16}/>}切換至{mode === 'management' ? '測驗模式' : '管理模式'}<ChevronDown size={14}/></button><button className="button cart-button" onClick={() => setCart(true)}><ShoppingBasket size={16}/><span>{mode === 'exam' ? '處方／調劑籃' : '待上架推車'}</span><b>{totalStaging + basket.reduce((sum, item) => sum + item.quantity, 0)}</b></button></div>
    </div>
    <div className="left-hud"><div className="location-pill"><span className="location-pulse"/>{room === 'warehouse' ? '藥品倉庫' : '大廳 OTC 區'} · {mode === 'management' ? '管理藥局' : '限時測驗'}</div>{mode === 'exam' && examEndsAt && !examSubmitted && <CountdownTimer endsAt={examEndsAt}/>}<div className="hud-guide"><strong>{room === 'warehouse' ? '倉庫備貨區' : '歡迎來到教學藥局'}</strong><span>{room === 'warehouse' ? '走近倉庫門點擊，或開啟倉庫作業面板' : 'WASD 移動 · 滑鼠拖曳旋轉 · 點擊藥架進行操作'}</span></div><div className={`data-mode-badge ${pharmacyService.mode}`}><i/>{syncReady ? pharmacyService.mode === 'supabase' ? 'Supabase 雲端同步' : 'localStorage 本機模式' : '正在連線…'}</div>{serviceNotice && <div className="sync-error">{serviceNotice}</div>}{errorCount > 0 && <div className="score-chip">教學錯誤 <b>{errorCount}</b></div>}</div>
    <div className="right-quick"><button className="quick-button warehouse-shortcut" onClick={() => setRoom(room === 'warehouse' ? 'pharmacy' : 'warehouse')}><DoorOpen size={16}/>{room === 'warehouse' ? '返回藥局' : '進入倉庫'}<span>↗</span></button></div>
    <div className="bottom-dock"><div className="dock-label"><span>快速移動</span><small>QUICK VIEW</small></div><button onClick={() => jump([0, 3.8, 9.5])}><span className="dock-icon entry-icon">⌂</span>入口視角</button><button onClick={() => jump([-5, 3.4, 4.6])}><span className="dock-icon otc-icon"><Pill size={15}/></span>OTC 區</button><button onClick={() => jump([0, 3.8, -3])}><span className="dock-icon rx-icon"><ClipboardList size={14}/></span>處方區</button><button onClick={() => { setRoom('warehouse'); setTeleport([0, 3.8, 9]) }}><span className="dock-icon warehouse-icon"><Boxes size={14}/></span>倉庫門口</button><div className="dock-spacer"/><span className="movement-tip"><span className="keycap">W</span><span className="keycap">A</span><span className="keycap">S</span><span className="keycap">D</span> 移動</span></div>
    <div className="scene-caption"><span className="caption-dot"/>3D INTERACTIVE LEARNING SPACE</div>
    {showTeacherPanel && mode === 'management' && <Modal title="管理藥局與教材設定" onClose={() => setTeacherPanel(false)} wide><PackageManager onError={setServiceNotice}/></Modal>}
    {room === 'warehouse' && !showTeacherPanel && !showCart && !selectedShelfId && <div className="warehouse-action-card"><WarehousePanel onError={setServiceNotice}/></div>}
    {selectedShelfId && <ShelfPanel/>}{showCart && <CartPanel/>}{assessmentReport && <AssessmentPanel report={assessmentReport} onClose={clearAssessment}/>}
  </main>
}

