using System;
using System.Collections.Generic;

namespace TravelViet.Models;

public partial class KienThucAi
{
    public int MaKienThuc { get; set; }

    public string ChuDe { get; set; } = null!;

    public string CauHoiMau { get; set; } = null!;

    public string NoiDungTraLoi { get; set; } = null!;

    public bool HienThiGoiY { get; set; }
}
