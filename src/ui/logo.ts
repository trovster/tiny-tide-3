const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
const INK = '#0b2430', SEA = '#0f4254', SHALLOWS = '#1f7f8f', FOAM = '#bfeaea'
/** The tug seen from the side, about 256 × 190, with its keel on y = 176. It floats with the water at about y = 150. */
const TUG = `
  <g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
    <path fill="#2f3138" d="M58 34h36v72H58z"/><path fill="#ffbe3d" d="M58 48h36v18H58z"/>
    <path fill="none" d="M172 6v-20"/>
    <path fill="#fff6e4" d="M112 104V28h82l12 76z"/><path fill="#df3b30" d="M102 6h94l8 22h-102z"/><path fill="#9fd0d8" d="M128 42h26v30h-26zM164 42h22l5 30h-27z"/>
    <path fill="#ffbe3d" d="M16 84h22v24H16z"/>
    <path fill="#df3b30" d="M2 102h170l16-20h72q2 54-32 94H34Q4 150 2 102z"/><path fill="none" stroke="#fff6e4" stroke-width="6" d="M18 118h162l14-18h48"/>
    <g fill="#2f3138"><circle cx="66" cy="142" r="17"/><circle cx="118" cy="142" r="17"/><circle cx="170" cy="142" r="17"/></g><g fill="#df3b30" stroke-width="5"><circle cx="66" cy="142" r="6"/><circle cx="118" cy="142" r="6"/><circle cx="170" cy="142" r="6"/></g>
  </g>`
const GLYPH = `text-anchor="middle" ${FONT} font-size="150" stroke-linejoin="round"`
/** The yellow 3, and the white border that goes behind it in the icon, bobbing where the first game has its buoy. */
const NUMBER = `<text ${GLYPH} fill="#ffbe3d" stroke="${INK}" stroke-width="16" paint-order="stroke">3</text>`
const BORDER = `<text ${GLYPH} fill="#fff" stroke="#fff" stroke-width="50">3</text>`
const END = `<g transform="translate(836 186) rotate(6)">${NUMBER}</g>`
const SWELL = 'q32-24 64 0t64 0 64 0 64 0 64 0 64 0 64 0'
const SLABS = `
    <path fill="${SEA}" d="M78 66h432l-22 176H52z"/>
    <path fill="${SEA}" d="M52 212h404${SWELL}l-36 286H18z"/>
    <path fill="${SHALLOWS}" d="M28 458q32-24 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0l12-6-6 46H18z"/>`
const BOATS = `<g transform="translate(516 40)">${TUG}</g>${END}`
/** The app icon: square and full-bleed, because iOS and Android round the corners themselves. */
export const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <path fill="${SEA}" d="M0 0h512v512H0z"/>
  <g transform="translate(56 116) scale(1.56)">${TUG}</g>
  <g transform="translate(140 268) scale(1.3)">${BORDER}${NUMBER}</g>
  <path fill="${SHALLOWS}" d="M-32 372q32-26 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0v160H-32z"/>
  <path fill="none" stroke="${FOAM}" stroke-width="10" stroke-linecap="round" d="M-32 372q32-26 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0"/>
</svg>`
export const TAGLINE = 'Small boat, big pull.'
/** The title lockup: Tiny Tarmac's sign with the sea for a road. The slabs and TINY TIDE are the same on all three games. */
const lockup = (tagline: string) => `<svg class="logo-art" xmlns="http://www.w3.org/2000/svg" viewBox="-12 -28 960 640" role="img" aria-label="Tiny Tide 3">
  <style>.halo *{fill:#fff!important;stroke:#fff!important;stroke-width:44px!important;stroke-linejoin:round}</style>
  <g transform="rotate(-3 460 290)">
    <g class="halo">${SLABS}${BOATS}<path stroke-linecap="round" d="M790 193h1"/></g>
    ${BOATS}
    ${SLABS}
    <path fill="none" stroke="${FOAM}" stroke-width="8" stroke-linecap="round" d="M520 212q32 24 64 0t64 0 64 0 64 0 64 0 54 4"/>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="60" y="438" font-size="280" fill="#fff" textLength="800" lengthAdjust="spacingAndGlyphs">TIDE</text>
    </g>
    ${tagline}
  </g></svg>`
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
export const LOGO = lockup(outlined(`<text x="460" y="566" text-anchor="middle" ${FONT} font-size="45" fill="#fff" stroke="${INK}" stroke-width="14" stroke-linejoin="round" paint-order="stroke">${TAGLINE}</text>`))
/** Without its tagline, for games.trovster.com. */
export const LETTERING = lockup('')
