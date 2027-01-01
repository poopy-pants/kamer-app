import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Safely } from './ui/Safely'
import './index.css'
import { isDesktop } from './services/files'
import { examplePlan } from './model/plans'
import { setSplit, useStore } from './store'

// The website opens it with ?example: the example flat straight away, on the plan and in 3D, without the tutorial. Never over a plan of your own.
if (!isDesktop && location.search.startsWith('?example') && useStore.getState().dialog === 'new') { localStorage.setItem('kamer:toured', '1'); useStore.getState().load(examplePlan()); setSplit(innerWidth > 900) }
createRoot(document.getElementById('root')!).render(<Safely><App /></Safely>)
