import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/api';

function formatDateVi(rawDate) {
    if (!rawDate) return 'Đang cập nhật';
    const str = String(rawDate).slice(0, 10);
    const parts = str.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    const d = new Date(rawDate);
    return Number.isNaN(d.getTime()) ? str : d.toLocaleDateString('vi-VN');
}

function getLocalDateStr(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function extractDaysCount(thoiGian) {
    if (!thoiGian) return 0;
    const match = String(thoiGian).match(/(\d+)\s*ngày/i);
    return match ? Number(match[1]) : 0;
}

export default function HomePage() {
    const storedUser = JSON.parse(localStorage.getItem('user') || 'null');
    const [currentUser, setCurrentUser] = useState(storedUser);

    const [tours, setTours] = useState([]);
    const [promotions, setPromotions] = useState([]);
    const [upcomingBookings, setUpcomingBookings] = useState([]);
    const [copiedCode, setCopiedCode] = useState('');

    const [activeTourTab, setActiveTourTab] = useState('CoDinh'); // 'CoDinh' | 'KhachDoan'
    const [loaiTour, setLoaiTour] = useState('');
    const [keyword, setKeyword] = useState('');
    const [priceRange, setPriceRange] = useState('all'); // 'all' | 'under3m' | '3m_7m' | '7m_15m' | 'over15m'
    const [durationFilter, setDurationFilter] = useState('all'); // 'all' | 'short' | '3d2n' | '4d3n' | 'long'
    const [sortBy, setSortBy] = useState('default'); // 'default' | 'price_asc' | 'price_desc' | 'discount_desc'
    const [onlyAvailable, setOnlyAvailable] = useState(false);
    const [onlyDiscount, setOnlyDiscount] = useState(false);
    const [loading, setLoading] = useState(false);

    const fetchTours = async () => {
        setLoading(true);
        try {
            const res = await api.get('/tours', {
                params: {
                    loaiTour: loaiTour || undefined,
                    loaiHinhTour: activeTourTab,
                    keyword: keyword.trim() || undefined,
                },
            });
            setTours(res.data || []);
        } finally {
            setLoading(false);
        }
    };

    const fetchPromotions = async () => {
        const endpoints = ['/promotions', '/khuyenmai', '/vouchers'];
        for (const ep of endpoints) {
            try {
                const res = await api.get(ep);
                if (Array.isArray(res.data)) {
                    setPromotions(res.data);
                    return;
                }
            } catch {
                // Thử endpoint tiếp theo nếu chưa có route này
            }
        }
        setPromotions([]);
    };

    const fetchUpcomingBookings = async (userId) => {
        if (!userId) {
            setUpcomingBookings([]);
            return;
        }
        try {
            const res = await api.get(`/bookings/user/${userId}`);
            const todayStr = getLocalDateStr();

            const upcoming = (res.data || [])
                .filter((b) => {
                    if (b.trangThaiDon === 'Đã hủy' || b.trangThaiDon === 'Hoàn thành') return false;
                    const departStr = b.ngayDi ? String(b.ngayDi).slice(0, 10) : '';
                    return Boolean(departStr) && departStr >= todayStr;
                })
                .sort((a, b) => String(a.ngayDi).localeCompare(String(b.ngayDi)));

            setUpcomingBookings(upcoming);
        } catch {
            setUpcomingBookings([]);
        }
    };

    useEffect(() => {
        fetchPromotions();

        if (storedUser?.maNguoiDung) {
            fetchUpcomingBookings(storedUser.maNguoiDung);

            api.get('/auth/users')
                .then((res) => {
                    const fresh = (res.data || []).find((u) => u.maNguoiDung === storedUser.maNguoiDung);
                    if (fresh) {
                        const merged = { ...storedUser, ...fresh };
                        setCurrentUser(merged);
                        localStorage.setItem('user', JSON.stringify(merged));
                    }
                })
                .catch(() => { });
        }
    }, []);

    useEffect(() => {
        fetchTours();
    }, [loaiTour, activeTourTab]);

    // Chỉ hiển thị khuyến mãi còn hiệu lực áp dụng cho TatCa hoặc đúng hạng của tài khoản đang đăng nhập
    const visiblePromotions = useMemo(() => {
        const userTier = currentUser?.hangThanhVien || 'Dong';
        const todayStr = getLocalDateStr();

        return promotions.filter((km) => {
            const isActive = km.trangThai ?? km.TrangThai ?? true;
            if (!isActive) return false;

            const remaining = Number(km.soLuongConLai ?? km.SoLuongConLai ?? 1);
            if (remaining <= 0) return false;

            const endRaw = km.ngayKetThuc ?? km.NgayKetThuc;
            const endStr = endRaw ? String(endRaw).slice(0, 10) : '';
            if (endStr && endStr < todayStr) return false;

            const targetTier = km.hangThanhVien || km.HangThanhVien || 'TatCa';
            if (currentUser?.vaiTro === 'QuanTri') return true;
            if (!targetTier || targetTier === 'TatCa') return true;
            if (!currentUser) return false;
            return targetTier === userTier;
        });
    }, [promotions, currentUser]);

    // Lọc danh sách theo tab đang chọn (CoDinh hoặc KhachDoan, hỗ trợ tour CaHai)
    const tabTours = useMemo(() => {
        return tours.filter((t) => {
            const loaiHinh = t.loaiHinhTour || t.LoaiHinhTour || 'CaHai';
            if (activeTourTab === 'KhachDoan') {
                return loaiHinh === 'KhachDoan' || loaiHinh === 'CaHai';
            }
            return loaiHinh === 'CoDinh' || loaiHinh === 'CaHai';
        });
    }, [tours, activeTourTab]);

    const hasActiveExtraFilters =
        priceRange !== 'all' ||
        durationFilter !== 'all' ||
        sortBy !== 'default' ||
        onlyAvailable ||
        onlyDiscount ||
        Boolean(keyword.trim());

    const handleResetFilters = () => {
        setLoaiTour('');
        setKeyword('');
        setPriceRange('all');
        setDurationFilter('all');
        setSortBy('default');
        setOnlyAvailable(false);
        setOnlyDiscount(false);
    };

    const filteredTours = useMemo(() => {
        const list = tabTours.filter((t) => {
            const price = Number(t.giaNguoiLon || 0);
            if (priceRange === 'under3m' && price >= 3_000_000) return false;
            if (priceRange === '3m_7m' && (price < 3_000_000 || price > 7_000_000)) return false;
            if (priceRange === '7m_15m' && (price < 7_000_000 || price > 15_000_000)) return false;
            if (priceRange === 'over15m' && price <= 15_000_000) return false;

            if (durationFilter !== 'all') {
                const days = extractDaysCount(t.thoiGian);
                if (durationFilter === 'short' && !(days > 0 && days <= 2)) return false;
                if (durationFilter === '3d2n' && days !== 3) return false;
                if (durationFilter === '4d3n' && days !== 4) return false;
                if (durationFilter === 'long' && days < 5) return false;
            }

            if (onlyAvailable && activeTourTab === 'CoDinh') {
                const remaining = Number(t.soChoConLai ?? t.soChoToiDa ?? 0);
                if (remaining <= 0) return false;
            }

            if (onlyDiscount && Number(t.phanTramGiam || 0) <= 0) {
                return false;
            }

            return true;
        });

        if (sortBy === 'price_asc') {
            list.sort((a, b) => Number(a.giaNguoiLon || 0) - Number(b.giaNguoiLon || 0));
        } else if (sortBy === 'price_desc') {
            list.sort((a, b) => Number(b.giaNguoiLon || 0) - Number(a.giaNguoiLon || 0));
        } else if (sortBy === 'discount_desc') {
            list.sort((a, b) => Number(b.phanTramGiam || 0) - Number(a.phanTramGiam || 0));
        }

        return list;
    }, [tabTours, priceRange, durationFilter, sortBy, onlyAvailable, onlyDiscount, activeTourTab]);

    // Chọn các tour hot trong tab hiện tại (ưu tiên giảm giá cao, nhiều đánh giá, còn chỗ)
    const hotTours = useMemo(() => {
        const source = tabTours.length > 0 ? [...tabTours] : [];
        return source
            .sort((a, b) => {
                const scoreA = (a.phanTramGiam || 0) * 10 + (a.soLuotDanhGia || 0) * 5 + ((a.soChoConLai ?? a.soChoToiDa) > 0 ? 3 : 0);
                const scoreB = (b.phanTramGiam || 0) * 10 + (b.soLuotDanhGia || 0) * 5 + ((b.soChoConLai ?? b.soChoToiDa) > 0 ? 3 : 0);
                return scoreB - scoreA;
            })
            .slice(0, 3);
    }, [tabTours]);

    const handleCopyCode = (code) => {
        if (!code) return;
        navigator.clipboard?.writeText(code).catch(() => { });
        setCopiedCode(code);
        setTimeout(() => setCopiedCode(''), 2000);
    };

    const tabStyle = (active) => ({
        padding: '10px 18px',
        borderRadius: 10,
        border: active ? 'none' : '1px solid #cbd5e1',
        background: active ? 'linear-gradient(90deg, #0284c7, #0ea5e9)' : '#f8fafc',
        color: active ? '#fff' : '#334155',
        fontWeight: 700,
        cursor: 'pointer',
        boxShadow: active ? '0 4px 12px rgba(2, 132, 199, 0.28)' : 'none',
    });

    const modeTabStyle = (active) => ({
        padding: '11px 22px',
        borderRadius: 12,
        border: active ? 'none' : '1px solid #cbd5e1',
        background: active
            ? 'linear-gradient(90deg, #0f172a, #0369a1)'
            : '#fff',
        color: active ? '#fff' : '#1e293b',
        fontWeight: 800,
        fontSize: 14,
        cursor: 'pointer',
        boxShadow: active ? '0 6px 16px rgba(3, 105, 161, 0.25)' : '0 2px 6px rgba(15, 23, 42, 0.04)',
    });

    const selectFilterStyle = {
        padding: '8px 12px',
        borderRadius: 9,
        border: '1px solid #cbd5e1',
        background: '#f8fafc',
        color: '#0f172a',
        fontSize: 13,
        fontWeight: 600,
        cursor: 'pointer',
    };

    const renderTourCard = (tour, isHot = false) => {
        const isGroupTab = activeTourTab === 'KhachDoan';
        const soChoConLai = tour.soChoConLai ?? tour.soChoToiDa;
        const ngayKhoiHanhText = formatDateVi(tour.ngayKhoiHanh);
        const detailUrl = isGroupTab
            ? `/tours/${tour.maTour}?loaiDat=KhachDoan`
            : `/tours/${tour.maTour}?loaiDat=CoDinh`;
        const linkState = { loaiDat: isGroupTab ? 'KhachDoan' : 'CoDinh' };
        const roundedStars = Math.max(1, Math.min(5, Math.round(Number(tour.diemTrungBinh) || 0)));

        return (
            <article
                key={`${activeTourTab}-${isHot ? 'hot-' : 'all-'}${tour.maTour}`}
                className="tour-card"
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    height: '100%',
                    background: '#fff',
                    borderRadius: 16,
                    overflow: 'hidden',
                    border: isGroupTab
                        ? '1px solid #bae6fd'
                        : isHot
                            ? '1px solid #fed7aa'
                            : '1px solid #e2e8f0',
                    boxShadow: isHot
                        ? '0 8px 22px rgba(249, 115, 22, 0.10)'
                        : '0 6px 18px rgba(15, 23, 42, 0.06)',
                }}
            >
                <div style={{ position: 'relative' }}>
                    <img
                        src={tour.anhDaiDien}
                        alt={tour.tenTour}
                        style={{ width: '100%', height: 215, objectFit: 'cover', display: 'block' }}
                    />
                    {isHot && (
                        <span
                            style={{
                                position: 'absolute',
                                top: 12,
                                left: 12,
                                background: 'linear-gradient(90deg, #ea580c, #f97316)',
                                color: '#fff',
                                padding: '5px 11px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 800,
                                boxShadow: '0 4px 10px rgba(234, 88, 12, 0.35)',
                            }}
                        >
                            🔥 TOUR HOT
                        </span>
                    )}
                    {isGroupTab && !isHot && (
                        <span
                            style={{
                                position: 'absolute',
                                top: 12,
                                left: 12,
                                background: 'linear-gradient(90deg, #0369a1, #0284c7)',
                                color: '#fff',
                                padding: '5px 11px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 800,
                                boxShadow: '0 4px 10px rgba(2, 132, 199, 0.35)',
                            }}
                        >
                            🏢 KHÁCH ĐOÀN
                        </span>
                    )}
                    {tour.phanTramGiam > 0 && (
                        <span
                            style={{
                                position: 'absolute',
                                top: 12,
                                right: 12,
                                background: 'linear-gradient(90deg, #ef4444, #f97316)',
                                color: '#fff',
                                padding: '5px 12px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 800,
                                boxShadow: '0 4px 10px rgba(239, 68, 68, 0.35)',
                            }}
                        >
                            -{tour.phanTramGiam}%
                        </span>
                    )}
                    <span
                        style={{
                            position: 'absolute',
                            bottom: 12,
                            left: 12,
                            background: 'rgba(15, 23, 42, 0.78)',
                            color: '#fff',
                            padding: '5px 11px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 600,
                        }}
                    >
                        📍 {tour.diaDiem}
                    </span>
                </div>

                <div style={{ padding: 18, display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 13,
                            marginBottom: 8,
                        }}
                    >
                        <span style={{ color: '#0284c7', fontWeight: 600 }}>⏱️ {tour.thoiGian}</span>
                        {tour.soLuotDanhGia > 0 ? (
                            <span
                                style={{ color: '#d97706', fontWeight: 700, whiteSpace: 'nowrap' }}
                                title={`Điểm trung bình: ${tour.diemTrungBinh}/5`}
                            >
                                <span style={{ letterSpacing: 1 }}>
                                    {'★'.repeat(roundedStars)}
                                </span>{' '}
                                <span style={{ color: '#64748b', fontWeight: 500, fontSize: 12 }}>
                                    ({tour.soLuotDanhGia} đánh giá)
                                </span>
                            </span>
                        ) : (
                            <span style={{ color: '#94a3b8', fontSize: 12 }}>Chưa có đánh giá</span>
                        )}
                    </div>

                    <h3
                        style={{
                            fontSize: 18,
                            fontWeight: 700,
                            margin: '0 0 12px',
                            lineHeight: 1.4,
                            minHeight: 50,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                        }}
                        title={tour.tenTour}
                    >
                        {tour.tenTour}
                    </h3>

                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '8px 12px',
                            background: '#f8fafc',
                            borderRadius: 10,
                            border: '1px solid #f1f5f9',
                            fontSize: 12,
                            marginBottom: 14,
                        }}
                    >
                        {isGroupTab ? (
                            <>
                                <span style={{ color: '#334155' }}>
                                    👥 Đoàn từ <b>10 khách</b>
                                </span>
                                <span style={{ fontWeight: 700, color: '#0369a1' }}>
                                    Chọn ngày riêng
                                </span>
                            </>
                        ) : (
                            <>
                                <span style={{ color: '#334155' }}>
                                    📅 Khởi hành: <b>{ngayKhoiHanhText}</b>
                                </span>
                                <span
                                    style={{
                                        fontWeight: 700,
                                        color: soChoConLai > 0 ? '#059669' : '#dc2626',
                                    }}
                                >
                                    {soChoConLai > 0 ? `Còn ${soChoConLai} chỗ` : 'Hết chỗ'}
                                </span>
                            </>
                        )}
                    </div>

                    <div
                        style={{
                            marginTop: 'auto',
                            borderTop: '1px solid #f1f5f9',
                            paddingTop: 14,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                        }}
                    >
                        <div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>
                                {isGroupTab ? 'Giá tham khảo / người lớn' : 'Giá người lớn'}
                            </div>
                            <div style={{ fontSize: 20, fontWeight: 800, color: '#e11d48' }}>
                                {Number(tour.giaNguoiLon).toLocaleString('vi-VN')}đ
                            </div>
                        </div>

                        <Link
                            to={detailUrl}
                            state={linkState}
                            style={{
                                background: isGroupTab
                                    ? 'linear-gradient(90deg, #0f172a, #0369a1)'
                                    : 'linear-gradient(90deg, #0284c7, #0ea5e9)',
                                color: '#fff',
                                padding: '10px 16px',
                                borderRadius: 10,
                                textDecoration: 'none',
                                fontWeight: 700,
                                fontSize: 14,
                                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)',
                            }}
                        >
                            {isGroupTab ? 'Đặt đoàn →' : 'Xem chi tiết →'}
                        </Link>
                    </div>
                </div>
            </article>
        );
    };

    return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            {/* Hero Banner */}
            <header
                style={{
                    background:
                        'linear-gradient(125deg, #0f172a 0%, #0369a1 52%, #0284c7 100%)',
                    color: '#fff',
                    padding: '32px 36px 44px',
                    position: 'relative',
                    overflow: 'hidden',
                }}
            >
                <div
                    style={{
                        position: 'absolute',
                        right: -60,
                        top: -80,
                        width: 340,
                        height: 340,
                        borderRadius: '50%',
                        background: 'radial-gradient(circle, rgba(56,189,248,0.28) 0%, rgba(56,189,248,0) 70%)',
                        pointerEvents: 'none',
                    }}
                />

                <div
                    style={{
                        maxWidth: 1280,
                        margin: '0 auto',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 24,
                        position: 'relative',
                        zIndex: 1,
                    }}
                >
                    <div style={{ flex: '1 1 560px', maxWidth: 740 }}>
                        <span
                            style={{
                                display: 'inline-block',
                                background: 'rgba(255,255,255,0.14)',
                                border: '1px solid rgba(255,255,255,0.25)',
                                padding: '5px 14px',
                                borderRadius: 999,
                                fontSize: 13,
                                fontWeight: 600,
                                marginBottom: 10,
                            }}
                        >
                            ✨ Khám phá Việt Nam & Thế giới cùng TravelViet
                        </span>
                        <h1 style={{ fontSize: 34, fontWeight: 800, marginBottom: 10, lineHeight: 1.25 }}>
                            Hành Trình Đáng Nhớ Bắt Đầu Từ Đây
                        </h1>
                        <p style={{ fontSize: 15.5, color: '#e0f2fe', margin: 0, lineHeight: 1.6 }}>
                            Săn mã ưu đãi độc quyền, chọn tour hot khởi hành sớm và đặt vé nhanh chóng với chi phí minh bạch.
                        </p>
                    </div>

                    {/* Cụm icon phương tiện & trải nghiệm bên phải */}
                    <div
                        style={{
                            flex: '0 1 350px',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, minmax(94px, 1fr))',
                            gap: 10,
                        }}
                    >
                        {[
                            { icon: '✈️', label: 'Đường bay', sub: 'Quốc tế & Nội địa' },
                            { icon: '🚆', label: 'Tàu hỏa', sub: 'Cung đường đẹp' },
                            { icon: '🛳️', label: 'Du thuyền', sub: 'Vịnh & Đảo' },
                            { icon: '🚌', label: 'Xe du lịch', sub: 'Đưa đón tận nơi' },
                            { icon: '🏝️', label: 'Nghỉ dưỡng', sub: 'Biển & Núi' },
                            { icon: '🗺️', label: 'Trọn gói', sub: 'Lịch trình chuẩn' },
                        ].map((item) => (
                            <div
                                key={item.label}
                                style={{
                                    background: 'rgba(255, 255, 255, 0.11)',
                                    border: '1px solid rgba(255, 255, 255, 0.2)',
                                    backdropFilter: 'blur(6px)',
                                    borderRadius: 14,
                                    padding: '11px 8px',
                                    textAlign: 'center',
                                    boxShadow: '0 8px 20px rgba(15, 23, 42, 0.14)',
                                }}
                            >
                                <div style={{ fontSize: 24, lineHeight: 1.1, marginBottom: 5 }}>{item.icon}</div>
                                <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{item.label}</div>
                                <div style={{ fontSize: 11, color: '#bae6fd', marginTop: 2 }}>{item.sub}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </header>

            <main style={{ maxWidth: 1280, width: '100%', margin: '28px auto 60px', padding: '0 36px', display: 'flex', flexDirection: 'column', gap: 40, flex: 1 }}>
                {/* 0. Nhắc lịch chuyến đi sắp khởi hành */}
                {upcomingBookings.length > 0 && (() => {
                    const nextTrip = upcomingBookings[0];
                    const today = new Date(`${getLocalDateStr()}T00:00:00`);
                    const departStr = String(nextTrip.ngayDi).slice(0, 10);
                    const departDate = new Date(`${departStr}T00:00:00`);
                    const diffDays = Math.round((departDate - today) / (1000 * 60 * 60 * 24));

                    const countdownText =
                        diffDays === 0
                            ? 'Khởi hành hôm nay!'
                            : diffDays === 1
                                ? 'Khởi hành ngày mai!'
                                : `Còn ${diffDays} ngày nữa khởi hành`;

                    return (
                        <section
                            style={{
                                background: 'linear-gradient(135deg, #ecfeff 0%, #eff6ff 100%)',
                                border: '1px solid #7dd3fc',
                                borderRadius: 16,
                                padding: '18px 22px',
                                boxShadow: '0 8px 20px rgba(2, 132, 199, 0.08)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 16,
                            }}
                        >
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                                    <span
                                        style={{
                                            background: '#0284c7',
                                            color: '#fff',
                                            fontSize: 12,
                                            fontWeight: 800,
                                            padding: '4px 10px',
                                            borderRadius: 999,
                                        }}
                                    >
                                        ✈️ Chuyến đi sắp tới • {countdownText}
                                    </span>
                                    <span style={{ fontSize: 12, color: '#0369a1', fontWeight: 700 }}>
                                        Mã đơn #{nextTrip.maDonDat} ({nextTrip.trangThaiDon})
                                    </span>
                                </div>

                                <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                                    {nextTrip.tenTour}
                                </div>

                                <div style={{ fontSize: 13.5, color: '#334155', marginTop: 4 }}>
                                    📅 Ngày đi: <strong>{formatDateVi(nextTrip.ngayDi)}</strong> • 👥{' '}
                                    <strong>{nextTrip.soNguoiLon}</strong> người lớn, <strong>{nextTrip.soTreEm}</strong> trẻ em
                                    {upcomingBookings.length > 1 && (
                                        <span style={{ color: '#0284c7', fontWeight: 700 }}>
                                            {' '}• (+{upcomingBookings.length - 1} chuyến khác sắp khởi hành)
                                        </span>
                                    )}
                                </div>
                            </div>

                            <Link
                                to="/my-bookings"
                                style={{
                                    background: '#0f172a',
                                    color: '#fff',
                                    padding: '10px 18px',
                                    borderRadius: 10,
                                    textDecoration: 'none',
                                    fontWeight: 700,
                                    fontSize: 13.5,
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                Xem chuyến đi của tôi →
                            </Link>
                        </section>
                    );
                })()}

                {/* 1. Chương trình khuyến mãi dành cho hạng thành viên hiện tại */}
                <section>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
                        <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0, color: '#0f172a' }}>
                            🎁 Chương trình khuyến mãi ({visiblePromotions.length})
                        </h2>
                        <span style={{ fontSize: 13, color: '#64748b' }}>
                            {currentUser
                                ? `Hiển thị ưu đãi chung & đặc quyền hạng ${currentUser.hangThanhVien || 'Dong'}`
                                : 'Đăng nhập để xem thêm mã khuyến mãi riêng theo hạng thành viên'}
                        </span>
                    </div>

                    {visiblePromotions.length === 0 ? (
                        <div
                            style={{
                                background: '#fff',
                                padding: 20,
                                borderRadius: 14,
                                border: '1px dashed #cbd5e1',
                                color: '#64748b',
                                fontSize: 14,
                            }}
                        >
                            Hiện chưa có chương trình khuyến mãi nào áp dụng cho hạng của bạn.
                        </div>
                    ) : (
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                                gap: 18,
                            }}
                        >
                            {visiblePromotions.map((km) => {
                                const code = km.maCode || km.MaCode || '';
                                const tenChuongTrinh = km.tenChuongTrinh || km.tenKhuyenMai || km.moTa || `Ưu đãi mã ${code}`;
                                const targetTier = km.hangThanhVien || km.HangThanhVien || 'TatCa';
                                const giaTri = km.giaTriGiam ?? km.GiaTriGiam ?? 0;
                                const loaiGiam = km.loaiGiam || km.LoaiGiam;
                                const giamText = loaiGiam === 'PhanTram'
                                    ? `Giảm ${giaTri}%`
                                    : `Giảm ${Number(giaTri).toLocaleString('vi-VN')}đ`;
                                const donToiThieu = km.donToiThieu ?? km.DonToiThieu ?? 0;
                                const soLuong = km.soLuongConLai ?? km.SoLuongConLai;

                                return (
                                    <div
                                        key={km.maKhuyenMai || code}
                                        style={{
                                            background: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 65%)',
                                            border: '1px solid #fde68a',
                                            borderRadius: 16,
                                            padding: 18,
                                            boxShadow: '0 6px 16px rgba(245, 158, 11, 0.08)',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            justifyContent: 'space-between',
                                            gap: 12,
                                        }}
                                    >
                                        <div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                    <span
                                                        style={{
                                                            background: '#fef3c7',
                                                            color: '#b45309',
                                                            fontWeight: 800,
                                                            fontSize: 13,
                                                            padding: '4px 10px',
                                                            borderRadius: 8,
                                                            letterSpacing: 0.5,
                                                        }}
                                                    >
                                                        {code}
                                                    </span>
                                                    {targetTier !== 'TatCa' && (
                                                        <span
                                                            style={{
                                                                background: '#e0f2fe',
                                                                color: '#0369a1',
                                                                fontWeight: 700,
                                                                fontSize: 11,
                                                                padding: '3px 8px',
                                                                borderRadius: 999,
                                                            }}
                                                        >
                                                            Hạng {targetTier}
                                                        </span>
                                                    )}
                                                </div>
                                                <span style={{ fontWeight: 800, color: '#e11d48', fontSize: 15 }}>
                                                    {giamText}
                                                </span>
                                            </div>

                                            <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', marginBottom: 4 }}>
                                                {tenChuongTrinh}
                                            </div>
                                            <div style={{ fontSize: 12, color: '#64748b' }}>
                                                Đơn tối thiểu: <b>{Number(donToiThieu).toLocaleString('vi-VN')}đ</b>
                                                {typeof soLuong === 'number' ? ` • Còn ${soLuong} lượt` : ''}
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => handleCopyCode(code)}
                                            style={{
                                                alignSelf: 'flex-start',
                                                padding: '7px 14px',
                                                borderRadius: 9,
                                                border: `1px solid ${copiedCode === code ? '#059669' : '#f59e0b'}`,
                                                background: copiedCode === code ? '#059669' : '#fff',
                                                color: copiedCode === code ? '#fff' : '#b45309',
                                                fontWeight: 700,
                                                fontSize: 12,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {copiedCode === code ? '✓ Đã sao chép mã' : '📋 Sao chép mã'}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* 2. Chuyển tab: Tour cố định / Tour khách đoàn */}
                <section style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 14,
                            background: '#f8fafc',
                            padding: '14px 18px',
                            borderRadius: 16,
                            border: '1px solid #e2e8f0',
                        }}
                    >
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                onClick={() => setActiveTourTab('CoDinh')}
                                style={modeTabStyle(activeTourTab === 'CoDinh')}
                            >
                                📅 Tour cố định
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTourTab('KhachDoan')}
                                style={modeTabStyle(activeTourTab === 'KhachDoan')}
                            >
                                🏢 Tour khách đoàn
                            </button>
                        </div>

                        <span style={{ fontSize: 13, color: '#475569' }}>
                            {activeTourTab === 'CoDinh'
                                ? 'Khởi hành theo lịch có sẵn, đặt lẻ hoặc nhóm nhỏ linh hoạt.'
                                : 'Dành cho đoàn từ 10 khách, chủ động chọn ngày đi & lịch trình riêng.'}
                        </span>
                    </div>

                    {/* Các tour hot theo tab */}
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 8 }}>
                            <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0, color: '#0f172a' }}>
                                🔥 {activeTourTab === 'KhachDoan' ? 'Tour khách đoàn nổi bật' : 'Các tour hot'}
                            </h2>
                            <span style={{ fontSize: 13, color: '#64748b' }}>
                                Ưu đãi hấp dẫn & được quan tâm nhiều nhất
                            </span>
                        </div>

                        {hotTours.length === 0 ? (
                            <div style={{ background: '#fff', padding: 28, borderRadius: 16, textAlign: 'center', border: '1px solid #e2e8f0', color: '#64748b' }}>
                                Chưa có tour nổi bật để hiển thị.
                            </div>
                        ) : (
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
                                    gap: 24,
                                    alignItems: 'stretch',
                                }}
                            >
                                {hotTours.map((tour) => renderTourCard(tour, true))}
                            </div>
                        )}
                    </div>

                    {/* Tất cả các tour theo tab có bộ lọc */}
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
                            <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0, color: '#0f172a' }}>
                                🧭 {activeTourTab === 'KhachDoan' ? 'Danh sách tour khách đoàn' : 'Tất cả các tour'} ({filteredTours.length})
                            </h2>
                        </div>

                        {/* Thanh bộ lọc */}
                        <div
                            style={{
                                background: '#fff',
                                padding: 16,
                                borderRadius: 16,
                                boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
                                border: '1px solid #e2e8f0',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 12,
                                marginBottom: 22,
                            }}
                        >
                            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                                <button type="button" onClick={() => setLoaiTour('')} style={tabStyle(loaiTour === '')}>
                                    🌟 Tất cả tour
                                </button>
                                <button type="button" onClick={() => setLoaiTour('TrongNuoc')} style={tabStyle(loaiTour === 'TrongNuoc')}>
                                    🇻🇳 Trong nước
                                </button>
                                <button type="button" onClick={() => setLoaiTour('NuocNgoai')} style={tabStyle(loaiTour === 'NuocNgoai')}>
                                    ✈️ Nước ngoài
                                </button>

                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        fetchTours();
                                    }}
                                    style={{ display: 'flex', gap: 10, flex: 1, minWidth: 260 }}
                                >
                                    <input
                                        type="text"
                                        placeholder="🔍 Tìm điểm đến: Đà Lạt, Phú Quốc, Hạ Long, Nhật Bản..."
                                        value={keyword}
                                        onChange={(e) => setKeyword(e.target.value)}
                                        style={{
                                            flex: 1,
                                            padding: '10px 14px',
                                            borderRadius: 10,
                                            border: '1px solid #cbd5e1',
                                            fontSize: 14,
                                        }}
                                    />
                                    <button
                                        type="submit"
                                        style={{
                                            padding: '10px 22px',
                                            borderRadius: 10,
                                            border: 'none',
                                            background: '#0f172a',
                                            color: '#fff',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Tìm kiếm
                                    </button>
                                </form>
                            </div>

                            <div
                                style={{
                                    display: 'flex',
                                    gap: 10,
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    paddingTop: 10,
                                    borderTop: '1px dashed #e2e8f0',
                                }}
                            >
                                <select
                                    aria-label="Khoảng giá"
                                    value={priceRange}
                                    onChange={(e) => setPriceRange(e.target.value)}
                                    style={selectFilterStyle}
                                >
                                    <option value="all">💰 Mức giá: Tất cả</option>
                                    <option value="under3m">Dưới 3.000.000đ</option>
                                    <option value="3m_7m">3.000.000đ – 7.000.000đ</option>
                                    <option value="7m_15m">7.000.000đ – 15.000.000đ</option>
                                    <option value="over15m">Trên 15.000.000đ</option>
                                </select>

                                <select
                                    aria-label="Thời lượng"
                                    value={durationFilter}
                                    onChange={(e) => setDurationFilter(e.target.value)}
                                    style={selectFilterStyle}
                                >
                                    <option value="all">⏱️ Thời gian: Tất cả</option>
                                    <option value="short">1 – 2 ngày</option>
                                    <option value="3d2n">3 ngày 2 đêm</option>
                                    <option value="4d3n">4 ngày 3 đêm</option>
                                    <option value="long">Từ 5 ngày trở lên</option>
                                </select>

                                <select
                                    aria-label="Sắp xếp"
                                    value={sortBy}
                                    onChange={(e) => setSortBy(e.target.value)}
                                    style={selectFilterStyle}
                                >
                                    <option value="default">↕️ Sắp xếp: Mặc định</option>
                                    <option value="price_asc">Giá thấp → cao</option>
                                    <option value="price_desc">Giá cao → thấp</option>
                                    <option value="discount_desc">Giảm giá nhiều nhất</option>
                                </select>

                                {activeTourTab === 'CoDinh' && (
                                    <label
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            color: '#334155',
                                            cursor: 'pointer',
                                            padding: '6px 10px',
                                            borderRadius: 8,
                                            background: onlyAvailable ? '#ecfdf5' : '#f8fafc',
                                            border: `1px solid ${onlyAvailable ? '#6ee7b7' : '#cbd5e1'}`,
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={onlyAvailable}
                                            onChange={(e) => setOnlyAvailable(e.target.checked)}
                                        />
                                        Còn chỗ
                                    </label>
                                )}

                                <label
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: '#334155',
                                        cursor: 'pointer',
                                        padding: '6px 10px',
                                        borderRadius: 8,
                                        background: onlyDiscount ? '#fff1f2' : '#f8fafc',
                                        border: `1px solid ${onlyDiscount ? '#fda4af' : '#cbd5e1'}`,
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        checked={onlyDiscount}
                                        onChange={(e) => setOnlyDiscount(e.target.checked)}
                                    />
                                    Đang giảm giá
                                </label>

                                {hasActiveExtraFilters && (
                                    <button
                                        type="button"
                                        onClick={handleResetFilters}
                                        style={{
                                            marginLeft: 'auto',
                                            padding: '7px 12px',
                                            borderRadius: 8,
                                            border: '1px solid #fecaca',
                                            background: '#fef2f2',
                                            color: '#dc2626',
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        × Xóa bộ lọc
                                    </button>
                                )}
                            </div>
                        </div>

                        {loading ? (
                            <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>Đang tải danh sách tour...</div>
                        ) : filteredTours.length === 0 ? (
                            <div style={{ background: '#fff', padding: 40, borderRadius: 16, textAlign: 'center', border: '1px solid #e2e8f0' }}>
                                Không tìm thấy tour nào khớp với bộ lọc hiện tại.
                            </div>
                        ) : (
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
                                    gap: 24,
                                    alignItems: 'stretch',
                                }}
                            >
                                {filteredTours.map((tour) => renderTourCard(tour, false))}
                            </div>
                        )}
                    </div>
                </section>
            </main>

            {/* Footer */}
            <footer
                style={{
                    background: '#0f172a',
                    color: '#94a3b8',
                    padding: '24px 36px',
                    textAlign: 'center',
                    fontSize: 14,
                }}
            >
                © 2026 <strong style={{ color: '#fff' }}>TravelViet</strong> — Hệ thống đặt tour du lịch trực tuyến ASP.NET Core & React.
            </footer>
        </div>
    );
}