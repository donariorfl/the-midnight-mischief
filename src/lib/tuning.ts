/** Every adjustable number of the lighthouse light, with the words shown next to its slider. */

export type Control = {
  key: string
  group: string
  label: string
  help: string
  min: number
  max: number
  step: number
  value: number
}

const c = (group: string, key: string, label: string, value: number, min: number, max: number, step: number, help: string): Control => ({
  group,
  key,
  label,
  value,
  min,
  max,
  step,
  help,
})

const AIR = 'Sorot di udara'
const SPIN = 'Arah dan putaran'
const GLARE = 'Silau lampu'
const HIT = 'Yang kena sorot'

export const CONTROLS: Control[] = [
  c(AIR, 'terang', 'Terang', 0.25, 0, 4, 0.05, 'Seberapa kuat cahaya sorot di udara.'),
  c(AIR, 'lebar', 'Lebar', 0.095, 0.015, 0.16, 0.005, 'Kecil = garis tipis tajam. Besar = kerucut gemuk.'),
  c(AIR, 'panjang', 'Panjang', 46, 8, 70, 1, 'Sejauh apa sorot sampai sebelum hilang.'),
  c(AIR, 'pudar', 'Pudar di ujung', 0, 0, 0.95, 0.05, 'Kecil = memudar dari dekat. Besar = rata lalu putus di ujung.'),
  c(AIR, 'pangkal', 'Terang di pangkal', 6, 0, 6, 0.1, 'Tambahan terang tepat di dekat lampu.'),
  c(AIR, 'inti', 'Inti tajam', 1.5, 0, 4, 0.1, 'Garis terang di tengah sorot.'),
  c(AIR, 'selubung', 'Selubung lembut', 0.45, 0, 2, 0.05, 'Cahaya halus di sekeliling inti.'),
  c(AIR, 'kabut', 'Tekstur kabut', 0.9, 0, 3, 0.1, 'Nol = mulus. Besar = bergumpal seperti asap.'),
  c(AIR, 'angin', 'Gerak kabut', 2.7, 0, 3, 0.1, 'Kecepatan gumpalan di dalam sorot hanyut.'),
  c(AIR, 'hangat', 'Warna', 0.5, 0, 1, 0.05, 'Nol = putih dingin. Satu = kuning hangat.'),

  c(SPIN, 'putaran', 'Detik per putaran', 11, 4, 40, 0.5, 'Makin besar makin pelan.'),
  c(SPIN, 'miring', 'Kemiringan', 0, -0.2, 0.1, 0.005, 'Nol = datar. Minus = menunduk. Dua sorot tetap segaris.'),

  c(GLARE, 'tajam', 'Singkatnya silau', 8, 2, 60, 1, 'Kecil = silau muncul lama. Besar = sekedip saja.'),
  c(GLARE, 'depan', 'Terang saat ngadep', 0.14, 0, 0.6, 0.01, 'Seberapa jauh sorot menebal saat mengarah ke kita.'),
  c(GLARE, 'lampu', 'Titik lampu', 3, 0, 3, 0.05, 'Terang titik di lampunya.'),
  c(GLARE, 'mekar', 'Mekar', 1.2, 0, 3, 0.05, 'Lingkaran cahaya lembut di sekitar lampu.'),
  c(GLARE, 'selaput', 'Layar memutih', 3.1, 0, 4, 0.1, 'Seberapa layar ikut pucat saat disorot.'),

  c(HIT, 'permukaan', 'Terang di benda', 12, 0, 14, 0.25, 'Terang pada tembok, atap, batu, dan salju di tanah.'),
  c(HIT, 'sebar', 'Lebar bekas sorot', 0.15, 0.02, 0.2, 0.005, 'Besarnya area benda yang ikut terang.'),
  c(HIT, 'butiran', 'Salju menyala', 2.4, 0, 3, 0.1, 'Seberapa terang salju jatuh yang kena sorot.'),
]

export type Values = Record<string, number>

export const defaults = (): Values => Object.fromEntries(CONTROLS.map((control) => [control.key, control.value]))

export function applySaved(saved: string | null): Values {
  const values = defaults()
  try {
    const parsed = JSON.parse(saved ?? 'null') as Record<string, unknown> | null
    for (const { key, min, max } of CONTROLS) {
      const value = parsed?.[key]
      if (typeof value === 'number' && Number.isFinite(value)) values[key] = Math.min(max, Math.max(min, value))
    }
  } catch {
    // Unreadable settings: keep the defaults.
  }
  return values
}

/** Text to paste back in chat: what moved, then every value. */
export function snippet(values: Values): string {
  const changed = CONTROLS.filter((control) => values[control.key] !== control.value).map(
    (control) => `- ${control.key}: ${control.value} -> ${values[control.key]} (${control.label})`,
  )
  return `Setelan sorot mercusuar\nDiubah:\n${changed.join('\n') || '- (tidak ada)'}\n${JSON.stringify(values)}`
}

const STORAGE = 'setelan-sorot'

function stored(): string | null {
  try {
    return localStorage.getItem(STORAGE)
  } catch {
    return null
  }
}

/** Live values, read by the scene every frame. */
export const tune: Values = applySaved(stored())

/** Not saved: freezing the beam is only for looking while adjusting. */
export const hold = { paused: false, degrees: 0 }

export function save(): void {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(tune))
  } catch {
    // Storage blocked: settings last until reload.
  }
}
