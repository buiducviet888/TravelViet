import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api from '../api/api';

function evaluatePromoForOrder(rawCode, promotions, orderAmountAfterTier, userTierCode, isLoggedIn) {
    const code = (rawCode || '').trim().toUpperCase();
    if (!code) return null;

    const matched = promotions.find((p) => (p.maCode || p.MaCode || '').toUpperCase() === code);
    if (!matched) {
        return {
            valid: false,
            discountAmount: 0,
            message: `Mã "${code}" không tồn tại.`,
        };
    }

    const isActiveFlag = matched.trangThai ?? matched.TrangThai ?? true;
    if (!isActiveFlag) {
        return {
            valid: false,
            discountAmount: 0,
            message: `Mã "${code}" đang bị tắt hoặc đã hủy.`,
        };
    }

    const remaining = Number(matched.soLuongConLai ?? matched.SoLuongConLai ?? 0);
    if (remaining <= 0) {
        return {
            valid: false,
            discountAmount: 0,
            message: `Mã "${code}" đã hết lượt sử dụng.`,
        };
    }

    const today = new Date().toISOString().slice(0, 10);
    const startRaw = matched.ngayBatDau ?? matched.NgayBatDau;
    const endRaw = matched.ngayKetThuc ?? matched.NgayKetThuc;
    const startStr = startRaw ? String(startRaw).slice(0, 10) : '';
    const endStr = endRaw ? String(endRaw).slice(0, 10) : '';

    if (startStr && startStr > today) {
        return {
            valid: false,
            discountAmount: 0,
            message: `Mã "${code}" chưa đến ngày áp dụng (bắt đầu ${new Date(startStr).toLocaleDateString('vi-VN')}).`,
        };
    }
    if (endStr && endStr < today) {
        return {
            valid: false,
            discountAmount: 0,
            message: `Mã "${code}" đã hết hạn vào ${new Date(endStr).toLocaleDateString('vi-VN')}.`,
        };
    }

    const targetTier = matched.hangThanhVien || matched.HangThanhVien || 'TatCa';
    if (targetTier && targetTier !== 'TatCa') {
        if (!isLoggedIn || targetTier !== userTierCode) {
            return {
                valid: false,
                discountAmount: 0,
                message: `Mã "${code}" chỉ áp dụng cho hạng thành viên ${targetTier}.`,
            };
        }
    }

    const minOrder = Number(matched.donToiThieu ?? matched.DonToiThieu ?? 0);
    if (orderAmountAfterTier < minOrder) {
        return {
            valid: false,
            discountAmount: 0,
            message: `Đơn cần tối thiểu ${minOrder.toLocaleString('vi-VN')}đ (sau giảm hạng) để dùng mã "${code}".`,
        };
    }

    const loaiGiam = matched.loaiGiam || matched.LoaiGiam;
    const giaTriGiam = Number(matched.giaTriGiam ?? matched.GiaTriGiam ?? 0);
    const rawDiscount = loaiGiam === 'PhanTram'
        ? Math.round(orderAmountAfterTier * (giaTriGiam / 100))
        : giaTriGiam;
    const discountAmount = Math.max(0, Math.min(orderAmountAfterTier, rawDiscount));

    return {
        valid: true,
        discountAmount,
        message: `Đang áp dụng mã "${code}" — giảm thêm ${discountAmount.toLocaleString('vi-VN')}đ.`,
    };
}

function getMinGroupDateStr() {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
}

export default function TourDetailPage() {
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const formTopRef = useRef(null);

    const requestedMode = location.state?.loaiDat || searchParams.get('loaiDat');
    const initialLoaiDat = requestedMode === 'KhachDoan' ? 'KhachDoan' : 'CoDinh';

    const [tour, setTour] = useState(null);
    const [selectedImage, setSelectedImage] = useState('');
    const [currentTier, setCurrentTier] = useState(null);
    const [promotions, setPromotions] = useState([]);

    const [loaiDat, setLoaiDat] = useState(initialLoaiDat); // 'CoDinh' | 'KhachDoan'
    const [ngayDi, setNgayDi] = useState(getMinGroupDateStr());
    const [soNguoiLon, setSoNguoiLon] = useState(initialLoaiDat === 'KhachDoan' ? 10 : 1);
    const [soTreEm, setSoTreEm] = useState(0);
    const [maCodeKhuyenMai, setMaCodeKhuyenMai] = useState('');
    const [hinhThucThanhToan, setHinhThucThanhToan] = useState('DatCoc50'); // 'ToanBo' | 'DatCoc50' | 'ThanhToanSau'
    const [phuongThucThanhToan, setPhuongThucThanhToan] = useState('Chuyển khoản QR');

    // Thông tin thẻ ngân hàng
    const [cardNumber, setCardNumber] = useState('');
    const [cardHolder, setCardHolder] = useState('');
    const [cardExpiry, setCardExpiry] = useState('');
    const [cardCvv, setCardCvv] = useState('');
    const [copiedTransfer, setCopiedTransfer] = useState(false);

    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Form gửi đánh giá / bình luận
    const [soSao, setSoSao] = useState(5);
    const [binhLuan, setBinhLuan] = useState('');
    const [reviewMsg, setReviewMsg] = useState('');
    const [reviewError, setReviewError] = useState('');

    const scrollToBookingTop = () => {
        formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    useEffect(() => {
        const modeFromNav = location.state?.loaiDat || searchParams.get('loaiDat');
        const nextMode = modeFromNav === 'KhachDoan' ? 'KhachDoan' : 'CoDinh';
        setLoaiDat(nextMode);
        setError('');
        setMessage('');

        if (nextMode === 'KhachDoan') {
            setSoNguoiLon((prev) => (Number(prev) < 10 ? 10 : prev));
            setNgayDi((prev) => {
                const minStr = getMinGroupDateStr();
                return !prev || prev < minStr ? minStr : prev;
            });
        } else {
            setSoNguoiLon(1);
        }
    }, [location.state, searchParams, id]);

    const fetchTourDetail = () => {
        api.get(`/tours/${id}`).then((res) => {
            const data = res.data;
            setTour(data);
            setSelectedImage((prev) => prev || data?.anhDaiDien || '');

            const loaiHinh = data?.loaiHinhTour || data?.LoaiHinhTour || 'CaHai';
            const modeFromNav = location.state?.loaiDat || searchParams.get('loaiDat');
            const effectiveMode = modeFromNav === 'KhachDoan'
                ? 'KhachDoan'
                : modeFromNav === 'CoDinh'
                    ? 'CoDinh'
                    : (loaiHinh === 'KhachDoan' ? 'KhachDoan' : 'CoDinh');
            setLoaiDat(effectiveMode);

            if (effectiveMode === 'KhachDoan') {
                const minStr = getMinGroupDateStr();
                const tourStart = data?.ngayKhoiHanh ? String(data.ngayKhoiHanh).slice(0, 10) : '';
                setNgayDi(tourStart && tourStart >= minStr ? tourStart : minStr);
                setSoNguoiLon((prev) => (Number(prev) < 10 ? 10 : prev));
            } else if (data?.ngayKhoiHanh) {
                setNgayDi(String(data.ngayKhoiHanh).slice(0, 10));
            }
        });
    };

    useEffect(() => {
        setSelectedImage('');
        fetchTourDetail();
    }, [id]);

    useEffect(() => {
        api.get('/promotions')
            .then((res) => setPromotions(Array.isArray(res.data) ? res.data : []))
            .catch(() => setPromotions([]));

        if (!user?.maNguoiDung) return;

        const loadUserTier = async () => {
            try {
                const [tiersRes, usersRes] = await Promise.all([
                    api.get('/membershiptiers').catch(() => ({ data: [] })),
                    api.get('/auth/users').catch(() => ({ data: [] })),
                ]);
                const freshUser = (usersRes.data || []).find((u) => u.maNguoiDung === user.maNguoiDung) || user;
                const tierCode = freshUser.hangThanhVien || 'Dong';
                const matched = (tiersRes.data || []).find((t) => t.maHang === tierCode) || null;
                setCurrentTier(matched);
            } catch {
                setCurrentTier(null);
            }
        };

        loadUserTier();
    }, [user?.maNguoiDung]);

    const userTierCode = currentTier?.maHang || user?.hangThanhVien || 'Dong';

    const usablePromosForUser = useMemo(() => {
        return promotions.filter((p) => {
            const isActiveFlag = p.trangThai ?? p.TrangThai ?? true;
            const remaining = Number(p.soLuongConLai ?? p.SoLuongConLai ?? 0);
            const targetTier = p.hangThanhVien || p.HangThanhVien || 'TatCa';
            const endRaw = p.ngayKetThuc ?? p.NgayKetThuc;
            const endStr = endRaw ? String(endRaw).slice(0, 10) : '';
            const today = new Date().toISOString().slice(0, 10);

            if (!isActiveFlag || remaining <= 0) return false;
            if (endStr && endStr < today) return false;
            if (!targetTier || targetTier === 'TatCa') return true;
            return Boolean(user) && targetTier === userTierCode;
        });
    }, [promotions, user, userTierCode]);

    const fixedDate = tour?.ngayKhoiHanh ? String(tour.ngayKhoiHanh).slice(0, 10) : '';
    const todayStr = new Date().toISOString().slice(0, 10);

    const deadlineStr = useMemo(() => {
        if (!tour) return '';
        const raw = tour.ngayHanChotHieuLuc || tour.ngayHanChotDangKy;
        if (raw) return String(raw).slice(0, 10);

        if (fixedDate) {
            const d = new Date(`${fixedDate}T00:00:00`);
            const daysBefore = tour.loaiTour === 'NuocNgoai' ? 7 : 3;
            d.setDate(d.getDate() - daysBefore);
            return d.toISOString().slice(0, 10);
        }
        return '';
    }, [tour, fixedDate]);

    if (!tour) {
        return (
            <div style={{ maxWidth: 1200, margin: '32px auto', padding: '0 24px', color: '#64748b' }}>
                Đang tải chi tiết tour...
            </div>
        );
    }

    const isGroupBooking = loaiDat === 'KhachDoan';
    const soChoConLai = tour.soChoConLai ?? tour.soChoToiDa;
    const minGroupDate = getMinGroupDateStr();
    const isRegistrationClosed = !isGroupBooking && Boolean(deadlineStr) && todayStr > deadlineStr;

    const galleryImages = Array.from(
        new Set([tour.anhDaiDien, ...(tour.hinhAnhPhu || [])].filter(Boolean))
    );
    const activeMainImage = selectedImage || tour.anhDaiDien;

    const heSoGiamTour = 1 - (tour.phanTramGiam || 0) / 100;
    const tienSauGiamTour = Math.round((soNguoiLon * tour.giaNguoiLon + soTreEm * tour.giaTreEm) * heSoGiamTour);
    const phanTramGiamHang = Number(currentTier?.phanTramGiam || 0);
    const tienGiamHang = Math.round(tienSauGiamTour * (phanTramGiamHang / 100));
    const tienSauGiamHang = Math.max(0, tienSauGiamTour - tienGiamHang);

    const promoCheck = evaluatePromoForOrder(
        maCodeKhuyenMai,
        promotions,
        tienSauGiamHang,
        userTierCode,
        Boolean(user)
    );
    const tienGiamMa = promoCheck?.valid ? promoCheck.discountAmount : 0;
    const tamTinh = Math.max(0, tienSauGiamHang - tienGiamMa);

    const canThanhToanNgay =
        hinhThucThanhToan === 'ToanBo'
            ? tamTinh
            : hinhThucThanhToan === 'DatCoc50'
                ? Math.round(tamTinh * 0.5)
                : 0;
    const conLaiSauCoc = Math.max(0, tamTinh - canThanhToanNgay);

    const transferMemo = `TV ${user?.soDienThoai || user?.hoTen || 'DATTOUR'} T${tour.maTour}`;
    const vietQrUrl = canThanhToanNgay > 0
        ? `https://img.vietqr.io/image/VCB-0123456789-compact2.png?amount=${canThanhToanNgay}&addInfo=${encodeURIComponent(transferMemo)}&accountName=${encodeURIComponent('CONG TY DU LICH TRAVELVIET')}`
        : '';

    const formattedSchedule = (tour.lichTrinh || '').replace(/\\r\\n|\\n/g, '\n');

    const handleCopyTransferMemo = () => {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(transferMemo).catch(() => { });
        }
        setCopiedTransfer(true);
        setTimeout(() => setCopiedTransfer(false), 2000);
    };

    const handleBooking = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');

        if (!user) {
            navigate('/auth');
            return;
        }

        if (isRegistrationClosed) {
            setError(`Tour đã hết hạn đăng ký (hạn chót: ${new Date(`${deadlineStr}T00:00:00`).toLocaleDateString('vi-VN')}).`);
            scrollToBookingTop();
            return;
        }

        const totalGuests = Number(soNguoiLon) + Number(soTreEm);
        if (isGroupBooking && totalGuests < 10) {
            setError('Tour khách đoàn yêu cầu tối thiểu 10 khách.');
            scrollToBookingTop();
            return;
        }

        if (hinhThucThanhToan !== 'ThanhToanSau' && phuongThucThanhToan === 'Thẻ ngân hàng') {
            const digitsOnly = cardNumber.replace(/\D/g, '');
            if (digitsOnly.length < 12 || digitsOnly.length > 19) {
                setError('Vui lòng nhập số thẻ hợp lệ (12–19 chữ số).');
                scrollToBookingTop();
                return;
            }
            if (!cardHolder.trim()) {
                setError('Vui lòng nhập tên chủ thẻ.');
                scrollToBookingTop();
                return;
            }
            if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
                setError('Ngày hết hạn thẻ phải theo định dạng MM/YY (VD: 08/28).');
                scrollToBookingTop();
                return;
            }
            if (!/^\d{3,4}$/.test(cardCvv.trim())) {
                setError('Mã bảo mật CVV/CVC gồm 3 hoặc 4 chữ số.');
                scrollToBookingTop();
                return;
            }
        }

        setSubmitting(true);
        try {
            const res = await api.post('/bookings', {
                maNguoiDung: user.maNguoiDung,
                maTour: tour.maTour,
                ngayDi: isGroupBooking ? ngayDi : (fixedDate || ngayDi),
                soNguoiLon: Number(soNguoiLon),
                soTreEm: Number(soTreEm),
                maCodeKhuyenMai: maCodeKhuyenMai.trim() || null,
                hinhThucThanhToan,
                phuongThucThanhToan,
                loaiDat,
            });
            const paidText = Number(res.data.soTienDaThanhToan || 0).toLocaleString('vi-VN');
            const totalText = Number(res.data.tongTien || 0).toLocaleString('vi-VN');
            setMessage(`${res.data.message} Mã đơn #${res.data.maDonDat} — Tổng đơn: ${totalText}đ (Đã thanh toán: ${paidText}đ).`);
            fetchTourDetail();
            scrollToBookingTop();
        } catch (err) {
            setError(err.response?.data?.message || 'Đặt tour thất bại.');
            scrollToBookingTop();
        } finally {
            setSubmitting(false);
        }
    };

    const handleAddReview = async (e) => {
        e.preventDefault();
        setReviewMsg('');
        setReviewError('');

        if (!user) {
            navigate('/auth');
            return;
        }

        try {
            await api.post('/reviews', {
                maNguoiDung: user.maNguoiDung,
                maTour: tour.maTour,
                soSao: Number(soSao),
                binhLuan: binhLuan.trim(),
            });
            setBinhLuan('');
            setSoSao(5);
            setReviewMsg('Cảm ơn bạn đã gửi đánh giá!');
            fetchTourDetail();
        } catch (err) {
            setReviewError(err.response?.data?.message || 'Gửi đánh giá thất bại.');
        }
    };

    const cardBox = {
        background: '#fff',
        border: '1px solid #e2e8f0',
        borderRadius: 16,
        padding: 22,
        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.05)',
    };

    const inputStyle = {
        width: '100%',
        padding: '10px 12px',
        marginTop: 6,
        borderRadius: 10,
        border: '1px solid #cbd5e1',
        fontSize: 14,
    };

    const isSubmitDisabled = submitting || (!isGroupBooking && soChoConLai <= 0) || isRegistrationClosed;

    return (
        <div
            style={{
                maxWidth: 1240,
                width: '100%',
                margin: '28px auto 56px',
                padding: '0 28px',
                display: 'grid',
                gridTemplateColumns: '1.45fr 1fr',
                gap: 28,
                alignItems: 'start',
            }}
        >
            {/* Cột trái: Ảnh, thư viện ảnh, thông tin tour, lịch trình & đánh giá */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                <div style={cardBox}>
                    <div style={{ position: 'relative' }}>
                        <img
                            src={activeMainImage}
                            alt={tour.tenTour}
                            style={{ width: '100%', height: 340, objectFit: 'cover', borderRadius: 12, display: 'block' }}
                        />
                        {tour.phanTramGiam > 0 && (
                            <span
                                style={{
                                    position: 'absolute',
                                    top: 14,
                                    right: 14,
                                    background: 'linear-gradient(90deg, #ef4444, #f97316)',
                                    color: '#fff',
                                    padding: '6px 12px',
                                    borderRadius: 999,
                                    fontSize: 12,
                                    fontWeight: 800,
                                }}
                            >
                                -{tour.phanTramGiam}%
                            </span>
                        )}
                    </div>

                    {galleryImages.length > 0 && (
                        <div style={{ marginTop: 14 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#475569', marginBottom: 8 }}>
                                Thư viện ảnh chuyến đi ({galleryImages.length} ảnh — bấm vào ảnh để xem lớn)
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
                                {galleryImages.map((imgUrl, idx) => {
                                    const isSelected = imgUrl === activeMainImage;
                                    return (
                                        <button
                                            key={`${imgUrl}-${idx}`}
                                            type="button"
                                            onClick={() => setSelectedImage(imgUrl)}
                                            style={{
                                                padding: 0,
                                                border: isSelected ? '3px solid #0284c7' : '1px solid #e2e8f0',
                                                borderRadius: 10,
                                                overflow: 'hidden',
                                                background: 'transparent',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            <img
                                                src={imgUrl}
                                                alt={`${tour.tenTour} ${idx + 1}`}
                                                style={{ width: '100%', height: 86, objectFit: 'cover', display: 'block' }}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 16, fontSize: 13, fontWeight: 600, color: '#0284c7' }}>
                        <span>📍 {tour.diaDiem} ({tour.khuVuc})</span>
                        <span>⏱️ {tour.thoiGian}</span>
                        {isGroupBooking ? (
                            <span>🏢 Đoàn từ 10 khách · Tự chọn ngày khởi hành</span>
                        ) : (
                            <span>👥 Còn trống {soChoConLai}/{tour.soChoToiDa} chỗ</span>
                        )}
                        {!isGroupBooking && deadlineStr && (
                            <span style={{ color: isRegistrationClosed ? '#dc2626' : '#0284c7' }}>
                                ⏳ Hạn chót ĐK: {new Date(`${deadlineStr}T00:00:00`).toLocaleDateString('vi-VN')}
                            </span>
                        )}
                    </div>

                    <h2 style={{ fontSize: 26, fontWeight: 800, margin: '10px 0 12px', color: '#0f172a' }}>{tour.tenTour}</h2>

                    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', padding: '12px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                        <div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>Người lớn</div>
                            <div style={{ fontSize: 18, fontWeight: 800, color: '#e11d48' }}>{Number(tour.giaNguoiLon).toLocaleString('vi-VN')}đ</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>Trẻ em</div>
                            <div style={{ fontSize: 18, fontWeight: 800, color: '#0284c7' }}>{Number(tour.giaTreEm).toLocaleString('vi-VN')}đ</div>
                        </div>
                    </div>
                </div>

                <div style={cardBox}>
                    <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 12 }}>🗺️ Lịch trình chi tiết</h3>
                    <pre style={{ whiteSpace: 'pre-wrap', background: '#f8fafc', padding: 16, borderRadius: 12, border: '1px solid #e2e8f0', fontFamily: 'inherit', margin: 0, lineHeight: 1.6 }}>
                        {formattedSchedule}
                    </pre>
                </div>

                {/* Bình luận & Đánh giá */}
                <div style={cardBox}>
                    <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 12 }}>
                        ⭐ Đánh giá từ khách hàng ({tour.danhGia?.length || 0})
                    </h3>

                    <form onSubmit={handleAddReview} style={{ background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid #e2e8f0', marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Số sao:
                                <select
                                    value={soSao}
                                    onChange={(e) => setSoSao(e.target.value)}
                                    style={{ marginLeft: 8, padding: '6px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                                >
                                    <option value={5}>5 sao ★★★★★</option>
                                    <option value={4}>4 sao ★★★★☆</option>
                                    <option value={3}>3 sao ★★★☆☆</option>
                                    <option value={2}>2 sao ★★☆☆☆</option>
                                    <option value={1}>1 sao ★☆☆☆☆</option>
                                </select>
                            </label>
                        </div>

                        <textarea
                            rows="3"
                            required
                            placeholder="Chia sẻ cảm nhận, trải nghiệm chuyến đi của bạn..."
                            value={binhLuan}
                            onChange={(e) => setBinhLuan(e.target.value)}
                            style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14 }}
                        />

                        {reviewMsg && <div style={{ color: '#15803d', fontWeight: 700, fontSize: 13 }}>{reviewMsg}</div>}
                        {reviewError && <div style={{ color: '#dc2626', fontWeight: 700, fontSize: 13 }}>{reviewError}</div>}

                        <button
                            type="submit"
                            style={{ width: 'fit-content', padding: '9px 16px', borderRadius: 10, border: 'none', background: '#0284c7', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                        >
                            Gửi đánh giá
                        </button>
                    </form>

                    {tour.danhGia?.length ? (
                        tour.danhGia.map((dg) => (
                            <div key={dg.maDanhGia} style={{ borderBottom: '1px solid #f1f5f9', padding: '12px 0' }}>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                    {dg.tenKhachHang} <span style={{ color: '#f59e0b' }}>• {dg.soSao} ★</span>
                                </div>
                                <p style={{ margin: '6px 0 0', color: '#475569' }}>{dg.binhLuan}</p>
                            </div>
                        ))
                    ) : (
                        <p style={{ color: '#64748b', margin: 0 }}>Chưa có đánh giá nào cho tour này.</p>
                    )}
                </div>
            </div>

            {/* Cột phải: Form đặt đúng 1 chế độ theo tab đã chọn */}
            <div ref={formTopRef} style={{ ...cardBox, position: 'sticky', top: 84 }}>
                <h3 style={{ fontSize: 20, fontWeight: 800, marginBottom: 12 }}>
                    {isGroupBooking ? '🏢 Đặt Tour Khách Đoàn' : '🎫 Đặt Tour Cố Định'}
                </h3>

                {isGroupBooking && (
                    <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', color: '#0369a1', padding: 10, borderRadius: 10, fontSize: 12, fontWeight: 600, marginBottom: 14, lineHeight: 1.5 }}>
                        Đặt đoàn riêng từ <strong>10 khách</strong>: tự chọn ngày khởi hành (trước tối thiểu 3 ngày), không trừ chỗ chuyến lẻ.
                    </div>
                )}

                {isRegistrationClosed && (
                    <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', color: '#991b1b', padding: 10, borderRadius: 10, fontSize: 12, fontWeight: 700, marginBottom: 14, lineHeight: 1.5 }}>
                        Tour này đã hết hạn đăng ký (hạn chót: {new Date(`${deadlineStr}T00:00:00`).toLocaleDateString('vi-VN')}).
                    </div>
                )}

                {message && (
                    <div style={{ background: '#dcfce7', border: '1px solid #86efac', color: '#166534', padding: 12, borderRadius: 10, fontWeight: 700, fontSize: 14, marginBottom: 14 }}>
                        {message}
                    </div>
                )}
                {error && (
                    <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', color: '#991b1b', padding: 12, borderRadius: 10, fontWeight: 700, fontSize: 14, marginBottom: 14 }}>
                        {error}
                    </div>
                )}

                <form onSubmit={handleBooking} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                        {isGroupBooking ? 'Ngày khởi hành mong muốn của đoàn' : 'Ngày khởi hành cố định của tour'}
                        <input
                            type="date"
                            min={isGroupBooking ? minGroupDate : undefined}
                            value={isGroupBooking ? ngayDi : (fixedDate || ngayDi)}
                            readOnly={!isGroupBooking}
                            onChange={(e) => {
                                if (isGroupBooking) setNgayDi(e.target.value);
                            }}
                            required
                            style={
                                isGroupBooking
                                    ? inputStyle
                                    : { ...inputStyle, background: '#f1f5f9', color: '#475569', cursor: 'not-allowed' }
                            }
                        />
                    </label>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <label style={{ fontSize: 14, fontWeight: 600 }}>
                            Số người lớn
                            <input
                                type="number"
                                min={isGroupBooking ? 10 : 1}
                                max={isGroupBooking ? 500 : Math.max(1, soChoConLai)}
                                value={soNguoiLon}
                                onChange={(e) => setSoNguoiLon(e.target.value)}
                                required
                                style={inputStyle}
                            />
                        </label>

                        <label style={{ fontSize: 14, fontWeight: 600 }}>
                            Số trẻ em
                            <input
                                type="number"
                                min="0"
                                max={isGroupBooking ? 200 : soChoConLai}
                                value={soTreEm}
                                onChange={(e) => setSoTreEm(e.target.value)}
                                style={inputStyle}
                            />
                        </label>
                    </div>

                    <div style={{ fontSize: 14, fontWeight: 600 }}>
                        <label style={{ display: 'block' }}>
                            Mã khuyến mãi (VD: TRAVEL10, QUOCTE500K)
                            <input
                                type="text"
                                placeholder="Nhập mã giảm giá nếu có"
                                value={maCodeKhuyenMai}
                                onChange={(e) => setMaCodeKhuyenMai(e.target.value)}
                                style={inputStyle}
                            />
                        </label>

                        {usablePromosForUser.length > 0 && (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                                {usablePromosForUser.slice(0, 4).map((p) => {
                                    const code = p.maCode || p.MaCode;
                                    const active = maCodeKhuyenMai.trim().toUpperCase() === code;
                                    return (
                                        <button
                                            key={p.maKhuyenMai || code}
                                            type="button"
                                            onClick={() => setMaCodeKhuyenMai(active ? '' : code)}
                                            style={{
                                                padding: '4px 9px',
                                                borderRadius: 7,
                                                border: active ? '1px solid #0284c7' : '1px solid #cbd5e1',
                                                background: active ? '#e0f2fe' : '#f8fafc',
                                                color: active ? '#0369a1' : '#334155',
                                                fontSize: 11,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {code}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {promoCheck && (
                            <div
                                style={{
                                    marginTop: 8,
                                    padding: '8px 10px',
                                    borderRadius: 8,
                                    fontSize: 12,
                                    fontWeight: 700,
                                    background: promoCheck.valid ? '#dcfce7' : '#fee2e2',
                                    color: promoCheck.valid ? '#166534' : '#991b1b',
                                }}
                            >
                                {promoCheck.message}
                            </div>
                        )}
                    </div>

                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                        Hình thức thanh toán
                        <select
                            value={hinhThucThanhToan}
                            onChange={(e) => setHinhThucThanhToan(e.target.value)}
                            style={inputStyle}
                        >
                            <option value="ToanBo">Thanh toán 100% ngay</option>
                            <option value="DatCoc50">Đặt cọc giữ chỗ 50% (trả 50% trước ngày đi)</option>
                            <option value="ThanhToanSau">Giữ chỗ, thanh toán sau</option>
                        </select>
                    </label>

                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                        Phương thức thanh toán
                        <select
                            value={phuongThucThanhToan}
                            onChange={(e) => setPhuongThucThanhToan(e.target.value)}
                            style={inputStyle}
                        >
                            <option value="Chuyển khoản QR">Chuyển khoản ngân hàng / Quét mã QR</option>
                            <option value="Thẻ ngân hàng">Thẻ ATM nội địa / Visa / Mastercard</option>
                            <option value="Tại văn phòng">Thanh toán trực tiếp tại văn phòng</option>
                        </select>
                    </label>

                    {/* Chi tiết theo từng phương thức thanh toán */}
                    {hinhThucThanhToan === 'ThanhToanSau' ? (
                        <div style={{ padding: 12, borderRadius: 10, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 12, color: '#92400e', lineHeight: 1.5 }}>
                            <strong>Giữ chỗ tạm thời:</strong> Bạn chưa cần thanh toán ngay lúc này. Vui lòng hoàn tất thanh toán trước hạn chót đăng ký để giữ chỗ chắc chắn.
                        </div>
                    ) : phuongThucThanhToan === 'Chuyển khoản QR' ? (
                        <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px dashed #94a3b8', fontSize: 12, color: '#334155', lineHeight: 1.5 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                <strong>Chuyển khoản Vietcombank / Quét QR:</strong>
                                <button
                                    type="button"
                                    onClick={handleCopyTransferMemo}
                                    style={{
                                        padding: '3px 8px',
                                        borderRadius: 6,
                                        border: '1px solid #cbd5e1',
                                        background: '#fff',
                                        color: '#0369a1',
                                        fontSize: 11,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {copiedTransfer ? 'Đã chép ND' : 'Chép nội dung'}
                                </button>
                            </div>
                            Ngân hàng: <strong>Vietcombank</strong> · STK: <strong>0123456789</strong><br />
                            Chủ TK: <strong>CONG TY DU LICH TRAVELVIET</strong><br />
                            Số tiền: <strong style={{ color: '#e11d48' }}>{canThanhToanNgay.toLocaleString('vi-VN')}đ</strong><br />
                            Nội dung: <strong>{transferMemo}</strong>
                            {canThanhToanNgay > 0 && (
                                <div style={{ marginTop: 10, textAlign: 'center' }}>
                                    <img
                                        src={vietQrUrl}
                                        alt="Mã QR thanh toán chuyển khoản"
                                        style={{ width: 176, height: 176, objectFit: 'contain', borderRadius: 8, background: '#fff', padding: 6, border: '1px solid #e2e8f0' }}
                                    />
                                </div>
                            )}
                        </div>
                    ) : phuongThucThanhToan === 'Thẻ ngân hàng' ? (
                        <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #cbd5e1', fontSize: 12, color: '#334155', display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                Nhập thông tin thẻ thanh toán ({canThanhToanNgay.toLocaleString('vi-VN')}đ)
                            </div>
                            <input
                                type="text"
                                inputMode="numeric"
                                placeholder="Số thẻ (VD: 9704 1234 5678 9012)"
                                value={cardNumber}
                                onChange={(e) => setCardNumber(e.target.value)}
                                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                            />
                            <input
                                type="text"
                                placeholder="Tên in trên thẻ (VD: NGUYEN VAN AN)"
                                value={cardHolder}
                                onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                            />
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                <input
                                    type="text"
                                    placeholder="Hết hạn (MM/YY)"
                                    maxLength={5}
                                    value={cardExpiry}
                                    onChange={(e) => setCardExpiry(e.target.value)}
                                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                                />
                                <input
                                    type="password"
                                    inputMode="numeric"
                                    placeholder="CVV / CVC"
                                    maxLength={4}
                                    value={cardCvv}
                                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))}
                                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                                />
                            </div>
                        </div>
                    ) : (
                        <div style={{ padding: 12, borderRadius: 10, background: '#f0fdf4', border: '1px solid #bbf7d0', fontSize: 12, color: '#166534', lineHeight: 1.5 }}>
                            <strong>Thanh toán tại văn phòng TravelViet:</strong><br />
                            Địa chỉ: <strong>123 Nguyễn Huệ, P. Bến Nghé, Quận 1, TP.HCM</strong><br />
                            Giờ làm việc: <strong>08:00 – 20:00</strong> (Thứ 2 – Chủ nhật)<br />
                            Vui lòng đến thanh toán <strong>{canThanhToanNgay.toLocaleString('vi-VN')}đ</strong> trước hạn chót đăng ký.
                        </div>
                    )}

                    <div style={{ padding: 14, borderRadius: 12, background: '#f0f9ff', border: '1px solid #bae6fd', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {phanTramGiamHang > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#15803d', fontWeight: 700 }}>
                                <span>Ưu đãi {currentTier?.tenHang || 'hạng thành viên'} (-{phanTramGiamHang}%)</span>
                                <span>-{tienGiamHang.toLocaleString('vi-VN')}đ</span>
                            </div>
                        )}
                        {tienGiamMa > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#15803d', fontWeight: 700 }}>
                                <span>Mã khuyến mãi ({maCodeKhuyenMai.trim().toUpperCase()})</span>
                                <span>-{tienGiamMa.toLocaleString('vi-VN')}đ</span>
                            </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 14, fontWeight: 600, color: '#0369a1' }}>Tổng tạm tính</span>
                            <span style={{ fontSize: 17, fontWeight: 800, color: '#0f172a' }}>{tamTinh.toLocaleString('vi-VN')}đ</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px dashed #7dd3fc', paddingTop: 6 }}>
                            <span style={{ fontSize: 14, fontWeight: 700, color: '#0369a1' }}>Cần thanh toán ngay</span>
                            <span style={{ fontSize: 18, fontWeight: 800, color: '#e11d48' }}>{canThanhToanNgay.toLocaleString('vi-VN')}đ</span>
                        </div>
                        {hinhThucThanhToan === 'DatCoc50' && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#475569' }}>
                                <span>Còn lại thanh toán trước khởi hành:</span>
                                <strong>{conLaiSauCoc.toLocaleString('vi-VN')}đ</strong>
                            </div>
                        )}
                    </div>

                    {message && (
                        <div style={{ background: '#dcfce7', border: '1px solid #86efac', color: '#166534', padding: 12, borderRadius: 10, fontWeight: 700, fontSize: 13 }}>
                            {message}
                        </div>
                    )}
                    {error && (
                        <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', color: '#991b1b', padding: 12, borderRadius: 10, fontWeight: 700, fontSize: 13 }}>
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={isSubmitDisabled}
                        style={{
                            padding: 13,
                            background: isSubmitDisabled
                                ? '#94a3b8'
                                : isGroupBooking
                                    ? 'linear-gradient(90deg, #0f172a, #0369a1)'
                                    : 'linear-gradient(90deg, #0284c7, #0ea5e9)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: 12,
                            fontWeight: 700,
                            fontSize: 15,
                            cursor: isSubmitDisabled ? 'not-allowed' : 'pointer',
                            boxShadow: '0 6px 16px rgba(2, 132, 199, 0.3)',
                        }}
                    >
                        {submitting
                            ? 'Đang xử lý đặt tour...'
                            : isRegistrationClosed
                                ? 'Đã hết hạn đăng ký'
                                : !isGroupBooking && soChoConLai <= 0
                                    ? 'Đã hết chỗ đợt này'
                                    : isGroupBooking
                                        ? 'Gửi yêu cầu đặt đoàn →'
                                        : 'Xác nhận đặt tour →'}
                    </button>
                </form>
            </div>
        </div>
    );
}