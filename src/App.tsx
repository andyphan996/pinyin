import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { WordsProvider } from './contexts/WordsContext'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import LearnPage from './pages/LearnPage'
import PracticePage from './pages/PracticePage'
import ReviewPage from './pages/ReviewPage'
import WordsPage from './pages/WordsPage'
import ImportPage from './pages/ImportPage'
import SettingsPage from './pages/SettingsPage'
import PronunciationPage from './pages/PronunciationPage'

export default function App() {
  const { user, loading } = useAuth()
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-slate-500">Đang tải…</div>
  }
  if (!user) return <LoginPage />
  return (
    <WordsProvider key={user.id} userId={user.id} isGuest={user.isGuest}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/luyen-tap" replace />} />
          <Route path="/hoc" element={<LearnPage />} />
          <Route path="/luyen-tap" element={<PracticePage />} />
          <Route path="/on-tap" element={<ReviewPage />} />
          <Route path="/tu-vung" element={<WordsPage />} />
          <Route path="/nhap" element={<ImportPage />} />
          <Route path="/phat-am" element={<PronunciationPage />} />
          <Route path="/cai-dat" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/luyen-tap" replace />} />
        </Route>
      </Routes>
    </WordsProvider>
  )
}
