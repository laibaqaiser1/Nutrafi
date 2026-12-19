import type { ExpenseBillListRow } from './types'

function compactText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function stripVowels(value: string): string {
  return compactText(value).replace(/[aeiou]/g, '')
}

function billSearchText(bill: ExpenseBillListRow): string {
  const itemText = bill.items
    .map((item) => [item.description, item.subCategory, item.category, item.group].filter(Boolean).join(' '))
    .join(' ')
  return [
    bill.supplierName,
    bill.supplierTrn,
    bill.invoiceNo,
    bill.paymentMethod,
    bill.notes,
    bill.imageFileName,
    bill.billDate,
    bill.monthKey,
    itemText,
  ]
    .filter(Boolean)
    .join(' ')
}

export function billMatchesSearch(bill: ExpenseBillListRow, query: string): boolean {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  if (tokens.length === 0) return true

  const haystack = billSearchText(bill)
  const compactHaystack = compactText(haystack)
  const vowelHaystack = stripVowels(haystack)

  return tokens.every((token) => {
    const compactToken = compactText(token)
    if (!compactToken) return true
    if (compactHaystack.includes(compactToken)) return true
    if (compactToken.length >= 4) {
      const vowelToken = stripVowels(compactToken)
      if (vowelToken.length >= 3 && vowelHaystack.includes(vowelToken)) return true
    }
    return false
  })
}
