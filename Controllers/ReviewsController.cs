using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TravelViet.Data;
using TravelViet.Models;

namespace TravelViet.Controllers;

[Route("api/[controller]")]
[ApiController]
public class ReviewsController : ControllerBase
{
    private readonly TravelVietDbContext _context;

    public ReviewsController(TravelVietDbContext context)
    {
        _context = context;
    }

    public record CreateReviewRequest(
        int MaNguoiDung,
        int MaTour,
        int SoSao,
        string BinhLuan
    );

    // GET: api/reviews/tour/1
    [HttpGet("tour/{tourId:int}")]
    public async Task<IActionResult> GetByTour(int tourId)
    {
        var reviews = await _context.DanhGia
            .Include(d => d.MaNguoiDungNavigation)
            .Where(d => d.MaTour == tourId)
            .OrderByDescending(d => d.NgayDanhGia)
            .Select(d => new
            {
                d.MaDanhGia,
                d.MaTour,
                d.MaNguoiDung,
                TenKhachHang = d.MaNguoiDungNavigation.HoTen,
                d.SoSao,
                d.BinhLuan,
                d.NgayDanhGia
            })
            .ToListAsync();

        return Ok(reviews);
    }

    // POST: api/reviews
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateReviewRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.BinhLuan))
            return BadRequest(new { message = "Nội dung bình luận không được để trống." });

        var tourExists = await _context.TourDuLiches.AnyAsync(t => t.MaTour == req.MaTour);
        if (!tourExists)
            return NotFound(new { message = "Không tìm thấy tour." });

        var userExists = await _context.NguoiDungs.AnyAsync(u => u.MaNguoiDung == req.MaNguoiDung);
        if (!userExists)
            return NotFound(new { message = "Không tìm thấy người dùng." });

        var review = new DanhGium
        {
            MaTour = req.MaTour,
            MaNguoiDung = req.MaNguoiDung,
            SoSao = Math.Clamp(req.SoSao, 1, 5),
            BinhLuan = req.BinhLuan.Trim(),
            NgayDanhGia = DateTime.Now
        };

        _context.DanhGia.Add(review);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Gửi đánh giá thành công!",
            maDanhGia = review.MaDanhGia
        });
    }

    // DELETE: api/reviews/1
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var review = await _context.DanhGia.FindAsync(id);
        if (review == null)
            return NotFound(new { message = "Không tìm thấy đánh giá." });

        _context.DanhGia.Remove(review);
        await _context.SaveChangesAsync();

        return Ok(new { message = "Đã xóa đánh giá." });
    }
}