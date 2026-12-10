# 🌍 TravelViet — Hệ Thống Đặt Tour Du Lịch Trực Tuyến

**TravelViet** là ứng dụng web đặt tour du lịch trực tuyến xây dựng trên nền tảng **ASP.NET Core Web API**, **Entity Framework Core**, **SQL Server** và **React (Vite)**. Hệ thống hỗ trợ đặt tour cố định lẫn tour khách đoàn, tích hợp chương trình hạng thành viên, mã khuyến mãi, thanh toán linh hoạt và trợ lý tư vấn du lịch AI.

---

## ✨ Tính năng nổi bật

### 1. Dành cho Khách hàng
- **Khám phá & lọc tour thông minh:** Phân tách rõ **Tour cố định** (khởi hành theo lịch có sẵn, hiển thị số chỗ còn lại) và **Tour khách đoàn** (từ 10 khách, tự chọn ngày khởi hành riêng); hỗ trợ lọc theo trong nước/nước ngoài, khoảng giá, thời lượng, sắp xếp giá/ưu đãi, chỉ còn chỗ và đang giảm giá.
- **Chi tiết tour & đặt vé trực tuyến:** Xem lịch trình, thư viện ảnh, đánh giá sao từ khách đã đi; tính giá tự động theo số lượng người lớn/trẻ em, chiết khấu theo hạng thành viên và áp dụng mã khuyến mãi.
- **Thanh toán & quản lý đơn đặt:** Hỗ trợ đặt cọc **50%** hoặc thanh toán **100%**; theo dõi chuyến đi sắp khởi hành, hủy đơn (tự động chuyển trạng thái **Chờ hoàn tiền** nếu đã thanh toán/cọc) và gửi đánh giá sau khi hoàn thành tour.
- **Trợ lý AI tư vấn du lịch:** Gợi ý tour phù hợp theo điểm đến, thời lượng, ngân sách, hình thức đi đoàn và thông tin khuyến mãi đang hiệu lực dựa trên dữ liệu thực tế của hệ thống.

### 2. Dành cho Quản trị viên (`/admin`)
- **Quản lý tour:** Thêm/sửa thông tin tour, địa điểm, ảnh bìa, thư viện ảnh phụ, hạn chót đăng ký và **Ẩn / Hiện** tour (xóa mềm) mà không ảnh hưởng lịch sử đơn đặt hay thống kê doanh thu.
- **Quản lý khuyến mãi:** Tạo và quản lý mã giảm giá theo phần trăm hoặc số tiền cố định, đơn tối thiểu, số lượt sử dụng, hạn hiệu lực và đối tượng hạng thành viên áp dụng.
- **Quản lý người dùng & hạng thành viên:** Cấu hình các mốc hạng thành viên (`Đồng`, `Bạc`, `Vàng`, `Bạch Kim`...), tự động tính tổng chi tiêu của từng khách hàng, tìm kiếm/lọc theo tên, vai trò, hạng, trạng thái khóa và hỗ trợ khóa/mở khóa hoặc đặt lại mật khẩu.
- **Quản lý đơn đặt & hoàn tiền:** Duyệt đơn đặt tour, xác nhận thanh toán và xử lý hoàn tiền cho các đơn hủy đã cọc/thanh toán.
- **Thống kê doanh thu:** Tổng hợp doanh thu thực tế, số lượng đơn đặt và hiệu quả kinh doanh.

---

## 🛠️ Công nghệ sử dụng

| Thành phần | Công nghệ |
| :--- | :--- |
| **Backend** | ASP.NET Core Web API (.NET), Entity Framework Core |
| **Frontend** | React, React Router, Axios, Vite |
| **Cơ sở dữ liệu** | Microsoft SQL Server |
| **Trợ lý AI** | Groq API (`openai/gpt-oss-20b`) tích hợp dữ liệu tour & khuyến mãi nội bộ |

---

## 📂 Cấu trúc thư mục

```text
TravelViet/
├── Controllers/             # Các API Controller (Auth, Tours, Bookings, Promotions, MembershipTiers, Ai, Upload...)
├── Data/                    # TravelVietDbContext (Entity Framework Core)
├── Models/                  # Các lớp thực thể ánh xạ cơ sở dữ liệu
├── wwwroot/                 # Thư mục lưu trữ tệp tĩnh & hình ảnh tải lên
├── Program.cs               # Cấu hình dịch vụ, CORS, Swagger và pipeline ứng dụng
├── appsettings.json         # Cấu hình kết nối SQL Server, SMTP và Groq API
└── travelviet-frontend/     # Mã nguồn giao diện React (Vite)
    └── src/
        ├── api/             # Cấu hình Axios gọi API Backend
        ├── components/      # Navbar, AiChatWidget và các tab quản trị (AdminToursTab, AdminUsersTab...)
        └── pages/           # HomePage, TourDetailPage, MyBookingsPage, ProfilePage, AuthPage, AdminPage
