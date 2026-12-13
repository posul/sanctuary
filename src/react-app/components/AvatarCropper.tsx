// Position and size a person's photo behind the round mask before saving (Paul, 13 Dec 2026).
// Drag to move, the slider, the mouse wheel or a pinch to zoom. Saves a 256px square JPEG.
import { useEffect, useRef, useState } from 'react'
import { Button } from './ui'

const V = 240 // the circle on screen, in px
const OUT = 256 // the saved photo, in px

type View = { zoom: number; x: number; y: number } // x, y: the image's top-left inside the circle

export function AvatarCropper({ file, onCancel, onDone }: { file: File; onCancel: () => void; onDone: (blob: Blob) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    const i = new Image()
    i.onload = () => {
      setImg(i)
      const s = V / Math.min(i.naturalWidth, i.naturalHeight)
      setView({ zoom: 1, x: (V - i.naturalWidth * s) / 2, y: (V - i.naturalHeight * s) / 2 })
    }
    i.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  if (!img) return null
  const base = V / Math.min(img.naturalWidth, img.naturalHeight)
  const scaleOf = (zoom: number) => base * zoom
  // Keep the circle covered: the image may not leave a gap at any edge.
  const clamp = (v: View): View => {
    const w = img.naturalWidth * scaleOf(v.zoom)
    const h = img.naturalHeight * scaleOf(v.zoom)
    return { zoom: v.zoom, x: Math.min(0, Math.max(V - w, v.x)), y: Math.min(0, Math.max(V - h, v.y)) }
  }
  const zoomTo = (zoom: number, cx = V / 2, cy = V / 2) =>
    setView((v) => {
      const z = Math.min(5, Math.max(1, zoom))
      const r = scaleOf(z) / scaleOf(v.zoom)
      return clamp({ zoom: z, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r })
    })

  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom }
    }
  }
  const move = (e: React.PointerEvent) => {
    const last = pointers.current.get(e.pointerId)
    if (!last) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      zoomTo(pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist))
      return
    }
    setView((v) => clamp({ ...v, x: v.x + e.clientX - last.x, y: v.y + e.clientY - last.y }))
  }
  const up = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }
  const save = () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = OUT
    const k = OUT / V
    const s = scaleOf(view.zoom)
    canvas.getContext('2d')!.drawImage(img, view.x * k, view.y * k, img.naturalWidth * s * k, img.naturalHeight * s * k)
    canvas.toBlob((b) => b && onDone(b), 'image/jpeg', 0.88)
  }
  const s = scaleOf(view.zoom)
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 p-4 desk:items-center">
      <div role="dialog" aria-labelledby="crop-title" className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-xl">
        <h2 id="crop-title" className="text-lg font-semibold">Position the photo</h2>
        <div
          className="relative mx-auto cursor-grab touch-none overflow-hidden rounded-full bg-field ring-2 ring-accent select-none active:cursor-grabbing"
          style={{ width: V, height: V }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            zoomTo(view.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top)
          }}
          data-testid="crop-area"
        >
          <img src={img.src} alt="" draggable={false} className="pointer-events-none absolute max-w-none" style={{ left: view.x, top: view.y, width: img.naturalWidth * s, height: img.naturalHeight * s }} />
        </div>
        <label className="flex items-center gap-3 text-sm text-muted">
          Zoom
          <input type="range" min={1} max={5} step={0.01} value={view.zoom} onChange={(e) => zoomTo(Number(e.target.value))} className="flex-1 accent-[var(--color-accent)]" aria-label="Zoom" />
        </label>
        <p className="text-note text-muted">Drag the photo to move it. Pinch or scroll to zoom.</p>
        <div className="flex justify-end gap-2">
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={save}>Use photo</Button>
        </div>
      </div>
    </div>
  )
}
