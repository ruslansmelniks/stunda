import { seedData } from './data'
import type { ActiveTimer, AppData } from './types'

const STORAGE_KEY = 'stunda.app.data.v1'

function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== 'object') {
    return false
  }

  const record = value as Record<string, unknown>
  return (
    Array.isArray(record.clients) &&
    Array.isArray(record.engagements) &&
    Array.isArray(record.workItems) &&
    Array.isArray(record.timeEntries)
  )
}

export function loadAppData(): AppData {
  if (typeof window === 'undefined') {
    return seedData
  }

  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    return seedData
  }

  try {
    const parsed = JSON.parse(raw)
    if (isAppData(parsed)) {
      return {
        ...seedData,
        ...parsed,
        activeTimer: parsed.activeTimer as ActiveTimer | null,
        lastExportedAt:
          typeof parsed.lastExportedAt === 'string' ? parsed.lastExportedAt : null,
      }
    }
  } catch {
    return seedData
  }

  return seedData
}

export function saveAppData(data: AppData) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}
