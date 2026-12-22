import { useEffect, useRef } from 'react'
import { Cta } from '../Cta'
import { houseProfile, itemImage, TIERS, type Tier } from '../lib/houseLoot'

const LABEL: Record<Tier, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' }

/** Input is ignored for this long after the panel appears, so the press that locked the house cannot skip it. */
const GRACE_MS = 2000

/**
 * Shown between the dive and the groove game: who lives in the house that was drawn, and what might be inside it.
 * The items are silhouettes only, grouped by rarity. The panel makes no claim about odds: it lists what the
 * house can hold, nothing about how likely each tier is.
 */
export function HouseProfile({ house, onStart }: { house: number; onStart: () => void }) {
  const profile = houseProfile(house)
  const start = useRef(onStart)
  start.current = onStart

  useEffect(() => {
    const shown = performance.now()
    const key = (event: KeyboardEvent) => {
      if (event.repeat || performance.now() - shown < GRACE_MS) return
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault()
        start.current()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  if (!profile) {
    return (
      <div className="house-profile" role="dialog" aria-label="House">
        <p className="house-profile-persona">Nobody is home. The rooftop is all yours.</p>
        <Cta className="house-profile-go" onClick={() => start.current()}>
          Start · Space
        </Cta>
      </div>
    )
  }
  return (
    <div className="house-profile" role="dialog" aria-label={`${profile.name}'s house`}>
      <div className="house-profile-eyebrow">The house that was drawn</div>
      <h2 className="house-profile-name">{profile.name}</h2>
      <p className="house-profile-persona">{profile.persona}</p>
      <div className="house-profile-ladder" aria-label="What this house can hold, by rarity">
        {TIERS.map((tier) => (
          <div key={tier} className={`house-tier house-tier-${tier}`}>
            <div className="house-tier-label">
              <span>{LABEL[tier]}</span>
              <span className="house-tier-count">{profile.tiers[tier].length}</span>
            </div>
            <div className="house-tier-items">
              {profile.tiers[tier].map(({ id }) => (
                <img key={id} src={itemImage(profile.key, id)} alt="Unknown item" draggable={false} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="house-profile-note">Rarer items are harder to find. What is inside stays hidden until it is yours.</p>
      <Cta className="house-profile-go" onClick={() => start.current()}>
        Start the heist · Space
      </Cta>
    </div>
  )
}
