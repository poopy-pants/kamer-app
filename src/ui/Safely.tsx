import { Component } from 'react'
import type { ReactNode } from 'react'
import { flush, useStore } from '../store'

/** If something breaks, say so and offer a way back, instead of an empty window. */
export class Safely extends Component<{ children: ReactNode }, { bad: string | null }> {
  state = { bad: null as string | null }
  static getDerivedStateFromError(e: unknown) { return { bad: e instanceof Error ? e.message : String(e) } }
  componentDidCatch(e: unknown) { console.error(e); flush() }
  render() {
    if (this.state.bad === null) return this.props.children
    const back = (undo: boolean) => { const s = useStore.getState(); if (undo) s.undo(); s.set({ view: '2d', tool: 'select', sel: null, dialog: null, carry: null }); this.setState({ bad: null }) }
    return (
      <div className="absolute inset-0 grid place-items-center p-6"><div className="glass max-w-[400px] rounded-[28px] p-6">
        <h1 className="text-[20px] font-semibold">Kamer tripped over something</h1>
        <p className="mt-2 text-soft">Your plan is saved. Carry on, or undo the last change if this keeps happening.</p>
        <p className="mt-3 break-words text-[12px] text-muted">{this.state.bad}</p>
        <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={() => back(true)}>Undo and carry on</button><button className="btn main" onClick={() => back(false)}>Carry on</button></div>
      </div></div>
    )
  }
}
