using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class KhuyenMai
{
    public int MaKhuyenMai { get; set; }

    public string MaCode { get; set; } = null!;

    public string TenChuongTrinh { get; set; } = null!;

    public string LoaiGiam { get; set; } = null!;
    public string HangThanhVien { get; set; } = "TatCa";
    public decimal GiaTriGiam { get; set; }

    public decimal DonToiThieu { get; set; }

    public DateOnly NgayBatDau { get; set; }

    public DateOnly NgayKetThuc { get; set; }

    public int SoLuongConLai { get; set; }

    public bool TrangThai { get; set; }

    public virtual ICollection<DonDatTour> DonDatTours { get; set; } = new List<DonDatTour>();
}
