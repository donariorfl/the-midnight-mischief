import {
  type Brush,
  COPY_BRUSH,
  DOTS_BRUSH,
  HEADLINE_BRUSH,
  puffPosition,
  puffRadius,
  puffStrength,
  type Puff,
  Trail,
  windAt,
} from './lib/soot'

/*
 * Paints the cursor's soot. Each target element gets an SVG mask: a white sheet with two layers of black
 * ellipses, one per live puff.
 *  - bites: blurred, shaken by noise, then pushed to a crisp edge, so the letters are eaten with a ragged,
 *    grainy rim that closes from the edge as the puff fades;
 *  - veil: only blurred, so the letters are dimmed as if by fog, never cut.
 * Only the ellipses' attributes change per frame, and only while something is alive; at rest nothing runs.
 */
const SVG = 'http://www.w3.org/2000/svg'
const MARGIN = 90

type Layer = { puffsOf: 'bite' | 'veil'; shapes: SVGEllipseElement[] }

type Target = {
  element: HTMLElement
  brush: Brush
  trail: Trail
  layers: Layer[]
  shake: SVGFEDisplacementMapElement
  shakeBase: number
}

const make = <K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>) => {
  const node = document.createElementNS(SVG, name)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
  return node
}

type Spec = {
  selector: string
  brush: Brush
  blur: number
  frequency: number
  shake: number
  /** Pushes the soft bite toward a crisp, ragged edge: alpha becomes slope * alpha + intercept. */
  slope: number
  intercept: number
  /** How soft the fog is. */
  fog: number
}

const SPECS: Spec[] = [
  {
    selector: '.title-eroded',
    brush: HEADLINE_BRUSH,
    blur: 8,
    frequency: 0.03,
    shake: 44,
    slope: 2,
    intercept: -0.3,
    fog: 18,
  },
  {
    selector: '.title-dots-wrap',
    brush: DOTS_BRUSH,
    blur: 2,
    frequency: 0.11,
    shake: 6,
    slope: 2.4,
    intercept: -0.35,
    fog: 4,
  },
  {
    selector: '.copy-left',
    brush: COPY_BRUSH,
    blur: 3.2,
    frequency: 0.055,
    shake: 15,
    slope: 2.2,
    intercept: -0.3,
    fog: 8,
  },
  {
    selector: '.copy-right',
    brush: COPY_BRUSH,
    blur: 3.2,
    frequency: 0.055,
    shake: 15,
    slope: 2.2,
    intercept: -0.3,
    fog: 8,
  },
]

/** Starts the soot on whatever of the landing is inside `root`. Returns the function that stops it. */
export function startSoot(root: HTMLElement): () => void {
  const svg = make('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' })
  svg.style.position = 'absolute'
  const defs = make('defs', {})
  svg.appendChild(defs)
  root.appendChild(svg)

  const targets: Target[] = []
  SPECS.forEach((spec, index) => {
    const element = root.querySelector<HTMLElement>(spec.selector)
    if (!element) return
    const region = {
      x: -MARGIN,
      y: -MARGIN,
      width: element.offsetWidth + MARGIN * 2,
      height: element.offsetHeight + MARGIN * 2,
    }

    const bite = make('filter', {
      id: `soot-bite-${index}`,
      filterUnits: 'userSpaceOnUse',
      ...region,
      'color-interpolation-filters': 'sRGB',
    })
    const shake = make('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'noise',
      scale: spec.shake,
      xChannelSelector: 'R',
      yChannelSelector: 'G',
    })
    const transfer = make('feComponentTransfer', {})
    transfer.appendChild(make('feFuncA', { type: 'linear', slope: spec.slope, intercept: spec.intercept }))
    bite.append(
      make('feGaussianBlur', { stdDeviation: spec.blur }),
      make('feTurbulence', {
        type: 'fractalNoise',
        baseFrequency: spec.frequency,
        numOctaves: 1,
        seed: 4 + index,
        result: 'noise',
      }),
      shake,
      transfer,
    )

    // The fog: blurred a lot and a little ragged, never thresholded.
    const fog = make('filter', {
      id: `soot-fog-${index}`,
      filterUnits: 'userSpaceOnUse',
      ...region,
      'color-interpolation-filters': 'sRGB',
    })
    fog.append(
      make('feGaussianBlur', { stdDeviation: spec.fog }),
      make('feTurbulence', {
        type: 'fractalNoise',
        baseFrequency: 0.04,
        numOctaves: 2,
        seed: 9 + index,
        result: 'cloud',
      }),
      make('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'cloud',
        scale: spec.fog * 3,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
      }),
    )

    const mask = make('mask', { id: `soot-mask-${index}`, maskUnits: 'userSpaceOnUse', ...region })
    mask.appendChild(make('rect', { ...region, fill: 'white' }))
    const layers: Layer[] = (
      [
        ['veil', fog],
        ['bite', bite],
      ] as const
    ).map(([puffsOf, filter]) => {
      const group = make('g', { filter: `url(#${filter.id})` })
      const shapes = Array.from({ length: spec.brush.max }, () =>
        make('ellipse', { cx: 0, cy: 0, rx: 0, ry: 0, fill: 'black', 'fill-opacity': 0 }),
      )
      group.append(...shapes)
      mask.appendChild(group)
      return { puffsOf, shapes }
    })
    defs.append(bite, fog, mask)
    element.style.setProperty('mask', `url(#soot-mask-${index})`)
    // The mask must not crop the glow that spills past the element's own box.
    element.style.setProperty('mask-clip', 'no-clip')
    targets.push({ element, brush: spec.brush, trail: new Trail(spec.brush), layers, shake, shakeBase: spec.shake })
  })

  let frame = 0
  const now = () => performance.now() / 1000

  const paintPuff = (shape: SVGEllipseElement, puff: Puff, t: number, brush: Brush) => {
    const at = puffPosition(puff, t, brush.rise, windAt(t))
    const r = puffRadius(puff, t)
    // The same area whatever the stretch: a streak is a squeezed round puff, not a bigger one.
    const along = r * Math.sqrt(puff.stretch)
    const across = r / Math.sqrt(puff.stretch)
    shape.setAttribute('cx', at.x.toFixed(1))
    shape.setAttribute('cy', at.y.toFixed(1))
    shape.setAttribute('rx', along.toFixed(1))
    shape.setAttribute('ry', across.toFixed(1))
    shape.setAttribute(
      'transform',
      `rotate(${((puff.angle * 180) / Math.PI).toFixed(0)} ${at.x.toFixed(1)} ${at.y.toFixed(1)})`,
    )
    shape.setAttribute('fill-opacity', puffStrength(puff, t).toFixed(3))
  }

  const tick = () => {
    const t = now()
    let busy = false
    for (const target of targets) {
      target.trail.step(t)
      target.trail.prune(t)
      // The grain itself slowly shifts, so the eaten edge shimmers instead of sitting still.
      target.shake.setAttribute('scale', (target.shakeBase * (1 + 0.18 * Math.sin(t * 1.7))).toFixed(1))
      for (const layer of target.layers) {
        const mine = target.trail.puffs.filter((p) => p.kind === layer.puffsOf)
        layer.shapes.forEach((shape, i) => {
          const puff = mine[i]
          if (puff) paintPuff(shape, puff, t, target.brush)
          else if (shape.getAttribute('rx') !== '0') {
            shape.setAttribute('rx', '0')
            shape.setAttribute('ry', '0')
          }
        })
      }
      if (target.trail.alive) busy = true
    }
    frame = busy ? requestAnimationFrame(tick) : 0
  }
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick)
  }

  const onMove = (event: PointerEvent) => {
    if (!event.isPrimary) return
    const t = now()
    for (const target of targets) {
      const rect = target.element.getBoundingClientRect()
      const { reach } = target.brush
      const inside =
        event.clientX >= rect.left - reach &&
        event.clientX <= rect.right + reach &&
        event.clientY >= rect.top - reach &&
        event.clientY <= rect.bottom + reach
      if (!inside) {
        target.trail.release()
        continue
      }
      // The landing title slowly scales; convert from screen px to the element's own px.
      const scale = rect.width / Math.max(1, target.element.offsetWidth)
      target.trail.aim((event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale, t)
      wake()
    }
  }
  const leave = () => {
    targets.forEach((target) => target.trail.release())
    wake()
  }

  window.addEventListener('pointermove', onMove)
  document.addEventListener('pointerleave', leave)
  return () => {
    window.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerleave', leave)
    cancelAnimationFrame(frame)
    for (const target of targets) {
      target.element.style.removeProperty('mask')
      target.element.style.removeProperty('mask-clip')
    }
    svg.remove()
  }
}
