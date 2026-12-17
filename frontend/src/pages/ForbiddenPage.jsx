import { Link } from 'react-router-dom'

export default function ForbiddenPage() {
  return (
    <section className="stack narrow">
      <h1>403</h1>
      <p className="muted">Bạn không có quyền truy cập trang này.</p>
      <Link className="btn" to="/">
        Về trang chủ
      </Link>
    </section>
  )
}
