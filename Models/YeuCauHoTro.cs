using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class YeuCauHoTro
{
    public int MaYeuCau { get; set; }

    public string HoTen { get; set; } = null!;

    public string SoDienThoai { get; set; } = null!;

    public string NoiDung { get; set; } = null!;

    public string TrangThai { get; set; } = null!;

    public DateTime? NgayGui { get; set; }
}
