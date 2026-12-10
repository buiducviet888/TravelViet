using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TravelViet.Data;
using TravelViet.Models;

namespace TravelViet.Controllers;

[Route("api/[controller]")]
[ApiController]
public class PromotionsController : ControllerBase
{
    private readonly TravelVietDbContext _context;

    public PromotionsController(TravelVietDbContext context)
    {
        _context = context;
    }

    public record CreatePromotionRequest(
        string MaCode,
        string? TenChuongTrinh,
        string? HangThanhVien,
        string LoaiGiam,
        decimal GiaTriGiam,
        decimal DonToiThieu,
        int SoLuongConLai,
        DateOnly NgayBatDau,
        DateOnly NgayKetThuc
    );

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var list = await _context.KhuyenMais
            .OrderByDescending(k => k.MaKhuyenMai)
            .ToListAsync();
        return Ok(list);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreatePromotionRequest req)
    {
        var code = req.MaCode.Trim().ToUpper();
        if (await _context.KhuyenMais.AnyAsync(k => k.MaCode == code))
            return BadRequest(new { message = "Mã khuyến mãi này đã tồn tại." });

        var hangApDung = string.IsNullOrWhiteSpace(req.HangThanhVien) ? "TatCa" : req.HangThanhVien.Trim();

        var km = new KhuyenMai
        {
            MaCode = code,
            TenChuongTrinh = string.IsNullOrWhiteSpace(req.TenChuongTrinh) ? $"Ưu đãi {code}" : req.TenChuongTrinh.Trim(),
            HangThanhVien = hangApDung,
            LoaiGiam = string.IsNullOrWhiteSpace(req.LoaiGiam) ? "PhanTram" : req.LoaiGiam,
            GiaTriGiam = req.GiaTriGiam,
            DonToiThieu = req.DonToiThieu,
            SoLuongConLai = req.SoLuongConLai > 0 ? req.SoLuongConLai : 50,
            NgayBatDau = req.NgayBatDau,
            NgayKetThuc = req.NgayKetThuc,
            TrangThai = true
        };

        _context.KhuyenMais.Add(km);
        await _context.SaveChangesAsync();

        return Ok(new { message = $"Tạo mã khuyến mãi {code} cho hạng '{hangApDung}' thành công!", maKhuyenMai = km.MaKhuyenMai });
    }
    [HttpPut("{id:int}/toggle")]
    public async Task<IActionResult> TogglePromotion(int id)
    {
        var km = await _context.KhuyenMais.FindAsync(id);
        if (km == null) return NotFound(new { message = "Không tìm thấy mã khuyến mãi." });

        km.TrangThai = !km.TrangThai;
        await _context.SaveChangesAsync();
        return Ok(new { message = km.TrangThai ? "Đã bật mã khuyến mãi." : "Đã tắt/hủy mã khuyến mãi.", trangThai = km.TrangThai });
    }
}