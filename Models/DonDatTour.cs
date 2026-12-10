using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class DonDatTour
{
    public int MaDonDat { get; set; }
    public string? PhuongThucThanhToan { get; set; }
    public decimal SoTienDaThanhToan { get; set; } = 0;
    public int MaNguoiDung { get; set; }

    public int MaTour { get; set; }

    public int? MaKhuyenMai { get; set; }

    public DateTime? NgayDat { get; set; }

    public DateOnly NgayDi { get; set; }

    public int SoNguoiLon { get; set; }

    public int SoTreEm { get; set; }

    public decimal SoTienGiam { get; set; }

    public decimal TongTien { get; set; }

    public string TrangThaiDon { get; set; } = null!;

    public string TrangThaiThanhToan { get; set; } = null!;

    public string LoaiDat { get; set; } = "CoDinh";

    public virtual KhuyenMai? MaKhuyenMaiNavigation { get; set; }

    public virtual NguoiDung MaNguoiDungNavigation { get; set; } = null!;

    public virtual TourDuLich MaTourNavigation { get; set; } = null!;
}