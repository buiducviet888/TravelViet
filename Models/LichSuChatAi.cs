using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class LichSuChatAi
{
    public int MaTinNhan { get; set; }

    public string MaPhienChat { get; set; } = null!;

    public int? MaNguoiDung { get; set; }

    public string NguoiGui { get; set; } = null!;

    public string NoiDung { get; set; } = null!;

    public int? MaTourGoiY { get; set; }

    public DateTime? ThoiGianGui { get; set; }

    public virtual NguoiDung? MaNguoiDungNavigation { get; set; }

    public virtual TourDuLich? MaTourGoiYNavigation { get; set; }
}
