import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { restoreMeshHomes } from './model/homes/overrides'

void restoreMeshHomes().then(() => createRoot(document.getElementById('root')!).render(<App />))
