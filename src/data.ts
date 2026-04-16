import type { AppData, ClientAccount, Engagement, WorkItem } from './types'

const clients: ClientAccount[] = [
  {
    id: 'e3624d7d-75f3-4f58-894c-ac177679afaf',
    name: 'EY',
    category: 'consultancy',
    color: '#ffd166',
    billableDefault: true,
    defaultRate: 145,
  },
  {
    id: '3eb36536-a5a9-49b9-8fe5-e7b11a79801c',
    name: 'Caballero',
    category: 'consultancy',
    color: '#ef476f',
    billableDefault: true,
    defaultRate: 110,
  },
  {
    id: 'a500a8c6-9ab9-4c5f-b1ce-a5725655e59c',
    name: 'BBC',
    category: 'direct',
    color: '#118ab2',
    billableDefault: true,
    defaultRate: 125,
  },
  {
    id: '9c0441ba-3bd8-4481-a5f7-2d38ce841ab8',
    name: 'My personal projects',
    category: 'personal',
    color: '#06d6a0',
    billableDefault: false,
    defaultRate: null,
  },
]

const engagements: Engagement[] = [
  {
    id: '0171f84b-bf45-454e-a4df-faf7f8c5847a',
    clientId: 'e3624d7d-75f3-4f58-894c-ac177679afaf',
    name: 'Data platform modernization',
    notes: 'Advisory and delivery support for multiple EY gigs.',
    defaultRate: 145,
  },
  {
    id: '849613a8-bebe-44c3-9ca5-0991dc7d10fb',
    clientId: '3eb36536-a5a9-49b9-8fe5-e7b11a79801c',
    name: 'Design systems sprint',
    notes: 'Consultancy-led design execution.',
    defaultRate: 110,
  },
  {
    id: '86578531-5ec8-482f-84dd-12b00871eb8f',
    clientId: 'a500a8c6-9ab9-4c5f-b1ce-a5725655e59c',
    name: 'Editorial workflow app',
    notes: 'Direct client delivery.',
    defaultRate: 125,
  },
  {
    id: '7192746b-a124-4580-b1e0-82b0243ef439',
    clientId: '9c0441ba-3bd8-4481-a5f7-2d38ce841ab8',
    name: 'Studio experiments',
    notes: 'Non-billable personal builds.',
    defaultRate: null,
  },
]

const workItems: WorkItem[] = [
  {
    id: 'aa9841f4-05d4-4b61-95eb-ec5619521262',
    engagementId: '0171f84b-bf45-454e-a4df-faf7f8c5847a',
    name: 'Timer + billing workflow',
    description: 'Build and iterate on billable time capture flows.',
    billable: true,
    defaultRate: 150,
  },
  {
    id: '95c80d50-a498-42d6-9981-c20f9eb9b05c',
    engagementId: '849613a8-bebe-44c3-9ca5-0991dc7d10fb',
    name: 'Landing page design',
    description: 'Design exploration and revisions.',
    billable: true,
    defaultRate: 110,
  },
  {
    id: 'b6c85150-51eb-4d8d-bc1b-026b1f5eed60',
    engagementId: '86578531-5ec8-482f-84dd-12b00871eb8f',
    name: 'Dashboard feature',
    description: 'Ship dashboard improvements and QA fixes.',
    billable: true,
    defaultRate: 125,
  },
  {
    id: '0f0f7846-5ef5-4ee5-b8c6-7bcbe787f64c',
    engagementId: '7192746b-a124-4580-b1e0-82b0243ef439',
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
      workItemId: 'aa9841f4-05d4-4b61-95eb-ec5619521262',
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
      workItemId: 'b6c85150-51eb-4d8d-bc1b-026b1f5eed60',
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
