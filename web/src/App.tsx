import { Route, Routes } from 'react-router-dom'
import { AppLayout } from './layout/AppLayout'
import { HomePage } from './features/home/HomePage'
import { SpaceDetailPage } from './features/spaceDetail/SpaceDetailPage'
import { PendingPage } from './features/pending/PendingPage'
import { NewSpace } from './pages/NewSpace'
import { SpacesPage } from './features/spaces/SpacesPage'
import { SkillsPage } from './features/skills/SkillsPage'
import './App.css'

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/spaces" element={<SpacesPage />} />
        <Route path="/spaces/new" element={<NewSpace />} />
        <Route path="/spaces/:id" element={<SpaceDetailPage />} />
        <Route path="/skills" element={<SkillsPage />} />
        <Route path="/pending" element={<PendingPage />} />
      </Route>
    </Routes>
  )
}

export default App
