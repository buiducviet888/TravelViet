using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class ChuDeTour
{
    public int MaChuDe { get; set; }

    public string TenChuDe { get; set; } = null!;

    public string? MoTa { get; set; }

    public virtual ICollection<TourDuLich> MaTours { get; set; } = new List<TourDuLich>();
}
