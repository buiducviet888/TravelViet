using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class DiaDiem
{
    public int MaDiaDiem { get; set; }

    public string TenDiaDiem { get; set; } = null!;

    public string KhuVuc { get; set; } = null!;

    public string LoaiTour { get; set; } = null!;

    public string? MoTa { get; set; }

    public string? HinhAnh { get; set; }

    public virtual ICollection<TourDuLich> TourDuLiches { get; set; } = new List<TourDuLich>();
}
