import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { Zap, LayoutDashboard, Trophy, Bell, LogOut, Settings } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useState, useEffect, useRef } from 'react'
import { api } from '../api/client'
import { Notification } from '../types'
import { formatDistanceToNow } from '../utils/time'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const notifRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    loadNotifications()
    const interval = setInterval(loadNotifications, 30_000) // poll every 30s
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  async function loadNotifications() {
    try {
      const data = await api.notifications.list()
      setNotifications(data.notifications)
      setUnreadCount(data.unreadCount)
    } catch { /* ignore */ }
  }

  async function markRead(id: string) {
    await api.notifications.markRead(id)
    setNotifications((ns) => ns.map((n) => n.id === id ? { ...n, read: true } : n))
    setUnreadCount((c) => Math.max(0, c - 1))
  }

  async function markAllRead() {
    await api.notifications.markAllRead()
    setNotifications((ns) => ns.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
  }

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-brand-600/20 text-brand-400'
        : 'text-[#8a8aa0] hover:text-[#f0f0f4] hover:bg-white/5'
    }`

  return (
    <div className="min-h-screen bg-[#0d0d10] flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#0d0d10]/90 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-6">
          {/* Logo */}
          <NavLink to="/" className="flex items-center gap-1.5 font-semibold text-white">
            <Zap size={18} className="text-brand-500" />
            <span>FloorCast</span>
          </NavLink>

          {/* Nav links */}
          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={navLinkClass}>
              <LayoutDashboard size={15} />
              Feed
            </NavLink>
            <NavLink to="/leaderboard" className={navLinkClass}>
              <Trophy size={15} />
              Leaderboard
            </NavLink>
            {user?.role === 'ADMIN' && (
              <NavLink to="/admin" className={navLinkClass}>
                <Settings size={15} />
                Admin
              </NavLink>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {/* Points badge */}
            {user && (
              <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-brand-600/15 text-brand-400 border border-brand-600/30">
                {user.participationPoints} pts
              </span>
            )}

            {/* Notification bell */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative w-8 h-8 flex items-center justify-center rounded-lg text-[#8a8aa0] hover:text-white hover:bg-white/5 transition-colors"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-4 h-4 flex items-center justify-center text-[9px] font-bold bg-brand-500 text-white rounded-full">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-10 w-80 bg-[#16161c] border border-white/[0.09] rounded-xl shadow-2xl overflow-hidden z-50">
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07]">
                    <span className="text-sm font-semibold">Notifications</span>
                    {unreadCount > 0 && (
                      <button onClick={markAllRead} className="text-xs text-brand-400 hover:text-brand-300">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-sm text-[#8a8aa0] text-center py-6">No notifications</p>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            markRead(n.id)
                            if (n.predictionId) navigate(`/predictions/${n.predictionId}`)
                            setNotifOpen(false)
                          }}
                          className={`w-full text-left px-4 py-2.5 hover:bg-white/5 transition-colors border-b border-white/[0.05] last:border-0 ${!n.read ? 'bg-brand-600/5' : ''}`}
                        >
                          <div className="flex items-start gap-2">
                            {!n.read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 flex-shrink-0" />}
                            <div className={!n.read ? '' : 'ml-3.5'}>
                              <p className="text-xs font-medium text-[#f0f0f4] truncate">
                                {n.prediction?.title ?? 'Prediction'}
                              </p>
                              <p className="text-[11px] text-[#8a8aa0] mt-0.5">
                                {n.type === 'NEW_PREDICTION' && 'New prediction posted'}
                                {n.type === 'CLOSING_SOON' && 'Closing soon'}
                                {n.type === 'RESULT' && 'Results are in'}
                                {' · '}
                                {formatDistanceToNow(new Date(n.createdAt))}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User menu */}
            {user && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigate(`/profile/${user.id}`)}
                  className="flex items-center gap-2 text-sm text-[#8a8aa0] hover:text-white transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-brand-600/40 flex items-center justify-center text-xs font-semibold text-brand-300">
                    {user.name.slice(0, 2).toUpperCase()}
                  </div>
                </button>
                <button
                  onClick={handleLogout}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-[#8a8aa0] hover:text-white hover:bg-white/5 transition-colors"
                  title="Sign out"
                >
                  <LogOut size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Page content */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
