import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Boxes, BriefcaseMedical, Check, ChevronDown, ClipboardList, DoorOpen, GraduationCap, PackagePlus, Pill, Plus, RotateCcw, ShoppingBasket, Trash2, Truck, X } from 'lucide-react'
import PharmacyScene from './PharmacyScene'
import { usePharmacyStore } from './store'
import { drugColor, drugDisplayName, type AssessmentReport, type MedicineCategory, type MedicineDefinition, type Prescription, type PrescriptionItem, type StockEntry, type TeachingPackage } from './types/pharmacy'
import { pharmacyService, type PharmacyWorkspaceSnapshot } from './api/pharmacyService'

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}><section className={`modal ${wide ? 'modal-wide' : ''}`}>
    <header className="modal-head"><div><div className="eyebrow">PHARMALAB TRAINING</div><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="關閉"><X size={19} /></button></header>
    <div className="modal-body">{children}</div>
  </section></div>
}

function QtyControl({ value, onChange, max = 99 }: { value: number; onChange: (n: number) => void; max?: number }) {
  return <div className="qty"><button onClick={() => onChange(Math.max(1, value - 1))}>−</button><input type="number" min={1} max={max} value={value} onChange={(e) => onChange(Math.min(max, Math.max(1, Number(e.target.value) || 1)))} /><button onClick={() => onChange(Math.min(max, value + 1))}>＋</button></div>
}

function PackageManager({ onError }: { onError: (message: string) => void }) {
  const packages = usePharmacyStore((s) => s.packages)
  const addPackage = usePharmacyStore((s) => s.addPackage)
  const removePackage = usePharmacyStore((s) => s.removePackage)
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
  const [genericName, setGenericName] = useState('')
  const [brandName, setBrandName] = useState('')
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
    setMeds((items) => [...items, { id: newId(), genericName: genericName.trim(), dosage: dosage.trim(), dosageForm: dosageForm.trim(), brandName: brandName.trim() || undefined, indications: indications.trim() || undefined, photoUrl: photoUrl || undefined, category, quantity, boxColor: color }])
    setGenericName(''); setBrandName(''); setDosage(''); setDosageForm(''); setIndications(''); setPhotoUrl('')
  }
  const addPrescriptionItem = () => {
    const drug = meds.find((item) => item.id === prescriptionDrugId)
    if (!drug || !dosageInstruction.trim()) return
    setPrescriptionItems((items) => [...items, { drugId: drug.id, drugName: drugDisplayName(drug), requiredCategory: drug.category, dosageInstruction: dosageInstruction.trim(), requiredQuantity }])
    setDosageInstruction('')
  }
  const addPrescription = () => {
    if (!patientName.trim() || !diagnosis.trim() || !prescriptionItems.length) return
    setPrescriptions((items) => [...items, { id: newId(), patientName: patientName.trim(), patientAge, diagnosis: diagnosis.trim(), items: prescriptionItems }])
    setPatientName(''); setDiagnosis(''); setPrescriptionItems([])
  }
  const savePackage = () => {
    if (!name.trim() || !code.trim() || !meds.length) return
    const pkg: TeachingPackage = { id: newId(), title: name.trim(), code: code.trim().toUpperCase(), stockList: meds, prescriptions }
    addPackage(pkg); setName(''); setCode(''); setMeds([]); setPrescriptions([])
  }
  return <div className="manager-grid">
    <div className="manager-editor">
      <div className="section-title"><div><span className="step">01</span><h3>建立教材包</h3></div><span className="muted">儲存至此瀏覽器</span></div>
      <div className="form-row"><label className="field grow">教材名稱<input value={name} onChange={(e) => setName(e.target.value)} placeholder="例：基礎感冒用藥練習" /></label></div>
      <div className="form-row"><label className="field grow">教材代碼<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="PHARM-101" /></label><button className="button button-light code-button" onClick={generateCode}><RotateCcw size={15} /> 隨機代碼</button></div>
      <div className="subcard"><div className="subcard-title"><strong>新增藥品</strong><span className="muted">{meds.length} 項已加入</span></div>
        <div className="form-row"><label className="field grow">藥品學名 *<input value={genericName} onChange={(e) => setGenericName(e.target.value)} placeholder="例如：Acetaminophen" /></label><label className="field category-field">分類<select value={category} onChange={(e) => setCategory(e.target.value as MedicineCategory)}><option value="OTC">OTC 成藥</option><option value="RX">RX 處方</option></select></label></div>
        <div className="form-row"><label className="field grow">劑量 *<input value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="500mg" /></label><label className="field grow">劑型 *<input value={dosageForm} onChange={(e) => setDosageForm(e.target.value)} placeholder="膜衣錠、膠囊" /></label></div>
        <div className="form-row"><label className="field grow">商品名<input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="選填" /></label><label className="field grow">適應症<input value={indications} onChange={(e) => setIndications(e.target.value)} placeholder="選填" /></label></div>
        <div className="form-row"><label className="field grow">外部圖片網址<input value={photoUrl.startsWith('data:') ? '' : photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://…（選填）" /></label></div>
        <div className="form-row align-end"><label className="field small-field">數量<input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))} /></label><label className="field color-field">盒色<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label><label className="field photo-field">商品圖片<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const file = e.target.files?.[0]; if (file) { setUploadingPhoto(true); void pharmacyService.uploadDrugPhoto(file).then(setPhotoUrl).catch((error: Error) => onError(error.message)).finally(() => setUploadingPhoto(false)) } }} /></label><button className="button button-light" disabled={!genericName.trim() || !dosage.trim() || !dosageForm.trim() || uploadingPhoto} onClick={addMedicine}><Plus size={16} />加入藥品</button></div>
        {uploadingPhoto && <p className="muted">正在上傳圖片…</p>}
        {photoUrl && <img className="drug-photo-preview" src={photoUrl} alt="商品照片預覽" />}
        {meds.length > 0 && <div className="draft-meds">{meds.map((m) => <div className="draft-med" key={m.id}><i style={{ background: drugColor(m) }} /><span>{drugDisplayName(m)} · {m.genericName}（{m.dosageForm}）</span><small>{m.category} · {m.quantity} 件</small><button className="text-button danger" onClick={() => setMeds((items) => items.filter((item) => item.id !== m.id))}><X size={14} /></button></div>)}</div>}
      </div>
      <div className="subcard prescription-editor"><div className="subcard-title"><strong>新增處方任務</strong><span className="muted">{prescriptions.length} 張已建立</span></div>
        <div className="form-row"><label className="field grow">病患姓名<input value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="姓名" /></label><label className="field small-field">年齡<input type="number" min={0} value={patientAge} onChange={(e) => setPatientAge(Math.max(0, Number(e.target.value)))} /></label></div>
        <div className="form-row"><label className="field grow">診斷<input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="例如：上呼吸道感染" /></label></div>
        <div className="form-row"><label className="field grow">處方藥品<select value={prescriptionDrugId} onChange={(e) => setPrescriptionDrugId(e.target.value)}><option value="">選擇教材包中的藥品</option>{meds.map((drug) => <option key={drug.id} value={drug.id}>{drugDisplayName(drug)} · {drug.category}</option>)}</select></label></div>
        <div className="form-row"><label className="field grow">用法<input value={dosageInstruction} onChange={(e) => setDosageInstruction(e.target.value)} placeholder="1 tab TID x 3 days" /></label><label className="field small-field">應拿數量<input type="number" min={1} value={requiredQuantity} onChange={(e) => setRequiredQuantity(Math.max(1, Number(e.target.value)))} /></label></div>
        <div className="form-row"><button className="button button-light" disabled={!prescriptionDrugId || !dosageInstruction.trim()} onClick={addPrescriptionItem}><Plus size={15}/>加入處方明細</button><button className="button button-primary" disabled={!patientName.trim() || !diagnosis.trim() || !prescriptionItems.length} onClick={addPrescription}><ClipboardList size={15}/>建立處方</button></div>
        {prescriptionItems.length > 0 && <div className="prescription-draft">{prescriptionItems.map((line, index) => <div key={`${line.drugId}-${index}`}><span>{line.drugName}</span><small>{line.dosageInstruction} · {line.requiredQuantity} 件</small></div>)}</div>}
        {prescriptions.map((rx) => <div className="prescription-saved" key={rx.id}><strong>{rx.patientName} · {rx.patientAge} 歲</strong><small>{rx.diagnosis} · {rx.items.length} 項藥品</small></div>)}
      </div>
      <div className="policy-row"><div><strong>錯誤區域上架</strong><small>學生把 OTC / RX 放錯藥架時</small></div><select value={wrongShelfPolicy} onChange={(e) => setWrongShelfPolicy(e.target.value as 'block' | 'allow')}><option value="block">阻擋並提醒</option><option value="allow">允許並記錄錯誤</option></select></div>
      <button className="button button-primary full-button" disabled={!name.trim() || !code.trim() || !meds.length} onClick={savePackage}><Check size={16} />儲存教材包</button>
    </div>
    <div className="package-list"><div className="section-title"><div><span className="step">02</span><h3>教材包清單</h3></div><span className="count-pill">{packages.length}</span></div>
      {packages.map((pkg) => <article className="package-card" key={pkg.id}><div className="package-card-top"><div><span className="code-tag">{pkg.code}</span><h4>{pkg.title}</h4></div><button className="icon-button small-icon danger" onClick={() => removePackage(pkg.id)} aria-label="刪除教材"><Trash2 size={16} /></button></div><div className="package-summary">{pkg.stockList.map((m) => <div key={m.id}><i style={{ background: drugColor(m) }} /><span>{drugDisplayName(m)}</span><small>{m.category} × {m.quantity}</small></div>)}</div><div className="package-prescription-count"><ClipboardList size={13}/>{pkg.prescriptions.length} 張處方調劑任務</div></article>)}
    </div>
  </div>
}

function WarehousePanel({ onError }: { onError: (message: string) => void }) {
  const packages = usePharmacyStore((s) => s.packages)
  const importPackage = usePharmacyStore((s) => s.importPackage)
  const addManualStock = usePharmacyStore((s) => s.addManualStock)
  const staging = usePharmacyStore((s) => s.staging)
  const [tab, setTab] = useState<'code' | 'manual'>('code')
  const [code, setCode] = useState('')
  const [found, setFound] = useState<TeachingPackage | null>(null)
  const [error, setError] = useState('')
  const [genericName, setGenericName] = useState('')
  const [dosage, setDosage] = useState('')
  const [dosageForm, setDosageForm] = useState('')
  const [brandName, setBrandName] = useState('')
  const [indications, setIndications] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [category, setCategory] = useState<MedicineCategory>('OTC')
  const [quantity, setQuantity] = useState(1)
  const [color, setColor] = useState('#e7a74c')
  const lookup = () => {
    const pkg = packages.find((p) => p.code.toUpperCase() === code.trim().toUpperCase())
    setFound(pkg ?? null); setError(pkg ? '' : '找不到這組教材代碼，請確認輸入內容。')
  }
  const confirm = () => { if (found && importPackage(found.code)) { setFound(null); setCode(''); setError('教材包已加入待上架推車。') } }
  const manualAdd = () => {
    if (!genericName.trim() || !dosage.trim() || !dosageForm.trim()) return
    addManualStock({ id: newId(), genericName: genericName.trim(), dosage: dosage.trim(), dosageForm: dosageForm.trim(), brandName: brandName.trim() || undefined, indications: indications.trim() || undefined, photoUrl: photoUrl || undefined, category, quantity, boxColor: color }); setGenericName(''); setDosage(''); setDosageForm(''); setBrandName(''); setIndications(''); setPhotoUrl(''); setError('藥品已加入待上架推車。')
  }
  return <div className="warehouse-panel">
    <div className="warehouse-intro"><div className="warehouse-icon"><Boxes size={21} /></div><div><h3>藥品倉庫</h3><p>輸入教材代碼整批備貨，或自行新增藥品到待上架推車。</p></div><div className="staging-badge"><Truck size={16} /> 推車 {staging.reduce((sum, m) => sum + m.quantity, 0)} 件</div></div>
    <div className="tabs"><button className={tab === 'code' ? 'active' : ''} onClick={() => { setTab('code'); setError('') }}><ClipboardList size={15} />教材代碼進貨</button><button className={tab === 'manual' ? 'active' : ''} onClick={() => { setTab('manual'); setError('') }}><PackagePlus size={15} />手動新增</button></div>
    {tab === 'code' ? <div className="tab-content"><label className="field">教材代碼<div className="inline-input"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && lookup()} placeholder="輸入 PHARM-101" /><button className="button button-primary" onClick={lookup}>查詢教材</button></div></label>
      {found && <div className="found-package"><div className="found-head"><div><span className="code-tag">{found.code}</span><h4>{found.title}</h4></div><span className="success-tag"><Check size={13} />教材有效</span></div>{found.stockList.map((m) => <div className="found-med" key={m.id}><i style={{ background: drugColor(m) }} /><span>{drugDisplayName(m)}</span><span className={`type-tag ${m.category.toLowerCase()}`}>{m.category}</span><strong>{m.quantity} 件</strong></div>)}<div className="package-prescription-count"><ClipboardList size={13}/>{found.prescriptions.length} 張處方任務會一併啟用</div><button className="button button-primary full-button" onClick={confirm}><Truck size={16} />確認整批進貨</button></div>}
      {error && <p className={found || error.includes('已加入') ? 'inline-success' : 'inline-error'}>{error}</p>}
      {!found && !error && <div className="hint-box">試試預設教材代碼：<button className="text-button" onClick={() => setCode('PHARM-101')}>PHARM-101</button><button className="text-button" onClick={() => setCode('COLD-2026')}>COLD-2026</button></div>}
    </div> : <div className="tab-content"><div className="form-row"><label className="field grow">藥品學名 *<input value={genericName} onChange={(e) => setGenericName(e.target.value)} placeholder="Acetaminophen" /></label><label className="field category-field">分類<select value={category} onChange={(e) => setCategory(e.target.value as MedicineCategory)}><option value="OTC">OTC 成藥</option><option value="RX">RX 處方</option></select></label></div><div className="form-row"><label className="field grow">劑量 *<input value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="500mg" /></label><label className="field grow">劑型 *<input value={dosageForm} onChange={(e) => setDosageForm(e.target.value)} placeholder="膜衣錠" /></label></div><div className="form-row"><label className="field grow">商品名<input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="選填" /></label><label className="field grow">適應症<input value={indications} onChange={(e) => setIndications(e.target.value)} placeholder="選填" /></label></div><div className="form-row"><label className="field grow">外部圖片網址<input value={photoUrl.startsWith('data:') ? '' : photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://…（選填）" /></label></div><div className="form-row align-end"><label className="field small-field">數量<input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))} /></label><label className="field color-field">盒色<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label><label className="field photo-field">上傳商品照片<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const file = e.target.files?.[0]; if (file) { setUploadingPhoto(true); void pharmacyService.uploadDrugPhoto(file).then(setPhotoUrl).catch((uploadError: Error) => onError(uploadError.message)).finally(() => setUploadingPhoto(false)) } }} /></label><button className="button button-primary" disabled={!genericName.trim() || !dosage.trim() || !dosageForm.trim() || uploadingPhoto} onClick={manualAdd}><Plus size={16} />新增進貨</button></div>{photoUrl && <img className="drug-photo-preview" src={photoUrl} alt="商品照片預覽"/>}{error && <p className="inline-success">{error}</p>}</div>}
  </div>
}

function StockRows({ items, selectedId, onSelect, kind }: { items: StockEntry[]; selectedId: string; onSelect: (id: string) => void; kind: string }) {
  if (!items.length) return <div className="empty-state"><Pill size={22} /><span>{kind}目前沒有藥品</span></div>
  return <div className="stock-rows">{items.map((item) => <button className={`stock-row ${selectedId === item.id ? 'selected' : ''}`} key={item.id} onClick={() => onSelect(item.id)}><i style={{ background: drugColor(item) }} /><span className="stock-name">{drugDisplayName(item)}<small>{item.genericName} · {item.dosageForm} · {item.category}</small></span><b>×{item.quantity}</b></button>)}</div>
}

function ShelfPanel() {
  const selectedShelfId = usePharmacyStore((s) => s.selectedShelfId)
  const shelves = usePharmacyStore((s) => s.shelves)
  const staging = usePharmacyStore((s) => s.staging)
  const shelf = shelves.find((s) => s.id === selectedShelfId)
  const setSelectedShelf = usePharmacyStore((s) => s.setSelectedShelf)
  const stockShelf = usePharmacyStore((s) => s.stockShelf)
  const takeFromShelf = usePharmacyStore((s) => s.takeFromShelf)
  const updateDrugPhoto = usePharmacyStore((s) => s.updateDrugPhoto)
  const [selected, setSelected] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [message, setMessage] = useState('')
  const [takeItem, setTakeItem] = useState('')
  const [takeQuantity, setTakeQuantity] = useState(1)
  const [showDrugInfo, setShowDrugInfo] = useState(false)
  const [photoStatus, setPhotoStatus] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const stagingChoice = staging.find((item) => item.id === selected)
  const shelfChoice = shelf?.stock.find((item) => item.id === takeItem)
  if (!shelf) return null
  return <><Modal title={`${shelf.label} 藥架管理`} onClose={() => setSelectedShelf(null)} wide>
    <div className="shelf-modal-layout"><div className="shelf-stock-column"><div className="column-head"><span className="section-dot" style={{ background: shelf.category === 'OTC' ? '#59a99b' : '#687ab8' }} /><div><h3>藥架現有藥品</h3><small>{shelf.category === 'OTC' ? '指示／成藥陳列' : '處方藥調劑庫存'}</small></div></div><StockRows items={shelf.stock} selectedId={takeItem} onSelect={(id) => { setTakeItem(id); setTakeQuantity(1); setMessage('') }} kind="藥架"/>
      {shelfChoice && <><div className="action-strip"><QtyControl value={takeQuantity} max={shelfChoice.quantity} onChange={setTakeQuantity} /><button className="button button-light" onClick={() => { takeFromShelf(shelf.id, shelfChoice.id, takeQuantity); setMessage(`已拿取 ${takeQuantity} 件至調劑籃。`); setTakeItem('') }}><ShoppingBasket size={15} />拿取</button></div><button className="text-button drug-info-link" onClick={() => { setPhotoStatus(''); setShowDrugInfo(true) }}>查看藥品資訊／補上或更換照片</button></>}
    </div><div className="staging-column"><div className="column-head"><div className="cart-symbol"><Truck size={16} /></div><div><h3>待上架推車</h3><small>選擇藥品與數量</small></div></div><StockRows items={staging} selectedId={selected} onSelect={(id) => { setSelected(id); setQuantity(1); setMessage('') }} kind="推車"/>
      {stagingChoice && <div className="action-strip"><QtyControl value={quantity} max={stagingChoice.quantity} onChange={setQuantity} /><button className="button button-primary" onClick={() => { const result = stockShelf(shelf.id, stagingChoice.id, quantity); setMessage(result === 'ok' ? `已上架 ${quantity} 件 ${drugDisplayName(stagingChoice)}。` : result === 'wrong-category-blocked' ? '分類不符：此藥品不能放在這座藥架。' : '數量不足，請重新選擇。'); if (result === 'ok') setSelected('') }}><Boxes size={15} />上架至此藥架</button></div>}
    </div></div>
    {message && <div className={message.includes('不能') || message.includes('不足') ? 'notice warning' : 'notice success'}>{message}</div>}
    <div className="shelf-footnote"><span>教學規則</span>{shelf.category === 'OTC' ? '此架陳列 OTC 指示藥與成藥。' : '此架放置 RX 處方藥。'} 分類不符時依教師設定提醒或記錄錯誤。</div>
  </Modal>{showDrugInfo && shelfChoice && <Modal title="藥品資訊卡" onClose={() => setShowDrugInfo(false)}>
    <div className="drug-info-card"><div className="drug-info-photo">{shelfChoice.photoUrl ? <img src={shelfChoice.photoUrl} alt={`${drugDisplayName(shelfChoice)}包裝照片`} /> : <div style={{ background: drugColor(shelfChoice) }}><Pill size={28}/><span>目前使用動態文字標籤</span></div>}</div><div className="drug-info-details"><strong>{drugDisplayName(shelfChoice)}</strong><span>學名：{shelfChoice.genericName}</span><span>劑量／劑型：{shelfChoice.dosage} · {shelfChoice.dosageForm}</span><span>分類：{shelfChoice.category} · 架上 {shelfChoice.quantity} 件</span>{shelfChoice.indications && <span>適應症：{shelfChoice.indications}</span>}</div>
      <label className="field drug-photo-upload">{uploadingPhoto ? '照片上傳中…' : '補上或更換包裝照片'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={uploadingPhoto} onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; setUploadingPhoto(true); setPhotoStatus(''); void pharmacyService.uploadDrugPhoto(file).then((url) => { updateDrugPhoto(shelfChoice.id, url); setPhotoStatus('已更新。藥架上的藥盒會立即換上新照片。') }).catch((error: Error) => setPhotoStatus(error.message)).finally(() => setUploadingPhoto(false)) }} /></label>
      {photoStatus && <p className={photoStatus.startsWith('已更新') ? 'inline-success' : 'inline-error'}>{photoStatus}</p>}
      {shelfChoice.photoUrl && <button className="text-button danger" onClick={() => { updateDrugPhoto(shelfChoice.id, undefined); setPhotoStatus('已移除照片，3D 藥盒已切回文字標籤。') }}>移除照片並使用文字標籤</button>}
    </div>
  </Modal>}</>
}

function CartPanel() {
  const staging = usePharmacyStore((s) => s.staging)
  const basket = usePharmacyStore((s) => s.basket)
  const packages = usePharmacyStore((s) => s.packages)
  const activePackageId = usePharmacyStore((s) => s.activePackageId)
  const activePrescriptionId = usePharmacyStore((s) => s.activePrescriptionId)
  const setActivePrescription = usePharmacyStore((s) => s.setActivePrescription)
  const completeAssessment = usePharmacyStore((s) => s.completeAssessment)
  const returnFromBasket = usePharmacyStore((s) => s.returnFromBasket)
  const setCart = usePharmacyStore((s) => s.setCart)
  const [selected, setSelected] = useState('')
  const [quantity, setQuantity] = useState(1)
  const item = basket.find((m) => m.id === selected)
  const activePackage = packages.find((pkg) => pkg.id === activePackageId)
  const activePrescription = activePackage?.prescriptions.find((rx) => rx.id === activePrescriptionId)
  return <Modal title="隨身推車／調劑籃" onClose={() => setCart(false)} wide>
    <div className="prescription-task">
      <div className="task-heading"><div className="basket-symbol"><ClipboardList size={16}/></div><div><h3>處方調劑任務</h3><small>{activePackage ? `${activePackage.title} · ${activePackage.code}` : '請先到倉庫輸入教材代碼進貨'}</small></div></div>
      {activePackage?.prescriptions.length ? <>
        <label className="field prescription-select">選擇模擬處方<select value={activePrescriptionId ?? ''} onChange={(e) => setActivePrescription(e.target.value)}>{activePackage.prescriptions.map((rx) => <option key={rx.id} value={rx.id}>{rx.patientName} · {rx.diagnosis}</option>)}</select></label>
        {activePrescription && <div className="rx-detail"><div className="patient-line"><strong>{activePrescription.patientName}</strong><span>{activePrescription.patientAge} 歲</span><em>{activePrescription.diagnosis}</em></div><div className="rx-items">{activePrescription.items.map((line) => <div key={line.drugId}><span>{line.drugName}<small>{line.requiredCategory}</small></span><span className="dosage">{line.dosageInstruction}</span><b>應拿 {line.requiredQuantity} 件</b></div>)}</div></div>}
      </> : <div className="no-prescription">此教材包尚未建立處方任務。教師可在管理端新增病患處方。</div>}
    </div>
    <div className="cart-layout"><div><div className="column-head"><div className="cart-symbol"><Truck size={16} /></div><div><h3>待上架推車</h3><small>前往藥架完成上架</small></div></div><StockRows items={staging} selectedId="" onSelect={() => {}} kind="推車" /></div><div><div className="column-head"><div className="basket-symbol"><ShoppingBasket size={16} /></div><div><h3>調劑籃</h3><small>依處方從藥架拿取藥品</small></div></div><StockRows items={basket} selectedId={selected} onSelect={(id) => { setSelected(id); setQuantity(1) }} kind="調劑籃" />{item && <div className="action-strip"><QtyControl value={quantity} max={item.quantity} onChange={setQuantity}/><button className="button button-light" onClick={() => { returnFromBasket(item.id, quantity); setSelected('') }}><RotateCcw size={15}/>放回待上架推車</button></div>}</div></div>
    {activePrescription && <button className="button button-primary assessment-button" onClick={() => completeAssessment()}><Check size={16}/>送出調劑並結算成績</button>}
  </Modal>
}

function AssessmentPanel({ report, onClose }: { report: AssessmentReport; onClose: () => void }) {
  const rows = [
    ['教材包進貨', report.breakdown.stockingScore, 20],
    ['藥架上架與稽核', report.breakdown.shelvingScore, 20],
    ['藥品調劑正確度', report.breakdown.dispensingAccuracyScore, 35],
    ['數量正確度', report.breakdown.quantityAccuracyScore, 25],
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
    room: state.room,
    activePackageId: state.activePackageId,
    activePrescriptionId: state.activePrescriptionId,
    wrongShelfPolicy: state.wrongShelfPolicy,
    errorCount: state.errorCount,
    violations: state.violations,
    assessmentReport: state.assessmentReport,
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
  const jump = (point: [number, number, number]) => { if (room === 'warehouse' && point[0] !== 14) setRoom('pharmacy'); setTeleport(point) }
  return <main className="app-shell">
    <div className="scene-layer"><PharmacyScene teleport={teleport}/></div>
    <div className="topbar"><div className="brand"><div className="brand-mark"><BriefcaseMedical size={19}/></div><div><strong>Pharma<span>Lab</span></strong><small>3D 模擬藥局教學系統</small></div></div>
      <div className="topbar-right"><div className={`role-indicator ${mode}`}><span/>{mode === 'teacher' ? '管理端' : '操作端'}</div><button className="button role-button" onClick={() => { const next = mode === 'teacher' ? 'student' : 'teacher'; setMode(next); setTeacherPanel(next === 'teacher') }}>{mode === 'teacher' ? <GraduationCap size={16}/> : <BriefcaseMedical size={16}/>}切換{mode === 'teacher' ? '操作端' : '管理端'}<ChevronDown size={14}/></button><button className="button cart-button" onClick={() => setCart(true)}><ShoppingBasket size={16}/><span>推車／調劑籃</span><b>{totalStaging + basket.reduce((sum, item) => sum + item.quantity, 0)}</b></button></div>
    </div>
    <div className="left-hud"><div className="location-pill"><span className="location-pulse"/>{room === 'warehouse' ? '藥品倉庫' : '大廳 OTC 區'}</div><div className="hud-guide"><strong>{room === 'warehouse' ? '倉庫備貨區' : '歡迎來到教學藥局'}</strong><span>{room === 'warehouse' ? '走近倉庫門點擊，或開啟倉庫作業面板' : 'WASD 移動 · 滑鼠拖曳旋轉 · 點擊藥架進行操作'}</span></div><div className={`data-mode-badge ${pharmacyService.mode}`}><i/>{syncReady ? pharmacyService.mode === 'supabase' ? 'Supabase 雲端同步' : 'localStorage 本機模式' : '正在連線…'}</div>{serviceNotice && <div className="sync-error">{serviceNotice}</div>}{errorCount > 0 && <div className="score-chip">教學錯誤 <b>{errorCount}</b></div>}</div>
    <div className="right-quick"><button className="quick-button warehouse-shortcut" onClick={() => setRoom(room === 'warehouse' ? 'pharmacy' : 'warehouse')}><DoorOpen size={16}/>{room === 'warehouse' ? '返回藥局' : '進入倉庫'}<span>↗</span></button></div>
    <div className="bottom-dock"><div className="dock-label"><span>快速移動</span><small>QUICK VIEW</small></div><button onClick={() => jump([0, 3.8, 9.5])}><span className="dock-icon entry-icon">⌂</span>入口視角</button><button onClick={() => jump([-5, 3.4, 4.6])}><span className="dock-icon otc-icon"><Pill size={15}/></span>OTC 區</button><button onClick={() => jump([0, 3.8, -3])}><span className="dock-icon rx-icon"><ClipboardList size={14}/></span>處方區</button><button onClick={() => { setRoom('warehouse'); setTeleport([0, 3.8, 9]) }}><span className="dock-icon warehouse-icon"><Boxes size={14}/></span>倉庫門口</button><div className="dock-spacer"/><span className="movement-tip"><span className="keycap">W</span><span className="keycap">A</span><span className="keycap">S</span><span className="keycap">D</span> 移動</span></div>
    <div className="scene-caption"><span className="caption-dot"/>3D INTERACTIVE LEARNING SPACE</div>
    {showTeacherPanel && <Modal title="教師後台管理" onClose={() => setTeacherPanel(false)} wide><PackageManager onError={setServiceNotice}/></Modal>}
    {room === 'warehouse' && !showTeacherPanel && !showCart && !selectedShelfId && <div className="warehouse-action-card"><WarehousePanel onError={setServiceNotice}/></div>}
    {selectedShelfId && <ShelfPanel/>}{showCart && <CartPanel/>}{assessmentReport && <AssessmentPanel report={assessmentReport} onClose={clearAssessment}/>}
  </main>
}

