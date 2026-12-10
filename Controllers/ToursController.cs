using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TravelViet.Data;
using TravelViet.Models;

namespace TravelViet.Controllers;

[Route("api/[controller]")]
[ApiController]
public class ToursController : ControllerBase
{
    private readonly TravelVietDbContext _context;

    public ToursController(TravelVietDbContext context)
    {
        _context = context;
    }

    public record CreateTourRequest(
        string TenTour,
        int MaDiaDiem,
        string ThoiGian,
        decimal GiaNguoiLon,
        decimal GiaTreEm,
        int SoChoToiDa,
        DateOnly? NgayKhoiHanh,
        int PhanTramGiam,
        string? LichTrinh,
        string? AnhDaiDien,
        string? LoaiHinhTour = "CaHai",
        DateOnly? NgayHanChotDangKy = null
    );

    public record AddTourImageRequest(string DuongDanAnh);

    public record CreateLocationRequest(string TenDiaDiem, string KhuVuc, string LoaiTour);

    private static DateOnly TinhNgayHanChotHieuLuc(DateOnly ngayKhoiHanh, DateOnly? ngayHanChotTuyChinh, string? loaiTour)
    {
        if (ngayHanChotTuyChinh.HasValue)
            return ngayHanChotTuyChinh.Value;

        int soNgayTruoc = loaiTour == "NuocNgoai" ? 7 : 3;
        return ngayKhoiHanh.AddDays(-soNgayTruoc);
    }

    // GET: api/tours/locations
    [HttpGet("locations")]
    public async Task<IActionResult> GetLocations()
    {
        var list = await _context.DiaDiems
            .OrderBy(d => d.MaDiaDiem)
            .Select(d => new { d.MaDiaDiem, d.TenDiaDiem, d.KhuVuc, d.LoaiTour })
            .ToListAsync();
        return Ok(list);
    }

    // POST: api/tours/locations
    [HttpPost("locations")]
    public async Task<IActionResult> CreateLocation([FromBody] CreateLocationRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.TenDiaDiem))
            return BadRequest(new { message = "Tên địa điểm không được để trống." });

        var ten = req.TenDiaDiem.Trim();
        var existing = await _context.DiaDiems.FirstOrDefaultAsync(d => d.TenDiaDiem == ten);
        if (existing != null)
            return Ok(new { existing.MaDiaDiem, existing.TenDiaDiem, existing.KhuVuc, existing.LoaiTour });

        var loc = new DiaDiem
        {
            TenDiaDiem = ten,
            KhuVuc = string.IsNullOrWhiteSpace(req.KhuVuc) ? "Châu Á" : req.KhuVuc.Trim(),
            LoaiTour = req.LoaiTour == "TrongNuoc" ? "TrongNuoc" : "NuocNgoai",
            MoTa = $"Khám phá {ten}",
            HinhAnh = "https://images.unsplash.com/photo-1528127269322-539801943592"
        };

        _context.DiaDiems.Add(loc);
        await _context.SaveChangesAsync();

        return Ok(new { loc.MaDiaDiem, loc.TenDiaDiem, loc.KhuVuc, loc.LoaiTour });
    }

    // GET: api/tours?loaiTour=TrongNuoc&loaiHinhTour=CoDinh&maDiaDiem=1&maChuDe=2&keyword=Da+Lat&includeHidden=false
    [HttpGet]
    public async Task<IActionResult> GetTours(
        [FromQuery] string? loaiTour,
        [FromQuery] string? loaiHinhTour,
        [FromQuery] int? maDiaDiem,
        [FromQuery] int? maChuDe,
        [FromQuery] string? keyword,
        [FromQuery] bool includeHidden = false)
    {
        var query = _context.TourDuLiches
            .Include(t => t.MaDiaDiemNavigation)
            .Include(t => t.MaChuDes)
            .Include(t => t.DonDatTours)
            .Include(t => t.DanhGia)
            .AsQueryable();

        if (!includeHidden)
            query = query.Where(t => !t.BiAn);

        if (!string.IsNullOrWhiteSpace(loaiTour))
            query = query.Where(t => t.MaDiaDiemNavigation.LoaiTour == loaiTour);

        if (!string.IsNullOrWhiteSpace(loaiHinhTour))
        {
            var lh = loaiHinhTour.Trim();
            query = query.Where(t => t.LoaiHinhTour == lh || t.LoaiHinhTour == "CaHai");
        }

        if (maDiaDiem.HasValue)
            query = query.Where(t => t.MaDiaDiem == maDiaDiem.Value);

        if (maChuDe.HasValue)
            query = query.Where(t => t.MaChuDes.Any(c => c.MaChuDe == maChuDe.Value));

        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var kw = keyword.Trim();
            query = query.Where(t => t.TenTour.Contains(kw) || t.MaDiaDiemNavigation.TenDiaDiem.Contains(kw));
        }

        var rawTours = await query.Select(t => new
        {
            t.MaTour,
            t.TenTour,
            t.MaDiaDiem,
            t.ThoiGian,
            t.GiaNguoiLon,
            t.GiaTreEm,
            t.SoChoToiDa,
            SoChoDaDat = t.DonDatTours
                .Where(b => b.TrangThaiDon != "Đã hủy"
                         && b.TrangThaiDon != "Chờ xác nhận đoàn riêng"
                         && b.LoaiDat != "KhachDoan"
                         && b.NgayDi == t.NgayKhoiHanh)
                .Sum(b => (int?)(b.SoNguoiLon + b.SoTreEm)) ?? 0,
            t.NgayKhoiHanh,
            t.NgayHanChotDangKy,
            t.PhanTramGiam,
            t.AnhDaiDien,
            t.LichTrinh,
            t.LoaiHinhTour,
            t.BiAn,
            DiaDiem = t.MaDiaDiemNavigation.TenDiaDiem,
            KhuVuc = t.MaDiaDiemNavigation.KhuVuc,
            LoaiTour = t.MaDiaDiemNavigation.LoaiTour,
            ChuDes = t.MaChuDes.Select(c => c.TenChuDe).ToList(),
            SoLuotDanhGia = t.DanhGia.Count(),
            DiemTrungBinh = t.DanhGia.Any() ? (double?)Math.Round(t.DanhGia.Average(d => d.SoSao), 1) : null
        }).ToListAsync();

        var tours = rawTours.Select(t => new
        {
            t.MaTour,
            t.TenTour,
            t.MaDiaDiem,
            t.ThoiGian,
            t.GiaNguoiLon,
            t.GiaTreEm,
            t.SoChoToiDa,
            SoChoConLai = Math.Max(0, t.SoChoToiDa - t.SoChoDaDat),
            t.NgayKhoiHanh,
            t.NgayHanChotDangKy,
            NgayHanChotHieuLuc = TinhNgayHanChotHieuLuc(t.NgayKhoiHanh, t.NgayHanChotDangKy, t.LoaiTour),
            t.PhanTramGiam,
            t.AnhDaiDien,
            t.LichTrinh,
            t.LoaiHinhTour,
            t.BiAn,
            t.DiaDiem,
            t.KhuVuc,
            t.LoaiTour,
            t.ChuDes,
            t.SoLuotDanhGia,
            t.DiemTrungBinh
        });

        return Ok(tours);
    }

    // GET: api/tours/1
    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetTourDetail(int id, [FromQuery] bool includeHidden = false)
    {
        var tour = await _context.TourDuLiches
            .Include(t => t.MaDiaDiemNavigation)
            .Include(t => t.MaChuDes)
            .Include(t => t.HinhAnhTours)
            .Include(t => t.DonDatTours)
            .Include(t => t.DanhGia)
                .ThenInclude(d => d.MaNguoiDungNavigation)
            .Where(t => t.MaTour == id && (includeHidden || !t.BiAn))
            .Select(t => new
            {
                t.MaTour,
                t.TenTour,
                t.MaDiaDiem,
                t.ThoiGian,
                t.GiaNguoiLon,
                t.GiaTreEm,
                t.SoChoToiDa,
                t.NgayKhoiHanh,
                t.NgayHanChotDangKy,
                t.PhanTramGiam,
                t.LichTrinh,
                t.AnhDaiDien,
                t.LoaiHinhTour,
                t.BiAn,
                DiaDiem = t.MaDiaDiemNavigation.TenDiaDiem,
                KhuVuc = t.MaDiaDiemNavigation.KhuVuc,
                LoaiTour = t.MaDiaDiemNavigation.LoaiTour,
                ChuDes = t.MaChuDes.Select(c => new { c.MaChuDe, c.TenChuDe }).ToList(),
                HinhAnhPhu = t.HinhAnhTours.Select(h => h.DuongDanAnh).ToList(),
                ChiTietHinhAnhPhu = t.HinhAnhTours.Select(h => new { h.MaHinhAnh, h.DuongDanAnh }).ToList(),
                SoChoDaDat = t.DonDatTours
                    .Where(b => b.TrangThaiDon != "Đã hủy"
                             && b.TrangThaiDon != "Chờ xác nhận đoàn riêng"
                             && b.LoaiDat != "KhachDoan"
                             && b.NgayDi == t.NgayKhoiHanh)
                    .Sum(b => (int?)(b.SoNguoiLon + b.SoTreEm)) ?? 0,
                DanhGia = t.DanhGia.Select(d => new
                {
                    d.MaDanhGia,
                    TenKhachHang = d.MaNguoiDungNavigation.HoTen,
                    d.SoSao,
                    d.BinhLuan,
                    d.NgayDanhGia
                }).ToList()
            })
            .FirstOrDefaultAsync();

        if (tour == null) return NotFound(new { message = "Không tìm thấy tour." });

        return Ok(new
        {
            tour.MaTour,
            tour.TenTour,
            tour.MaDiaDiem,
            tour.ThoiGian,
            tour.GiaNguoiLon,
            tour.GiaTreEm,
            tour.SoChoToiDa,
            SoChoConLai = Math.Max(0, tour.SoChoToiDa - tour.SoChoDaDat),
            tour.NgayKhoiHanh,
            tour.NgayHanChotDangKy,
            NgayHanChotHieuLuc = TinhNgayHanChotHieuLuc(tour.NgayKhoiHanh, tour.NgayHanChotDangKy, tour.LoaiTour),
            tour.PhanTramGiam,
            tour.LichTrinh,
            tour.AnhDaiDien,
            tour.LoaiHinhTour,
            tour.BiAn,
            tour.DiaDiem,
            tour.KhuVuc,
            tour.LoaiTour,
            tour.ChuDes,
            tour.HinhAnhPhu,
            tour.ChiTietHinhAnhPhu,
            tour.DanhGia
        });
    }

    // POST: api/tours/1/images
    [HttpPost("{id:int}/images")]
    public async Task<IActionResult> AddTourImage(int id, [FromBody] AddTourImageRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.DuongDanAnh))
            return BadRequest(new { message = "Đường dẫn ảnh không được để trống." });

        var tour = await _context.TourDuLiches.FindAsync(id);
        if (tour == null)
            return NotFound(new { message = "Không tìm thấy tour." });

        var img = new HinhAnhTour
        {
            MaTour = id,
            DuongDanAnh = req.DuongDanAnh.Trim()
        };

        _context.HinhAnhTours.Add(img);
        await _context.SaveChangesAsync();

        return Ok(new { message = "Đã thêm ảnh cho tour!", maHinhAnh = img.MaHinhAnh });
    }

    // DELETE: api/tours/1/images/5
    [HttpDelete("{tourId:int}/images/{imageId:int}")]
    public async Task<IActionResult> DeleteTourImage(int tourId, int imageId)
    {
        var img = await _context.HinhAnhTours
            .FirstOrDefaultAsync(h => h.MaTour == tourId && h.MaHinhAnh == imageId);

        if (img == null)
            return NotFound(new { message = "Không tìm thấy ảnh phụ." });

        _context.HinhAnhTours.Remove(img);
        await _context.SaveChangesAsync();

        return Ok(new { message = "Đã xóa ảnh phụ!" });
    }

    // POST: api/tours
    [HttpPost]
    public async Task<IActionResult> CreateTour([FromBody] CreateTourRequest req)
    {
        var loaiHinh = req.LoaiHinhTour is "CoDinh" or "KhachDoan" or "CaHai"
            ? req.LoaiHinhTour
            : "CaHai";

        var ngayKhoiHanh = req.NgayKhoiHanh ?? DateOnly.FromDateTime(DateTime.Now.AddDays(14));

        var tour = new TourDuLich
        {
            TenTour = req.TenTour,
            MaDiaDiem = req.MaDiaDiem,
            ThoiGian = req.ThoiGian,
            GiaNguoiLon = req.GiaNguoiLon,
            GiaTreEm = req.GiaTreEm,
            SoChoToiDa = req.SoChoToiDa,
            NgayKhoiHanh = ngayKhoiHanh,
            NgayHanChotDangKy = req.NgayHanChotDangKy,
            PhanTramGiam = req.PhanTramGiam,
            LichTrinh = req.LichTrinh ?? "",
            AnhDaiDien = req.AnhDaiDien ?? "https://images.unsplash.com/photo-1528127269322-539801943592",
            LoaiHinhTour = loaiHinh,
            BiAn = false
        };

        _context.TourDuLiches.Add(tour);
        await _context.SaveChangesAsync();

        return Ok(new { message = "Thêm tour mới thành công!", maTour = tour.MaTour });
    }

    // PUT: api/tours/1
    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateTour(int id, [FromBody] CreateTourRequest req)
    {
        var tour = await _context.TourDuLiches.FindAsync(id);
        if (tour == null) return NotFound(new { message = "Không tìm thấy tour." });

        tour.TenTour = req.TenTour;
        tour.MaDiaDiem = req.MaDiaDiem;
        tour.ThoiGian = req.ThoiGian;
        tour.GiaNguoiLon = req.GiaNguoiLon;
        tour.GiaTreEm = req.GiaTreEm;
        tour.SoChoToiDa = req.SoChoToiDa;
        if (req.NgayKhoiHanh.HasValue) tour.NgayKhoiHanh = req.NgayKhoiHanh.Value;
        tour.NgayHanChotDangKy = req.NgayHanChotDangKy;
        tour.PhanTramGiam = req.PhanTramGiam;
        if (req.LichTrinh != null) tour.LichTrinh = req.LichTrinh;
        if (!string.IsNullOrWhiteSpace(req.AnhDaiDien)) tour.AnhDaiDien = req.AnhDaiDien;
        if (req.LoaiHinhTour is "CoDinh" or "KhachDoan" or "CaHai")
            tour.LoaiHinhTour = req.LoaiHinhTour;

        await _context.SaveChangesAsync();
        return Ok(new { message = "Cập nhật tour thành công!" });
    }

    // PUT: api/tours/1/toggle-hide
    [HttpPut("{id:int}/toggle-hide")]
    public async Task<IActionResult> ToggleHideTour(int id)
    {
        var tour = await _context.TourDuLiches.FindAsync(id);
        if (tour == null) return NotFound(new { message = "Không tìm thấy tour." });

        tour.BiAn = !tour.BiAn;
        await _context.SaveChangesAsync();

        return Ok(new
        {
            biAn = tour.BiAn,
            message = tour.BiAn ? $"Đã ẩn tour #{id}." : $"Đã hiển thị lại tour #{id}."
        });
    }

    // DELETE: api/tours/1
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteTour(int id)
    {
        var tour = await _context.TourDuLiches.FindAsync(id);
        if (tour == null) return NotFound(new { message = "Không tìm thấy tour." });

        _context.TourDuLiches.Remove(tour);
        await _context.SaveChangesAsync();
        return Ok(new { message = "Đã xóa tour." });
    }
}