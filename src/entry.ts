import './intro.css'

// Catch landscape phones too, before the game imports Three.js or starts asset downloads.
const mobile = window.matchMedia('(max-width: 767px), (pointer: coarse) and (max-height: 600px) and (max-width: 1024px)')
const notice = document.querySelector<HTMLElement>('.mobile-notice')!
const root = document.getElementById('root')!

function showScreen() {
  notice.hidden = !mobile.matches
  root.inert = mobile.matches
  if (!mobile.matches) void import('./main')
}

mobile.addEventListener('change', showScreen)
showScreen()
