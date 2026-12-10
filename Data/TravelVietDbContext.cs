using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore;
using TravelViet.Models;

namespace TravelViet.Data;

public partial class TravelVietDbContext : DbContext
{
    public TravelVietDbContext(DbContextOptions<TravelVietDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<ChuDeTour> ChuDeTours { get; set; }

    public virtual DbSet<DanhGium> DanhGia { get; set; }

    public virtual DbSet<DiaDiem> DiaDiems { get; set; }

    public virtual DbSet<DonDatTour> DonDatTours { get; set; }

    public virtual DbSet<HangThanhVien> HangThanhViens { get; set; }

    public virtual DbSet<HinhAnhTour> HinhAnhTours { get; set; }

    public virtual DbSet<KhuyenMai> KhuyenMais { get; set; }

    public virtual DbSet<KienThucAi> KienThucAis { get; set; }

    public virtual DbSet<LichSuChatAi> LichSuChatAis { get; set; }

    public virtual DbSet<NguoiDung> NguoiDungs { get; set; }

    public virtual DbSet<TourDuLich> TourDuLiches { get; set; }

    public virtual DbSet<YeuCauHoTro> YeuCauHoTros { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ChuDeTour>(entity =>
        {
            entity.HasKey(e => e.MaChuDe).HasName("PK__ChuDeTou__358545118C770685");

            entity.ToTable("ChuDeTour");

            entity.HasIndex(e => e.TenChuDe, "UQ__ChuDeTou__19B17CFB73B5E967").IsUnique();

            entity.Property(e => e.MoTa).HasMaxLength(300);
            entity.Property(e => e.TenChuDe).HasMaxLength(100);
        });

        modelBuilder.Entity<DanhGium>(entity =>
        {
            entity.HasKey(e => e.MaDanhGia).HasName("PK__DanhGia__AA9515BF5E547299");

            entity.Property(e => e.BinhLuan).HasMaxLength(1000);
            entity.Property(e => e.NgayDanhGia)
                .HasDefaultValueSql("(getdate())")
                .HasColumnType("datetime");

            entity.HasOne(d => d.MaNguoiDungNavigation).WithMany(p => p.DanhGia)
                .HasForeignKey(d => d.MaNguoiDung)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_DanhGia_NguoiDung");

            entity.HasOne(d => d.MaTourNavigation).WithMany(p => p.DanhGia)
                .HasForeignKey(d => d.MaTour)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_DanhGia_TourDuLich");
        });

        modelBuilder.Entity<DiaDiem>(entity =>
        {
            entity.HasKey(e => e.MaDiaDiem).HasName("PK__DiaDiem__F015962A669BCDED");

            entity.ToTable("DiaDiem");

            entity.Property(e => e.HinhAnh)
                .HasMaxLength(500)
                .IsUnicode(false);
            entity.Property(e => e.KhuVuc).HasMaxLength(50);
            entity.Property(e => e.LoaiTour)
                .HasMaxLength(20)
                .IsUnicode(false)
                .HasDefaultValue("TrongNuoc");
            entity.Property(e => e.TenDiaDiem).HasMaxLength(100);
        });

        modelBuilder.Entity<DonDatTour>(entity =>
        {
            entity.HasKey(e => e.MaDonDat).HasName("PK__DonDatTo__CD361BACE0A81C1D");

            entity.ToTable("DonDatTour");

            entity.Property(e => e.NgayDat)
                .HasDefaultValueSql("(getdate())")
                .HasColumnType("datetime");
            entity.Property(e => e.SoNguoiLon).HasDefaultValue(1);
            entity.Property(e => e.SoTienGiam).HasColumnType("decimal(18, 0)");
            entity.Property(e => e.TongTien).HasColumnType("decimal(18, 0)");
            entity.Property(e => e.TrangThaiDon)
                .HasMaxLength(50)
                .HasDefaultValue("Chờ xác nhận");
            entity.Property(e => e.TrangThaiThanhToan)
                .HasMaxLength(50)
                .HasDefaultValue("Chưa thanh toán");
            entity.Property(e => e.PhuongThucThanhToan).HasMaxLength(100);
            entity.Property(e => e.SoTienDaThanhToan)
                .HasColumnType("decimal(18, 0)")
                .HasDefaultValue(0m);
            entity.HasOne(d => d.MaKhuyenMaiNavigation).WithMany(p => p.DonDatTours)
                .HasForeignKey(d => d.MaKhuyenMai)
                .HasConstraintName("FK_DonDatTour_KhuyenMai");

            entity.HasOne(d => d.MaNguoiDungNavigation).WithMany(p => p.DonDatTours)
                .HasForeignKey(d => d.MaNguoiDung)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_DonDatTour_NguoiDung");

            entity.HasOne(d => d.MaTourNavigation).WithMany(p => p.DonDatTours)
                .HasForeignKey(d => d.MaTour)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_DonDatTour_TourDuLich");
        });

        modelBuilder.Entity<HangThanhVien>(entity =>
        {
            entity.HasKey(e => e.MaHang);

            entity.ToTable("HangThanhVien");

            entity.Property(e => e.MaHang)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.TenHang).HasMaxLength(100);
            entity.Property(e => e.ChiTieuToiThieu).HasColumnType("decimal(18, 0)");
            entity.Property(e => e.PhanTramGiam)
                .HasColumnType("decimal(5, 2)")
                .HasDefaultValue(0m);
            entity.Property(e => e.MoTa).HasMaxLength(300);
        });

        modelBuilder.Entity<HinhAnhTour>(entity =>
        {
            entity.HasKey(e => e.MaHinhAnh).HasName("PK__HinhAnhT__A9C37A9BA2D8DF6F");

            entity.ToTable("HinhAnhTour");

            entity.Property(e => e.DuongDanAnh)
                .HasMaxLength(500)
                .IsUnicode(false);

            entity.HasOne(d => d.MaTourNavigation).WithMany(p => p.HinhAnhTours)
                .HasForeignKey(d => d.MaTour)
                .HasConstraintName("FK_HinhAnhTour_TourDuLich");
        });

        modelBuilder.Entity<KhuyenMai>(entity =>
        {
            entity.HasKey(e => e.MaKhuyenMai).HasName("PK__KhuyenMa__6F56B3BD8AD90921");

            entity.ToTable("KhuyenMai");

            entity.HasIndex(e => e.MaCode, "UQ__KhuyenMa__152C7C5CC8FD98A7").IsUnique();

            entity.Property(e => e.DonToiThieu).HasColumnType("decimal(18, 0)");
            entity.Property(e => e.GiaTriGiam).HasColumnType("decimal(18, 0)");
            entity.Property(e => e.HangThanhVien)
                .HasMaxLength(20)
                .IsUnicode(false)
                .HasDefaultValue("TatCa");
            entity.Property(e => e.LoaiGiam)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.MaCode)
                .HasMaxLength(50)
                .IsUnicode(false);
            entity.Property(e => e.SoLuongConLai).HasDefaultValue(50);
            entity.Property(e => e.TenChuongTrinh).HasMaxLength(200);
            entity.Property(e => e.TrangThai).HasDefaultValue(true);
        });

        modelBuilder.Entity<KienThucAi>(entity =>
        {
            entity.HasKey(e => e.MaKienThuc).HasName("PK__KienThuc__E116CA0E8B33ECA6");

            entity.ToTable("KienThucAI");

            entity.Property(e => e.CauHoiMau).HasMaxLength(300);
            entity.Property(e => e.ChuDe).HasMaxLength(100);
            entity.Property(e => e.HienThiGoiY).HasDefaultValue(true);
        });

        modelBuilder.Entity<LichSuChatAi>(entity =>
        {
            entity.HasKey(e => e.MaTinNhan).HasName("PK__LichSuCh__E5B3062AD79974DC");

            entity.ToTable("LichSuChatAI");

            entity.Property(e => e.MaPhienChat)
                .HasMaxLength(100)
                .IsUnicode(false);
            entity.Property(e => e.NguoiGui)
                .HasMaxLength(20)
                .IsUnicode(false);
            entity.Property(e => e.ThoiGianGui)
                .HasDefaultValueSql("(getdate())")
                .HasColumnType("datetime");

            entity.HasOne(d => d.MaNguoiDungNavigation).WithMany(p => p.LichSuChatAis)
                .HasForeignKey(d => d.MaNguoiDung)
                .HasConstraintName("FK_LichSuChatAI_NguoiDung");

            entity.HasOne(d => d.MaTourGoiYNavigation).WithMany(p => p.LichSuChatAis)
                .HasForeignKey(d => d.MaTourGoiY)
                .HasConstraintName("FK_LichSuChatAI_TourDuLich");
        });

        modelBuilder.Entity<NguoiDung>(entity =>
        {
            entity.HasKey(e => e.MaNguoiDung).HasName("PK__NguoiDun__C539D762AC9AC34E");

            entity.ToTable("NguoiDung");

            entity.HasIndex(e => e.Email, "UQ__NguoiDun__A9D105340813A93A").IsUnique();

            entity.Property(e => e.BiKhoa)
                .HasDefaultValue(false);
            entity.Property(e => e.Email)
                .HasMaxLength(100)
                .IsUnicode(false);
            entity.Property(e => e.HangThanhVien)
                .HasMaxLength(20)
                .IsUnicode(false)
                .HasDefaultValue("Dong");
            entity.Property(e => e.HoTen).HasMaxLength(100);
            entity.Property(e => e.MatKhau)
                .HasMaxLength(255)
                .IsUnicode(false);
            entity.Property(e => e.NgayTao)
                .HasDefaultValueSql("(getdate())")
                .HasColumnType("datetime");
            entity.Property(e => e.SoDienThoai)
                .HasMaxLength(15)
                .IsUnicode(false);
            entity.Property(e => e.VaiTro)
                .HasMaxLength(20)
                .IsUnicode(false)
                .HasDefaultValue("KhachHang");
        });

        modelBuilder.Entity<TourDuLich>(entity =>
        {
            entity.HasKey(e => e.MaTour).HasName("PK__TourDuLi__4E5557DED986CF1E");

            entity.ToTable("TourDuLich");

            entity.Property(e => e.AnhDaiDien)
                .HasMaxLength(500)
                .IsUnicode(false);
            entity.Property(e => e.BiAn)
                .HasDefaultValue(false);
            entity.Property(e => e.GiaNguoiLon).HasColumnType("decimal(18, 0)");
            entity.Property(e => e.GiaTreEm).HasColumnType("decimal(18, 0)");
            entity.Property(e => e.NgayHanChotDangKy).HasColumnType("date");
            entity.Property(e => e.SoChoToiDa).HasDefaultValue(20);
            entity.Property(e => e.TenTour).HasMaxLength(200);
            entity.Property(e => e.ThoiGian).HasMaxLength(50);

            entity.HasOne(d => d.MaDiaDiemNavigation).WithMany(p => p.TourDuLiches)
                .HasForeignKey(d => d.MaDiaDiem)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_TourDuLich_DiaDiem");

            entity.HasMany(d => d.MaChuDes).WithMany(p => p.MaTours)
                .UsingEntity<Dictionary<string, object>>(
                    "TourChuDe",
                    r => r.HasOne<ChuDeTour>().WithMany()
                        .HasForeignKey("MaChuDe")
                        .HasConstraintName("FK_TourChuDe_ChuDe"),
                    l => l.HasOne<TourDuLich>().WithMany()
                        .HasForeignKey("MaTour")
                        .HasConstraintName("FK_TourChuDe_Tour"),
                    j =>
                    {
                        j.HasKey("MaTour", "MaChuDe").HasName("PK__Tour_Chu__4D0D038F270FFE62");
                        j.ToTable("Tour_ChuDe");
                    });
        });

        modelBuilder.Entity<YeuCauHoTro>(entity =>
        {
            entity.HasKey(e => e.MaYeuCau).HasName("PK__YeuCauHo__CFA5DF4ED4D9B24D");

            entity.ToTable("YeuCauHoTro");

            entity.Property(e => e.HoTen).HasMaxLength(100);
            entity.Property(e => e.NgayGui)
                .HasDefaultValueSql("(getdate())")
                .HasColumnType("datetime");
            entity.Property(e => e.NoiDung).HasMaxLength(1000);
            entity.Property(e => e.SoDienThoai)
                .HasMaxLength(15)
                .IsUnicode(false);
            entity.Property(e => e.TrangThai)
                .HasMaxLength(50)
                .HasDefaultValue("Chưa xử lý");
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}