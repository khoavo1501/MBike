import { useCallback, useEffect, useState } from 'react'
import { accountApi, extractApiError } from '../api/accountApi.js'

const EMPTY_FORM = {
  receiver_name: '',
  receiver_phone: '',
  province: '',
  district: '',
  ward: '',
  street: '',
  is_default: false,
}

export default function AddressBookPanel() {
  const [addresses, setAddresses] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const refreshAddresses = useCallback(async () => {
    try {
      const response = await accountApi.listAddresses()
      setAddresses(response?.data ?? [])
    } catch (err) {
      setError(extractApiError(err, 'Không thể tải danh sách địa chỉ.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const fetchInitial = async () => {
      try {
        const response = await accountApi.listAddresses()
        if (!cancelled) {
          setAddresses(response?.data ?? [])
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Không thể tải danh sách địa chỉ.'))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    fetchInitial()

    return () => {
      cancelled = true
    }
  }, [])

  const handleField = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const resetForm = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)

    try {
      if (editingId) {
        await accountApi.updateAddress(editingId, form)
        setNotice('Cập nhật địa chỉ thành công.')
      } else {
        await accountApi.createAddress(form)
        setNotice('Thêm địa chỉ mới thành công.')
      }
      resetForm()
      await refreshAddresses()
    } catch (err) {
      setError(extractApiError(err, 'Không thể lưu địa chỉ giao hàng.'))
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (address) => {
    setEditingId(address.id)
    setForm({
      receiver_name: address.receiver_name || '',
      receiver_phone: address.receiver_phone || '',
      province: address.province || '',
      district: address.district || '',
      ward: address.ward || '',
      street: address.street || '',
      is_default: Boolean(address.is_default),
    })
    setError('')
    setNotice('')
  }

  const handleSetDefault = async (id) => {
    setError('')
    setNotice('')
    try {
      await accountApi.setDefaultAddress(id)
      setNotice('Đã đặt làm địa chỉ mặc định.')
      await refreshAddresses()
    } catch (err) {
      setError(extractApiError(err, 'Không thể cập nhật địa chỉ mặc định.'))
    }
  }

  const handleDelete = async (id) => {
    setError('')
    setNotice('')
    try {
      await accountApi.deleteAddress(id)
      if (editingId === id) {
        resetForm()
      }
      setNotice('Đã xóa địa chỉ giao hàng.')
      await refreshAddresses()
    } catch (err) {
      setError(extractApiError(err, 'Không thể xóa địa chỉ.'))
    }
  }

  return (
    <div className="stack">
      {notice && <div className="account-alert account-alert--success">{notice}</div>}
      {error && <div className="account-alert account-alert--error">{error}</div>}

      <form className="stack" onSubmit={handleSubmit}>
        <h3>{editingId ? 'Cập nhật địa chỉ' : 'Thêm địa chỉ giao hàng mới'}</h3>
        <div className="form-grid">
          <label className="field">
            <span>Tên người nhận</span>
            <input
              type="text"
              value={form.receiver_name}
              onChange={handleField('receiver_name')}
              required
            />
          </label>
          <label className="field">
            <span>Số điện thoại</span>
            <input
              type="tel"
              value={form.receiver_phone}
              onChange={handleField('receiver_phone')}
              required
            />
          </label>
          <label className="field">
            <span>Tỉnh / Thành phố</span>
            <input
              type="text"
              value={form.province}
              onChange={handleField('province')}
              required
            />
          </label>
          <label className="field">
            <span>Quận / Huyện</span>
            <input
              type="text"
              value={form.district}
              onChange={handleField('district')}
              required
            />
          </label>
          <label className="field">
            <span>Phường / Xã</span>
            <input type="text" value={form.ward} onChange={handleField('ward')} required />
          </label>
          <label className="field">
            <span>Số nhà, tên đường</span>
            <input type="text" value={form.street} onChange={handleField('street')} required />
          </label>
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={form.is_default}
            onChange={handleField('is_default')}
          />
          <span>Đặt làm địa chỉ mặc định</span>
        </label>

        <div className="address-actions">
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Thêm địa chỉ'}
          </button>
          {editingId && (
            <button type="button" className="btn" onClick={resetForm}>
              Hủy sửa
            </button>
          )}
        </div>
      </form>

      <div className="stack">
        <h3>Sổ địa chỉ của tôi</h3>
        {loading ? (
          <p className="muted">Đang tải địa chỉ...</p>
        ) : addresses.length === 0 ? (
          <p className="muted">Bạn chưa có địa chỉ giao hàng nào.</p>
        ) : (
          <div className="address-grid">
            {addresses.map((address) => (
              <article
                key={address.id}
                className={`address-card ${address.is_default ? 'address-card--default' : ''}`}
              >
                <div className="account-links">
                  <strong>{address.receiver_name}</strong>
                  {address.is_default && <span className="badge">Mặc định</span>}
                </div>
                <p className="muted">{address.receiver_phone}</p>
                <p>
                  {address.street}, {address.ward}, {address.district}, {address.province}
                </p>
                <div className="address-actions">
                  <button type="button" className="btn" onClick={() => handleEdit(address)}>
                    Sửa
                  </button>
                  {!address.is_default && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => handleSetDefault(address.id)}
                    >
                      Đặt mặc định
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={() => handleDelete(address.id)}
                  >
                    Xóa
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
