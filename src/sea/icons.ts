import { AnchorIcon, ArrowDown02Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUp02Icon, PauseIcon, PlayIcon, RefreshIcon, VolumeHighIcon, VolumeMute02Icon } from '@hugeicons/core-free-icons'

type Icon = readonly (readonly [string, { readonly [key: string]: string | number }])[]
/** Hugeicons are `[tag, attributes][]` trees: render one to an inline SVG string that inherits `currentColor` and the font size. */
export const svg = (icon: Icon) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" aria-hidden="true" focusable="false">${icon
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${v}"`).join(' ')}/>`)
    .join('')}</svg>`
const art = (inner: string) => `<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">${inner}</svg>`

export const icons = {
  pause: svg(PauseIcon), play: svg(PlayIcon), sound: svg(VolumeHighIcon), muted: svg(VolumeMute02Icon), reset: svg(RefreshIcon), anchor: svg(AnchorIcon),
  left: svg(ArrowLeft01Icon), right: svg(ArrowRight01Icon), up: svg(ArrowUp02Icon), down: svg(ArrowDown02Icon),
  star: art('<path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.5l-5.8 3.1 1.1-6.4-4.7-4.6 6.5-.9z"/>'),
  lock: art('<path fill="none" stroke="currentColor" stroke-width="2.6" d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="4" y="10.5" width="16" height="11" rx="2" fill="currentColor"/>'),
  parcel: art('<path fill="#c79a62" d="M2 5h20v16H2z"/><path fill="var(--c)" d="M9 5h6v16H9z"/><path fill="var(--c)" d="M2 10h20v5H2z"/>'), // tied up in the colour --c
  ferry: art('<path fill="currentColor" d="M1 14h22l-3 6.5H4zM4 9.5h16V13H4zM8 5h7v3.5H8zM16.5 3H19v5.5h-2.5z"/>'),
  sheep: art('<path fill="currentColor" d="M5.5 17h2v4h-2zM13 17h2v4h-2z"/><path fill="currentColor" d="M4 13a4 4 0 0 1 3-6 4.5 4.5 0 0 1 8 0c2 .2 3 1.800 3 3.500a4 4 0 0 1-3 7H7a3.500 3.500 0 0 1-3-4.500z"/><path fill="var(--face,#0b2430)" stroke="currentColor" stroke-width="1" d="M16 8.500c2-1.200 5.500-.5 6 2s-1 4.500-3 4.500-3.800-2-3.800-4z"/>'),
  ship: art('<path fill="currentColor" d="M0 14h24l-2.500 6.500H3zM2 8.500h4.500V13H2zM8 9.500h3.500V13H8zM12.500 9.500H16V13h-3.500zM8 5h3.500v3.500H8zM17 9.500h3.500V13H17z"/>'),
  person: art('<circle cx="12" cy="6" r="4.200" fill="currentColor"/><path fill="var(--c,#e5772e)" d="M4 22c0-7 3-10 8-10s8 3 8 10z"/>'),
}
