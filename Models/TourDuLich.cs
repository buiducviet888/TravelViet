using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class TourDuLich
{
    public int MaTour { get; set; }

    public int MaDiaDiem { get; set; }

    public string TenTour { get; set; } = null!;

    public string ThoiGian { get; set; } = null!;

    public decimal GiaNguoiLon { get; set; }

    public decimal GiaTreEm { get; set; }

    public int SoChoToiDa { get; set; }

    public DateOnly NgayKhoiHanh { get; set; }

    public DateOnly? NgayHanChotDangKy { get; set; }

    public int PhanTramGiam { get; set; }

    public string? LichTrinh { get; set; }

    public string? AnhDaiDien { get; set; }
    public bool BiAn { get; set; } = false;
    public string LoaiHinhTour { get; set; } = "CaHai";

    public virtual ICollection<DanhGium> DanhGia { get; set; } = new List<DanhGium>();

    public virtual ICollection<DonDatTour> DonDatTours { get; set; } = new List<DonDatTour>();

    public virtual ICollection<HinhAnhTour> HinhAnhTours { get; set; } = new List<HinhAnhTour>();

    public virtual ICollection<LichSuChatAi> LichSuChatAis { get; set; } = new List<LichSuChatAi>();

    public virtual DiaDiem MaDiaDiemNavigation { get; set; } = null!;

    public virtual ICollection<ChuDeTour> MaChuDes { get; set; } = new List<ChuDeTour>();
}