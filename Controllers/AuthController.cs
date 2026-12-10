using System.Net;
using System.Net.Mail;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using TravelViet.Data;
using TravelViet.Models;

namespace TravelViet.Controllers;

[Route("api/[controller]")]
[ApiController]
public class AuthController : ControllerBase
{
    private readonly TravelVietDbContext _context;
    private readonly IMemoryCache _cache;
    private readonly IConfiguration _config;

    public AuthController(TravelVietDbContext context, IMemoryCache cache, IConfiguration config)
    {
        _context = context;
        _cache = cache;
        _config = config;
    }

    public record RegisterRequest(string HoTen, string Email, string MatKhau, string? SoDienThoai);
    public record LoginRequest(string Email, string MatKhau);
    public record ForgotPasswordRequest(string Email);
    public record ResetPasswordRequest(string Email, string Otp, string MatKhauMoi);
    public record UpdateRoleRequest(string VaiTro);
    public record UpdateUserRequest(
        string HoTen,
        string Email,
        string? SoDienThoai,
        string? VaiTro,
        string? HangThanhVien,
        string? MatKhau
    );

    private static string GetOtpCacheKey(string email) => $"travelviet_otp:{email.Trim().ToLowerInvariant()}";

    private async Task SendOtpEmailAsync(string toEmail, string hoTen, string otp)
    {
        var host = _config["SmtpSettings:Host"] ?? "smtp.gmail.com";
        var portStr = _config["SmtpSettings:Port"] ?? "587";
        var senderEmail = _config["SmtpSettings:SenderEmail"]?.Trim();
        var senderName = _config["SmtpSettings:SenderName"]?.Trim() ?? "TravelViet";
        var appPassword = _config["SmtpSettings:AppPassword"]?.Replace(" ", "").Trim();

        if (string.IsNullOrWhiteSpace(senderEmail) || string.IsNullOrWhiteSpace(appPassword))
            throw new InvalidOperationException("Chưa cấu hình SmtpSettings (SenderEmail / AppPassword) trong appsettings.json.");

        int port = int.TryParse(portStr, out var p) ? p : 587;

        var body =
            $"Xin chào {hoTen},\n\n" +
            $"Mã OTP xác nhận đặt lại mật khẩu tài khoản TravelViet của bạn là: {otp}\n" +
            "Mã có hiệu lực trong vòng 10 phút. Vui lòng không chia sẻ mã này cho người khác.\n\n" +
            "Trân trọng,\n" +
            "Đội ngũ TravelViet";

        using var message = new MailMessage
        {
            From = new MailAddress(senderEmail, senderName),
            Subject = "TravelViet - Mã OTP đặt lại mật khẩu",
            Body = body,
            IsBodyHtml = false
        };
        message.To.Add(toEmail);

        using var client = new SmtpClient(host, port)
        {
            EnableSsl = true,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(senderEmail, appPassword)
        };

        await client.SendMailAsync(message);
    }

    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest req)
    {
        var emailNormalized = (req.Email ?? "").Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(emailNormalized))
            return BadRequest(new { message = "Vui lòng nhập email." });

        var user = await _context.NguoiDungs
            .FirstOrDefaultAsync(u => u.Email.ToLower() == emailNormalized);

        if (user == null)
            return NotFound(new { message = "Email này chưa được đăng ký tài khoản." });

        string otp = RandomNumberGenerator.GetInt32(100000, 1000000).ToString("D6");
        _cache.Set(GetOtpCacheKey(emailNormalized), otp, TimeSpan.FromMinutes(10));

        try
        {
            await SendOtpEmailAsync(user.Email, user.HoTen, otp);
        }
        catch (Exception ex)
        {
            _cache.Remove(GetOtpCacheKey(emailNormalized));
            return StatusCode(500, new { message = $"Không gửi được email OTP: {ex.Message}" });
        }

        return Ok(new { message = "Đã gửi mã OTP 6 số đến email của bạn (hiệu lực 10 phút)." });
    }

    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest req)
    {
        var emailNormalized = (req.Email ?? "").Trim().ToLowerInvariant();
        var otpInput = (req.Otp ?? "").Trim();
        var newPass = (req.MatKhauMoi ?? "").Trim();

        if (string.IsNullOrWhiteSpace(emailNormalized) || string.IsNullOrWhiteSpace(otpInput))
            return BadRequest(new { message = "Vui lòng nhập đầy đủ email và mã OTP." });

        if (newPass.Length < 6)
            return BadRequest(new { message = "Mật khẩu mới phải có ít nhất 6 ký tự." });

        if (!_cache.TryGetValue(GetOtpCacheKey(emailNormalized), out string? cachedOtp) || cachedOtp != otpInput)
            return BadRequest(new { message = "Mã OTP không đúng hoặc đã hết hạn." });

        var user = await _context.NguoiDungs
            .FirstOrDefaultAsync(u => u.Email.ToLower() == emailNormalized);

        if (user == null)
            return NotFound(new { message = "Không tìm thấy người dùng." });

        user.MatKhau = newPass;
        _cache.Remove(GetOtpCacheKey(emailNormalized));
        await _context.SaveChangesAsync();

        return Ok(new { message = "Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới." });
    }

    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest req)
    {
        if (await _context.NguoiDungs.AnyAsync(u => u.Email == req.Email))
            return BadRequest(new { message = "Email này đã được sử dụng." });

        var user = new NguoiDung
        {
            HoTen = req.HoTen,
            Email = req.Email,
            MatKhau = req.MatKhau,
            SoDienThoai = req.SoDienThoai,
            VaiTro = "KhachHang",
            HangThanhVien = "Dong",
            BiKhoa = false,
            NgayTao = DateTime.Now
        };

        _context.NguoiDungs.Add(user);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Đăng ký thành công!",
            user = new { user.MaNguoiDung, user.HoTen, user.Email, user.SoDienThoai, user.VaiTro, user.HangThanhVien, user.BiKhoa }
        });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        var user = await _context.NguoiDungs
            .FirstOrDefaultAsync(u => u.Email == req.Email && u.MatKhau == req.MatKhau);

        if (user == null)
            return Unauthorized(new { message = "Sai email hoặc mật khẩu." });

        if (user.BiKhoa)
            return StatusCode(403, new { message = "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên." });

        return Ok(new
        {
            message = "Đăng nhập thành công!",
            user = new { user.MaNguoiDung, user.HoTen, user.Email, user.SoDienThoai, user.VaiTro, user.HangThanhVien, user.BiKhoa }
        });
    }

    [HttpGet("users")]
    public async Task<IActionResult> GetUsers()
    {
        var users = await _context.NguoiDungs
            .OrderByDescending(u => u.NgayTao)
            .Select(u => new
            {
                u.MaNguoiDung,
                u.HoTen,
                u.Email,
                u.SoDienThoai,
                u.VaiTro,
                u.HangThanhVien,
                u.BiKhoa,
                u.NgayTao
            })
            .ToListAsync();

        return Ok(users);
    }

    [HttpPut("users/{id:int}")]
    public async Task<IActionResult> UpdateUser(int id, [FromBody] UpdateUserRequest req)
    {
        var user = await _context.NguoiDungs.FindAsync(id);
        if (user == null)
            return NotFound(new { message = "Không tìm thấy người dùng." });

        if (!string.IsNullOrWhiteSpace(req.HoTen))
            user.HoTen = req.HoTen.Trim();

        if (!string.IsNullOrWhiteSpace(req.Email) && req.Email.Trim() != user.Email)
        {
            var newEmail = req.Email.Trim();
            if (await _context.NguoiDungs.AnyAsync(u => u.Email == newEmail && u.MaNguoiDung != id))
                return BadRequest(new { message = "Email này đã được tài khoản khác sử dụng." });
            user.Email = newEmail;
        }

        user.SoDienThoai = string.IsNullOrWhiteSpace(req.SoDienThoai) ? null : req.SoDienThoai.Trim();

        if (!string.IsNullOrWhiteSpace(req.VaiTro) && (req.VaiTro == "KhachHang" || req.VaiTro == "QuanTri"))
            user.VaiTro = req.VaiTro;

        if (!string.IsNullOrWhiteSpace(req.HangThanhVien))
            user.HangThanhVien = req.HangThanhVien.Trim();

        if (!string.IsNullOrWhiteSpace(req.MatKhau))
            user.MatKhau = req.MatKhau.Trim();

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Cập nhật thông tin người dùng thành công!",
            user = new { user.MaNguoiDung, user.HoTen, user.Email, user.SoDienThoai, user.VaiTro, user.HangThanhVien, user.BiKhoa }
        });
    }

    [HttpPut("users/{id:int}/toggle-lock")]
    public async Task<IActionResult> ToggleUserLock(int id)
    {
        var user = await _context.NguoiDungs.FindAsync(id);
        if (user == null)
            return NotFound(new { message = "Không tìm thấy người dùng." });

        user.BiKhoa = !user.BiKhoa;
        await _context.SaveChangesAsync();

        return Ok(new
        {
            biKhoa = user.BiKhoa,
            message = user.BiKhoa ? $"Đã khóa tài khoản #{id}." : $"Đã mở khóa tài khoản #{id}."
        });
    }

    [HttpPut("users/{id:int}/reset-password")]
    public async Task<IActionResult> ResetUserPasswordDefault(int id)
    {
        var user = await _context.NguoiDungs.FindAsync(id);
        if (user == null)
            return NotFound(new { message = "Không tìm thấy người dùng." });

        user.MatKhau = "123456";
        await _context.SaveChangesAsync();

        return Ok(new { message = $"Đã đặt lại mật khẩu tài khoản #{id} về 123456!" });
    }

    [HttpPut("users/{id}/role")]
    public async Task<IActionResult> UpdateUserRole(int id, [FromBody] UpdateRoleRequest req)
    {
        if (req.VaiTro != "KhachHang" && req.VaiTro != "QuanTri")
            return BadRequest(new { message = "Vai trò không hợp lệ." });

        var user = await _context.NguoiDungs.FindAsync(id);
        if (user == null)
            return NotFound(new { message = "Không tìm thấy người dùng." });

        user.VaiTro = req.VaiTro;
        await _context.SaveChangesAsync();

        return Ok(new { message = "Cập nhật vai trò thành công!" });
    }

    [HttpDelete("users/{id}")]
    public async Task<IActionResult> DeleteUser(int id)
    {
        var user = await _context.NguoiDungs.FindAsync(id);
        if (user == null)
            return NotFound(new { message = "Không tìm thấy người dùng." });

        _context.NguoiDungs.Remove(user);
        await _context.SaveChangesAsync();

        return Ok(new { message = "Đã xóa người dùng." });
    }
}