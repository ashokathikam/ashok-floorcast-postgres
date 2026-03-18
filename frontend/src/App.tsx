import { useState, useEffect, useCallback } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthContext } from './hooks/useAuth'
import { api, clearTokens } from './api/client'
import { User } from './types'

import Layout from './components/Layout'
import Login from './pages/Login'
import Register from './pages/Register'
import Feed from './pages/Feed'
import PredictionDetail from './pages/PredictionDetail'
import Leaderboard from './pages/Leaderboard'
import Profile from './pages/Profile'
import AdminDashboard from './pages/admin/Dashboard'
import AdminPredictions from './pages/admin/Predictions'
import AdminCategories from './pages/admin/Categories'
import AdminAuditLog from './pages/admin/AuditLog'
import AdminAI from './pages/admin/AI'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('fc_access')
    if (!token) { setLoading(false); return }
    api.auth.me()
      .then((u) => setUser(u))
      .catch(() => clearTokens())
      .finally(() => setLoading(false))
  }, [])

  const logout = useCallback(() => {
    clearTokens()
    setUser(null)
  }, [])

  const updatePoints = useCallback((pts: number) => {
    setUser((u) => u ? { ...u, participationPoints: pts } : u)
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0d0d10] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <AuthContext.Provider value={{ user, setUser, logout, updatePoints }}>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register />} />

          {/* Protected */}
          <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
            <Route index element={<Feed />} />
            <Route path="/predictions/:id" element={<PredictionDetail />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/profile/:id" element={<Profile />} />

            {/* Admin */}
            <Route path="/admin" element={user?.role === 'ADMIN' ? <AdminDashboard /> : <Navigate to="/" replace />} />
            <Route path="/admin/predictions" element={user?.role === 'ADMIN' ? <AdminPredictions /> : <Navigate to="/" replace />} />
            <Route path="/admin/categories" element={user?.role === 'ADMIN' ? <AdminCategories /> : <Navigate to="/" replace />} />
            <Route path="/admin/audit-log" element={user?.role === 'ADMIN' ? <AdminAuditLog /> : <Navigate to="/" replace />} />
            <Route path="/admin/ai" element={user?.role === 'ADMIN' ? <AdminAI /> : <Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  )
}
