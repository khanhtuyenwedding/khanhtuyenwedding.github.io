# Thiệp cưới online

Trang thiệp (React, chạy tĩnh trên GitHub Pages) + API nhỏ lưu RSVP, lời chúc và nội dung thiệp vào một file JSON (chạy trên VPS).

## Chạy trên máy

```bash
npm install
cp .env.example .env      # rồi đổi ADMIN_PASSWORD
npm run server            # API ở http://localhost:8787
npm run dev               # trang thiệp ở http://localhost:5173 (tự proxy /api sang API)
```

- Thiệp: `http://localhost:5173/` — Admin: `http://localhost:5173/#/admin`
- Test API: `npm test`

## Sửa nội dung

- **Chữ, ngày giờ, tài khoản mừng cưới, màu dress code:** vào `#/admin` → tab *Nội dung thiệp* → Lưu.
  Nội dung mặc định (hiện khi API chưa có dữ liệu hoặc API sập) nằm ở `defaultContent` trong `src/lib.ts` — nên sửa cả ở đây cho khớp.
- **Ảnh, nhạc:** bỏ file vào `public/images/` (hoặc `public/`) rồi nhập đường dẫn (vd `images/anh-1.jpg`, `music.mp3`) trong admin.
- **Nhạc nền:** mặc định là `public/music.wav` (Canon in D tiếng hộp nhạc, tự tổng hợp). Nhạc tự bật khi khách chạm mở phong bì, có nút bật/tắt ở góc phải trên. Đổi bài: bỏ file mp3 vào `public/` rồi sửa ô *Nhạc nền* trong admin.
- **Lượt xem:** hiện ở góc trên trang admin. Mỗi tab mở thiệp tính 1 lượt, tải lại trang không tính thêm. Khách mở bằng link mời riêng thì tab *Link mời* hiện "Đã xem N lần" kèm lần mở gần nhất.
- **Danh sách khách và "đã mời":** lưu trên server nên mở admin ở máy nào cũng thấy như nhau. Gõ tên xong bấm ra ngoài ô là lưu; nếu máy khác vừa sửa thì trang báo tải lại thay vì ghi đè.
- **Tải danh sách khách:** tab *Khách mời* → *Tải file Excel (.xlsx)*.
- **Link mời riêng từng khách:** `#/admin` → tab *Link mời* → dán danh sách tên (mỗi dòng một tên) → sao chép link từng người. Link có dạng `…/?to=Tên khách`: thiệp hiện "Trân trọng kính mời …" trên bìa và điền sẵn tên vào form xác nhận. Link chung (không có `?to=`) vẫn dùng bình thường.
- **Bản thiệp nhà gái:** thêm `?nha=gai` vào link (hoặc chọn "Nhà gái" ở tab *Link mời*): tên cô dâu và nhà gái đứng trước, "lễ vu quy" thay "lễ thành hôn", tông hồng. Ngày giờ lễ vu quy, tiệc và địa điểm của nhà gái nằm ở `brideContent` trong `src/lib.ts` (chưa sửa được trong admin); các phần còn lại dùng chung với bản nhà trai.
- **Link riêng của nhà gái:** `https://tuyenkhanhwedding.github.io/` là cùng mã nguồn này ở repo `tuyenkhanhwedding/tuyenkhanhwedding.github.io`, mở ra mặc định là bản nhà gái (`?nha=trai` để xem bản nhà trai). `git push origin main` đẩy lên cả hai repo (origin có hai push URL). API nhận nhiều trang: `CORS_ORIGIN` liệt kê các địa chỉ cách nhau bằng dấu phẩy.
- **Tiêu đề/ảnh khi chia sẻ link (Zalo, Facebook):** sửa tay các thẻ `<title>` và `og:*` trong `index.html`.

## Deploy

**1. API trên VPS** (cần Node ≥ 20, không cần `npm install` — server không dùng thư viện ngoài):

```bash
# chép thư mục server/ lên VPS, rồi:
ADMIN_PASSWORD='mat-khau-manh' CORS_ORIGIN='https://<user>.github.io' TRUST_PROXY=1 node server/server.mjs
```

Chạy nền bằng systemd/pm2. Dữ liệu nằm ở `server/db.json` — sao lưu file này là đủ.

GitHub Pages chạy HTTPS nên API **bắt buộc phải có HTTPS**: trỏ một (sub)domain về VPS và đặt Caddy/nginx phía trước cổng 8787. Ví dụ Caddyfile:

```
api.ten-mien.com {
    reverse_proxy localhost:8787
}
```

**2. Trang thiệp trên GitHub Pages:**

1. Đẩy code lên GitHub (nhánh `main`).
2. Repo → Settings → Pages → Source: **GitHub Actions**.
3. Repo → Settings → Secrets and variables → Actions → tab **Variables** → thêm `VITE_API_URL` = `https://api.ten-mien.com`.
4. Mỗi lần push lên `main`, workflow `.github/workflows/deploy.yml` tự test, build và deploy.

Trang sẽ ở `https://<user>.github.io/<repo>/`, admin ở `https://<user>.github.io/<repo>/#/admin`.
