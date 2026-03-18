import { Link } from 'react-router-dom'
import { List, Tag, ScrollText, Bot, Settings } from 'lucide-react'

const LINKS = [
  { to: '/admin/predictions', icon: List, label: 'Predictions', desc: 'Create, close, reopen, resolve' },
  { to: '/admin/categories', icon: Tag, label: 'Categories', desc: 'Manage prediction categories' },
  { to: '/admin/ai', icon: Bot, label: 'AI Assistant', desc: 'Draft predictions & approve AI queue' },
  { to: '/admin/audit-log', icon: ScrollText, label: 'Audit Log', desc: 'All admin + AI actions' },
]

export default function AdminDashboard() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Settings size={18} className="text-brand-400" />
        <h1 className="text-xl font-bold">Admin</h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {LINKS.map((l) => (
          <Link key={l.to} to={l.to} className="bg-[#16161c] border border-white/[0.07] rounded-xl p-4 hover:border-white/[0.14] hover:bg-[#1a1a22] transition-all group">
            <l.icon size={18} className="text-brand-400 mb-2" />
            <p className="text-sm font-semibold group-hover:text-white transition-colors">{l.label}</p>
            <p className="text-xs text-[#55556a] mt-0.5">{l.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
