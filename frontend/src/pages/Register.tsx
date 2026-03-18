import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Zap } from 'lucide-react'
import { api, setTokens } from '../api/client'
import { useAuth } from '../hooks/useAuth'

export default function Register() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { setUser } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) { setError('Password must be at least 8 characters'); return }
    setError('')
    setLoading(true)
    try {
      const data = await api.auth.register({ name, email, password })
      setTokens(data.accessToken, data.refreshToken)
      setUser(data.user)
      navigate('/')
    } catch (err: any) {
      setError(err.message ?? 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0d0d10] flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 justify-center mb-8">
          <Zap size={22} className="text-brand-500" />
          <span className="text-xl font-bold">FloorCast</span>
        </div>

        <div className="bg-[#16161c] border border-white/[0.08] rounded-2xl p-6">
          <h1 className="text-lg font-semibold mb-1">Create account</h1>
          <p className="text-sm text-[#8a8aa0] mb-6">You start with 100 participation points per week.</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#8a8aa0] mb-1.5 uppercase tracking-wide">Name</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 bg-[#0d0d10] border border-white/[0.12] rounded-lg text-sm focus:outline-none focus:border-brand-500 transition-colors" placeholder="Your name" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8a8aa0] mb-1.5 uppercase tracking-wide">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2.5 bg-[#0d0d10] border border-white/[0.12] rounded-lg text-sm focus:outline-none focus:border-brand-500 transition-colors" placeholder="you@company.com" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8a8aa0] mb-1.5 uppercase tracking-wide">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2.5 bg-[#0d0d10] border border-white/[0.12] rounded-lg text-sm focus:outline-none focus:border-brand-500 transition-colors" placeholder="Min. 8 characters" required />
            </div>

            {error && <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

            <button type="submit" disabled={loading} className="w-full py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold text-sm rounded-lg transition-colors">
              {loading ? 'Creating…' : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-xs text-[#55556a] mt-5">
            Already have an account?{' '}
            <Link to="/login" className="text-brand-400 hover:text-brand-300">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
