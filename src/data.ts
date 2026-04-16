import type { AppData, ClientAccount, Engagement, WorkItem } from './types'

const clients: ClientAccount[] = [
  {
    id: 'client-ey',
    name: 'EY',
    category: 'consultancy',
    color: '#ffd166',
    billableDefault: true,
    defaultRate: 145,
  },
  {
    id: 'client-caballero',
    name: 'Caballero',
    category: 'consultancy',
    color: '#ef476f',
    billableDefault: true,
    defaultRate: 110,
  },
  {
    id: 'client-bbc',
    name: 'BBC',
    category: 'direct',
    color: '#118ab2',
    billableDefault: true,
    defaultRate: 125,
  },
  {
    id: 'client-personal',
    name: 'My personal projects',
    category: 'personal',
    color: '#06d6a0',
    billableDefault: false,
    defaultRate: null,
  },
]

const engagements: Engagement[] = [
  {
    id: 'eng-ey-data-platform',
    clientId: 'client-ey',
    name: 'Data platform modernization',
    notes: 'Advisory and delivery support for multiple EY gigs.',
    defaultRate: 145,
  },
  {
    id: 'eng-caballero-design',
    clientId: 'client-caballero',
    name: 'Design systems sprint',
    notes: 'Consultancy-led design execution.',
    defaultRate: 110,
  },
  {
    id: 'eng-bbc-app',
    clientId: 'client-bbc',
    name: 'Editorial workflow app',
    notes: 'Direct client delivery.',
    defaultRate: 125,
  },
  {
    id: 'eng-personal-studio',
    clientId: 'client-personal',
    name: 'Studio experiments',
    notes: 'Non-billable personal builds.',
    defaultRate: null,
  },
]

const workItems: WorkItem[] = [
  {
    id: 'work-ey-timer',
    engagementId: 'eng-ey-data-platform',
    name: 'Timer + billing workflow',
    description: 'Build and iterate on billable time capture flows.',
    billable: true,
    defaultRate: 150,
  },
  {
    id: 'work-caballero-landing',
    engagementId: 'eng-caballero-design',
    name: 'Landing page design',
    description: 'Design exploration and revisions.',
    billable: true,
    defaultRate: 110,
  },
  {
    id: 'work-bbc-dashboard',
    engagementId: 'eng-bbc-app',
    name: 'Dashboard feature',
    description: 'Ship dashboard improvements and QA fixes.',
    billable: true,
    defaultRate: 125,
  },
  {
    id: 'work-personal-sidequest',
    engagementId: 'eng-personal-studio',
    name: 'Prototype ideas',
    description: 'Free-time product experiments.',
    billable: false,
    defaultRate: null,
  },
]

export const seedData: AppData = {
  clients,
  engagements,
  workItems,
  timeEntries: [
    {
      id: 'entry-demo-1',
      workItemId: 'work-ey-timer',
      description: 'Mapped invoice-ready reporting requirements.',
      notes: 'Aligned reports by work item and billing rate.',
      startAt: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
      endAt: new Date(Date.now() - 1000 * 60 * 60 * 26.5).toISOString(),
      durationMinutes: 90,
      billable: true,
      source: 'manual',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26.5).toISOString(),
    },
    {
      id: 'entry-demo-2',
      workItemId: 'work-bbc-dashboard',
      description: 'Fixed dashboard handoff issues.',
      notes: 'Followed up after client review.',
      startAt: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
      endAt: new Date(Date.now() - 1000 * 60 * 60 * 6.5).toISOString(),
      durationMinutes: 90,
      billable: true,
      source: 'timer',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 6.5).toISOString(),
    },
  ],
  activeTimer: null,
  lastExportedAt: null,
}
