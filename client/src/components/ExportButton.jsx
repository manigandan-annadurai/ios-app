import { useMutation } from '@tanstack/react-query'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { useState } from 'react'
import { api, toQuery } from '../lib/api.js'
import { Button } from './Button.jsx'
import { Sheet } from './Sheet.jsx'

const KINDS = [['xlsx', 'Excel file', 'Columns, totals and a page by category', FileSpreadsheet], ['csv', 'CSV file', 'Plain text that any other app can read', FileText]]
// Saves the transactions that match the filters.
export function ExportButton({ filters, disabled, size }) {
  const [open, setOpen] = useState(false)
  const download = useMutation({ mutationFn: kind => api.download(`/transactions/export.${kind}${toQuery(filters)}`), onSuccess: () => setOpen(false) })
  return (
    <>
      <Button look="secondary" size={size} icon={Download} disabled={disabled} onClick={() => { download.reset(); setOpen(true) }}>Export</Button>
      {open && (
        <Sheet modal title="Export transactions" onClose={() => setOpen(false)}>
          <ul className="space-y-3">{KINDS.map(([kind, title, note, Icon], i) => (
            <li key={kind}><button type="button" data-autofocus={i === 0 ? true : undefined} disabled={download.isPending} aria-busy={download.isPending && download.variables === kind} onClick={() => download.mutate(kind)} className="row-hover flex min-h-14 w-full items-center gap-4 rounded-card border bg-surface px-4 py-3 text-left disabled:opacity-60">
              <Icon className="size-6 shrink-0 text-brand" strokeWidth={1.6} aria-hidden="true" /><span><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{note}</span></span>
            </button></li>
          ))}</ul>
          {download.isError && <p role="alert" className="mt-3 text-sm font-medium text-danger">{download.error.message}</p>}
        </Sheet>
      )}
    </>
  )
}
