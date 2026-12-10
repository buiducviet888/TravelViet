using System.Net;
using System.Net.Mail;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TravelViet.Data;
using TravelViet.Models;

namespace TravelViet.Controllers;

[Route("api/[controller]")]
[ApiController]
public class BookingsController : ControllerBase
{
    private readonly TravelVietDbContext _context;
    private readonly IConfiguration _config;
    private readonly ILogger<BookingsController> _logger;

    public BookingsController(
        TravelVietDbContext context,
        IConfiguration config,
        ILogger<BookingsController> logger)
    {
        _context = context;
        _config = config;
        _logger = logger;
    }

    public record CreateBookingRequest(
        int MaNguoiDung,
        int MaTour,
        DateOnly NgayDi,
        int SoNguoiLon,
        int SoTreEm,
        string? MaCodeKhuyenMai,
        string? HinhThucThanhToan,    // "ToanBo" | "DatCoc50" | "ThanhToanSau"
        string? PhuongThucThanhToan,  // "Chuyển khoản QR" | "Ví MoMo / VNPay" | "Thẻ ngân hàng" | "Tại văn phòng"
        string? LoaiDat = "CoDinh"    // "CoDinh" | "KhachDoan"
    );

    public record UpdateStatusRequest(string TrangThaiDon, string TrangThaiThanhToan);

    private (string Host, int Port, string SenderEmail, string SenderName, string AppPassword)? GetSmtpConfig()
    {
        var host = _config["SmtpSettings:Host"] ?? "smtp.gmail.com";
        var portStr = _config["SmtpSettings:Port"] ?? "587";
        var senderEmail = _config["SmtpSettings:SenderEmail"]?.Trim();
        var senderName = _config["SmtpSettings:SenderName"]?.Trim() ?? "TravelViet";
        var appPassword = _config["SmtpSettings:AppPassword"]?.Replace(" ", "").Trim();

        if (string.IsNullOrWhiteSpace(senderEmail) || string.IsNullOrWhiteSpace(appPassword))
            return null;

        int port = int.TryParse(portStr, out var p) ? p : 587;
        return (host, port, senderEmail, senderName, appPassword);
    }

    private async Task SendEmailAsync(string toEmail, string subject, string bodyText)
    {
        if (string.IsNullOrWhiteSpace(toEmail)) return;
        var smtp = GetSmtpConfig();
        if (smtp == null) return;

        using var message = new MailMessage
        {
            From = new MailAddress(smtp.Value.SenderEmail, smtp.Value.SenderName),
            Subject = subject,
            Body = bodyText,
            IsBodyHtml = false
        };
        message.To.Add(toEmail.Trim());

        using var client = new SmtpClient(smtp.Value.Host, smtp.Value.Port)
        {
            EnableSsl = true,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(smtp.Value.SenderEmail, smtp.Value.AppPassword)
        };

        await client.SendMailAsync(message);
    }

    private async Task SendBookingConfirmationEmailAsync(
        NguoiDung nguoiDat,
        TourDuLich tour,
        DonDatTour donDat,
        decimal soTienConLai)
    {
        if (string.IsNullOrWhiteSpace(nguoiDat.Email)) return;

        var isGroup = donDat.LoaiDat == "KhachDoan";
        var loaiDatLabel = isGroup ? "Tour khách đoàn" : "Tour cố định";
        var khachText = $"{donDat.SoNguoiLon} người lớn" + (donDat.SoTreEm > 0 ? $", {donDat.SoTreEm} trẻ em" : "");

        var remainingSection = soTienConLai > 0
            ? $"\nThông tin thanh toán phần còn lại ({soTienConLai:N0}đ):\n" +
              "- Ngân hàng: Vietcombank - STK: 0123456789\n" +
              "- Chủ tài khoản: CONG TY DU LICH TRAVELVIET\n" +
              $"- Nội dung CK: TV DON {donDat.MaDonDat} {nguoiDat.SoDienThoai ?? ""}\n"
            : "";

        var body =
            $"Xin chào {nguoiDat.HoTen},\n\n" +
            "TravelViet đã tiếp nhận đơn đặt tour của bạn. Dưới đây là thông tin chi tiết:\n\n" +
            $"- Mã đơn: #{donDat.MaDonDat} ({loaiDatLabel})\n" +
            $"- Tour: {tour.TenTour}\n" +
            $"- Thời gian: {tour.ThoiGian}\n" +
            $"- Ngày khởi hành: {donDat.NgayDi:dd/MM/yyyy}\n" +
            $"- Số khách: {khachText}\n" +
            $"- Giảm giá: {donDat.SoTienGiam:N0}đ\n" +
            $"- Tổng tiền đơn: {donDat.TongTien:N0}đ\n" +
            $"- Đã thanh toán: {donDat.SoTienDaThanhToan:N0}đ\n" +
            $"- Còn lại: {soTienConLai:N0}đ\n" +
            $"- Phương thức thanh toán: {donDat.PhuongThucThanhToan}\n" +
            $"- Trạng thái thanh toán: {donDat.TrangThaiThanhToan}\n" +
            $"- Trạng thái đơn: {donDat.TrangThaiDon}\n" +
            remainingSection +
            "\nTrân trọng,\n" +
            "Đội ngũ TravelViet";

        await SendEmailAsync(nguoiDat.Email, $"TravelViet - Xác nhận đơn đặt tour #{donDat.MaDonDat}", body);
    }

    private async Task SendOrderConfirmedEmailAsync(NguoiDung nguoiDat, TourDuLich tour, DonDatTour donDat)
    {
        if (string.IsNullOrWhiteSpace(nguoiDat.Email)) return;

        var soTienConLai = Math.Max(0, donDat.TongTien - donDat.SoTienDaThanhToan);
        var khachText = $"{donDat.SoNguoiLon} người lớn" + (donDat.SoTreEm > 0 ? $", {donDat.SoTreEm} trẻ em" : "");

        var remainingSection = soTienConLai > 0
            ? $"\nVui lòng thanh toán phần còn lại ({soTienConLai:N0}đ) trước ngày khởi hành:\n" +
              "- Ngân hàng: Vietcombank - STK: 0123456789\n" +
              "- Chủ tài khoản: CONG TY DU LICH TRAVELVIET\n" +
              $"- Nội dung CK: TV DON {donDat.MaDonDat} {nguoiDat.SoDienThoai ?? ""}\n"
            : "";

        var body =
            $"Xin chào {nguoiDat.HoTen},\n\n" +
            $"Đơn đặt tour #{donDat.MaDonDat} của bạn đã được TravelViet xác nhận thành công!\n\n" +
            $"- Mã đơn: #{donDat.MaDonDat}\n" +
            $"- Tour: {tour.TenTour}\n" +
            $"- Thời gian: {tour.ThoiGian}\n" +
            $"- Ngày khởi hành: {donDat.NgayDi:dd/MM/yyyy}\n" +
            $"- Số khách: {khachText}\n" +
            $"- Tổng tiền đơn: {donDat.TongTien:N0}đ\n" +
            $"- Đã thanh toán: {donDat.SoTienDaThanhToan:N0}đ\n" +
            $"- Còn lại: {soTienConLai:N0}đ\n" +
            $"- Trạng thái thanh toán: {donDat.TrangThaiThanhToan}\n" +
            $"- Trạng thái đơn: {donDat.TrangThaiDon}\n" +
            remainingSection +
            "\nChúc bạn có một chuyến đi thật vui vẻ và trọn vẹn cùng TravelViet!\n\n" +
            "Trân trọng,\n" +
            "Đội ngũ TravelViet";

        await SendEmailAsync(nguoiDat.Email, $"TravelViet - Đơn đặt tour #{donDat.MaDonDat} đã được xác nhận", body);
    }

    private async Task SendRefundConfirmedEmailAsync(NguoiDung nguoiDat, TourDuLich tour, DonDatTour donDat, decimal refundedAmount)
    {
        if (string.IsNullOrWhiteSpace(nguoiDat.Email)) return;

        var body =
            $"Xin chào {nguoiDat.HoTen},\n\n" +
            "TravelViet đã xác nhận hoàn tiền cho đơn đặt tour đã hủy của bạn:\n\n" +
            $"- Mã đơn: #{donDat.MaDonDat}\n" +
            $"- Tour: {tour.TenTour}\n" +
            $"- Ngày khởi hành dự kiến: {donDat.NgayDi:dd/MM/yyyy}\n" +
            $"- Số tiền đã hoàn: {refundedAmount:N0}đ\n" +
            $"- Trạng thái đơn: {donDat.TrangThaiDon}\n" +
            $"- Trạng thái thanh toán: {donDat.TrangThaiThanhToan}\n\n" +
            "Nếu cần hỗ trợ thêm, vui lòng liên hệ TravelViet.\n\n" +
            "Trân trọng,\n" +
            "Đội ngũ TravelViet";

        await SendEmailAsync(nguoiDat.Email, $"TravelViet - Xác nhận hoàn tiền đơn #{donDat.MaDonDat}", body);
    }

    [HttpPost]
    public async Task<IActionResult> CreateBooking([FromBody] CreateBookingRequest req)
    {
        var tour = await _context.TourDuLiches.FindAsync(req.MaTour);
        if (tour == null) return NotFound(new { message = "Không tìm thấy tour." });

        var nguoiDat = await _context.NguoiDungs.FindAsync(req.MaNguoiDung);
        if (nguoiDat == null) return NotFound(new { message = "Không tìm thấy thông tin người dùng." });

        if (req.SoNguoiLon < 1 || req.SoTreEm < 0)
            return BadRequest(new { message = "Số lượng khách không hợp lệ." });

        var loaiDat = req.LoaiDat == "KhachDoan" ? "KhachDoan" : "CoDinh";
        var tongKhach = req.SoNguoiLon + req.SoTreEm;
        DateOnly ngayDiChot;

        if (loaiDat == "KhachDoan")
        {
            if (tour.LoaiHinhTour == "CoDinh")
                return BadRequest(new { message = "Tour này chỉ mở bán theo lịch cố định, chưa hỗ trợ đặt đoàn riêng." });

            if (tongKhach < 10)
                return BadRequest(new { message = "Tour khách đoàn yêu cầu tối thiểu 10 khách." });

            var minDate = DateOnly.FromDateTime(DateTime.Now.AddDays(3));
            if (req.NgayDi < minDate)
                return BadRequest(new { message = $"Ngày khởi hành của đoàn cần đặt trước ít nhất 3 ngày (từ {minDate:dd/MM/yyyy})." });

            ngayDiChot = req.NgayDi;
        }
        else
        {
            if (tour.LoaiHinhTour == "KhachDoan")
                return BadRequest(new { message = "Tour này chỉ nhận đặt theo hình thức khách đoàn (từ 10 khách)." });

            ngayDiChot = tour.NgayKhoiHanh;

            var soChoDaDat = await _context.DonDatTours
                .Where(b => b.MaTour == tour.MaTour
                         && b.NgayDi == ngayDiChot
                         && b.TrangThaiDon != "Đã hủy"
                         && b.TrangThaiDon != "Chờ xác nhận đoàn riêng"
                         && b.LoaiDat != "KhachDoan")
                .SumAsync(b => (int?)(b.SoNguoiLon + b.SoTreEm)) ?? 0;

            var choConLai = tour.SoChoToiDa - soChoDaDat;
            if (tongKhach > choConLai)
                return BadRequest(new { message = $"Tour đợt này chỉ còn {Math.Max(0, choConLai)} chỗ trống." });
        }

        decimal heSoGiamTour = 1 - (tour.PhanTramGiam / 100m);
        decimal tienGoc = (req.SoNguoiLon * tour.GiaNguoiLon + req.SoTreEm * tour.GiaTreEm) * heSoGiamTour;

        var hangCode = string.IsNullOrWhiteSpace(nguoiDat.HangThanhVien) ? "Dong" : nguoiDat.HangThanhVien;
        var tierInfo = await _context.HangThanhViens.FindAsync(hangCode);
        decimal phanTramGiamHang = tierInfo?.PhanTramGiam ?? 0m;
        decimal giamTheoHang = Math.Round(tienGoc * (phanTramGiamHang / 100m), 0);
        decimal tienSauGiamHang = Math.Max(0, tienGoc - giamTheoHang);

        decimal giamTheoMa = 0;
        int? maKhuyenMai = null;

        if (!string.IsNullOrWhiteSpace(req.MaCodeKhuyenMai))
        {
            var today = DateOnly.FromDateTime(DateTime.Now);
            var km = await _context.KhuyenMais.FirstOrDefaultAsync(k =>
                k.MaCode == req.MaCodeKhuyenMai.Trim().ToUpper() &&
                k.TrangThai &&
                k.SoLuongConLai > 0 &&
                k.NgayBatDau <= today &&
                k.NgayKetThuc >= today);

            if (km == null)
                return BadRequest(new { message = "Mã khuyến mãi không hợp lệ hoặc đã hết hạn." });

            if (!string.IsNullOrWhiteSpace(km.HangThanhVien)
                && km.HangThanhVien != "TatCa"
                && km.HangThanhVien != hangCode)
            {
                return BadRequest(new { message = $"Mã khuyến mãi này chỉ dành cho hạng thành viên '{km.HangThanhVien}'." });
            }

            if (tienSauGiamHang < km.DonToiThieu)
                return BadRequest(new { message = $"Đơn hàng cần tối thiểu {km.DonToiThieu:N0}đ để áp dụng mã này." });

            giamTheoMa = km.LoaiGiam == "PhanTram"
                ? Math.Round(tienSauGiamHang * (km.GiaTriGiam / 100m), 0)
                : km.GiaTriGiam;

            maKhuyenMai = km.MaKhuyenMai;
            km.SoLuongConLai -= 1;
        }

        decimal soTienGiam = giamTheoHang + giamTheoMa;
        decimal tongTien = Math.Max(0, Math.Round(tienGoc - soTienGiam, 0));

        var hinhThuc = string.IsNullOrWhiteSpace(req.HinhThucThanhToan) ? "ToanBo" : req.HinhThucThanhToan;
        var phuongThuc = string.IsNullOrWhiteSpace(req.PhuongThucThanhToan) ? "Chuyển khoản QR" : req.PhuongThucThanhToan.Trim();

        decimal soTienDaThanhToan = 0;
        string trangThaiThanhToan = "Chưa thanh toán";

        if (hinhThuc == "ToanBo")
        {
            soTienDaThanhToan = tongTien;
            trangThaiThanhToan = "Đã thanh toán";
        }
        else if (hinhThuc == "DatCoc50")
        {
            soTienDaThanhToan = Math.Round(tongTien * 0.5m, 0);
            trangThaiThanhToan = "Đã cọc 50%";
        }

        var donDat = new DonDatTour
        {
            MaNguoiDung = req.MaNguoiDung,
            MaTour = req.MaTour,
            MaKhuyenMai = maKhuyenMai,
            NgayDat = DateTime.Now,
            NgayDi = ngayDiChot,
            SoNguoiLon = req.SoNguoiLon,
            SoTreEm = req.SoTreEm,
            SoTienGiam = soTienGiam,
            TongTien = tongTien,
            PhuongThucThanhToan = phuongThuc,
            SoTienDaThanhToan = soTienDaThanhToan,
            LoaiDat = loaiDat,
            TrangThaiDon = loaiDat == "KhachDoan" ? "Chờ xác nhận đoàn riêng" : "Chờ xác nhận",
            TrangThaiThanhToan = trangThaiThanhToan
        };

        _context.DonDatTours.Add(donDat);
        await _context.SaveChangesAsync();

        if (soTienDaThanhToan > 0)
        {
            await CapNhatHangThanhVienAsync(req.MaNguoiDung);
        }

        var soTienConLai = Math.Max(0, tongTien - soTienDaThanhToan);

        try
        {
            await SendBookingConfirmationEmailAsync(nguoiDat, tour, donDat, soTienConLai);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Không gửi được email xác nhận đặt tour #{MaDonDat}", donDat.MaDonDat);
        }

        return Ok(new
        {
            message = loaiDat == "KhachDoan"
                ? "Gửi yêu cầu đặt tour khách đoàn thành công! Bộ phận đoàn sẽ liên hệ xác nhận."
                : "Đặt tour thành công! Đơn đang chờ Admin xác nhận.",
            maDonDat = donDat.MaDonDat,
            loaiDat,
            tongTien,
            soTienDaThanhToan,
            soTienConLai,
            trangThaiThanhToan
        });
    }

    // PUT: api/bookings/3/cancel (Khách hàng tự hủy đơn)
    [HttpPut("{id:int}/cancel")]
    public async Task<IActionResult> CancelBooking(int id)
    {
        var don = await _context.DonDatTours.FindAsync(id);
        if (don == null) return NotFound(new { message = "Không tìm thấy đơn đặt tour." });

        if (don.TrangThaiDon == "Đã hủy")
            return BadRequest(new { message = "Đơn này đã được hủy trước đó." });

        if (don.TrangThaiDon == "Hoàn thành")
            return BadRequest(new { message = "Không thể hủy tour đã hoàn thành." });

        var today = DateOnly.FromDateTime(DateTime.Now);
        if (don.NgayDi <= today)
            return BadRequest(new { message = "Không thể hủy đơn vào ngày khởi hành hoặc sau khi tour đã chạy." });

        if (don.MaKhuyenMai.HasValue)
        {
            var km = await _context.KhuyenMais.FindAsync(don.MaKhuyenMai.Value);
            if (km != null) km.SoLuongConLai += 1;
        }

        var hadPayment = don.SoTienDaThanhToan > 0
                      || don.TrangThaiThanhToan == "Đã thanh toán"
                      || don.TrangThaiThanhToan == "Đã cọc 50%";

        don.TrangThaiDon = "Đã hủy";
        if (hadPayment)
        {
            if (don.SoTienDaThanhToan <= 0)
            {
                don.SoTienDaThanhToan = don.TrangThaiThanhToan == "Đã cọc 50%"
                    ? Math.Round(don.TongTien * 0.5m, 0)
                    : don.TongTien;
            }
            don.TrangThaiThanhToan = "Chờ hoàn tiền";
        }
        else
        {
            don.TrangThaiThanhToan = "Chưa thanh toán";
            don.SoTienDaThanhToan = 0;
        }

        await _context.SaveChangesAsync();
        await CapNhatHangThanhVienAsync(don.MaNguoiDung);

        return Ok(new
        {
            message = hadPayment
                ? "Đã hủy đơn đặt tour! Yêu cầu hoàn tiền đang ở trạng thái Chờ hoàn tiền để Admin xác nhận."
                : "Đã hủy đơn đặt tour và hoàn trả chỗ trống thành công!",
            trangThaiDon = don.TrangThaiDon,
            trangThaiThanhToan = don.TrangThaiThanhToan
        });
    }

    // PUT: api/bookings/3/confirm-refund (Admin duyệt hoàn tiền)
    [HttpPut("{id:int}/confirm-refund")]
    public async Task<IActionResult> ConfirmRefund(int id)
    {
        var don = await _context.DonDatTours
            .Include(d => d.MaNguoiDungNavigation)
            .Include(d => d.MaTourNavigation)
            .FirstOrDefaultAsync(d => d.MaDonDat == id);
        if (don == null) return NotFound(new { message = "Không tìm thấy đơn đặt tour." });

        if (don.TrangThaiThanhToan != "Chờ hoàn tiền")
            return BadRequest(new { message = "Đơn này hiện không ở trạng thái Chờ hoàn tiền." });

        var refundedAmount = don.SoTienDaThanhToan > 0 ? don.SoTienDaThanhToan : don.TongTien;

        don.TrangThaiDon = "Đã hủy";
        don.TrangThaiThanhToan = "Đã hoàn tiền";
        don.SoTienDaThanhToan = 0;

        await _context.SaveChangesAsync();
        await CapNhatHangThanhVienAsync(don.MaNguoiDung);

        if (don.MaNguoiDungNavigation != null && don.MaTourNavigation != null)
        {
            try
            {
                await SendRefundConfirmedEmailAsync(don.MaNguoiDungNavigation, don.MaTourNavigation, don, refundedAmount);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Không gửi được email xác nhận hoàn tiền đơn #{MaDonDat}", don.MaDonDat);
            }
        }

        return Ok(new { message = $"Đã xác nhận hoàn tiền cho đơn #{don.MaDonDat}!" });
    }

    [HttpGet("user/{userId:int}")]
    public async Task<IActionResult> GetUserBookings(int userId)
    {
        var list = await _context.DonDatTours
            .Include(d => d.MaTourNavigation)
            .Where(d => d.MaNguoiDung == userId)
            .OrderByDescending(d => d.NgayDat)
            .Select(d => new
            {
                d.MaDonDat,
                d.MaTour,
                TenTour = d.MaTourNavigation.TenTour,
                AnhDaiDien = d.MaTourNavigation.AnhDaiDien,
                d.NgayDat,
                d.NgayDi,
                d.SoNguoiLon,
                d.SoTreEm,
                d.SoTienGiam,
                d.TongTien,
                d.PhuongThucThanhToan,
                d.SoTienDaThanhToan,
                d.LoaiDat,
                d.TrangThaiDon,
                d.TrangThaiThanhToan
            }).ToListAsync();

        return Ok(list);
    }

    [HttpGet]
    public async Task<IActionResult> GetAllBookings()
    {
        var list = await _context.DonDatTours
            .Include(d => d.MaNguoiDungNavigation)
            .Include(d => d.MaTourNavigation)
            .OrderByDescending(d => d.NgayDat)
            .Select(d => new
            {
                d.MaDonDat,
                KhachHang = d.MaNguoiDungNavigation.HoTen,
                SoDienThoai = d.MaNguoiDungNavigation.SoDienThoai,
                TenTour = d.MaTourNavigation.TenTour,
                d.NgayDat,
                d.NgayDi,
                d.SoNguoiLon,
                d.SoTreEm,
                d.TongTien,
                d.PhuongThucThanhToan,
                d.SoTienDaThanhToan,
                d.LoaiDat,
                d.TrangThaiDon,
                d.TrangThaiThanhToan
            }).ToListAsync();

        return Ok(list);
    }

    [HttpPut("{id:int}/status")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateStatusRequest req)
    {
        var don = await _context.DonDatTours
            .Include(d => d.MaNguoiDungNavigation)
            .Include(d => d.MaTourNavigation)
            .FirstOrDefaultAsync(d => d.MaDonDat == id);
        if (don == null) return NotFound();

        var oldStatus = don.TrangThaiDon;
        don.TrangThaiDon = req.TrangThaiDon;

        if (req.TrangThaiDon == "Đã hủy")
        {
            if (req.TrangThaiThanhToan == "Đã hoàn tiền")
            {
                don.TrangThaiThanhToan = "Đã hoàn tiền";
                don.SoTienDaThanhToan = 0;
            }
            else if (req.TrangThaiThanhToan == "Chờ hoàn tiền"
                  || don.SoTienDaThanhToan > 0
                  || don.TrangThaiThanhToan == "Đã thanh toán"
                  || don.TrangThaiThanhToan == "Đã cọc 50%")
            {
                if (don.SoTienDaThanhToan <= 0)
                {
                    don.SoTienDaThanhToan = don.TrangThaiThanhToan == "Đã cọc 50%"
                        ? Math.Round(don.TongTien * 0.5m, 0)
                        : don.TongTien;
                }
                don.TrangThaiThanhToan = "Chờ hoàn tiền";
            }
            else
            {
                don.TrangThaiThanhToan = "Chưa thanh toán";
                don.SoTienDaThanhToan = 0;
            }
        }
        else
        {
            don.TrangThaiThanhToan = req.TrangThaiThanhToan;

            if (req.TrangThaiThanhToan == "Đã thanh toán")
                don.SoTienDaThanhToan = don.TongTien;
            else if (req.TrangThaiThanhToan == "Đã cọc 50%")
                don.SoTienDaThanhToan = Math.Round(don.TongTien * 0.5m, 0);
            else if (req.TrangThaiThanhToan == "Chưa thanh toán" || req.TrangThaiThanhToan == "Đã hoàn tiền")
                don.SoTienDaThanhToan = 0;
        }

        await _context.SaveChangesAsync();
        await CapNhatHangThanhVienAsync(don.MaNguoiDung);

        if (oldStatus != "Đã xác nhận"
            && don.TrangThaiDon == "Đã xác nhận"
            && don.MaNguoiDungNavigation != null
            && don.MaTourNavigation != null)
        {
            try
            {
                await SendOrderConfirmedEmailAsync(don.MaNguoiDungNavigation, don.MaTourNavigation, don);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Không gửi được email thông báo xác nhận đơn #{MaDonDat}", don.MaDonDat);
            }
        }

        return Ok(new { message = "Cập nhật trạng thái thành công!" });
    }

    private async Task CapNhatHangThanhVienAsync(int maNguoiDung)
    {
        var user = await _context.NguoiDungs.FindAsync(maNguoiDung);
        if (user == null) return;

        var tongChiTieu = await _context.DonDatTours
            .Where(d => d.MaNguoiDung == maNguoiDung
                     && d.TrangThaiDon != "Đã hủy"
                     && d.SoTienDaThanhToan > 0)
            .SumAsync(d => (decimal?)d.SoTienDaThanhToan) ?? 0m;

        var hangMoi = await _context.HangThanhViens
            .Where(h => h.ChiTieuToiThieu <= tongChiTieu)
            .OrderByDescending(h => h.ChiTieuToiThieu)
            .Select(h => h.MaHang)
            .FirstOrDefaultAsync();

        if (!string.IsNullOrEmpty(hangMoi) && user.HangThanhVien != hangMoi)
        {
            user.HangThanhVien = hangMoi;
            await _context.SaveChangesAsync();
        }
    }
}