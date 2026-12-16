# MBike — Frontend

Frontend của dự án **MBike** (website bán xe đạp), được dựng bằng:

- **React 19** + **Vite 8**
- **Tailwind CSS v4**
- **shadcn/ui** (style `base-nova`, nền tảng Base UI)

## Cấu trúc

```
FE/
├─ public/            # Tài nguyên tĩnh
├─ src/
│  ├─ components/ui/  # Các component shadcn/ui
│  ├─ lib/            # Tiện ích (utils, highlighter)
│  └─ hooks/          # Custom hooks
├─ components.json    # Cấu hình shadcn
├─ jsconfig.json      # Alias "@/*" -> "./src/*"
└─ vite.config.js     # Cấu hình Vite (+ alias "@")
```

## Yêu cầu

- Node.js >= 20.19 (khuyến nghị 22+)

## Các lệnh

| Lệnh              | Mô tả                        |
| ----------------- | ---------------------------- |
| `npm install`     | Cài đặt dependencies         |
| `npm run dev`     | Chạy dev server (Vite HMR)   |
| `npm run build`   | Build cho production (`dist/`) |
| `npm run preview` | Xem thử bản build production |
| `npm run lint`    | Kiểm tra code với ESLint     |

