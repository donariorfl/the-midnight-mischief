import { useState } from 'react'
import { CONTROLS, defaults, hold, save, snippet, tune } from '../lib/tuning'

const groups = [...new Set(CONTROLS.map((control) => control.group))]

/** Sliders for the lighthouse light. Only for tuning: shown while developing or with ?atur. */
export function PanelSorot() {
  const [open, setOpen] = useState(false)
  const [, setVersion] = useState(0)
  const [copied, setCopied] = useState('')
  const refresh = () => setVersion((v) => v + 1)

  const set = (key: string, value: number) => {
    tune[key] = value
    save()
    setCopied('')
    refresh()
  }

  const copy = async () => {
    const text = snippet(tune)
    try {
      await navigator.clipboard.writeText(text)
      setCopied('Tersalin. Tempel di chat.')
    } catch {
      setCopied(text)
    }
  }

  if (!open) {
    return (
      <button type="button" className="panel panel-open" onClick={() => setOpen(true)}>
        Atur cahaya
      </button>
    )
  }

  return (
    <aside className="panel panel-body">
      <header>
        <strong>Cahaya mercusuar</strong>
        <button type="button" onClick={() => setOpen(false)}>
          Tutup
        </button>
      </header>

      <section>
        <label className="panel-check">
          <input
            type="checkbox"
            checked={hold.paused}
            onChange={(event) => {
              hold.paused = event.target.checked
              refresh()
            }}
          />
          Tahan sorot (buat ngecek satu posisi)
        </label>
        <label>
          <span>
            Posisi sorot <output>{Math.round(hold.degrees)}°</output>
          </span>
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={hold.degrees}
            onChange={(event) => {
              hold.degrees = Number(event.target.value)
              hold.paused = true
              refresh()
            }}
          />
          <small>Geser buat mutar manual. Sekitar 290° ngadep ke kamera, 0° ke arah desa.</small>
        </label>
      </section>

      {groups.map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          {CONTROLS.filter((control) => control.group === group).map((control) => (
            <label key={control.key}>
              <span>
                {control.label} <output>{tune[control.key]}</output>
              </span>
              <input
                type="range"
                min={control.min}
                max={control.max}
                step={control.step}
                value={tune[control.key]}
                onChange={(event) => set(control.key, Number(event.target.value))}
              />
              <small>{control.help}</small>
            </label>
          ))}
        </section>
      ))}

      <footer>
        <button type="button" onClick={copy}>
          Salin setelan
        </button>
        <button
          type="button"
          onClick={() => {
            Object.assign(tune, defaults())
            save()
            setCopied('')
            refresh()
          }}
        >
          Balikin awal
        </button>
        {copied && (copied.startsWith('Tersalin') ? <p>{copied}</p> : <textarea readOnly value={copied} rows={6} />)}
      </footer>
    </aside>
  )
}
