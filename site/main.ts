import type { House } from './house'
import type { Nook, Nooks } from './nook'

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement, small = () => innerWidth <= 860
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (u: number) => u * u * (3 - 2 * u)

/* Will the couch fit? The word is as wide as the thing: pull one and the other goes along. */
const hero = document.querySelector<HTMLElement>('.hero')!, word = $('word'), letters = $('letters'), size = $('size'), answer = $('answer'), range = $<HTMLInputElement>('range'), dotl = $('dotl'), dotr = $('dotr'), gaptag = $('gaptag'), line = document.querySelector<SVGPathElement>('.marks path')!
let s: Nooks | null = null, list: Nook[] = [{ word: 'couch', gap: 236, from: 140, to: 300, start: 215, try: 262 }], n = 0, w = 215
const it = () => list[n]
function put(v: number, say = true) {
  const i = it(); w = clamp(v, i.from, i.to); const u = (w - i.from) / (i.to - i.from), spare = Math.round(i.gap - w), bad = w > i.gap + 0.05
  letters.style.setProperty('--wide', `${(62 + 63 * u).toFixed(2)}%`); size.textContent = `${Math.round(w)} cm`; range.value = String(Math.round(w)); hero.classList.toggle('bad', bad)
  if (say) { const text = bad ? ['No,', ` it’s ${Math.max(1, -spare)} cm too wide.`] : spare < 1 ? ['Only just.', ' There’s nothing to spare.'] : ['Yes,', ` with ${spare} cm to spare.`]; if (answer.textContent !== text.join('')) { const b = document.createElement('strong'); b.textContent = text[0]; answer.replaceChildren(b, text[1]) } }
  s?.show(i.word, w)
}
function take(k: number, v = list[k].start) { n = k; const i = it(); letters.textContent = i.word; range.min = String(i.from); range.max = String(i.to); tries.forEach((b, j) => { b.classList.toggle('on', j === k); if (j === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current') }); put(v) }

/* By itself it tries each thing once: it fits, it grows, it doesn't fit. Until you take over. */
const tries = [...document.querySelectorAll<HTMLButtonElement>('#tries button:not(#hold)')], hold = $<HTMLButtonElement>('hold'), LONG = 7.2
let auto = false, clock = 0, last = 0, frame = 0, held = false
const line2 = (v: number) => tries[n].style.setProperty('--done', String(v)), waits = () => document.hidden || held || scrollY > innerHeight * 0.45 || document.activeElement === range
const sign = () => { hold.hidden = calm || !s; root.classList.toggle('stopped', !auto); hold.setAttribute('aria-label', auto ? 'Stop changing by itself' : 'Change by itself') }
function run(time: number) {
  frame = 0; if (!auto) return; const dt = Math.min(0.06, (time - last) / 1000); last = time
  if (!waits()) {
    clock += dt; const i = it(), t = clock, ramp = (a: number, b: number) => smooth(clamp((t - a) / (b - a)))
    if (t > LONG) { clock = 0; line2(1); take((n + 1) % list.length, list[(n + 1) % list.length].start); line2(0) } else { put(i.start + (i.try - i.start) * (ramp(2.3, 3.9) - ramp(5.6, 6.5))); line2(t / LONG) }
  }
  frame = requestAnimationFrame(run)
}
const go = () => { if (calm || !s) return; auto = true; answer.setAttribute('aria-live', 'off'); sign(); if (!frame) { last = performance.now(); frame = requestAnimationFrame(run) } }
/** You do it yourself from here */
const yours = () => { if (auto) { auto = false; line2(1); sign() } answer.setAttribute('aria-live', 'polite') }
tries.forEach((b, k) => b.addEventListener('click', () => { const was = auto; answer.setAttribute('aria-live', 'polite'); clock = 0; take(k); line2(was ? 0 : 1) }))
hold.addEventListener('click', () => { if (auto) yours(); else { clock = 2.2; go() } })
range.addEventListener('input', () => { yours(); put(Number(range.value)) })

/** Pulling on one side moves the other one too, so the thing stays in the middle of its gap */
function pull(el: HTMLElement, side: (e: PointerEvent) => number, cm: () => number) {
  let from: { x: number; w: number; side: number; cm: number } | null = null
  el.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); from = { x: e.clientX, w, side: side(e), cm: cm() }; held = true; el.setPointerCapture(e.pointerId) })
  el.addEventListener('pointermove', (e) => { if (!from) return; const d = (e.clientX - from.x) * from.side; if (Math.abs(d) < 2) return; yours(); put(from.w + 2 * d * from.cm) })
  const end = () => { from = null; held = false }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end)
}
/** how many cm one pixel of the word is */
const perPixel = () => { const i = it(), was = letters.style.getPropertyValue('--wide'), wide = (v: number) => { letters.style.setProperty('--wide', `${v}%`); return letters.getBoundingClientRect().width }, px = wide(125) - wide(62); letters.style.setProperty('--wide', was); return (i.to - i.from) / Math.max(1, px) }
pull(word, (e) => { const r = word.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? -1 : 1 }, perPixel); pull(dotl, () => -1, () => s?.cm ?? 1); pull(dotr, () => 1, () => s?.cm ?? 1)

async function start() {
  const m = await import('./nook'); try { s = new m.Nooks($<HTMLCanvasElement>('nook'), calm) } catch { document.querySelector<HTMLImageElement>('.poster')!.src = './img/poster.webp'; root.classList.add('still'); return } // no 3D here: a picture of the room instead
  list = m.nooks; s.onframe = (at) => {
    const q = s!.spots; if (!q) return; hero.classList.toggle('ready', s!.up); const [a, b] = q.gap.map(at), [l, r] = q.thing.map(at), y = Math.round(a.y)
    line.setAttribute('d', `M${a.x} ${y - 9}v18M${b.x} ${y - 9}v18M${a.x} ${y}H${b.x}`); gaptag.textContent = `Gap ${it().gap} cm`; gaptag.style.transform = `translate(${Math.round((a.x + b.x) / 2)}px, ${y}px) translate(-50%, -50%)`; dotl.style.transform = `translate(${l.x}px, ${l.y}px)`; dotr.style.transform = `translate(${r.x}px, ${r.y}px)`
  }
  put(w); Object.assign(window, { nooks: s }); list.forEach((i, k) => setTimeout(() => s!.ahead(i.word), 1500 + k * 250)); setTimeout(() => { if (range.value === '215' && n === 0) go() }, 1800); sign()
}
take(0); line2(1); void start()

/* The plan that stands up, and then you go inside */
const story = $('how'), caps = [...document.querySelectorAll<HTMLElement>('#caps > div')], dims = $('dims'); let h: House | null = null, building = false
function follow() {
  const r = story.getBoundingClientRect(); if (r.top < innerHeight * 1.5 && !building) { building = true; void house() } if (r.top > innerHeight || r.bottom < 0) return
  const u = clamp(-r.top / (r.height - innerHeight)), t = u * 3.35 - 0.1, k = t < 0.72 ? 0 : t < 1.5 ? 1 : t < 2.45 ? 2 : 3
  caps.forEach((c, j) => c.classList.toggle('on', j === k)); story.style.setProperty('--t', String(0.02 + u * 0.98)); story.style.setProperty('--in', String(clamp((t - 2.3) / 0.5))); h?.go(Math.min(3, t))
}
async function house() {
  const { House } = await import('./house'); try { h = new House($<HTMLCanvasElement>('house'), calm) } catch { return }
  const tags = h.marks.map((m) => { const e = document.createElement('span'), [a, b] = m.text.split('|'); e.className = m.name ? 'room' : 'tag'; e.textContent = a; if (b) { const i = document.createElement('em'); i.textContent = b; e.append(i) } dims.append(e); return e })
  h.onframe = (at) => h!.marks.forEach((m, j) => { const p = at(m.at), t = h!.progress; tags[j].style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)${m.side ? ' rotate(-90deg)' : ''}`; tags[j].classList.toggle('on', h!.drawn > 0.25 + (m.n / tags.length) * 0.7 && t < (m.name ? 0.55 : 1.15)) })
  Object.assign(window, { house: h }); follow()
}

/* Along the tape: down the page is along the wall */
const measure = $('more'), track = $('track'), rule = track.querySelector('.rule')!
for (let c = 0; c <= 530; c += 10) { const b = document.createElement('b'); b.textContent = String(c); b.style.left = `calc(18px + var(--u) * ${c})`; rule.append(b) }
const fit = () => { measure.style.height = small() ? '' : `${track.offsetWidth - innerWidth + innerHeight}px`; slide() }
function slide() { if (small()) { track.style.transform = ''; return } const r = measure.getBoundingClientRect(), far = track.offsetWidth - innerWidth; track.style.transform = `translate3d(${-clamp(-r.top, 0, far)}px, 0, 0)` }
fit(); follow(); addEventListener('resize', () => { fit(); follow() }); addEventListener('scroll', () => { follow(); slide() }, { passive: true })

/* The real one, when you ask for it */
$('start').addEventListener('click', (e) => { if (small() || ($('start') as HTMLAnchorElement).target || (e as MouseEvent).metaKey || (e as MouseEvent).ctrlKey) return; e.preventDefault(); const f = document.createElement('iframe'); f.src = ($('start') as HTMLAnchorElement).href; f.title = 'Kamer, with an example flat'; $('window').append(f); $('start').remove(); f.focus() })

/* The bar goes away while you read on, and comes back when you go up */
const nav = $('nav'); let was = scrollY; addEventListener('scroll', () => { nav.classList.toggle('up', scrollY > was && scrollY > 200); nav.classList.toggle('on', scrollY > innerHeight * 0.5); was = scrollY }, { passive: true })

/* The newest version for your computer */
type OS = 'mac' | 'windows' | 'linux'; const ua = navigator.userAgent, mine: OS | null = /iPhone|iPad|Android/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? null : /Mac/.test(ua) ? 'mac' : /Win/.test(ua) ? 'windows' : /Linux|X11/.test(ua) ? 'linux' : null, NAMES = { mac: 'Mac', windows: 'Windows', linux: 'Linux' }
const links = [...document.querySelectorAll<HTMLAnchorElement>('#systems a')], get = document.querySelector<HTMLAnchorElement>('[data-get]')!
if (mine) { links.find((a) => a.dataset.os === mine)!.classList.add('mine'); get.textContent = `Download for ${NAMES[mine]}` } else get.textContent = 'Get it for your computer'
fetch('https://api.github.com/repos/poopy-pants/kamer-app/releases/latest').then((r) => (r.ok ? r.json() : Promise.reject())).then((v: { tag_name: string; assets: { name: string; browser_download_url: string }[] }) => {
  const file = (os: OS) => { const ends = { mac: /\.dmg$/i, windows: /setup\.exe$|\.exe$|\.msi$/i, linux: /\.AppImage$/i }[os]; return v.assets.find((a) => ends.test(a.name))?.browser_download_url }
  for (const a of links) { const url = file(a.dataset.os as OS); if (url?.startsWith('https://github.com/')) { a.href = url; if (a.dataset.os === mine) get.href = url } }
  $('version').textContent = `Version ${v.tag_name.replace(/^v/, '')}, free to download.`
}).catch(() => undefined)
