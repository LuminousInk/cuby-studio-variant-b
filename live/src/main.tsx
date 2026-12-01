import { createRoot } from 'react-dom/client'
import { App, prepareStudioOpening } from './ui/App'
import { restoreMeshHomes } from './model/homes/overrides'

void restoreMeshHomes().then(() => {
  const opening = prepareStudioOpening()
  createRoot(document.getElementById('root')!).render(<App opening={opening} />)
})
