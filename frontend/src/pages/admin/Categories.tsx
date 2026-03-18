import { useState, useEffect } from 'react'
import { Trash2, Plus } from 'lucide-react'
import { api } from '../../api/client'
import { Category } from '../../types'

export default function AdminCategories() {
  const [categories, setCategories] = useState<Category[]>([])
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    api.admin.getCategories().then((d) => setCategories(d.categories)).catch(() => {})
  }

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    try { await api.admin.createCategory(name.trim()); setName(''); load() }
    catch (err: any) { alert(err.message) }
    finally { setLoading(false) }
  }

  async function remove(id: string) {
    if (!confirm('Delete this category?')) return
    try { await api.admin.deleteCategory(id); load() }
    catch (err: any) { alert(err.message) }
  }

  return (
    <div>
      <h1 className="text-xl font-bold mb-5">Categories</h1>

      <form onSubmit={create} className="flex gap-2 mb-5">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" className="flex-1 px-3 py-2 bg-[#16161c] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500" />
        <button type="submit" disabled={loading} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 hover:bg-brand-500 text-white text-sm rounded-lg font-medium disabled:opacity-50">
          <Plus size={14} /> Add
        </button>
      </form>

      <div className="space-y-2">
        {categories.map((c) => (
          <div key={c.id} className="flex items-center justify-between bg-[#16161c] border border-white/[0.07] rounded-xl px-4 py-2.5">
            <span className="text-sm font-medium">{c.name}</span>
            <button onClick={() => remove(c.id)} className="text-red-400/60 hover:text-red-400 transition-colors">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
