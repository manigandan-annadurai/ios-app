import { useMutation } from '@tanstack/react-query'
import { Camera, Image as Photo, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@app/components/Button.jsx'
import { ErrorText } from '@app/components/Field.jsx'
import { Sheet } from '@app/components/Sheet.jsx'
import { api } from '@app/lib/api.js'
import { useApi } from '@app/lib/queries.js'
import { isAndroid } from '../../../device/phone.js'

const LONGEST = 1200 // enough to read a bill, small enough to keep hundreds
const ENOUGH = 260_000
// Makes a small upright JPEG. This also drops the place and time that a camera stores in the file.
async function shrink(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, LONGEST / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * scale)), height: Math.max(1, Math.round(img.naturalHeight * scale)) })
    const pen = canvas.getContext('2d')
    pen.fillStyle = '#fff'
    pen.fillRect(0, 0, canvas.width, canvas.height)
    pen.drawImage(img, 0, 0, canvas.width, canvas.height)
    let image
    for (const quality of [0.7, 0.55, 0.4, 0.25]) { image = canvas.toDataURL('image/jpeg', quality); if (image.length <= ENOUGH) break }
    return image
  } catch { throw new Error('This photo could not be opened. Choose another one.') } finally { URL.revokeObjectURL(url) }
}
// Nothing is stored until the transaction itself is saved.
export function useReceipt(transaction, type) {
  const none = !transaction || transaction.hasReceipt === false
  const saved = useApi(`/transactions/${transaction?.id}/receipt`, { enabled: !none, staleTime: Infinity })
  const before = none ? undefined : saved.data?.image // a removed photo can still be in memory
  const [chosen, setChosen] = useState(undefined) // undefined: as saved, null: removed
  const [viewing, setViewing] = useState(false)
  const input = useRef(null)
  const camera = useRef(null)
  const open = useMutation({ mutationFn: shrink, onSuccess: setChosen })
  const image = chosen === undefined ? before : chosen
  const waiting = chosen === undefined && transaction?.hasReceipt && !image // in Semippom the photo comes over the internet
  const choose = e => { const [file] = e.target.files; e.target.value = ''; if (file) open.mutate(file) }
  const pick = (from = input) => { open.reset(); from.current.click() }
  const field = (type === 'expense' || image) && (
    <div>
      <p className="mb-1.5 text-sm font-semibold">Receipt <span className="font-normal text-muted">(optional)</span></p>
      <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Receipt photo" onChange={choose} />
      {/* iPhone offers the camera and the library together. Android opens one or the other. */}
      {isAndroid && <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="New receipt photo" onChange={choose} />}
      {waiting ? (
        <div className="flex min-h-11 items-center gap-3 text-muted">{saved.isError ? <><span role="alert">The photo did not load.</span><Button look="secondary" size="sm" onClick={() => saved.refetch()}>Try again</Button></> : 'Loading the photo…'}</div>
      ) : image ? (
        <div className="flex items-center gap-3">
          <button type="button" aria-label="View receipt" onClick={() => setViewing(true)} className="shrink-0 overflow-hidden rounded-card border"><img src={image} alt="" className="size-20 object-cover" /></button>
          <div className="flex flex-wrap gap-1"><Button look="secondary" size="sm" pending={open.isPending} onClick={() => pick()}>Replace</Button><Button look="danger" size="sm" icon={Trash2} onClick={() => setChosen(null)}>Remove</Button></div>
        </div>
      ) : isAndroid ? (
        <div className="flex flex-wrap gap-2"><Button look="secondary" icon={Camera} pending={open.isPending} onClick={() => pick(camera)}>Take a photo</Button><Button look="secondary" icon={Photo} disabled={open.isPending} onClick={() => pick()}>Choose one</Button></div>
      ) : <Button look="secondary" icon={Camera} pending={open.isPending} onClick={() => pick()}>Add a photo</Button>}
      <ErrorText>{open.error?.message}</ErrorText>
      {viewing && image && <Sheet title="Receipt" onClose={() => setViewing(false)}><img src={image} alt="Receipt" className="mx-auto w-full max-w-xl rounded-card" /></Sheet>}
    </div>
  )
  const save = async id => {
    if (chosen === undefined) return
    if (chosen) await api.put(`/transactions/${id}/receipt`, { image: chosen })
    else await api.delete(`/transactions/${id}/receipt`)
  }
  return { dirty: chosen !== undefined && chosen !== (before ?? null), field: field || null, save, pending: open.isPending }
}
