// Helper to calculate store status (Buka PO, Tutup Manual, Lewat Cut-Off)
export function getStoreStatus(store) {
  if (!store) {
    return { 
      canOrder: false, 
      label: 'Tutup', 
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200', 
      dotClass: 'bg-slate-400',
      isClosedManually: true, 
      isCutoffPassed: false 
    }
  }

  // 1. Manual Toggle by Seller (highest priority)
  if (store.isOpen === false) {
    return {
      canOrder: false,
      label: 'PO Ditutup',
      badgeClass: 'text-rose-700 bg-rose-50 border-rose-200/80',
      dotClass: 'bg-rose-500',
      isClosedManually: true,
      isCutoffPassed: false
    }
  }

  // 2. Automatic Cut-off Time Check
  const cutoffPassed = checkCutoffPassed(store.cutoffTime, store.deliveryDate)
  if (cutoffPassed) {
    return {
      canOrder: false,
      label: 'Lewat Cut-Off',
      badgeClass: 'text-amber-800 bg-amber-50 border-amber-200/80',
      dotClass: 'bg-amber-500',
      isClosedManually: false,
      isCutoffPassed: true
    }
  }

  // 3. Open for Orders
  return {
    canOrder: true,
    label: 'Buka PO',
    badgeClass: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
    dotClass: 'bg-emerald-500 animate-pulse',
    isClosedManually: false,
    isCutoffPassed: false
  }
}

// Helper to parse Indonesian date string like "Jumat, 21 Nov 2026" or "(Besok) Selasa, 24 Nov 2026" or "2026-12-03"
export function parseIndoDate(dateStr) {
  if (!dateStr) return null
  const str = String(dateStr).trim()

  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))
    d.setHours(0, 0, 0, 0)
    return isNaN(d.getTime()) ? null : d
  }

  const monthMap = {
    jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, may: 4, jun: 5,
    jul: 6, agu: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11
  }

  const dmyMatch = str.match(/(\d{1,2})\s+([a-zA-Z]{3,9})\s+(\d{4})/)
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10)
    const monthKey = dmyMatch[2].slice(0, 3).toLowerCase()
    const year = parseInt(dmyMatch[3], 10)
    const month = monthMap[monthKey]
    if (month !== undefined) {
      const d = new Date(year, month, day)
      d.setHours(0, 0, 0, 0)
      return isNaN(d.getTime()) ? null : d
    }
  }

  return null
}

// Parses human-written or time cutoff like "21:00", "Malam ini, jam 21:00", "15.30 WIB"
export function checkCutoffPassed(cutoffText, deliveryDate) {
  const now = new Date()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)

  const targetDate = parseIndoDate(deliveryDate)

  // 1. Jika tanggal PO/kedatangan sudah lewat dari hari ini -> otomatis tutup
  if (targetDate) {
    const diffDays = Math.round((targetDate - today) / (1000 * 60 * 60 * 24))
    if (diffDays < 0) {
      return true
    }

    if (!cutoffText) return false

    const text = String(cutoffText).toLowerCase().trim()
    const match = text.match(/(\d{1,2})[:.](\d{2})/)
    const hasValidTime = match && Number(match[1]) >= 0 && Number(match[1]) <= 23 && Number(match[2]) >= 0 && Number(match[2]) <= 59
    const nowInMinutes = now.getHours() * 60 + now.getMinutes()
    const targetInMinutes = hasValidTime ? Number(match[1]) * 60 + Number(match[2]) : null

    // Hari H: cek jam tutupnya (kecuali kalau teks jam tidak ada)
    if (diffDays === 0) {
      return targetInMinutes !== null ? nowInMinutes >= targetInMinutes : false
    }

    // Tanggal PO di masa depan (diffDays >= 1)
    if (text.includes('besok') || text.includes('lusa')) {
      return false
    }
    if (diffDays === 1 && (text.includes('hari ini') || text.includes('malam ini'))) {
      return targetInMinutes !== null ? nowInMinutes >= targetInMinutes : false
    }
    return false
  }

  // 2. Fallback jika deliveryDate tidak bisa di-parse ke tanggal kalender
  if (!cutoffText) return false

  const text = String(cutoffText).toLowerCase().trim()

  if (text.includes('besok') || text.includes('lusa')) {
    return false
  }

  const parsedDate = Date.parse(cutoffText)
  if (!isNaN(parsedDate) && cutoffText.length > 8) {
    return Date.now() >= parsedDate
  }

  const match = text.match(/(\d{1,2})[:.](\d{2})/)
  if (!match) return false

  const targetHour = parseInt(match[1], 10)
  const targetMinute = parseInt(match[2], 10)

  if (targetHour < 0 || targetHour > 23 || targetMinute < 0 || targetMinute > 59) {
    return false
  }

  const nowInMinutes = now.getHours() * 60 + now.getMinutes()
  const targetInMinutes = targetHour * 60 + targetMinute

  return nowInMinutes >= targetInMinutes
}

// Helper to calculate available remaining quota for a menu item
export function getMenuAvailableQuota(menu, orders = [], storeId) {
  if (!menu) return 0
  const maxQuota = Number(menu.quota) || 10

  const orderedCount = (orders || [])
    .filter(o => String(o.storeId) === String(storeId))
    .flatMap(o => Array.isArray(o.items) ? o.items : [])
    .filter(it => String(it.id) === String(menu.id) || (it.name && it.name.trim().toLowerCase() === menu.name.trim().toLowerCase()))
    .reduce((sum, it) => sum + (Number(it.qty) || 0), 0)

  return Math.max(0, maxQuota - orderedCount)
}
