using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class DanhGium
{
    public int MaDanhGia { get; set; }

    public int MaNguoiDung { get; set; }

    public int MaTour { get; set; }

    public int SoSao { get; set; }

    public string? BinhLuan { get; set; }

    public DateTime? NgayDanhGia { get; set; }

    public virtual NguoiDung MaNguoiDungNavigation { get; set; } = null!;

    public virtual TourDuLich MaTourNavigation { get; set; } = null!;
}
