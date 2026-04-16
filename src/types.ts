export type ClientCategory = 'consultancy' | 'direct' | 'personal'

export type TimeEntrySource = 'timer' | 'manual'

export type TimerStatus = 'running' | 'paused'

export interface ClientAccount {
  id: string
  name: string
  category: ClientCategory
  color: string
  billableDefault: boolean
  defaultRate: number | null
}

export interface Engagement {
  id: string
  clientId: string
  name: string
  notes: string
  defaultRate: number | null
}

export interface WorkItem {
  id: string
  engagementId: string
  name: string
  description: string
  billable: boolean
  defaultRate: number | null
}

export interface TimeEntry {
  id: string
  workItemId: string
  description: string
  notes: string
  startAt: string
  endAt: string
  durationMinutes: number
  billable: boolean
  source: TimeEntrySource
  createdAt: string
}

export interface ActiveTimer {
  workItemId: string
  description: string
  notes: string
  startedAt: string
  pausedAt: string | null
  pausedDurationMs: number
  status: TimerStatus
  billable: boolean
}

export interface AppData {
  clients: ClientAccount[]
  engagements: Engagement[]
  workItems: WorkItem[]
  timeEntries: TimeEntry[]
  activeTimer: ActiveTimer | null
  lastExportedAt: string | null
}

export interface ReportRow {
  clientName: string
  engagementName: string
  workItemName: string
  description: string
  date: string
  hours: number
  hourlyRate: number
  amount: number
  billable: boolean
}

export interface ReportSummary {
  rows: ReportRow[]
  totalHours: number
  totalAmount: number
}

export interface AuthDraft {
  email: string
  password: string
}
