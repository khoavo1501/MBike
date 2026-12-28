const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateRegistration(values) {
  const errors = {}
  if (!values.full_name?.trim() || values.full_name.trim().length < 2) {
    errors.full_name = 'Ho va ten can co it nhat 2 ky tu.'
  }
  if (!emailPattern.test(values.email?.trim() || '')) {
    errors.email = 'Vui long nhap email hop le.'
  }
  if ((values.password || '').length < 8) {
    errors.password = 'Mat khau can co it nhat 8 ky tu.'
  }
  if (values.password !== values.password_confirmation) {
    errors.password_confirmation = 'Mat khau xac nhan chua khop.'
  }
  if (values.phone && !/^\+?[\d\s()-]{8,20}$/.test(values.phone.trim())) {
    errors.phone = 'So dien thoai khong hop le.'
  }
  return errors
}

export function validatePasswordReset(values) {
  const errors = {}
  if ((values.password || '').length < 8) {
    errors.password = 'Mat khau can co it nhat 8 ky tu.'
  }
  if (values.password !== values.password_confirmation) {
    errors.password_confirmation = 'Mat khau xac nhan chua khop.'
  }
  return errors
}
