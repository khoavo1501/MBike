## Mô tả
<!-- Làm gì và vì sao. Liên kết issue: Closes #... -->

## Loại thay đổi
- [ ] feat  - [ ] fix  - [ ] refactor  - [ ] docs  - [ ] chore

## Module ảnh hưởng
<!-- account / catalog / cart / order / payment / ops / inventory / pos / chat / promo / review / complaint / notify / stats / infra / docs -->

## Cách kiểm tra
<!-- Các bước để người duyệt chạy thử, tài khoản/dữ liệu cần dùng -->
1.
2.

## Ảnh chụp màn hình (nếu có thay đổi giao diện)

## Checklist
- [ ] Đã rebase lên `develop` mới nhất, không có xung đột
- [ ] Đã chạy `php artisan migrate:fresh --seed` thành công (nếu có migration)
- [ ] Đã chạy test / lint ở BE và FE
- [ ] Đã kiểm tra phân quyền (đúng vai trò mới gọi được)
- [ ] Đã cập nhật tài liệu `docs/` (API / ERD) nếu đổi hợp đồng
- [ ] Không có `.env`, khóa API, mật khẩu, file lớn trong commit
