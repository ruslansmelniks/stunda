import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { format } from 'date-fns'

import type { ReportSummary } from './types'

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export function exportReportCsv(summary: ReportSummary) {
  const header = [
    'Date',
    'Client',
    'Engagement',
    'Work item',
    'Description',
    'Billable',
    'Hours',
    'Rate',
    'Amount',
  ]

  const rows = summary.rows.map((row) =>
    [
      row.date,
      row.clientName,
      row.engagementName,
      row.workItemName,
      row.description,
      row.billable ? 'Yes' : 'No',
      row.hours.toFixed(2),
      row.hourlyRate.toFixed(2),
      row.amount.toFixed(2),
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(','),
  )

  const csv = [header.join(','), ...rows].join('\n')
  downloadBlob(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    `stunda-report-${format(new Date(), 'yyyy-MM-dd')}.csv`,
  )
}

export function exportReportPdf(summary: ReportSummary, title: string) {
  const doc = new jsPDF({
    unit: 'pt',
    format: 'a4',
  })

  doc.setFontSize(20)
  doc.text(title, 40, 50)
  doc.setFontSize(10)
  doc.text(`Generated ${format(new Date(), 'PPP p')}`, 40, 68)

  autoTable(doc, {
    startY: 88,
    head: [['Date', 'Client', 'Engagement', 'Work item', 'Hours', 'Rate', 'Amount']],
    body: summary.rows.map((row) => [
      row.date,
      row.clientName,
      row.engagementName,
      row.workItemName,
      row.hours.toFixed(2),
      row.hourlyRate ? `€${row.hourlyRate.toFixed(2)}` : '-',
      row.amount ? `€${row.amount.toFixed(2)}` : '-',
    ]),
    styles: {
      fontSize: 9,
      cellPadding: 6,
    },
    headStyles: {
      fillColor: [20, 27, 45],
    },
  })

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 88
  doc.setFontSize(11)
  doc.text(`Total hours: ${summary.totalHours.toFixed(2)}`, 40, finalY + 28)
  doc.text(`Total billable amount: €${summary.totalAmount.toFixed(2)}`, 40, finalY + 46)
  doc.save(`stunda-report-${format(new Date(), 'yyyy-MM-dd')}.pdf`)
}
