import { isDesktop } from '../services/files'

/** esc: the browser let go because Esc was pressed. away: you went to another window. fail: it can't be held after all. */
export type Lost = 'esc' | 'away' | 'fail'
type Move = (dx: number, dy: number) => void
const big = (n: number) => Math.max(-250, Math.min(250, n))
/** Is there a mouse to hold, and not just a finger? */
export const hasMouse = () => matchMedia('(hover: hover) and (pointer: fine)').matches

/** Keeps the mouse in the window and passes on how far it moves. Gives back what lets it go again, or null when that can't be done here. */
export async function holdMouse(el: HTMLElement, move: Move, lost: (why: Lost) => void): Promise<(() => void) | null> {
  // a Mac app's page isn't allowed to lock the mouse, so there it's put back in the middle whenever it gets near a side
  if (isDesktop && navigator.userAgent.includes('Mac')) return centred(move, lost)
  return (await locked(el, move, lost)) ?? (isDesktop ? centred(move, lost) : null)
}

function locked(el: HTMLElement, move: Move, lost: (why: Lost) => void): Promise<(() => void) | null> {
  if (!el.requestPointerLock) return Promise.resolve(null)
  return new Promise((done) => {
    let on = false, over = false
    const go = (e: MouseEvent) => move(big(e.movementX), big(e.movementY))
    const stop = () => { over = true; clearTimeout(late); document.removeEventListener('pointerlockchange', change); document.removeEventListener('pointerlockerror', no); window.removeEventListener('mousemove', go, true); if (document.pointerLockElement === el) document.exitPointerLock() }
    const no = () => { if (!on && !over) { stop(); done(null) } }
    const change = () => {
      if (document.pointerLockElement === el) { if (on) return; on = true; clearTimeout(late); window.addEventListener('mousemove', go, true); done(stop) }
      else if (on && !over) { stop(); lost(document.hasFocus() ? 'esc' : 'away') }
    }
    const late = setTimeout(no, 700)
    document.addEventListener('pointerlockchange', change); document.addEventListener('pointerlockerror', no)
    try { void Promise.resolve(el.requestPointerLock() as unknown).catch(no) } catch { no() }
  })
}

async function centred(move: Move, lost: (why: Lost) => void): Promise<(() => void) | null> {
  const { getCurrentWindow, LogicalPosition } = await import('@tauri-apps/api/window')
  const middle = () => ({ x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2) }), far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
  let last: { x: number; y: number } | null = null, aim: { x: number; y: number } | null = null, sent = 0
  const put = () => { aim = middle(); sent = performance.now(); return getCurrentWindow().setCursorPosition(new LogicalPosition(aim.x, aim.y)) }
  try { await put() } catch { return null }
  const again = () => { if (!aim || performance.now() - sent > 150) put().catch(() => { stop(); lost('fail') }) }
  const go = (e: MouseEvent) => {
    const p = { x: e.clientX, y: e.clientY }
    // the jump back to the middle isn't you looking round
    if (!last || (aim && far(p, aim) < far(p, last))) { if (last || far(p, aim ?? p) < 60) aim = null; last = p; return }
    move(p.x - last.x, p.y - last.y); last = p
    const m = middle(); if (Math.abs(p.x - m.x) > innerWidth * 0.28 || Math.abs(p.y - m.y) > innerHeight * 0.28) again()
  }
  const blur = () => { stop(); lost('away') }
  const stop = () => { window.removeEventListener('mousemove', go, true); window.removeEventListener('blur', blur); document.documentElement.removeEventListener('mouseleave', again) }
  window.addEventListener('mousemove', go, true); window.addEventListener('blur', blur); document.documentElement.addEventListener('mouseleave', again)
  return stop
}
