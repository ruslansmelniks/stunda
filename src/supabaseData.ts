import { seedData } from './data'
import { getSupabaseClient } from './supabase'
import type {
  ActiveTimer,
  AppData,
  ClientAccount,
  Engagement,
  TimeEntry,
  WorkItem,
} from './types'

type ClientRow = {
  id: string
  name: string
  category: ClientAccount['category']
  color: string | null
  billable_default: boolean
  default_rate: number | null
}

type EngagementRow = {
  id: string
  client_id: string
  name: string
  notes: string
  default_rate: number | null
}

type WorkItemRow = {
  id: string
  engagement_id: string
  name: string
  description: string
  billable: boolean
  default_rate: number | null
}

type TimeEntryRow = {
  id: string
  work_item_id: string
  description: string
  notes: string
  start_at: string
  end_at: string
  duration_minutes: number
  billable: boolean
  source: 'timer' | 'manual'
  created_at: string
}

type ActiveTimerRow = {
  work_item_id: string
  description: string
  notes: string
  started_at: string
  paused_at: string | null
  paused_duration_ms: number
  status: 'running' | 'paused'
  billable: boolean
}

function mapClient(row: ClientRow): ClientAccount {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    color: row.color ?? '#7c3aed',
    billableDefault: row.billable_default,
    defaultRate: row.default_rate,
  }
}

function mapEngagement(row: EngagementRow): Engagement {
  return {
    id: row.id,
    clientId: row.client_id,
    name: row.name,
    notes: row.notes,
    defaultRate: row.default_rate,
  }
}

function mapWorkItem(row: WorkItemRow): WorkItem {
  return {
    id: row.id,
    engagementId: row.engagement_id,
    name: row.name,
    description: row.description,
    billable: row.billable,
    defaultRate: row.default_rate,
  }
}

function mapTimeEntry(row: TimeEntryRow): TimeEntry {
  return {
    id: row.id,
    workItemId: row.work_item_id,
    description: row.description,
    notes: row.notes,
    startAt: row.start_at,
    endAt: row.end_at,
    durationMinutes: row.duration_minutes,
    billable: row.billable,
    source: row.source,
    createdAt: row.created_at,
  }
}

function mapActiveTimer(row: ActiveTimerRow | null): ActiveTimer | null {
  if (!row) {
    return null
  }

  return {
    workItemId: row.work_item_id,
    description: row.description,
    notes: row.notes,
    startedAt: row.started_at,
    pausedAt: row.paused_at,
    pausedDurationMs: row.paused_duration_ms,
    status: row.status,
    billable: row.billable,
  }
}

async function requireSupabase() {
  const supabase = getSupabaseClient()
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('Sign in to sync with Supabase.')
  }

  return { supabase, user }
}

export async function ensureWorkspaceUser(displayName: string | null) {
  const { supabase, user } = await requireSupabase()
  const { error } = await supabase.from('workspace_users').upsert({
    id: user.id,
    display_name: displayName,
  })

  if (error) {
    throw error
  }
}

export async function fetchRemoteData(lastExportedAt: string | null): Promise<AppData> {
  const { supabase } = await requireSupabase()

  const [clientsRes, engagementsRes, workItemsRes, entriesRes, activeTimerRes] = await Promise.all([
    supabase.from('client_accounts').select('id, name, category, color, billable_default, default_rate').order('created_at'),
    supabase.from('engagements').select('id, client_id, name, notes, default_rate').order('created_at'),
    supabase.from('work_items').select('id, engagement_id, name, description, billable, default_rate').order('created_at'),
    supabase.from('time_entries').select('id, work_item_id, description, notes, start_at, end_at, duration_minutes, billable, source, created_at').order('start_at', { ascending: false }),
    supabase.from('active_timers').select('work_item_id, description, notes, started_at, paused_at, paused_duration_ms, status, billable').maybeSingle(),
  ])

  const errors = [clientsRes.error, engagementsRes.error, workItemsRes.error, entriesRes.error, activeTimerRes.error].filter(Boolean)
  if (errors.length > 0) {
    throw errors[0]
  }

  return {
    clients: (clientsRes.data ?? []).map(mapClient),
    engagements: (engagementsRes.data ?? []).map(mapEngagement),
    workItems: (workItemsRes.data ?? []).map(mapWorkItem),
    timeEntries: (entriesRes.data ?? []).map(mapTimeEntry),
    activeTimer: mapActiveTimer(activeTimerRes.data),
    lastExportedAt,
  }
}

export async function ensureSeedData() {
  const { supabase, user } = await requireSupabase()
  const { count, error } = await supabase
    .from('client_accounts')
    .select('id', { count: 'exact', head: true })

  if (error) {
    throw error
  }

  if ((count ?? 0) > 0) {
    return
  }

  const clients = seedData.clients.map((client) => ({
    id: client.id,
    user_id: user.id,
    name: client.name,
    category: client.category,
    color: client.color,
    billable_default: client.billableDefault,
    default_rate: client.defaultRate,
  }))

  const engagements = seedData.engagements.map((engagement) => ({
    id: engagement.id,
    user_id: user.id,
    client_id: engagement.clientId,
    name: engagement.name,
    notes: engagement.notes,
    default_rate: engagement.defaultRate,
  }))

  const workItems = seedData.workItems.map((workItem) => ({
    id: workItem.id,
    user_id: user.id,
    engagement_id: workItem.engagementId,
    name: workItem.name,
    description: workItem.description,
    billable: workItem.billable,
    default_rate: workItem.defaultRate,
  }))

  const timeEntries = seedData.timeEntries.map((entry) => ({
    id: entry.id,
    user_id: user.id,
    work_item_id: entry.workItemId,
    description: entry.description,
    notes: entry.notes,
    start_at: entry.startAt,
    end_at: entry.endAt,
    duration_minutes: entry.durationMinutes,
    billable: entry.billable,
    source: entry.source,
    created_at: entry.createdAt,
  }))

  const { error: clientsError } = await supabase.from('client_accounts').insert(clients)
  if (clientsError) throw clientsError

  const { error: engagementsError } = await supabase.from('engagements').insert(engagements)
  if (engagementsError) throw engagementsError

  const { error: workItemsError } = await supabase.from('work_items').insert(workItems)
  if (workItemsError) throw workItemsError

  const { error: entriesError } = await supabase.from('time_entries').insert(timeEntries)
  if (entriesError) throw entriesError
}

export async function createClientAccount(client: ClientAccount) {
  const { supabase, user } = await requireSupabase()
  const { error } = await supabase.from('client_accounts').insert({
    id: client.id,
    user_id: user.id,
    name: client.name,
    category: client.category,
    color: client.color,
    billable_default: client.billableDefault,
    default_rate: client.defaultRate,
  })

  if (error) throw error
}

export async function createEngagementRecord(engagement: Engagement) {
  const { supabase, user } = await requireSupabase()
  const { error } = await supabase.from('engagements').insert({
    id: engagement.id,
    user_id: user.id,
    client_id: engagement.clientId,
    name: engagement.name,
    notes: engagement.notes,
    default_rate: engagement.defaultRate,
  })

  if (error) throw error
}

export async function createWorkItemRecord(workItem: WorkItem) {
  const { supabase, user } = await requireSupabase()
  const { error } = await supabase.from('work_items').insert({
    id: workItem.id,
    user_id: user.id,
    engagement_id: workItem.engagementId,
    name: workItem.name,
    description: workItem.description,
    billable: workItem.billable,
    default_rate: workItem.defaultRate,
  })

  if (error) throw error
}

export async function createTimeEntryRecord(entry: TimeEntry) {
  const { supabase, user } = await requireSupabase()
  const { error } = await supabase.from('time_entries').insert({
    id: entry.id,
    user_id: user.id,
    work_item_id: entry.workItemId,
    description: entry.description,
    notes: entry.notes,
    start_at: entry.startAt,
    end_at: entry.endAt,
    duration_minutes: entry.durationMinutes,
    billable: entry.billable,
    source: entry.source,
    created_at: entry.createdAt,
  })

  if (error) throw error
}

export async function deleteTimeEntryRecord(entryId: string) {
  const { supabase } = await requireSupabase()
  const { error } = await supabase.from('time_entries').delete().eq('id', entryId)
  if (error) throw error
}

export async function upsertActiveTimer(timer: ActiveTimer) {
  const { supabase, user } = await requireSupabase()
  const { error } = await supabase.from('active_timers').upsert({
    user_id: user.id,
    work_item_id: timer.workItemId,
    description: timer.description,
    notes: timer.notes,
    started_at: timer.startedAt,
    paused_at: timer.pausedAt,
    paused_duration_ms: timer.pausedDurationMs,
    status: timer.status,
    billable: timer.billable,
    updated_at: new Date().toISOString(),
  })

  if (error) throw error
}

export async function clearActiveTimer() {
  const { supabase, user } = await requireSupabase()
  const { error } = await supabase.from('active_timers').delete().eq('user_id', user.id)
  if (error) throw error
}
