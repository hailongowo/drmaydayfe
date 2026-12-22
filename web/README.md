# DrMayDay · Web Application cho Bác sĩ

Ứng dụng web dành riêng cho bác sĩ phòng khám chuyên đề Mày đay, được tách từ ứng dụng di động `mobile/` và xây dựng theo mẫu giao diện [docs/giao_dien_bac_si.html](../docs/giao_dien_bac_si.html) cùng quy tắc thiết kế [docs/DrMayDay-Mobile-UI.html](../docs/DrMayDay-Mobile-UI.html).

## Cài đặt và chạy

```bash
cd web
cp .env.example .env
npm install
npm run dev
```

Mặc định ứng dụng chạy tại `http://localhost:5173` và gọi backend API tại `VITE_API_BASE_URL` (mặc định `http://localhost:8080`, đã được backend CORS cho phép với `http://localhost:*`).

## Kiểm tra build & test

```bash
npm run typecheck
npm run build
npm test
```
