import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Cta } from './Cta'
import { useExit } from './useExit'
import { itemImage, TIERS, type Tier } from './lib/houseLoot'
import data from './data/houseLoot.json'
import { getInventoryUi, inventoryUi, itemKey, progress, useInventory, useInventoryUi } from './lib/inventory'
import { getStage, useStage } from './lib/stage'
import { live } from './scene/ritualState'
import { getTutorialUi, tutorialUi } from './lib/tutorial'
import { useEntered } from './useEntered'
import './rooftop/rooftop.css'
import './inventory.css'

type Owner = { key: string; name: string; tiers: Record<Tier, { id: string; name: string; thing: string }[]> }
const owners = data as Owner[]
const total = owners.reduce((n, o) => n + TIERS.reduce((m, t) => m + o.tiers[t].length, 0), 0)

/** The two small doors in the valley's corner: how to play (?) on the left, the inventory beside it. */
export function InventoryButton() {
  const stage = useStage()
  const entered = useEntered()
  const visible = entered && stage.stage === 'valley'
  const mounted = useExit(visible || null)
  if (!mounted) return null
  return (
    <div className="valley-bar" inert={!visible}>
      <Cta
        className="help-door"
        aria-label="How to play"
        aria-haspopup="dialog"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.currentTarget.blur()
          tutorialUi.open()
        }}
      >
        ?
      </Cta>
      <Cta
        className="inventory-door"
        aria-haspopup="dialog"
        aria-keyshortcuts="I"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.currentTarget.blur()
          inventoryUi.open()
        }}
      >
        Inventory
      </Cta>
    </div>
  )
}

/**
 * Everything the hen has brought home, by whose roof it came from. While it is open it owns the keyboard and the
 * pointer: Space and Enter do not reach the valley's hold or the rooftop's deploy and retry, and Esc closes it
 * instead of leaving the rooftop.
 */
export function Inventory() {
  const { open, detail } = useInventoryUi()
  const inv = useInventory()
  const mounted = useExit(open || null)
  // The detail keeps its card on screen while it fades out.
  const shownDetail = useExit(detail)
  const dialog = useRef<HTMLDialogElement>(null)

  // The rooftop is portalled above #root. Use the browser's top layer in both
  // scenes and keep the controls behind it inert until the fade has finished.
  useLayoutEffect(() => {
    const el = dialog.current
    if (!mounted || !el) return
    el.showModal()
    el.focus({ preventScroll: true })
    return () => el.close()
  }, [mounted])

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const ui = getInventoryUi()
      if (getTutorialUi().open) return
      if (event.code === 'KeyI' && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const stage = getStage().stage
        if (ui.open || ui.cardUp || (stage === 'valley' && live.entered)) {
          event.preventDefault()
          event.stopImmediatePropagation()
          inventoryUi.toggle()
        }
        return
      }
      if (!ui.open && !dialog.current?.open) return
      // Capture phase: this runs before every other key listener on the page.
      if (event.code === 'Escape') {
        event.preventDefault()
        // The first Esc puts the detail away, the next one closes the inventory.
        if (getInventoryUi().detail) inventoryUi.closeDetail()
        else inventoryUi.close()
        event.stopImmediatePropagation()
      } else if (event.code === 'Space' || event.code === 'Enter') {
        // A focused button still gets its own press; nothing else on the page does.
        const onButton = ui.open && (event.target as HTMLElement | null)?.tagName === 'BUTTON'
        // Pressed here ourselves, once: the key never reaches the page's own listeners either way.
        event.preventDefault()
        if (onButton && !event.repeat) (event.target as HTMLElement).click()
        event.stopImmediatePropagation()
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])

  if (!mounted) return null
  const have = Object.keys(inv).length
  return (
    <dialog
      ref={dialog}
      className="inventory"
      data-closing={!open}
      aria-label="Inventory"
      onCancel={(event) => {
        event.preventDefault()
        if (getInventoryUi().detail) inventoryUi.closeDetail()
        else inventoryUi.close()
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        if (event.target === event.currentTarget) inventoryUi.close()
      }}
    >
      <div className="inventory-panel" inert={detail !== null}>
        <header className="inventory-head">
          <div className="inventory-heading">
            <h2 className="inventory-title">Inventory</h2>
            <div className="inventory-total" aria-label={`${have} of ${total} found`}>
              <b>{have}</b> / {total} <span>collected</span>
            </div>
          </div>
          <button className="inventory-close" type="button" aria-label="Close inventory" onClick={() => inventoryUi.close()}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </header>
        <div className="inventory-body">
          {owners.map((owner) => {
            const items = TIERS.flatMap((tier) => owner.tiers[tier].map((item) => ({ ...item, tier })))
            const keys = items.map((item) => itemKey(owner.key, item.id))
            const { have: got, total: all } = progress(inv, keys)
            return (
              <section key={owner.key} className={`inv-house${got === all ? ' is-complete' : ''}`} aria-label={owner.name}>
                <div className="inv-house-head">
                  <h3 className="inv-house-name">{owner.name}</h3>
                  <span className="inv-house-count">
                    {got} / {all}
                  </span>
                </div>
                <div className="inv-bar" aria-hidden="true">
                  <i style={{ width: `${(100 * got) / all}%` }} />
                </div>
                <ul className="inv-grid">
                  {items.map((item) => {
                    const key = itemKey(owner.key, item.id)
                    const count = inv[key] ?? 0
                    const image = itemImage(owner.key, item.id)
                    const picture = (
                      <>
                        {image && <img src={image} alt="" draggable={false} />}
                        {count > 1 && <span className="inv-count" aria-hidden="true">×{count}</span>}
                      </>
                    )
                    return (
                      <li key={item.id}>
                        {count ? (
                          <button
                            type="button"
                            className={`inv-item inv-${item.tier} is-have`}
                            data-item={key}
                            aria-label={`${item.name}, ${item.tier}${count > 1 ? `, ${count} owned` : ''}. Show details`}
                            aria-haspopup="dialog"
                            onClick={() => inventoryUi.showDetail(key)}
                          >
                            {picture}
                          </button>
                        ) : (
                          <div className={`inv-item inv-${item.tier}`} role="img" aria-label="Not found yet">
                            {picture}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </div>
      {shownDetail && <ItemDetail itemKey={shownDetail} count={inv[shownDetail] ?? 0} closing={!detail} />}
    </dialog>
  )
}

const found = (key: string) => {
  const [house, id] = key.split('/')
  const owner = owners.find((o) => o.key === house)
  for (const tier of TIERS) {
    const item = owner?.tiers[tier].find((i) => i.id === id)
    if (owner && item) return { owner, item, tier, image: itemImage(house, id) }
  }
  return null
}

/**
 * One item of the collection in the reward card's look. Only a view: nothing here changes a count, retries or
 * touches the game. It lives inside the inventory dialog so it shares its top layer.
 */
function ItemDetail({ itemKey: key, count, closing }: { itemKey: string; count: number; closing: boolean }) {
  const info = found(key)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (closing) return
    close.current?.focus({ preventScroll: true })
    // Back to the item that opened it, without scrolling the grid.
    return () => document.querySelector<HTMLElement>(`[data-item="${key}"]`)?.focus({ preventScroll: true })
  }, [key, closing])
  if (!info) return null
  return (
    <div
      className="inv-detail"
      data-closing={closing}
      role="group"
      aria-label={`${info.item.name}, details`}
      onClick={(event) => {
        if (event.target === event.currentTarget) inventoryUi.closeDetail()
      }}
    >
      <aside className={`rooftop-card inv-detail-card house-tier-${info.tier}`} role="group" aria-label={info.item.name}>
        <div className="rooftop-card-light" aria-hidden="true" />
        <div className="rooftop-card-body">
          <div className="rooftop-card-tier">{info.tier.toUpperCase()}</div>
          {info.image && (
            <div className="rooftop-card-stage">
              <img className="rooftop-card-picture" src={info.image} alt="" draggable={false} />
            </div>
          )}
          <h2 className="house-profile-name">{info.item.name}</h2>
          <div className="rooftop-card-thing">{info.item.thing}</div>
          <div className="rooftop-card-new">{`In your inventory ×${Math.max(count, 1)}`}</div>
          <p className="house-profile-persona">{`Lifted from ${info.owner.name}'s rooftop.`}</p>
          <div className="rooftop-card-actions">
            <Cta ref={close} className="house-profile-go" onClick={() => inventoryUi.closeDetail()}>
              Close
            </Cta>
          </div>
        </div>
      </aside>
    </div>
  )
}
