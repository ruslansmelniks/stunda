import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import {
  eachDayOfInterval,
  endOfMonth,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  subDays,
} from 'date-fns'

import './App.css'
import { exportReportCsv, exportReportPdf } from './export'
import { loadAppData, saveAppData } from './storage'
import { getSupabaseClient, supabaseEnabled } from './supabase'
import {
  clearActiveTimer,
  createClientAccount,
  createEngagementRecord,
  createTimeEntryRecord,
  createWorkItemRecord,
  deleteTimeEntryRecord,
  ensureSeedData,
  ensureWorkspaceUser,
  fetchRemoteData,
  upsertActiveTimer,
} from './supabaseData'
import type {
  ActiveTimer,
  AppData,
  AuthDraft,
  ClientAccount,
  Engagement,
  ReportRow,
  TimeEntry,
  WorkItem,
} from './types'

type View = 'overview' | 'structure' | 'timesheet' | 'reports' | 'settings'
type BillableFilter = 'all' | 'billable' | 'nonbillable'

const initialData = loadAppData()

const defaultManualStart = '09:00'

function createId(prefix: string) {
  void prefix
  return crypto.randomUUID()
}

function minutesToHours(minutes: number) {
  return minutes / 60
}

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  if (!hours) {
    return `${remainingMinutes}m`
  }

  return `${hours}h ${remainingMinutes}m`
}

function getTimerElapsedMs(activeTimer: ActiveTimer | null, now: number) {
  if (!activeTimer) {
    return 0
  }

  const startedAt = parseISO(activeTimer.startedAt).getTime()
  const pausedAt = activeTimer.pausedAt ? parseISO(activeTimer.pausedAt).getTime() : now
  const effectiveEnd = activeTimer.status === 'paused' ? pausedAt : now
  return Math.max(effectiveEnd - startedAt - activeTimer.pausedDurationMs, 0)
}

function getClientById(clients: ClientAccount[], clientId: string) {
  return clients.find((client) => client.id === clientId) ?? null
}

function getEngagementById(engagements: Engagement[], engagementId: string) {
  return engagements.find((engagement) => engagement.id === engagementId) ?? null
}

function getWorkItemById(workItems: WorkItem[], workItemId: string) {
  return workItems.find((item) => item.id === workItemId) ?? null
}

function getHourlyRate(
  workItem: WorkItem | null,
  engagement: Engagement | null,
  client: ClientAccount | null,
) {
  return workItem?.defaultRate ?? engagement?.defaultRate ?? client?.defaultRate ?? 0
}

function App() {
  const [view, setView] = useState<View>('overview')
  const [data, setData] = useState<AppData>(initialData)
  const [now, setNow] = useState(() => Date.now())
  const [statusMessage, setStatusMessage] = useState('Desktop data is stored locally and ready.')
  const [localUserName, setLocalUserName] = useState('Ruslan')
  const [authDraft, setAuthDraft] = useState<AuthDraft>({ email: '', password: '' })
  const [authEmail, setAuthEmail] = useState<string | null>(null)
  const [clientForm, setClientForm] = useState({
    name: '',
    category: 'consultancy' as ClientAccount['category'],
    defaultRate: '',
  })
  const [engagementForm, setEngagementForm] = useState({
    clientId: data.clients[0]?.id ?? '',
    name: '',
    notes: '',
    defaultRate: '',
  })
  const [workItemForm, setWorkItemForm] = useState({
    engagementId: data.engagements[0]?.id ?? '',
    name: '',
    description: '',
    billable: true,
    defaultRate: '',
  })
  const [manualEntryForm, setManualEntryForm] = useState({
    workItemId: data.workItems[0]?.id ?? '',
    description: '',
    notes: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    startTime: defaultManualStart,
    durationMinutes: '60',
    billable: true,
  })
  const [timerDraft, setTimerDraft] = useState({
    workItemId: data.workItems[0]?.id ?? '',
    description: '',
    notes: '',
    billable: true,
  })
  const [reportFilters, setReportFilters] = useState({
    clientId: 'all',
    engagementId: 'all',
    from: format(subDays(new Date(), 30), 'yyyy-MM-dd'),
    to: format(new Date(), 'yyyy-MM-dd'),
    billable: 'all' as BillableFilter,
  })
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    saveAppData(data)
  }, [data])

  const loadCloudData = useCallback(async (displayName: string | null = localUserName) => {
    if (!supabaseEnabled) {
      return
    }

    setIsSyncing(true)

    try {
      await ensureWorkspaceUser(displayName)
      await ensureSeedData()
      const remoteData = await fetchRemoteData(data.lastExportedAt)
      setData(remoteData)
      setMessage(`Synced ${remoteData.timeEntries.length} entries from Supabase.`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sync Supabase data.'
      setMessage(message)
    } finally {
      setIsSyncing(false)
    }
  }, [data.lastExportedAt, localUserName])

  useEffect(() => {
    if (!supabaseEnabled) {
      return
    }

    const supabase = getSupabaseClient()
    if (!supabase) {
      return
    }

    void supabase.auth.getSession().then(({ data: sessionData }) => {
      const email = sessionData.session?.user.email ?? null
      setAuthEmail(email)
      if (sessionData.session?.user) {
        void loadCloudData(sessionData.session.user.user_metadata.full_name ?? localUserName)
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const email = session?.user.email ?? null
      setAuthEmail(email)
      if (session?.user) {
        void loadCloudData(session.user.user_metadata.full_name ?? localUserName)
      } else {
        setMessage('Signed out. Local desktop data remains available.')
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [loadCloudData, localUserName])

  const entriesWithRelations = useMemo(() => {
    return data.timeEntries
      .map((entry) => {
        const workItem = getWorkItemById(data.workItems, entry.workItemId)
        const engagement = workItem
          ? getEngagementById(data.engagements, workItem.engagementId)
          : null
        const client = engagement ? getClientById(data.clients, engagement.clientId) : null
        const hourlyRate = getHourlyRate(workItem, engagement, client)
        const amount = entry.billable ? minutesToHours(entry.durationMinutes) * hourlyRate : 0

        return {
          entry,
          workItem,
          engagement,
          client,
          hourlyRate,
          amount,
        }
      })
      .sort((left, right) => right.entry.startAt.localeCompare(left.entry.startAt))
  }, [data.clients, data.engagements, data.timeEntries, data.workItems])

  const reportSummary = useMemo(() => {
    const rows: ReportRow[] = entriesWithRelations
      .filter(({ entry, client, engagement }) => {
        const entryDate = format(parseISO(entry.startAt), 'yyyy-MM-dd')
        const inDateRange = entryDate >= reportFilters.from && entryDate <= reportFilters.to
        const inClient =
          reportFilters.clientId === 'all' || client?.id === reportFilters.clientId
        const inEngagement =
          reportFilters.engagementId === 'all' || engagement?.id === reportFilters.engagementId
        const inBillableFilter =
          reportFilters.billable === 'all' ||
          (reportFilters.billable === 'billable' && entry.billable) ||
          (reportFilters.billable === 'nonbillable' && !entry.billable)

        return inDateRange && inClient && inEngagement && inBillableFilter
      })
      .map(({ entry, client, engagement, workItem, hourlyRate, amount }) => ({
        clientName: client?.name ?? 'Unknown client',
        engagementName: engagement?.name ?? 'Unknown engagement',
        workItemName: workItem?.name ?? 'Unknown work item',
        description: entry.description || workItem?.description || 'Tracked work',
        date: format(parseISO(entry.startAt), 'yyyy-MM-dd'),
        hours: minutesToHours(entry.durationMinutes),
        hourlyRate,
        amount,
        billable: entry.billable,
      }))

    const totalHours = rows.reduce((sum, row) => sum + row.hours, 0)
    const totalAmount = rows.reduce((sum, row) => sum + row.amount, 0)
    return { rows, totalHours, totalAmount }
  }, [entriesWithRelations, reportFilters])

  const dashboardStats = useMemo(() => {
    const monthStart = startOfMonth(new Date())
    let totalMinutesMonth = 0
    let billableMinutesMonth = 0
    let personalMinutesMonth = 0

    for (const item of entriesWithRelations) {
      const entryDate = parseISO(item.entry.startAt)
      if (entryDate >= monthStart) {
        totalMinutesMonth += item.entry.durationMinutes
        if (item.entry.billable) {
          billableMinutesMonth += item.entry.durationMinutes
        }
        if (item.client?.category === 'personal') {
          personalMinutesMonth += item.entry.durationMinutes
        }
      }
    }

    return {
      totalMinutesMonth,
      billableMinutesMonth,
      personalMinutesMonth,
    }
  }, [entriesWithRelations])

  const calendarDays = useMemo(() => {
    const interval = eachDayOfInterval({
      start: startOfMonth(new Date()),
      end: endOfMonth(new Date()),
    })

    return interval.map((day) => {
      const key = format(day, 'yyyy-MM-dd')
      const totalMinutes = entriesWithRelations
        .filter(({ entry }) => format(parseISO(entry.startAt), 'yyyy-MM-dd') === key)
        .reduce((sum, item) => sum + item.entry.durationMinutes, 0)

      return {
        date: day,
        totalMinutes,
      }
    })
  }, [entriesWithRelations])

  const timerElapsedMs = getTimerElapsedMs(data.activeTimer, now)
  const timerHours = Math.floor(timerElapsedMs / 3_600_000)
  const timerMinutes = Math.floor((timerElapsedMs % 3_600_000) / 60_000)
  const timerSeconds = Math.floor((timerElapsedMs % 60_000) / 1_000)

  const activeTimerWorkItem = data.activeTimer
    ? getWorkItemById(data.workItems, data.activeTimer.workItemId)
    : null
  const activeTimerEngagement = activeTimerWorkItem
    ? getEngagementById(data.engagements, activeTimerWorkItem.engagementId)
    : null
  const activeTimerClient = activeTimerEngagement
    ? getClientById(data.clients, activeTimerEngagement.clientId)
    : null

  function setMessage(message: string) {
    setStatusMessage(message)
  }

  function updateData(updater: (current: AppData) => AppData) {
    setData((current) => updater(current))
  }

  async function addClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!clientForm.name.trim()) {
      setMessage('Client name is required.')
      return
    }

    const nextClient: ClientAccount = {
      id: createId('client'),
      name: clientForm.name.trim(),
      category: clientForm.category,
      color: '#7c3aed',
      billableDefault: clientForm.category !== 'personal',
      defaultRate: clientForm.defaultRate ? Number(clientForm.defaultRate) : null,
    }

    if (authEmail) {
      try {
        await createClientAccount(nextClient)
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not save client to Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        clients: [...current.clients, nextClient],
      }))
    }

    setClientForm({ name: '', category: 'consultancy', defaultRate: '' })
    setEngagementForm((current) => ({ ...current, clientId: nextClient.id }))
    setMessage(`Added ${nextClient.name}.`)
  }

  async function addEngagement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!engagementForm.clientId || !engagementForm.name.trim()) {
      setMessage('Choose a client and enter an engagement name.')
      return
    }

    const nextEngagement: Engagement = {
      id: createId('engagement'),
      clientId: engagementForm.clientId,
      name: engagementForm.name.trim(),
      notes: engagementForm.notes.trim(),
      defaultRate: engagementForm.defaultRate ? Number(engagementForm.defaultRate) : null,
    }

    if (authEmail) {
      try {
        await createEngagementRecord(nextEngagement)
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not save engagement to Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        engagements: [...current.engagements, nextEngagement],
      }))
    }

    setEngagementForm((current) => ({
      ...current,
      name: '',
      notes: '',
      defaultRate: '',
    }))
    setWorkItemForm((current) => ({ ...current, engagementId: nextEngagement.id }))
    setMessage(`Added ${nextEngagement.name}.`)
  }

  async function addWorkItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!workItemForm.engagementId || !workItemForm.name.trim()) {
      setMessage('Choose an engagement and enter a work item.')
      return
    }

    const nextWorkItem: WorkItem = {
      id: createId('work-item'),
      engagementId: workItemForm.engagementId,
      name: workItemForm.name.trim(),
      description: workItemForm.description.trim(),
      billable: workItemForm.billable,
      defaultRate: workItemForm.defaultRate ? Number(workItemForm.defaultRate) : null,
    }

    if (authEmail) {
      try {
        await createWorkItemRecord(nextWorkItem)
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not save work item to Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        workItems: [...current.workItems, nextWorkItem],
      }))
    }

    setWorkItemForm((current) => ({
      ...current,
      name: '',
      description: '',
      defaultRate: '',
    }))
    setManualEntryForm((current) => ({ ...current, workItemId: nextWorkItem.id }))
    setTimerDraft((current) => ({
      ...current,
      workItemId: nextWorkItem.id,
      billable: nextWorkItem.billable,
    }))
    setMessage(`Added ${nextWorkItem.name}.`)
  }

  async function addManualEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const workItem = getWorkItemById(data.workItems, manualEntryForm.workItemId)
    if (!workItem) {
      setMessage('Select a work item for the manual entry.')
      return
    }

    const durationMinutes = Number(manualEntryForm.durationMinutes)
    if (!durationMinutes || durationMinutes <= 0) {
      setMessage('Duration must be greater than zero.')
      return
    }

    const startAt = new Date(`${manualEntryForm.date}T${manualEntryForm.startTime}:00`)
    const endAt = new Date(startAt.getTime() + durationMinutes * 60_000)

    const nextEntry: TimeEntry = {
      id: createId('entry'),
      workItemId: workItem.id,
      description: manualEntryForm.description.trim(),
      notes: manualEntryForm.notes.trim(),
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      durationMinutes,
      billable: manualEntryForm.billable,
      source: 'manual',
      createdAt: new Date().toISOString(),
    }

    if (authEmail) {
      try {
        await createTimeEntryRecord(nextEntry)
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not save entry to Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        timeEntries: [nextEntry, ...current.timeEntries],
      }))
    }

    setManualEntryForm((current) => ({
      ...current,
      description: '',
      notes: '',
      durationMinutes: '60',
    }))
    setMessage('Manual entry added.')
  }

  async function startTimer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const workItem = getWorkItemById(data.workItems, timerDraft.workItemId)
    if (!workItem) {
      setMessage('Select a work item before starting the timer.')
      return
    }

    const nextTimer: ActiveTimer = {
      workItemId: workItem.id,
      description: timerDraft.description.trim(),
      notes: timerDraft.notes.trim(),
      startedAt: new Date().toISOString(),
      pausedAt: null,
      pausedDurationMs: 0,
      status: 'running',
      billable: timerDraft.billable,
    }

    if (authEmail) {
      try {
        await upsertActiveTimer(nextTimer)
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not start timer in Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        activeTimer: nextTimer,
      }))
    }
    setMessage(`Timer started for ${workItem.name}.`)
  }

  async function pauseTimer() {
    if (!data.activeTimer || data.activeTimer.status === 'paused') {
      return
    }

    const nextTimer = {
      ...data.activeTimer,
      pausedAt: new Date().toISOString(),
      status: 'paused' as const,
    }

    if (authEmail) {
      try {
        await upsertActiveTimer(nextTimer)
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not pause timer in Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        activeTimer: current.activeTimer ? nextTimer : null,
      }))
    }
    setMessage('Timer paused.')
  }

  async function resumeTimer() {
    if (!data.activeTimer || data.activeTimer.status !== 'paused' || !data.activeTimer.pausedAt) {
      return
    }

    const pausedAtMs = parseISO(data.activeTimer.pausedAt).getTime()
    const pausedDurationMs = Date.now() - pausedAtMs

    const nextTimer = {
      ...data.activeTimer,
      pausedAt: null,
      pausedDurationMs: data.activeTimer.pausedDurationMs + pausedDurationMs,
      status: 'running' as const,
    }

    if (authEmail) {
      try {
        await upsertActiveTimer(nextTimer)
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not resume timer in Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        activeTimer: current.activeTimer ? nextTimer : null,
      }))
    }
    setMessage('Timer resumed.')
  }

  async function stopTimer() {
    if (!data.activeTimer) {
      return
    }

    const durationMinutes = Math.max(Math.round(timerElapsedMs / 60_000), 1)
    const endAt = new Date().toISOString()

    const nextEntry: TimeEntry = {
      id: createId('entry'),
      workItemId: data.activeTimer.workItemId,
      description: data.activeTimer.description.trim(),
      notes: data.activeTimer.notes.trim(),
      startAt: data.activeTimer.startedAt,
      endAt,
      durationMinutes,
      billable: data.activeTimer.billable,
      source: 'timer',
      createdAt: endAt,
    }

    if (authEmail) {
      try {
        await createTimeEntryRecord(nextEntry)
        await clearActiveTimer()
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not stop timer in Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        activeTimer: null,
        timeEntries: [nextEntry, ...current.timeEntries],
      }))
    }
    setTimerDraft((current) => ({
      ...current,
      description: '',
      notes: '',
    }))
    setMessage(`Timer stopped and ${formatDuration(durationMinutes)} saved.`)
  }

  async function discardTimer() {
    if (authEmail) {
      try {
        await clearActiveTimer()
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not discard timer in Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        activeTimer: null,
      }))
    }
    setMessage('Active timer discarded.')
  }

  async function deleteEntry(entryId: string) {
    if (authEmail) {
      try {
        await deleteTimeEntryRecord(entryId)
        await loadCloudData()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not delete entry from Supabase.')
        return
      }
    } else {
      updateData((current) => ({
        ...current,
        timeEntries: current.timeEntries.filter((entry) => entry.id !== entryId),
      }))
    }
    setMessage('Entry removed.')
  }

  async function signInWithPassword(mode: 'signin' | 'signup') {
    const supabase = getSupabaseClient()
    if (!supabase) {
      setMessage('Supabase is not configured yet. Add env keys to enable cloud auth.')
      return
    }

    if (!authDraft.email || !authDraft.password) {
      setMessage('Enter your email and password first.')
      return
    }

    if (mode === 'signup') {
      const { data: signUpData, error } = await supabase.auth.signUp(authDraft)
      if (error) {
        setMessage(error.message)
        return
      }
      setAuthEmail(signUpData.user?.email ?? authDraft.email)
      setMessage('Account created. Check your email if confirmation is enabled.')
      return
    }

    const { data: signInData, error } = await supabase.auth.signInWithPassword(authDraft)
    if (error) {
      setMessage(error.message)
      return
    }

    setAuthEmail(signInData.user.email ?? authDraft.email)
    await loadCloudData(signInData.user.user_metadata.full_name ?? localUserName)
    setMessage('Signed in with email/password.')
  }

  async function signInWithGoogle() {
    const supabase = getSupabaseClient()
    if (!supabase) {
      setMessage('Supabase is not configured yet. Add env keys to enable Google sign-in.')
      return
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    })

    if (error) {
      setMessage(error.message)
      return
    }

    setMessage('Google sign-in launched.')
  }

  async function signOut() {
    const supabase = getSupabaseClient()
    if (supabase) {
      await supabase.auth.signOut()
    }

    setAuthEmail(null)
    setData(loadAppData())
    setMessage('Signed out.')
  }

  function exportCsv() {
    exportReportCsv(reportSummary)
    updateData((current) => ({
      ...current,
      lastExportedAt: new Date().toISOString(),
    }))
    setMessage('CSV report exported.')
  }

  function exportPdf() {
    exportReportPdf(reportSummary, 'Stunda Invoice Summary')
    updateData((current) => ({
      ...current,
      lastExportedAt: new Date().toISOString(),
    }))
    setMessage('PDF report exported.')
  }

  const filteredEngagements =
    reportFilters.clientId === 'all'
      ? data.engagements
      : data.engagements.filter((engagement) => engagement.clientId === reportFilters.clientId)

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <p className="eyebrow">Stunda</p>
          <h1>Client work, tracked cleanly.</h1>
          <p className="lede">
            Desktop-first time tracking for consultancy work, direct clients, and personal projects.
          </p>
        </div>

        <nav className="nav">
          {[
            ['overview', 'Overview'],
            ['structure', 'Clients'],
            ['timesheet', 'Timesheet'],
            ['reports', 'Reports'],
            ['settings', 'Settings'],
          ].map(([value, label]) => (
            <button
              key={value}
              className={view === value ? 'nav-link active' : 'nav-link'}
              onClick={() => setView(value as View)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="sidebar-card">
          <p className="muted-label">Month to date</p>
          <strong>{formatDuration(dashboardStats.totalMinutesMonth)}</strong>
          <span>{formatDuration(dashboardStats.billableMinutesMonth)} billable</span>
        </div>
      </aside>

      <main className="content">
        <section className="timer-bar card">
          <div>
            <p className="muted-label">Live timer</p>
            <strong className="timer-value">
              {String(timerHours).padStart(2, '0')}:{String(timerMinutes).padStart(2, '0')}:
              {String(timerSeconds).padStart(2, '0')}
            </strong>
            <p className="timer-context">
              {activeTimerWorkItem
                ? `${activeTimerClient?.name ?? 'Client'} / ${activeTimerEngagement?.name ?? 'Engagement'} / ${activeTimerWorkItem.name}`
                : 'No timer running'}
            </p>
          </div>

          <div className="timer-actions">
            {data.activeTimer?.status === 'running' ? (
              <button className="secondary-button" onClick={pauseTimer}>
                Pause
              </button>
            ) : null}
            {data.activeTimer?.status === 'paused' ? (
              <button className="primary-button" onClick={resumeTimer}>
                Resume
              </button>
            ) : null}
            {data.activeTimer ? (
              <>
                <button className="primary-button" onClick={stopTimer}>
                  Stop and save
                </button>
                <button className="ghost-button" onClick={discardTimer}>
                  Discard
                </button>
              </>
            ) : null}
          </div>
        </section>

        <section className="status-row">
          <div className="status-pill">{statusMessage}</div>
          <div className="status-pill">
            {supabaseEnabled
              ? authEmail
                ? isSyncing
                  ? 'Syncing with Supabase'
                  : 'Supabase sync active'
                : 'Supabase configured'
              : 'Local desktop mode active'}
          </div>
          <div className="status-pill">
            {data.lastExportedAt
              ? `Last export ${format(parseISO(data.lastExportedAt), 'PPP p')}`
              : 'No exports yet'}
          </div>
        </section>

        {view === 'overview' ? (
          <section className="view-grid">
            <div className="card stats-grid">
              <article>
                <p className="muted-label">Billable this month</p>
                <strong>{formatDuration(dashboardStats.billableMinutesMonth)}</strong>
              </article>
              <article>
                <p className="muted-label">Personal this month</p>
                <strong>{formatDuration(dashboardStats.personalMinutesMonth)}</strong>
              </article>
              <article>
                <p className="muted-label">Invoice value</p>
                <strong>€{reportSummary.totalAmount.toFixed(2)}</strong>
              </article>
            </div>

            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Quick start</p>
                  <h2>Start a timer anywhere</h2>
                </div>
              </div>

              <form className="stack" onSubmit={startTimer}>
                <label>
                  Work item
                  <select
                    value={timerDraft.workItemId}
                    onChange={(event) =>
                      setTimerDraft((current) => ({
                        ...current,
                        workItemId: event.target.value,
                        billable:
                          getWorkItemById(data.workItems, event.target.value)?.billable ?? true,
                      }))
                    }
                  >
                    {data.workItems.map((workItem) => (
                      <option key={workItem.id} value={workItem.id}>
                        {workItem.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  What did you work on?
                  <input
                    value={timerDraft.description}
                    onChange={(event) =>
                      setTimerDraft((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    placeholder="Feature, bug fix, meeting, QA..."
                  />
                </label>
                <label>
                  Notes
                  <textarea
                    value={timerDraft.notes}
                    onChange={(event) =>
                      setTimerDraft((current) => ({ ...current, notes: event.target.value }))
                    }
                    placeholder="Optional context for invoice reports"
                    rows={3}
                  />
                </label>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={timerDraft.billable}
                    onChange={(event) =>
                      setTimerDraft((current) => ({ ...current, billable: event.target.checked }))
                    }
                  />
                  Billable
                </label>
                <button className="primary-button" type="submit" disabled={Boolean(data.activeTimer)}>
                  {data.activeTimer ? 'Timer already running' : 'Start live timer'}
                </button>
              </form>
            </div>

            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">This month</p>
                  <h2>Calendar view</h2>
                </div>
              </div>
              <div className="calendar-grid">
                {calendarDays.map((day) => (
                  <article
                    key={day.date.toISOString()}
                    className={isSameMonth(day.date, new Date()) ? 'calendar-day' : 'calendar-day faded'}
                  >
                    <span>{format(day.date, 'd')}</span>
                    <strong>{day.totalMinutes ? formatDuration(day.totalMinutes) : '0m'}</strong>
                  </article>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Recent work</p>
                  <h2>Latest entries</h2>
                </div>
              </div>
              <div className="table-list">
                {entriesWithRelations.slice(0, 5).map(({ entry, client, engagement, workItem }) => (
                  <div key={entry.id} className="row-card">
                    <div>
                      <strong>{entry.description || workItem?.name}</strong>
                      <p>
                        {client?.name} / {engagement?.name} / {workItem?.name}
                      </p>
                    </div>
                    <div className="row-meta">
                      <span>{formatDuration(entry.durationMinutes)}</span>
                      <span>{format(parseISO(entry.startAt), 'MMM d')}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {view === 'structure' ? (
          <section className="view-grid">
            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Clients</p>
                  <h2>Add billing entities</h2>
                </div>
              </div>
              <form className="stack" onSubmit={addClient}>
                <label>
                  Client name
                  <input
                    value={clientForm.name}
                    onChange={(event) =>
                      setClientForm((current) => ({ ...current, name: event.target.value }))
                    }
                    placeholder="EY, BBC, My personal projects..."
                  />
                </label>
                <label>
                  Category
                  <select
                    value={clientForm.category}
                    onChange={(event) =>
                      setClientForm((current) => ({
                        ...current,
                        category: event.target.value as ClientAccount['category'],
                      }))
                    }
                  >
                    <option value="consultancy">Consultancy</option>
                    <option value="direct">Direct client</option>
                    <option value="personal">Personal</option>
                  </select>
                </label>
                <label>
                  Default hourly rate
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={clientForm.defaultRate}
                    onChange={(event) =>
                      setClientForm((current) => ({
                        ...current,
                        defaultRate: event.target.value,
                      }))
                    }
                    placeholder="125"
                  />
                </label>
                <button className="primary-button" type="submit">
                  Add client
                </button>
              </form>
            </div>

            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Engagements</p>
                  <h2>Model gigs under each client</h2>
                </div>
              </div>
              <form className="stack" onSubmit={addEngagement}>
                <label>
                  Client
                  <select
                    value={engagementForm.clientId}
                    onChange={(event) =>
                      setEngagementForm((current) => ({
                        ...current,
                        clientId: event.target.value,
                      }))
                    }
                  >
                    {data.clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Engagement name
                  <input
                    value={engagementForm.name}
                    onChange={(event) =>
                      setEngagementForm((current) => ({ ...current, name: event.target.value }))
                    }
                    placeholder="Data platform modernization"
                  />
                </label>
                <label>
                  Notes
                  <textarea
                    rows={3}
                    value={engagementForm.notes}
                    onChange={(event) =>
                      setEngagementForm((current) => ({ ...current, notes: event.target.value }))
                    }
                  />
                </label>
                <label>
                  Default hourly rate
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={engagementForm.defaultRate}
                    onChange={(event) =>
                      setEngagementForm((current) => ({
                        ...current,
                        defaultRate: event.target.value,
                      }))
                    }
                  />
                </label>
                <button className="primary-button" type="submit">
                  Add engagement
                </button>
              </form>
            </div>

            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Work items</p>
                  <h2>Track features and tasks</h2>
                </div>
              </div>
              <form className="stack" onSubmit={addWorkItem}>
                <label>
                  Engagement
                  <select
                    value={workItemForm.engagementId}
                    onChange={(event) =>
                      setWorkItemForm((current) => ({
                        ...current,
                        engagementId: event.target.value,
                      }))
                    }
                  >
                    {data.engagements.map((engagement) => (
                      <option key={engagement.id} value={engagement.id}>
                        {engagement.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Work item name
                  <input
                    value={workItemForm.name}
                    onChange={(event) =>
                      setWorkItemForm((current) => ({ ...current, name: event.target.value }))
                    }
                    placeholder="Dashboard feature"
                  />
                </label>
                <label>
                  Description
                  <textarea
                    rows={3}
                    value={workItemForm.description}
                    onChange={(event) =>
                      setWorkItemForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                  />
                </label>
                <label>
                  Default hourly rate
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={workItemForm.defaultRate}
                    onChange={(event) =>
                      setWorkItemForm((current) => ({
                        ...current,
                        defaultRate: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={workItemForm.billable}
                    onChange={(event) =>
                      setWorkItemForm((current) => ({
                        ...current,
                        billable: event.target.checked,
                      }))
                    }
                  />
                  Billable by default
                </label>
                <button className="primary-button" type="submit">
                  Add work item
                </button>
              </form>
            </div>

            <div className="card card-span-2">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Current structure</p>
                  <h2>Client hierarchy</h2>
                </div>
              </div>
              <div className="hierarchy">
                {data.clients.map((client) => (
                  <article key={client.id} className="hierarchy-card">
                    <div className="hierarchy-header">
                      <strong>{client.name}</strong>
                      <span>{client.defaultRate ? `€${client.defaultRate}/h` : 'No default rate'}</span>
                    </div>
                    <p className="chip-row">
                      <span className="chip">{client.category}</span>
                      <span className="chip">{client.billableDefault ? 'Billable' : 'Non-billable'}</span>
                    </p>
                    {data.engagements
                      .filter((engagement) => engagement.clientId === client.id)
                      .map((engagement) => (
                        <div key={engagement.id} className="nested-block">
                          <strong>{engagement.name}</strong>
                          <span>{engagement.defaultRate ? `€${engagement.defaultRate}/h` : 'inherits rate'}</span>
                          <ul>
                            {data.workItems
                              .filter((workItem) => workItem.engagementId === engagement.id)
                              .map((workItem) => (
                                <li key={workItem.id}>
                                  {workItem.name} ·{' '}
                                  {workItem.defaultRate
                                    ? `€${workItem.defaultRate}/h`
                                    : 'inherits rate'}
                                </li>
                              ))}
                          </ul>
                        </div>
                      ))}
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {view === 'timesheet' ? (
          <section className="view-grid">
            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Manual entry</p>
                  <h2>Backfill work quickly</h2>
                </div>
              </div>
              <form className="stack" onSubmit={addManualEntry}>
                <label>
                  Work item
                  <select
                    value={manualEntryForm.workItemId}
                    onChange={(event) =>
                      setManualEntryForm((current) => ({
                        ...current,
                        workItemId: event.target.value,
                        billable:
                          getWorkItemById(data.workItems, event.target.value)?.billable ?? true,
                      }))
                    }
                  >
                    {data.workItems.map((workItem) => (
                      <option key={workItem.id} value={workItem.id}>
                        {workItem.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Description
                  <input
                    value={manualEntryForm.description}
                    onChange={(event) =>
                      setManualEntryForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                  />
                </label>
                <div className="input-grid">
                  <label>
                    Date
                    <input
                      type="date"
                      value={manualEntryForm.date}
                      onChange={(event) =>
                        setManualEntryForm((current) => ({ ...current, date: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    Start time
                    <input
                      type="time"
                      value={manualEntryForm.startTime}
                      onChange={(event) =>
                        setManualEntryForm((current) => ({
                          ...current,
                          startTime: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Minutes
                    <input
                      type="number"
                      min="1"
                      value={manualEntryForm.durationMinutes}
                      onChange={(event) =>
                        setManualEntryForm((current) => ({
                          ...current,
                          durationMinutes: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
                <label>
                  Notes
                  <textarea
                    rows={3}
                    value={manualEntryForm.notes}
                    onChange={(event) =>
                      setManualEntryForm((current) => ({ ...current, notes: event.target.value }))
                    }
                  />
                </label>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={manualEntryForm.billable}
                    onChange={(event) =>
                      setManualEntryForm((current) => ({
                        ...current,
                        billable: event.target.checked,
                      }))
                    }
                  />
                  Billable
                </label>
                <button className="primary-button" type="submit">
                  Save manual entry
                </button>
              </form>
            </div>

            <div className="card card-span-2">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Timesheet</p>
                  <h2>Entry list</h2>
                </div>
              </div>
              <div className="table-list">
                {entriesWithRelations.map(({ entry, client, engagement, workItem, hourlyRate, amount }) => (
                  <div key={entry.id} className="row-card">
                    <div>
                      <strong>{entry.description || workItem?.name}</strong>
                      <p>
                        {client?.name} / {engagement?.name} / {workItem?.name}
                      </p>
                      <p className="muted-text">
                        {format(parseISO(entry.startAt), 'PPP p')} · {entry.source} ·{' '}
                        {entry.billable ? `€${amount.toFixed(2)} at €${hourlyRate}/h` : 'non-billable'}
                      </p>
                    </div>
                    <div className="row-actions">
                      <span>{formatDuration(entry.durationMinutes)}</span>
                      <button className="ghost-button" onClick={() => deleteEntry(entry.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {view === 'reports' ? (
          <section className="view-grid">
            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Filters</p>
                  <h2>Invoice-ready export</h2>
                </div>
              </div>
              <div className="stack">
                <label>
                  Client
                  <select
                    value={reportFilters.clientId}
                    onChange={(event) =>
                      setReportFilters((current) => ({
                        ...current,
                        clientId: event.target.value,
                        engagementId: 'all',
                      }))
                    }
                  >
                    <option value="all">All clients</option>
                    {data.clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Engagement
                  <select
                    value={reportFilters.engagementId}
                    onChange={(event) =>
                      setReportFilters((current) => ({
                        ...current,
                        engagementId: event.target.value,
                      }))
                    }
                  >
                    <option value="all">All engagements</option>
                    {filteredEngagements.map((engagement) => (
                      <option key={engagement.id} value={engagement.id}>
                        {engagement.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="input-grid">
                  <label>
                    From
                    <input
                      type="date"
                      value={reportFilters.from}
                      onChange={(event) =>
                        setReportFilters((current) => ({ ...current, from: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    To
                    <input
                      type="date"
                      value={reportFilters.to}
                      onChange={(event) =>
                        setReportFilters((current) => ({ ...current, to: event.target.value }))
                      }
                    />
                  </label>
                </div>
                <label>
                  Billable status
                  <select
                    value={reportFilters.billable}
                    onChange={(event) =>
                      setReportFilters((current) => ({
                        ...current,
                        billable: event.target.value as BillableFilter,
                      }))
                    }
                  >
                    <option value="all">All entries</option>
                    <option value="billable">Billable only</option>
                    <option value="nonbillable">Non-billable only</option>
                  </select>
                </label>
                <div className="button-row">
                  <button className="primary-button" onClick={exportPdf}>
                    Export PDF
                  </button>
                  <button className="secondary-button" onClick={exportCsv}>
                    Export CSV
                  </button>
                </div>
              </div>
            </div>

            <div className="card card-span-2">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Summary</p>
                  <h2>Filtered report</h2>
                </div>
              </div>
              <div className="stats-grid compact">
                <article>
                  <p className="muted-label">Total hours</p>
                  <strong>{reportSummary.totalHours.toFixed(2)}</strong>
                </article>
                <article>
                  <p className="muted-label">Billable amount</p>
                  <strong>€{reportSummary.totalAmount.toFixed(2)}</strong>
                </article>
                <article>
                  <p className="muted-label">Rows</p>
                  <strong>{reportSummary.rows.length}</strong>
                </article>
              </div>
              <div className="report-table">
                <div className="report-row report-head">
                  <span>Date</span>
                  <span>Client</span>
                  <span>Work</span>
                  <span>Hours</span>
                  <span>Rate</span>
                  <span>Amount</span>
                </div>
                {reportSummary.rows.map((row, index) => (
                  <div key={`${row.date}-${row.workItemName}-${index}`} className="report-row">
                    <span>{row.date}</span>
                    <span>{row.clientName}</span>
                    <span>
                      {row.engagementName} / {row.workItemName}
                    </span>
                    <span>{row.hours.toFixed(2)}</span>
                    <span>{row.hourlyRate ? `€${row.hourlyRate.toFixed(2)}` : '-'}</span>
                    <span>{row.amount ? `€${row.amount.toFixed(2)}` : '-'}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {view === 'settings' ? (
          <section className="view-grid">
            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Identity</p>
                  <h2>Sign in and sync</h2>
                </div>
              </div>
              <div className="stack">
                <label>
                  Display name
                  <input
                    value={localUserName}
                    onChange={(event) => setLocalUserName(event.target.value)}
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    value={authDraft.email}
                    onChange={(event) =>
                      setAuthDraft((current) => ({ ...current, email: event.target.value }))
                    }
                    placeholder="you@example.com"
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={authDraft.password}
                    onChange={(event) =>
                      setAuthDraft((current) => ({ ...current, password: event.target.value }))
                    }
                    placeholder="••••••••"
                  />
                </label>
                <div className="button-row">
                  <button className="primary-button" onClick={() => void signInWithPassword('signin')}>
                    Sign in
                  </button>
                  <button className="secondary-button" onClick={() => void signInWithPassword('signup')}>
                    Create account
                  </button>
                </div>
                <button className="ghost-button" onClick={() => void signInWithGoogle()}>
                  Continue with Google
                </button>
                <button className="ghost-button" onClick={() => void signOut()}>
                  Sign out
                </button>
                <div className="note-panel">
                  <strong>Current mode</strong>
                  <p>
                    {supabaseEnabled
                      ? authEmail
                        ? `Signed in as ${authEmail}. Your clients, work items, entries, and timer are synced to Supabase.`
                        : 'Supabase is configured. Sign in to load and sync your cloud data.'
                      : 'Running locally. Add Supabase env keys to enable email/password and Google sign-in.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="section-heading">
                <div>
                  <p className="muted-label">Desktop behavior</p>
                  <h2>Background-safe timer model</h2>
                </div>
              </div>
              <div className="stack">
                <div className="note-panel">
                  <strong>How it works</strong>
                  <p>
                    Stunda stores the timer start timestamp, pause state, and active work item
                    immediately, then derives elapsed time from real timestamps on every render.
                  </p>
                </div>
                <div className="note-panel">
                  <strong>Why this matters</strong>
                  <p>
                    Sleep, minimize, app restarts, or future mobile sync do not lose elapsed time
                    because the timer is recovered from persisted state instead of an in-memory counter.
                  </p>
                </div>
                <div className="note-panel">
                  <strong>Profile</strong>
                  <p>
                    {localUserName} · {data.clients.length} clients · {data.timeEntries.length} entries stored
                  </p>
                </div>
              </div>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  )
}

export default App
