import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { prepareStudioOpening } from './studioRoute'
import { restoreMeshHomes } from './model/homes/overrides'

void restoreMeshHomes().then(prepareStudioOpening).then((opening) => {
  createRoot(document.getElementById('root')!).render(<App opening={opening} />)
})
