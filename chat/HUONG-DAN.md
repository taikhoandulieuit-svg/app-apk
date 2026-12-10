# Chat Công Ty: hướng dẫn cài đặt (làm một lần, khoảng 15 phút)

## 1. Tạo project Firebase
1. Vào https://console.firebase.google.com, đăng nhập bằng tài khoản Google của công ty.
2. **Create a project**, đặt tên (vd `chat-congty`), tắt Google Analytics, bấm **Create**.

## 2. Bật 2 dịch vụ
- **Build > Authentication > Get started > Sign-in method > Email/Password > Enable > Save.**
- **Build > Firestore Database > Create database**, chọn vùng `asia-southeast1` (Singapore), chọn **Production mode**.
  Sau đó mở tab **Rules**, xóa hết nội dung cũ, dán toàn bộ file `chat/firestore.rules`, bấm **Publish**.

## 3. Lấy thông tin điền vào app
1. **Project settings** (bánh răng) > **General** > cuộn xuống **Your apps** > biểu tượng **</>** (Web) > đặt tên bất kỳ > **Register app** (không cần Hosting).
2. Chép 4 giá trị `apiKey`, `authDomain`, `projectId`, `appId` vào file `chat/src/main/assets/firebase-config.js` (sửa ngay trên GitHub bằng biểu tượng bút chì), rồi **Commit**. GitHub sẽ tự build lại APK.

## 4. Tạo quản lý đầu tiên
1. Cài app, **Đăng ký** bằng số điện thoại của bạn.
2. Vào Firebase Console > **Firestore Database > Data > users**, mở tài khoản vừa tạo, sửa `approved` thành `true` và `role` thành `admin`.
3. Mở lại app. Từ đây bạn duyệt người khác ngay trong app (nút **Quản lý**).

## Cách dùng
- Nhân viên cài APK, đăng ký, báo quản lý duyệt.
- Quản lý tạo thêm nhóm (Tổ 2, Nhà máy, Thông báo…). Nhóm **Cả công ty** tự có.
- Bấm vào tin nhắn của mình để xóa. Quản lý xóa được mọi tin.

## Giới hạn của bản này
- **Không có thông báo đẩy khi app đã đóng.** App chỉ báo tin mới (số tin chưa đọc, âm báo, banner, thông báo trình duyệt trên máy tính) khi đang mở, kể cả ở nền trên máy tính. (Thông báo đẩy thật cần thêm bước riêng và gói Firebase trả phí.)
- Chỉ gửi **ảnh** (tự thu nhỏ), chưa gửi file PDF/Excel. Chưa có chat riêng 1-1, chưa gọi điện.
- Quên mật khẩu: quản lý phải xóa tài khoản đó trong Firebase Console (Authentication > Users) và Firestore (users), người đó đăng ký lại.
- Gói miễn phí của Firebase (Spark) đủ cho 30–50 người nhắn tin bình thường. Nếu vượt hạn mức trong ngày, app sẽ báo lỗi cho đến hôm sau.

## Gọi thoại / gọi video
- Trong phòng chat bấm 📞 (thoại) hoặc 🎥 (video). App tạo một phòng họp riêng trên Jitsi Meet (miễn phí) và gửi nút **Tham gia cuộc gọi** vào nhóm.
- Người nhận phải mở app mới thấy lời mời (chưa có thông báo đẩy), nên hãy nhắn hoặc nhắc trước khi gọi.
- Trên điện thoại nên cài thêm app **Jitsi Meet** (miễn phí, trên Google Play và App Store) để tham gia mượt hơn. Máy tính chỉ cần trình duyệt.
- Chỉ link của meet.jit.si mới thành nút bấm; link khác trong tin nhắn vẫn là chữ thường.
- Không gửi link cuộc gọi ra ngoài công ty: ai có link đều vào được.
