using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TravelViet.Data;

namespace TravelViet.Controllers;

[Route("api/[controller]")]
[ApiController]
public class AiController : ControllerBase
{
    private readonly TravelVietDbContext _context;
    private readonly IConfiguration _config;
    private readonly IHttpClientFactory _httpClientFactory;

    public AiController(
        TravelVietDbContext context,
        IConfiguration config,
        IHttpClientFactory httpClientFactory)
    {
        _context = context;
        _config = config;
        _httpClientFactory = httpClientFactory;
    }

    public record ChatMessageItem(string Role, string Content);

    public record AiChatRequest(
        string Message,
        int? MaNguoiDung = null,
        List<ChatMessageItem>? History = null
    );

    public record SuggestedTourDto(
        int MaTour,
        string TenTour,
        string DiaDiem,
        string ThoiGian,
        decimal GiaNguoiLon,
        int PhanTramGiam,
        int SoChoConLai,
        string LoaiHinhTour
    );

    private static string CleanMarkdownReply(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;

        var text = raw;
        // Xóa các dòng kẻ bảng Markdown như |---|---|
        text = Regex.Replace(text, @"^\s*\|?[-:\s|]+\|\s*$", "", RegexOptions.Multiline);
        // Thay dấu | ngăn cột bảng thành dấu chấm ngăn cách gọn
        text = text.Replace("|", " · ");
        // Bỏ cặp dấu ** và `
        text = Regex.Replace(text, @"\*\*(.*?)\*\*", "$1");
        text = Regex.Replace(text, @"`([^`]+)`", "$1");
        // Gom các dòng trống liên tiếp
        text = Regex.Replace(text, @"\n{3,}", "\n\n");

        return text.Trim();
    }

    [HttpPost("chat")]
    public async Task<IActionResult> Chat([FromBody] AiChatRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Message))
            return BadRequest(new { reply = "Vui lòng nhập câu hỏi hoặc nhu cầu chuyến đi." });

        var userMessage = req.Message.Trim();

        string? userTier = null;
        if (req.MaNguoiDung.HasValue)
        {
            var u = await _context.NguoiDungs.FindAsync(req.MaNguoiDung.Value);
            userTier = u?.HangThanhVien;
        }

        var rawTours = await _context.TourDuLiches
            .Where(t => !t.BiAn)
            .Include(t => t.MaDiaDiemNavigation)
            .Include(t => t.DonDatTours)
            .Select(t => new
            {
                t.MaTour,
                t.TenTour,
                t.ThoiGian,
                t.GiaNguoiLon,
                t.GiaTreEm,
                t.SoChoToiDa,
                SoChoDaDat = t.DonDatTours
                    .Where(b => b.TrangThaiDon != "Đã hủy"
                             && b.TrangThaiDon != "Chờ xác nhận đoàn riêng"
                             && b.LoaiDat != "KhachDoan"
                             && b.NgayDi == t.NgayKhoiHanh)
                    .Sum(b => (int?)(b.SoNguoiLon + b.SoTreEm)) ?? 0,
                t.NgayKhoiHanh,
                t.PhanTramGiam,
                t.LoaiHinhTour,
                DiaDiem = t.MaDiaDiemNavigation.TenDiaDiem,
                LoaiTour = t.MaDiaDiemNavigation.LoaiTour
            })
            .ToListAsync();

        var tours = rawTours.Select(t => new SuggestedTourDto(
            t.MaTour,
            t.TenTour,
            t.DiaDiem,
            t.ThoiGian,
            t.GiaNguoiLon,
            t.PhanTramGiam,
            Math.Max(0, t.SoChoToiDa - t.SoChoDaDat),
            t.LoaiHinhTour
        )).ToList();

        var today = DateOnly.FromDateTime(DateTime.Now);
        var activePromos = await _context.KhuyenMais
            .Where(k => k.TrangThai && k.SoLuongConLai > 0 && k.NgayKetThuc >= today)
            .Select(k => new { k.MaCode, k.TenChuongTrinh, k.HangThanhVien, k.LoaiGiam, k.GiaTriGiam, k.DonToiThieu })
            .ToListAsync();

        var apiKey = _config["Groq:ApiKey"];
        var model = _config["Groq:Model"] ?? "openai/gpt-oss-20b";

        if (!string.IsNullOrWhiteSpace(apiKey))
        {
            try
            {
                var tourContext = string.Join("\n", tours.Select(t =>
                {
                    var loaiHinhText = t.LoaiHinhTour == "KhachDoan"
                        ? "Chỉ nhận khách đoàn (từ 10 khách)"
                        : t.LoaiHinhTour == "CoDinh"
                            ? "Tour cố định"
                            : "Tour cố định & Khách đoàn (từ 10 khách)";
                    return $"- [#{t.MaTour}] {t.TenTour} | Địa điểm: {t.DiaDiem} | Thời gian: {t.ThoiGian} | Giá NL: {t.GiaNguoiLon:N0}đ | Giảm: {t.PhanTramGiam}% | Còn: {t.SoChoConLai} chỗ | Hình thức: {loaiHinhText}";
                }));

                var promoContext = activePromos.Count > 0
                    ? string.Join("\n", activePromos.Select(p =>
                        $"- {p.MaCode}: {p.TenChuongTrinh} | Hạng: {p.HangThanhVien} | Giảm: {(p.LoaiGiam == "PhanTram" ? p.GiaTriGiam + "%" : p.GiaTriGiam.ToString("N0") + "đ")} | Tối thiểu: {p.DonToiThieu:N0}đ"))
                    : "- Không có mã khuyến mãi đặc biệt đang mở.";

                var systemPrompt =
                    "Bạn là trợ lý tư vấn du lịch của TravelViet. Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, thân thiện và viết trọn vẹn từng mục, không cắt ngang giữa chừng.\n" +
                    "QUY TẮC ĐỊNH DẠNG (BẮT BUỘC):\n" +
                    "- KHÔNG dùng bảng Markdown (tuyệt đối không dùng ký tự | hay |---|).\n" +
                    "- KHÔNG dùng dấu sao ** để in đậm hay dấu # làm tiêu đề; chỉ viết văn bản thuần tự nhiên.\n" +
                    "- Trình bày từng mục bằng gạch đầu dòng ngắn gọn (•), mỗi ý một dòng rõ ràng để dễ đọc trên khung chat nhỏ.\n" +
                    "QUY TẮC NGHIỆP VỤ:\n" +
                    "1. Chỉ nhắc tới tour và địa danh nằm trong DANH SÁCH TOUR bên dưới; tuyệt đối không bịa thêm địa danh sai vùng miền hoặc không có trong dữ liệu.\n" +
                    "2. Khi khách hỏi lịch trình (ví dụ 3 ngày 2 đêm), hãy bám sát thời lượng của tour và các điểm nhấn có trong tên tour/địa điểm.\n" +
                    "3. Nếu khách hỏi đi theo đoàn / công ty / nhóm đông người, hãy gợi ý các tour hỗ trợ Khách đoàn (tối thiểu 10 khách, chọn ngày khởi hành riêng).\n" +
                    "4. Về thanh toán, đặt cọc và hoàn tiền: khách có thể chọn đặt cọc 50% giá trị đơn để giữ chỗ hoặc thanh toán 100%; nếu hủy đơn đã thanh toán hoặc đã đặt cọc, trạng thái thanh toán sẽ chuyển sang Chờ hoàn tiền để quản trị viên xác nhận và xử lý hoàn trả. Tuyệt đối không tự bịa mốc thời gian hủy 30 ngày hay cọc 30%.\n" +
                    "5. Về mã giảm giá và ưu đãi: chỉ nhắc tới mã có trong KHUYẾN MÃI HIỆU LỰC bên dưới (không tự bịa mã như TRAVEL10); nếu khách có hạng thành viên, hệ thống áp dụng ưu đãi giảm giá tour theo hạng tương ứng.\n" +
                    "6. Không nói 'bấm vào tour bên dưới' nếu không chắc có thẻ tour; chỉ nêu tên tour rõ ràng.\n" +
                    (string.IsNullOrWhiteSpace(userTier) ? "" : $"Hạng thành viên hiện tại của khách: {userTier}.\n") +
                    $"DANH SÁCH TOUR:\n{tourContext}\n" +
                    $"KHUYẾN MÃI HIỆU LỰC:\n{promoContext}";

                var messages = new List<object>
                {
                    new { role = "system", content = systemPrompt }
                };

                if (req.History != null)
                {
                    foreach (var h in req.History.TakeLast(6))
                    {
                        var role = h.Role == "assistant" ? "assistant" : "user";
                        if (!string.IsNullOrWhiteSpace(h.Content))
                            messages.Add(new { role, content = h.Content });
                    }
                }

                messages.Add(new { role = "user", content = userMessage });

                var client = _httpClientFactory.CreateClient();
                client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

                var payload = JsonSerializer.Serialize(new
                {
                    model,
                    messages,
                    temperature = 0.35,
                    max_tokens = 1500
                });

                using var httpReq = new HttpRequestMessage(HttpMethod.Post, "https://api.groq.com/openai/v1/chat/completions")
                {
                    Content = new StringContent(payload, Encoding.UTF8, "application/json")
                };

                using var res = await client.SendAsync(httpReq);
                var rawBody = await res.Content.ReadAsStringAsync();

                if (res.IsSuccessStatusCode)
                {
                    using var doc = JsonDocument.Parse(rawBody);
                    var reply = doc.RootElement
                        .GetProperty("choices")[0]
                        .GetProperty("message")
                        .GetProperty("content")
                        .GetString();

                    if (!string.IsNullOrWhiteSpace(reply))
                    {
                        var cleanedReply = CleanMarkdownReply(reply);
                        var matched = tours
                            .Where(t => cleanedReply.Contains(t.TenTour, StringComparison.OrdinalIgnoreCase)
                                      || cleanedReply.Contains(t.DiaDiem, StringComparison.OrdinalIgnoreCase)
                                      || userMessage.Contains(t.DiaDiem, StringComparison.OrdinalIgnoreCase))
                            .Take(3)
                            .ToList();

                        if (matched.Count == 0)
                            matched = tours.Where(t => t.SoChoConLai > 0).Take(2).ToList();

                        return Ok(new { reply = cleanedReply, suggestedTours = matched });
                    }
                }
            }
            catch
            {
                // Rơi về chế độ gợi ý cục bộ nếu gọi API gặp sự cố mạng/key
            }
        }

        // Chế độ dự phòng khi chưa cấu hình Groq:ApiKey
        var lower = userMessage.ToLowerInvariant();
        var filtered = tours
            .Where(t => lower.Contains(t.DiaDiem.ToLowerInvariant())
                     || t.TenTour.ToLowerInvariant().Contains(lower))
            .Where(t => t.SoChoConLai > 0)
            .OrderBy(t => t.GiaNguoiLon)
            .Take(3)
            .ToList();

        if (filtered.Count == 0)
            filtered = tours.Where(t => t.SoChoConLai > 0).OrderBy(t => t.GiaNguoiLon).Take(3).ToList();

        var lines = filtered.Select(t =>
        {
            var giamText = t.PhanTramGiam > 0 ? $" (giảm {t.PhanTramGiam}%)" : "";
            return $"• {t.TenTour} ({t.DiaDiem}, {t.ThoiGian}): {t.GiaNguoiLon:N0}đ/khách lớn{giamText}, còn {t.SoChoConLai} chỗ.";
        });

        var promoNote = activePromos.Count > 0
            ? "\n\nMã ưu đãi đang hiệu lực: " + string.Join(", ", activePromos.Take(3).Select(p => p.MaCode)) + "."
            : "";

        var fallbackReply =
            "Mình gợi ý các tour đang còn chỗ phù hợp trên TravelViet:\n" +
            string.Join("\n", lines) +
            promoNote +
            "\n\nBạn cần mình gợi ý lịch trình chi tiết theo ngày hay tính chi phí theo số lượng khách?";

        return Ok(new { reply = fallbackReply, suggestedTours = filtered });
    }
}