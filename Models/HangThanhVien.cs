using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace TravelViet.Models;

[Table("HangThanhVien")]
public class HangThanhVien
{
    [Key]
    [MaxLength(20)]
    public string MaHang { get; set; } = null!;

    [MaxLength(100)]
    public string TenHang { get; set; } = null!;

    public decimal ChiTieuToiThieu { get; set; }

    public decimal PhanTramGiam { get; set; } = 0;

    [MaxLength(300)]
    public string? MoTa { get; set; }
}