import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <section className="stack narrow">
      <h1>404</h1>
      <p className="muted">Không tìm thấy trang.</p>
      <Link className="btn" to="/">
        Về trang chủ
      </Link>
    </section>
  )
}
