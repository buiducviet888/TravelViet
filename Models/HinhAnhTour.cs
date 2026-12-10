using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class HinhAnhTour
{
    public int MaHinhAnh { get; set; }

    public int MaTour { get; set; }

    public string DuongDanAnh { get; set; } = null!;

    public virtual TourDuLich MaTourNavigation { get; set; } = null!;
}
