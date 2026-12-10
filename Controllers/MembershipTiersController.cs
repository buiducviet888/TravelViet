using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TravelViet.Data;
using TravelViet.Models;

namespace TravelViet.Controllers;

[Route("api/[controller]")]
[ApiController]
public class MembershipTiersController : ControllerBase
{
    private readonly TravelVietDbContext _context;

    public MembershipTiersController(TravelVietDbContext context)
    {
        _context = context;
    }

    public record TierRequest(
        string MaHang,
        string TenHang,
        decimal ChiTieuToiThieu,
        decimal PhanTramGiam,
        string? MoTa
    );

    // GET: api/membershiptiers
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var list = await _context.HangThanhViens
            .OrderBy(h => h.ChiTieuToiThieu)
            .ToListAsync();
        return Ok(list);
    }

    // POST: api/membershiptiers (Thêm hạng mới)
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] TierRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.MaHang) || string.IsNullOrWhiteSpace(req.TenHang))
            return BadRequest(new { message = "Mã hạng và tên hạng không được để trống." });

        var code = req.MaHang.Trim();
        if (await _context.HangThanhViens.AnyAsync(h => h.MaHang == code))
            return BadRequest(new { message = $"Mã hạng '{code}' đã tồn tại." });

        var item = new HangThanhVien
        {
            MaHang = code,
            TenHang = req.TenHang.Trim(),
            ChiTieuToiThieu = Math.Max(0, req.ChiTieuToiThieu),
            PhanTramGiam = Math.Clamp(req.PhanTramGiam, 0m, 90m),
            MoTa = req.MoTa?.Trim()
        };

        _context.HangThanhViens.Add(item);
        await _context.SaveChangesAsync();
        return Ok(new { message = "Đã thêm hạng thành viên mới!", data = item });
    }

    // PUT: api/membershiptiers/Vang (Sửa tên, mô tả, % giảm và số tiền đạt hạng)
    [HttpPut("{maHang}")]
    public async Task<IActionResult> Update(string maHang, [FromBody] TierRequest req)
    {
        var item = await _context.HangThanhViens.FindAsync(maHang);
        if (item == null)
            return NotFound(new { message = "Không tìm thấy hạng thành viên." });

        item.TenHang = req.TenHang.Trim();
        item.ChiTieuToiThieu = Math.Max(0, req.ChiTieuToiThieu);
        item.PhanTramGiam = Math.Clamp(req.PhanTramGiam, 0m, 90m);
        item.MoTa = req.MoTa?.Trim();

        await _context.SaveChangesAsync();
        return Ok(new { message = $"Đã cập nhật hạng {item.TenHang}!" });
    }

    // DELETE: api/membershiptiers/KimCuong
    [HttpDelete("{maHang}")]
    public async Task<IActionResult> Delete(string maHang)
    {
        if (maHang == "Dong")
            return BadRequest(new { message = "Không thể xóa hạng mặc định 'Dong'." });

        var item = await _context.HangThanhViens.FindAsync(maHang);
        if (item == null) return NotFound();

        bool isUsed = await _context.NguoiDungs.AnyAsync(u => u.HangThanhVien == maHang);
        if (isUsed)
            return BadRequest(new { message = "Đang có tài khoản thuộc hạng này, không thể xóa." });

        _context.HangThanhViens.Remove(item);
        await _context.SaveChangesAsync();
        return Ok(new { message = "Đã xóa hạng thành viên." });
    }
}