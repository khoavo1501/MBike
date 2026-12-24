import { useEffect, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import PortalShell from '../../promo/components/PortalShell.jsx'
import { catalogAdminRepository as api } from '../../../services/api/catalogAdminRepository.js'
import { errorMessage, flattenCategories } from '../catalogForms.js'

const empty = { name: '', slug: '', description: '', parent_id: '', image_url: '', logo_url: '', sort_order: 0, is_active: true }

function withoutBranch(items, id) {
  return items.filter((item) => item.id !== id).map((item) => ({
    ...item, children: withoutBranch(item.children || [], id),
  }))
}

export default function ManagerTaxonomyPage({ resource }) {
  return <Taxonomy key={resource} resource={resource} />
}

function Taxonomy({ resource }) {
  const category = resource === 'categories'
  const title = category ? 'Danh mục' : 'Thương hiệu'
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let active = true
    api.list(resource).then(
      (data) => { if (active) { setItems(data); setLoading(false) } },
      (err) => { if (active) { setError(errorMessage(err)); setLoading(false) } },
    )
    return () => { active = false }
  }, [resource, reload])
  function refresh() { setLoading(true); setError(''); setReload((n) => n + 1) }
  function edit(item = null) {
    setEditing(item)
    setForm(item ? { ...empty, ...item, parent_id: item.parent_id ?? '', image_url: item.image_url || '', logo_url: item.logo_url || '', description: item.description || '' } : { ...empty })
    setFormError(''); setOpen(true); setNotice('')
  }
  const field = (name, value) => setForm((old) => ({ ...old, [name]: value }))
  async function save(event) {
    event.preventDefault()
    setSaving(true); setFormError('')
    const payload = { name: form.name.trim(), description: form.description || null,
      ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
      ...(category ? { parent_id: form.parent_id ? Number(form.parent_id) : null, image_url: form.image_url || null,
        sort_order: Number(form.sort_order), is_active: form.is_active } : { logo_url: form.logo_url || null }) }
    try {
      await api.save(resource, editing?.id, payload)
      setOpen(false); setNotice('Đã lưu ' + title.toLowerCase() + '.'); refresh()
    } catch (err) { setFormError(errorMessage(err)) } finally { setSaving(false) }
  }
  async function remove(item) {
    if (!window.confirm('Xóa ' + item.name + '?')) return
    setError(''); setNotice('')
    try { await api.remove(resource, item.id); setNotice('Đã xóa.'); refresh() }
    catch (err) { setError(errorMessage(err)) }
  }
  const rows = (category ? flattenCategories(items) : items).filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))
  const parents = category ? flattenCategories(withoutBranch(items, editing?.id)) : []
  return <PortalShell title={'Quản lý ' + title.toLowerCase()} actions={
    <button onClick={() => edit()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-white"><Plus className="size-4" /> Tạo mới</button>
  }>
    {notice && <p role="status" className="mb-4 text-primary">{notice}</p>}
    {error && <p role="alert" className="mb-4 text-red-700">{error} <button onClick={refresh} className="underline">Tải lại</button></p>}
    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={'Tìm ' + title.toLowerCase()}
      aria-label={'Tìm ' + title.toLowerCase()} className="mb-4 w-full rounded-lg border bg-white px-3 py-2 sm:max-w-sm" />
    <div className="overflow-x-auto rounded-2xl border bg-white">
      {loading ? <p className="p-6">Đang tải…</p> : !rows.length ? <p className="p-6">Chưa có dữ liệu phù hợp.</p> :
        <table className="w-full text-left text-sm"><thead className="bg-muted"><tr><th className="p-4">Tên</th><th className="p-4">Slug</th><th className="p-4">Thao tác</th></tr></thead>
          <tbody>{rows.map((item) => <tr key={item.id} className="border-t">
            <td className="p-4 font-medium">{'— '.repeat(item.depth || 0)}{item.name}</td><td className="p-4">{item.slug}</td>
            <td className="p-4"><div className="flex gap-3">
              <button onClick={() => edit(item)} aria-label={'Sửa ' + item.name}><Pencil className="size-4" /></button>
              <button onClick={() => remove(item)} aria-label={'Xóa ' + item.name} className="text-red-700"><Trash2 className="size-4" /></button>
            </div></td>
          </tr>)}</tbody></table>}
    </div>
    {open && <div className="mt-6 rounded-2xl border bg-white p-5">
      <h2 className="mb-4 text-lg font-semibold">{editing ? 'Chỉnh sửa' : 'Tạo'} {title.toLowerCase()}</h2>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        {['name', 'slug', ...(category ? ['image_url', 'sort_order'] : ['logo_url'])].map((key) =>
          <label key={key} className="text-sm font-medium">{{ name: 'Tên', slug: 'Slug', image_url: 'URL ảnh', logo_url: 'URL logo', sort_order: 'Thứ tự' }[key]}
            <input required={key === 'name'} type={key === 'sort_order' ? 'number' : key.endsWith('_url') ? 'url' : 'text'}
              min={key === 'sort_order' ? 0 : undefined} value={form[key]} onChange={(e) => field(key, e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>)}
        {category && <label className="text-sm font-medium">Danh mục cha
          <select value={form.parent_id} onChange={(e) => field('parent_id', e.target.value)} className="mt-1 w-full rounded-lg border bg-white px-3 py-2">
            <option value="">Danh mục gốc</option>
            {parents.map((item) => <option key={item.id} value={item.id}>{'— '.repeat(item.depth)}{item.name}</option>)}
          </select></label>}
        <label className="text-sm font-medium">Mô tả
          <textarea value={form.description} onChange={(e) => field('description', e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" />
        </label>
        {category && <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_active} onChange={(e) => field('is_active', e.target.checked)} /> Đang hoạt động</label>}
        {(category ? form.image_url : form.logo_url) && <img src={category ? form.image_url : form.logo_url} alt="Xem trước" className="h-20 w-28 rounded object-contain" />}
        {formError && <p role="alert" className="text-red-700 sm:col-span-2">{formError}</p>}
        <div className="flex gap-3 sm:col-span-2">
          <button disabled={saving} className="rounded-lg bg-primary px-4 py-2 text-white disabled:opacity-50">Lưu</button>
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg border px-4 py-2">Hủy</button>
        </div>
      </form>
    </div>}
  </PortalShell>
}
