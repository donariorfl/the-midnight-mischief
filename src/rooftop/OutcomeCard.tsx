import { Cta } from '../Cta'
import { inventoryUi } from '../lib/inventory'
import { houseProfile, lootItem } from '../lib/houseLoot'
import type { GameFailure, GameResult } from './game'

export type Outcome = { kind: 'win'; result: GameResult; /** How many of this item the inventory holds now. */ count?: number } | { kind: 'slip'; failure: GameFailure }

/**
 * What the heist came to, as a compact centred card in the profile's glass, lit in the prize's tier colour. The scene slides left
 * a little (SceneFrame.inset) so the hen stays in view beside it. No score, no groove: only what was taken.
 */
export function OutcomeCard({ outcome, house, onRetry }: { outcome: Outcome; house: number; onRetry: () => void }) {
  const owner = houseProfile(house)
  if (outcome.kind === 'slip') {
    return (
      <aside className="rooftop-card" role="dialog" aria-label="The hen slipped">
        <div className="rooftop-card-body">
          <div className="house-profile-eyebrow">The rope slipped</div>
          <h2 className="house-profile-name">Empty-handed</h2>
          <p className="house-profile-persona">The hen lost its grip and dropped back into the dark. Nothing came up with it.</p>
          <Cta className="house-profile-go" onClick={onRetry}>
            Try another rope
          </Cta>
        </div>
      </aside>
    )
  }
  const { result } = outcome
  const item = lootItem(house, result.item)
  return (
    <aside className={`rooftop-card house-tier-${['common', 'rare', 'epic', 'legendary'][result.tier] ?? 'common'}`} role="dialog" aria-label="Loot">
      <div className="rooftop-card-light" aria-hidden="true" />
      <div className="rooftop-card-body">
        <div className="rooftop-card-tier">{result.tierName}</div>
        {item.image && (
          <div className="rooftop-card-stage">
            <img className="rooftop-card-picture" src={item.image} alt="" draggable={false} />
          </div>
        )}
        <h2 className="house-profile-name">{item.name}</h2>
        <div className="rooftop-card-thing">{item.thing}</div>
        {outcome.count !== undefined && outcome.count > 0 && (
          <div className="rooftop-card-new">{outcome.count === 1 ? 'New in your inventory' : `In your inventory ×${outcome.count}`}</div>
        )}
        <p className="house-profile-persona">
          {result.flawless ? 'A flawless heist' : 'A clean getaway'}
          {owner ? `. Lifted from ${owner.name}'s rooftop.` : '.'}
        </p>
        <div className="rooftop-card-actions">
          <Cta className="house-profile-go" aria-keyshortcuts="Space" onClick={onRetry}>
            Go Again
          </Cta>
          <Cta
            className="rooftop-card-bag"
            aria-haspopup="dialog"
            aria-keyshortcuts="I"
            onClick={(e) => {
              e.currentTarget.blur()
              inventoryUi.open()
            }}
          >
            Inventory
          </Cta>
        </div>
      </div>
    </aside>
  )
}
