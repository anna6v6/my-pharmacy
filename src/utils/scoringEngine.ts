import type { AssessmentReport, AuditViolation, PharmacyShelf, Prescription, StockEntry, TeachingPackage } from '../types/pharmacy'

export interface EvaluatePerformanceInput {
  teachingPackage: TeachingPackage | undefined
  prescription: Prescription | undefined
  staging: StockEntry[]
  shelves: PharmacyShelf[]
  basket: StockEntry[]
  violations: AuditViolation[]
  timedOut: boolean
  elapsedSeconds: number
  completedAt?: number
}

export function evaluatePerformance(input: EvaluatePerformanceInput): AssessmentReport {
  const { teachingPackage, prescription, staging, shelves, basket, violations, timedOut, elapsedSeconds } = input
  const lines = prescription?.items ?? []
  const allStock = [...staging, ...shelves.flatMap((shelf) => shelf.stock), ...basket]
  const expectedStock = teachingPackage?.stockList ?? []
  const stockExpected = expectedStock.length
  const stockPresent = expectedStock.filter((drug) => allStock.some((entry) => entry.id === drug.id
    || (entry.genericName.trim().toLowerCase() === drug.genericName.trim().toLowerCase()
      && entry.dosage.trim().toLowerCase() === drug.dosage.trim().toLowerCase()
      && entry.dosageForm === drug.dosageForm))).length
  const stockingScore = stockExpected ? Math.round((stockPresent / stockExpected) * 20) : 0

  const shelvingPenalty = violations.reduce((sum, violation) => sum + (violation.isResolved ? Math.ceil(violation.deduction / 2) : violation.deduction), 0)
  const shelvingScore = Math.max(0, 20 - shelvingPenalty)
  const dispensingErrors: string[] = []
  let correctDrugLines = 0
  let correctQuantityLines = 0

  for (const line of lines) {
    const matching = basket.filter((entry) => entry.genericName.trim().toLowerCase() === line.requiredGenericName.trim().toLowerCase()
      && entry.dosage.trim().toLowerCase() === line.requiredDosage.trim().toLowerCase()
      && entry.dosageForm === line.requiredDosageForm
      && entry.category === line.requiredCategory)
    const wrongCandidates = basket.filter((entry) => entry.id === line.drugId || entry.genericName.trim().toLowerCase() === line.requiredGenericName.trim().toLowerCase())
    if (matching.length) correctDrugLines += 1
    else dispensingErrors.push(`${line.requiredGenericName} ${line.requiredDosage} ${line.requiredDosageForm} 未正確調劑。`)
    const actualQuantity = matching.reduce((sum, entry) => sum + entry.quantity, 0)
    if (actualQuantity === line.requiredQuantity && matching.length) correctQuantityLines += 1
    else dispensingErrors.push(`${line.requiredGenericName} 應拿 ${line.requiredQuantity} 件，實際正確品項為 ${actualQuantity} 件。`)
    for (const wrong of wrongCandidates) {
      if (!matching.some((entry) => entry.id === wrong.id)) dispensingErrors.push(`${wrong.genericName} 的劑量、劑型或分類與處方不符。`)
    }
  }

  const requiredIds = new Set(lines.map((line) => line.drugId))
  const extras = basket.filter((entry) => !requiredIds.has(entry.id) && !lines.some((line) => entry.genericName === line.requiredGenericName))
  extras.forEach((entry) => dispensingErrors.push(`${entry.genericName} 不在此張處方內，多拿 ${entry.quantity} 件。`))
  const lineCount = Math.max(lines.length, 1)
  const dispensingAccuracyScore = Math.max(0, Math.round((correctDrugLines / lineCount) * 30) - extras.length * 3)
  const quantityAccuracyScore = Math.round((correctQuantityLines / lineCount) * 25)
  const timeScore = timedOut ? 0 : 5
  if (timedOut) dispensingErrors.unshift('逾時自動交卷：已依目前調劑籃內容結算。')

  const breakdown = { stockingScore, shelvingScore, dispensingAccuracyScore, quantityAccuracyScore, timeScore }
  return {
    totalScore: Math.max(0, Math.min(100, Object.values(breakdown).reduce((sum, score) => sum + score, 0))),
    breakdown,
    violations: violations.map((violation) => ({ ...violation })),
    dispensingErrors,
    timedOut,
    elapsedSeconds,
    completedAt: input.completedAt ?? Date.now(),
  }
}

