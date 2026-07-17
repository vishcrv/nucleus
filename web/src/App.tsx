import { Route, RouterProvider, createBrowserRouter, createRoutesFromElements } from 'react-router-dom'
import { AppLayout } from './layout/AppLayout'
import { HomePage } from './features/home/HomePage'
import { SpaceDetailPage } from './features/spaceDetail/SpaceDetailPage'
import { PendingPage } from './features/pending/PendingPage'
import { NewSpace } from './pages/NewSpace'
import { SpacesPage } from './features/spaces/SpacesPage'
import { SkillsPage } from './features/skills/SkillsPage'
import { NotFoundPage } from './features/notFound/NotFoundPage'
import './App.css'

// A data router (rather than plain <BrowserRouter>) is required for React
// Router's built-in `viewTransition` support (see lib/routeTransition.ts).
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<AppLayout />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/spaces" element={<SpacesPage />} />
      <Route path="/spaces/new" element={<NewSpace />} />
      <Route path="/spaces/:id" element={<SpaceDetailPage />} />
      <Route path="/skills" element={<SkillsPage />} />
      <Route path="/pending" element={<PendingPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>,
  ),
)

function App() {
  return <RouterProvider router={router} />
}

export default App
