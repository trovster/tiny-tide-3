import { LinkCircleIcon } from '@hugeicons/core-free-icons'
import { BILLS, SHIFTS } from '../game/Shift'
import type { Bill, Shift } from '../game/Shift'
import { icons, svg } from '../sea/icons'
import type { Control, Input } from '../sea/Input'
import { Store } from '../sea/Store'
import type { Best, Steering } from '../sea/Store'
import { LOGO } from './logo'

export const store = new Store('tiny-tide-3')
export const clockTime = (s: number) => { const t = Math.floor(s * 10 + 1e-6); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}` }
const pounds = (n: number) => `£${n.toLocaleString('en-GB')}`
export const billed = (b: Bill) => `${BILLS[b].why}: −${pounds(BILLS[b].cost)}`
/** ?unlock opens every shift. Never saved. */
export const unlocked = (i: number) => i === 0 || new URLSearchParams(globalThis.location?.search).has('unlock') || !!store.best(SHIFTS[i - 1].id)
const BREAKS: Record<string, string> = { noon: 'Ice cream break', sunset: 'Sundowner', night: 'Shipping forecast', storm: 'Biscuits below' }
export interface Actions { start(i: number): void; resume(): void; restart(): void; menu(): void; pause(): void; mute(): void; preview(i: number): void }
const MOST = 5 // people in one go

const starRow = (stars: boolean[]) => `<span class="stars" aria-label="${stars.filter(Boolean).length} of 3 stars">${stars.map(s => `<i class="${s ? 'on' : ''}">${icons.star}</i>`).join('')}</span>`
const pad = (control: Control, label: string, icon: string, text = '') => `<button class="pad ${control}" data-control="${control}" aria-label="${label}">${icon}${text && `<span>${text}</span>`}</button>`

export class UI {
  readonly root = document.createElement('div')
  private $ = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private clock = ''
  private load = ''
  private toastTimer = 0
  private steering: Steering = store.steering
  private actions: Actions
  constructor(parent: HTMLElement, input: Input, actions: Actions) {
    this.actions = actions
    this.root.className = 'ui'
    this.root.innerHTML = `
      <section class="title" aria-label="Title screen">
        <div class="lockup">${LOGO}</div>
        <div class="levels"></div>
        <p class="keys"><span><kbd>← →</kbd> or <kbd>A D</kbd> Steer</span><span><kbd>↑ ↓</kbd> or <kbd>W S</kbd> Ahead, astern</span><span><kbd>Space</kbd> Rope</span><span><kbd>H</kbd> Horn</span><span><kbd>L</kbd> Lamp</span><span><kbd>R</kbd> Reset</span></p>
      </section>
      <section class="hud" aria-label="Shift">
        <div class="card load"><div class="slots">${`<i>${icons.person}</i>`.repeat(MOST)}</div><i class="tow">${icons.ship}</i><span class="round"></span></div>
        <div class="raft" aria-label="What’s left of the raft"><i></i></div>
        <div class="card time"><b>0:00.0</b><span class="bill"></span></div>
        <div class="distance"></div>
        <div class="toast" role="status" aria-live="polite"></div>
      </section>
      <nav class="tools" aria-label="Game controls"><button class="mute"></button><button class="pause" aria-label="Pause">${icons.pause}</button></nav>
      <div class="touch-controls">
        <div class="steer">${pad('left', 'Steer left', icons.left)}${pad('right', 'Steer right', icons.right)}</div>
        <div class="stick" aria-label="Thumbstick: push the way you want to go"><i class="knob"></i></div>
        <div class="pedals">${pad('action', 'Throw a line, or let it go', svg(LinkCircleIcon), 'Rope')}${pad('brake', 'Astern: the only way to stop', icons.down, 'Astern')}${pad('throttle', 'Ahead', icons.up, 'Ahead')}</div>
        <div class="corner">${pad('reset', 'Reset the tug', icons.reset)}</div>
      </div>
      <section class="sheet paused" aria-label="Paused" hidden><div>
        <h2></h2>
        <button class="big resume">${icons.play} Carry on</button>
        <button class="big plain restart">${icons.reset} Restart shift</button>
        <fieldset class="steering"><legend>Steering</legend>${(['buttons', 'stick'] as const).map(s => `<label><input type="radio" name="steering" value="${s}"><span>${s === 'stick' ? 'Thumbstick' : 'Buttons'}</span></label>`).join('')}</fieldset>
        <button class="link menu">Go ashore</button>
      </div></section>
      <section class="sheet results" aria-label="Results" hidden><div>
        <h2></h2>
        <ol class="won"></ol>
        <dl></dl>
        <button class="big next"></button>
        <button class="big plain restart">${icons.reset} Work it again</button>
        <button class="link menu">Go ashore</button>
      </div></section>`
    parent.append(this.root)
    for (const s of ['.steer', '.pedals', '.corner']) input.bind(this.$(s))
    input.bindStick(this.$('.stick'))
    const on = (s: string, f: () => void) => this.root.querySelectorAll(s).forEach(el => el.addEventListener('click', f))
    on('.resume', actions.resume); on('.restart', actions.restart); on('.menu', actions.menu); on('.pause', actions.pause); on('.mute', actions.mute)
    this.root.querySelectorAll<HTMLInputElement>('[name=steering]').forEach(el => { el.checked = el.value === this.steering; el.addEventListener('change', () => { this.steering = store.steering = el.value as Steering; this.applySteering() }) })
    this.applySteering()
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
  }
  /** Where thumbs rest, for Haptics. */
  get thumbs() { return [...this.root.querySelectorAll<HTMLElement>('.steer .pad, .pedals .pad, .stick')] }
  private applySteering() { document.body.classList.toggle('sticks', this.steering === 'stick') }

  private screen(name: 'title' | 'playing' | 'paused' | 'results') {
    document.body.dataset.screen = name
    this.$('.paused').hidden = name !== 'paused'; this.$('.results').hidden = name !== 'results'
    this.$('.title').inert = name !== 'title'
  }
  title() {
    this.screen('title')
    const list = this.$('.levels')
    list.innerHTML = SHIFTS.map((s, i) => {
      const best = store.best(s.id), free = unlocked(i)
      return `<button class="level ${s.id}" ${free ? '' : 'disabled'}><b>${s.name}</b><small>${free ? best ? `best ${clockTime(best.time)}` : `beat ${clockTime(s.par)}` : `Finish ${SHIFTS[i - 1].name} first`}</small>${free ? starRow(best?.stars ?? [false, false, false]) : `<span class="lock">${icons.lock}</span>`}</button>`
    }).join('')
    list.querySelectorAll('button').forEach((el, i) => {
      el.addEventListener('click', () => this.actions.start(i))
      if (!el.disabled) for (const type of ['pointerenter', 'focus']) el.addEventListener(type, () => this.actions.preview(i))
    })
  }
  play(shift: Shift) { this.load = ''; this.update(shift, null); this.screen('playing'); this.toast(''); if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  pause() { this.$('.paused h2').textContent = BREAKS[document.body.dataset.mood ?? ''] ?? 'Tea break'; this.screen('paused'); this.$('.resume').focus({ preventScroll: true }) }
  results(index: number, round: Shift, stars: boolean[], best: Best, record: boolean, onStar: (i: number) => void) {
    this.screen('results')
    const def = round.def, next = index + 1 < SHIFTS.length, el = this.$('.results')
    el.querySelector('h2')!.textContent = stars.every(Boolean) && !round.owed && !round.lost ? 'Shipshape!' : 'Job done!'
    el.querySelector('.won')!.innerHTML = ['Shift worked', `Under ${clockTime(def.par)}`, 'Not a scratch'].map((t, i) => `<li class="${stars[i] ? 'on' : ''}" style="--i:${i}"><i>${icons.star}</i>${t}</li>`).join('')
    el.querySelector('dl')!.innerHTML = [
      ['Time', `${clockTime(round.time)}${record ? ' <mark>New best</mark>' : ''}`], ...(record || best.time === round.time ? [] : [['Best', clockTime(best.time)]]), ...(round.lost ? [['Ropes parted', round.lost]] : []),
      ...(Object.keys(BILLS) as Bill[]).filter(b => round.hits[b]).map(b => [BILLS[b].why, `${round.hits[b]} hit${round.hits[b] > 1 ? 's' : ''} · ${pounds(round.hits[b] * BILLS[b].cost)}`]),
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    const button = el.querySelector<HTMLButtonElement>('.next')!
    button.hidden = !next; button.innerHTML = next ? `${icons.play} ${SHIFTS[index + 1].name}` : ''; button.onclick = () => this.actions.start(index + 1)
    stars.forEach((s, i) => { if (s) setTimeout(() => { if (document.body.dataset.screen === 'results') onStar(i) }, 350 + i * 260) })
    el.querySelector<HTMLElement>(next ? '.next' : '.restart')!.focus({ preventScroll: true })
  }
  muted(on: boolean) { const b = this.$('.mute'); b.innerHTML = on ? icons.muted : icons.sound; b.setAttribute('aria-label', on ? 'Unmute' : 'Mute') }
  toast(text: string, warn = false) {
    const el = this.$('.toast')
    clearTimeout(this.toastTimer)
    el.className = 'toast'; void el.offsetWidth
    el.textContent = text; if (!text) return
    el.classList.add('show'); el.classList.toggle('warn', warn)
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 2800)
  }
  /** Called every frame; only touches the page when something has changed. */
  update(shift: Shift, label: { x: number; y: number; text: string } | null) {
    const time = clockTime(shift.time)
    if (time !== this.clock) this.$('.time b').textContent = this.clock = time
    const { task, souls, aboard, job, def, rope, reach, health } = shift, saved = souls.filter(s => s.state === 'ashore').length, load = [task.kind, job, !!rope, !!reach, aboard, saved, Math.ceil(health * 40)].join()
    if (load !== this.load) {
      this.load = load
      const card = this.$('.load'), pad = this.$('.pad.action')
      card.classList.toggle('pulls', task.kind === 'ship'); card.classList.toggle('towing', !!rope)
      card.querySelectorAll<HTMLElement>('.slots i').forEach((el, i) => { el.hidden = i >= souls.length; el.classList.toggle('on', i < aboard + saved); el.style.setProperty('--c', i < saved ? '#7ee07a' : '#f07a22') })
      this.$('.round').textContent = def.jobs.length > 1 ? `Job ${Math.min(job + 1, def.jobs.length)}/${def.jobs.length}` : ''
      pad.classList.toggle('on', !!rope); pad.classList.toggle('ready', !!reach && !rope); pad.hidden = task.kind !== 'ship'; pad.querySelector('span')!.textContent = rope ? 'Let go' : 'Rope'
      const raft = this.$('.raft'); raft.hidden = !souls.some(s => s.state === 'raft'); raft.style.setProperty('--left', `${Math.max(0, health) * 100}%`); raft.classList.toggle('low', health < 0.35)
    }
    const bill = shift.owed ? `−${pounds(shift.owed)}` : ''
    if (this.$('.bill').textContent !== bill) this.$('.bill').textContent = bill
    const d = this.$('.distance')
    d.style.opacity = label ? '1' : '0'
    if (label) { d.style.translate = `calc(${label.x}px - 50%) calc(${label.y}px - 50%)`; if (d.textContent !== label.text) d.textContent = label.text }
  }
}
