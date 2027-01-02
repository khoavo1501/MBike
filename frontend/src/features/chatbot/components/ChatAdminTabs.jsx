import { NavLink } from 'react-router-dom'

const TABS = [
  ['/manager/chat/knowledge', 'Tài liệu tri thức'],
  ['/manager/chat/unanswered', 'Câu hỏi chưa trả lời'],
  ['/manager/chat/logs', 'Lịch sử hội thoại'],
]

export default function ChatAdminTabs() {
  return (
    <nav aria-label="Khu vực quản lý chatbot" className="mb-4 flex flex-wrap gap-2">
      {TABS.map(([to, label]) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `rounded-lg border px-3 py-2 text-sm font-medium transition ${
              isActive
                ? 'border-primary bg-primary text-white'
                : 'bg-white text-muted-foreground hover:bg-slate-50'
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
