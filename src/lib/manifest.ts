import dots from '../assets/dots.svg?no-inline'
import logo from '../assets/logo-tm.svg?no-inline'
import { TEXTURE_URLS } from '../scene/materials'
import { asset } from './asset'

/**
 * Everything the loader waits for, and nothing else. Add the chimney room, gifts, prize art and sound
 * here when they exist; until then they are simply not covered by "ready" and are not claimed as loaded.
 */
export const MODEL_URLS = ['/models/tanah.glb', '/models/batu.glb', '/models/desa.glb'].map(asset)

/** Faculty Glyphic (SIL OFL), self-hosted for the title. */
export const TITLE_FONT = {
  family: 'Faculty Glyphic',
  url: asset('/fonts/FacultyGlyphic-Regular.otf'),
  load: '92px "Faculty Glyphic"',
}

export const INTRO_URLS = [logo, dots]

export const MANIFEST: string[] = [...MODEL_URLS, ...TEXTURE_URLS, ...INTRO_URLS, TITLE_FONT.url].filter(
  (url) => !url.startsWith('data:'),
)
