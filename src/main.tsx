import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Safely } from './ui/Safely'
import './index.css'
createRoot(document.getElementById('root')!).render(<Safely><App /></Safely>)
