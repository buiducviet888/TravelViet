using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class NguoiDung
{
    public int MaNguoiDung { get; set; }

    public string HoTen { get; set; } = null!;

    public string Email { get; set; } = null!;

    public string MatKhau { get; set; } = null!;

    public string? SoDienThoai { get; set; }

    public string VaiTro { get; set; } = null!;

    public DateTime? NgayTao { get; set; }

    public string HangThanhVien { get; set; } = "Dong";

    public bool BiKhoa { get; set; } = false;

    public virtual ICollection<DanhGium> DanhGia { get; set; } = new List<DanhGium>();

    public virtual ICollection<DonDatTour> DonDatTours { get; set; } = new List<DonDatTour>();

    public virtual ICollection<LichSuChatAi> LichSuChatAis { get; set; } = new List<LichSuChatAi>();
}