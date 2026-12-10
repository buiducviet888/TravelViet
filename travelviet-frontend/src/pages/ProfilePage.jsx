import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/api';

function getLocalDateStr(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export default function ProfilePage() {
    const storedUser = JSON.parse(localStorage.getItem('user') || 'null');
    const [profile, setProfile] = useState(storedUser);
    const [tiers, setTiers] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [promotions, setPromotions] = useState([]);

    const [form, setForm] = useState({
        hoTen: storedUser?.hoTen || '',
        soDienThoai: storedUser?.soDienThoai || '',
        matKhauMoi: '',
        xacNhanMatKhauMoi: '',
    });

    const [showNewPass, setShowNewPass] = useState(false);
    const [showConfirmPass, setShowConfirmPass] = useState(false);

    const [statusMsg, setStatusMsg] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [saving, setSaving] = useState(false);

    const isAdmin = profile?.vaiTro === 'QuanTri';

    useEffect(() => {
        if (!storedUser?.maNguoiDung) return;

        const loadProfileData = async () => {
            try {
                const adminViewing = storedUser?.vaiTro === 'QuanTri';

                if (!adminViewing) {
                    const [tierRes, bookingRes, promoRes] = await Promise.all([
                        api.get('/membershiptiers').catch(() => ({ data: [] })),
                        api.get(`/bookings/user/${storedUser.maNguoiDung}`).catch(() => ({ data: [] })),
                        api.get('/promotions').catch(() => ({ data: [] })),
                    ]);

                    const sortedTiers = [...(tierRes.data || [])].sort(
                        (a, b) => Number(a.chiTieuToiThieu || 0) - Number(b.chiTieuToiThieu || 0)
                    );
                    setTiers(sortedTiers);
                    setBookings(bookingRes.data || []);
                    setPromotions(promoRes.data || []);
                }

                try {
                    const usersRes = await api.get('/auth/users');
                    const freshUser = (usersRes.data || []).find(
                        (u) => u.maNguoiDung === storedUser.maNguoiDung
                    );
                    if (freshUser) {
                        const merged = { ...storedUser, ...freshUser };
                        setProfile(merged);
                        localStorage.setItem('user', JSON.stringify(merged));
                        setForm((prev) => ({
                            ...prev,
                            hoTen: freshUser.hoTen || prev.hoTen,
                            soDienThoai: freshUser.soDienThoai || '',
                        }));
                    }
                } catch {
                    // Bỏ qua nếu không gọi được danh sách users
                }
            } catch {
                // Bỏ qua lỗi mạng tạm thời
            }
        };

        loadProfileData();
    }, [storedUser?.maNguoiDung]);

    const totalSpent = useMemo(() => {
        return bookings
            .filter(
                (b) =>
                    b.trangThaiDon !== 'Đã hủy' &&
                    b.trangThaiThanhToan !== 'Chờ hoàn tiền' &&
                    b.trangThaiThanhToan !== 'Đã hoàn tiền'
            )
            .reduce((sum, b) => {
                if (b.soTienDaThanhToan !== undefined && b.soTienDaThanhToan !== null) {
                    return sum + Number(b.soTienDaThanhToan || 0);
                }
                if (b.trangThaiThanhToan === 'Đã thanh toán') {
                    return sum + Number(b.tongTien || 0);
                }
                if (b.trangThaiThanhToan === 'Đã cọc 50%') {
                    return sum + Math.round(Number(b.tongTien || 0) * 0.5);
                }
                return sum;
            }, 0);
    }, [bookings]);

    const tierProgress = useMemo(() => {
        if (!tiers.length) {
            return {
                currentTierName: profile?.hangThanhVien || 'Dong',
                currentDiscount: 0,
                nextTierName: null,
                progressPct: 0,
                remainingAmount: 0,
                nextThreshold: 0,
            };
        }

        let currentIdx = 0;
        for (let i = 0; i < tiers.length; i++) {
            if (totalSpent >= Number(tiers[i].chiTieuToiThieu || 0)) {
                currentIdx = i;
            }
        }

        const byCodeIdx = tiers.findIndex((t) => t.maHang === profile?.hangThanhVien);
        const activeIdx = byCodeIdx >= 0 ? Math.max(currentIdx, byCodeIdx) : currentIdx;
        const currentTier = tiers[activeIdx] || tiers[0];
        const nextTier = tiers[activeIdx + 1] || null;

        if (!nextTier) {
            return {
                currentTierName: currentTier.tenHang || currentTier.maHang,
                currentDiscount: Number(currentTier.phanTramGiam || 0),
                nextTierName: null,
                progressPct: 100,
                remainingAmount: 0,
                nextThreshold: Number(currentTier.chiTieuToiThieu || 0),
            };
        }

        const prevThreshold = Number(currentTier.chiTieuToiThieu || 0);
        const nextThreshold = Number(nextTier.chiTieuToiThieu || 0);
        const span = Math.max(1, nextThreshold - prevThreshold);
        const earnedInSpan = Math.max(0, totalSpent - prevThreshold);
        const progressPct = Math.min(100, Math.max(0, Math.round((earnedInSpan / span) * 100)));
        const remainingAmount = Math.max(0, nextThreshold - totalSpent);

        return {
            currentTierName: currentTier.tenHang || currentTier.maHang,
            currentDiscount: Number(currentTier.phanTramGiam || 0),
            nextTierName: nextTier.tenHang || nextTier.maHang,
            progressPct,
            remainingAmount,
            nextThreshold,
        };
    }, [tiers, totalSpent, profile?.hangThanhVien]);

    const eligiblePromos = useMemo(() => {
        const currentCode = profile?.hangThanhVien || 'Dong';
        const today = getLocalDateStr();

        return promotions.filter((p) => {
            const isActive = p.trangThai ?? p.TrangThai ?? true;
            const remaining = Number(p.soLuongConLai ?? p.SoLuongConLai ?? 0);
            const endRaw = p.ngayKetThuc ?? p.NgayKetThuc;
            const endStr = endRaw ? String(endRaw).slice(0, 10) : '';
            const tierMatch = !p.hangThanhVien || p.hangThanhVien === 'TatCa' || p.hangThanhVien === currentCode;

            return isActive && remaining > 0 && (!endStr || endStr >= today) && tierMatch;
        });
    }, [promotions, profile?.hangThanhVien]);

    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        if (!profile?.maNguoiDung) return;

        setStatusMsg('');
        setErrorMsg('');

        const phone = form.soDienThoai.trim();
        if (phone && !/^0\d{9,10}$/.test(phone)) {
            setErrorMsg('Số điện thoại không hợp lệ (gồm 10–11 chữ số, bắt đầu bằng 0).');
            return;
        }

        const newPass = form.matKhauMoi.trim();
        const confirmPass = form.xacNhanMatKhauMoi.trim();
        if (newPass || confirmPass) {
            if (newPass.length < 6) {
                setErrorMsg('Mật khẩu mới phải có ít nhất 6 ký tự.');
                return;
            }
            if (newPass !== confirmPass) {
                setErrorMsg('Mật khẩu mới nhập lại không khớp.');
                return;
            }
        }

        setSaving(true);
        try {
            await api.put(`/auth/users/${profile.maNguoiDung}`, {
                hoTen: form.hoTen.trim(),
                email: profile.email,
                soDienThoai: phone || null,
                vaiTro: profile.vaiTro || 'KhachHang',
                hangThanhVien: profile.hangThanhVien || 'Dong',
                ...(newPass ? { matKhau: newPass } : {}),
            });

            const updated = {
                ...profile,
                hoTen: form.hoTen.trim(),
                soDienThoai: phone || null,
            };
            setProfile(updated);
            localStorage.setItem('user', JSON.stringify(updated));
            setForm((prev) => ({ ...prev, matKhauMoi: '', xacNhanMatKhauMoi: '' }));
            setShowNewPass(false);
            setShowConfirmPass(false);
            setStatusMsg(newPass ? 'Đã cập nhật hồ sơ và đổi mật khẩu thành công!' : 'Đã cập nhật thông tin hồ sơ thành công!');
        } catch (err) {
            setErrorMsg(err.response?.data?.message || 'Cập nhật hồ sơ thất bại.');
        } finally {
            setSaving(false);
        }
    };

    const handleCopyCode = (code) => {
        navigator.clipboard?.writeText(code);
        setStatusMsg(`Đã sao chép mã ${code}!`);
    };

    if (!profile) {
        return (
            <div style={{ maxWidth: 640, margin: '48px auto', padding: 28, background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 10 }}>Bạn chưa đăng nhập</h2>
                <p style={{ color: '#64748b', marginBottom: 18 }}>
                    Vui lòng đăng nhập để xem thông tin cá nhân và tiến trình hạng thành viên.
                </p>
                <Link to="/auth" style={{ color: '#0284c7', fontWeight: 700 }}>
                    Đi tới trang đăng nhập
                </Link>
            </div>
        );
    }

    const inputStyle = {
        width: '100%',
        padding: '10px 12px',
        marginTop: 6,
        borderRadius: 10,
        border: '1px solid #cbd5e1',
        fontSize: 14,
    };

    const eyeButtonStyle = {
        position: 'absolute',
        right: 10,
        top: '50%',
        transform: 'translateY(-35%)',
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        fontSize: 16,
        padding: 4,
        lineHeight: 1,
        color: '#475569',
    };

    return (
        <div
            style={{
                maxWidth: isAdmin ? 760 : 1120,
                width: '100%',
                margin: '28px auto 56px',
                padding: '0 24px',
                display: 'flex',
                flexDirection: 'column',
                gap: 22,
            }}
        >
            {statusMsg && (
                <div style={{ background: '#dcfce7', color: '#166534', padding: 12, borderRadius: 10, fontWeight: 700 }}>
                    {statusMsg}
                </div>
            )}
            {errorMsg && (
                <div style={{ background: '#fee2e2', color: '#991b1b', padding: 12, borderRadius: 10, fontWeight: 700 }}>
                    {errorMsg}
                </div>
            )}

            {/* THẺ HẠNG THÀNH VIÊN & THANH TIẾN TRÌNH (CHỈ DÀNH CHO KHÁCH HÀNG) */}
            {!isAdmin && (
                <div
                    style={{
                        background: 'linear-gradient(120deg, #0f172a, #0369a1)',
                        color: '#fff',
                        padding: 26,
                        borderRadius: 18,
                        boxShadow: '0 12px 28px rgba(15, 23, 42, 0.16)',
                    }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                        <div>
                            <div style={{ fontSize: 13, opacity: 0.85 }}>Hạng thành viên hiện tại</div>
                            <div style={{ fontSize: 26, fontWeight: 800, marginTop: 2 }}>
                                {tierProgress.currentTierName}
                                {tierProgress.currentDiscount > 0 && (
                                    <span
                                        style={{
                                            marginLeft: 10,
                                            fontSize: 13,
                                            background: '#f59e0b',
                                            color: '#0f172a',
                                            padding: '4px 10px',
                                            borderRadius: 999,
                                            fontWeight: 800,
                                            verticalAlign: 'middle',
                                        }}
                                    >
                                        Tự động giảm {tierProgress.currentDiscount}% giá tour
                                    </span>
                                )}
                            </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 13, opacity: 0.85 }}>Chi tiêu tour đã thanh toán</div>
                            <div style={{ fontSize: 22, fontWeight: 800, color: '#7dd3fc' }}>
                                {totalSpent.toLocaleString('vi-VN')}đ
                            </div>
                        </div>
                    </div>

                    {/* Thanh tiến trình tới mốc tiếp theo */}
                    <div style={{ background: 'rgba(255,255,255,0.16)', height: 12, borderRadius: 999, overflow: 'hidden', marginBottom: 10 }}>
                        <div
                            style={{
                                width: `${tierProgress.progressPct}%`,
                                height: '100%',
                                background: 'linear-gradient(90deg, #38bdf8, #4ade80)',
                                borderRadius: 999,
                                transition: 'width 0.3s ease',
                            }}
                        />
                    </div>

                    {tierProgress.nextTierName ? (
                        <div style={{ fontSize: 14, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                            <span>
                                Còn thiếu <strong>{tierProgress.remainingAmount.toLocaleString('vi-VN')}đ</strong> nữa để đạt{' '}
                                <strong>{tierProgress.nextTierName}</strong> ({tierProgress.nextThreshold.toLocaleString('vi-VN')}đ)
                            </span>
                            <strong>{tierProgress.progressPct}%</strong>
                        </div>
                    ) : (
                        <div style={{ fontSize: 14 }}>
                            Bạn đã đạt hạng thành viên cao nhất hiện tại.
                        </div>
                    )}
                </div>
            )}

            {/* THÔNG TIN CÁ NHÂN & KHUYẾN MÃI THEO HẠNG */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: isAdmin ? '1fr' : 'repeat(auto-fit, minmax(340px, 1fr))',
                    gap: 22,
                    alignItems: 'start',
                }}
            >
                <form
                    onSubmit={handleUpdateProfile}
                    autoComplete="off"
                    style={{ background: '#fff', padding: 24, borderRadius: 16, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 14 }}
                >
                    <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Thông tin cá nhân</h3>

                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                        Email đăng nhập
                        <input type="email" disabled value={profile.email || ''} style={{ ...inputStyle, background: '#f8fafc', color: '#64748b' }} />
                    </label>

                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                        Họ và tên
                        <input type="text" required value={form.hoTen} onChange={(e) => setForm({ ...form, hoTen: e.target.value })} style={inputStyle} />
                    </label>

                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                        Số điện thoại
                        <input type="text" value={form.soDienThoai} onChange={(e) => setForm({ ...form, soDienThoai: e.target.value })} style={inputStyle} />
                    </label>

                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                        Mật khẩu mới (để trống nếu không đổi)
                        <div style={{ position: 'relative' }}>
                            <input
                                type={showNewPass ? 'text' : 'password'}
                                autoComplete="new-password"
                                placeholder="Nhập mật khẩu mới (ít nhất 6 ký tự)..."
                                value={form.matKhauMoi}
                                onChange={(e) => setForm({ ...form, matKhauMoi: e.target.value })}
                                style={{ ...inputStyle, paddingRight: 42 }}
                            />
                            <button
                                type="button"
                                onClick={() => setShowNewPass((prev) => !prev)}
                                aria-label={showNewPass ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                                style={eyeButtonStyle}
                            >
                                {showNewPass ? '🙈' : '👁️'}
                            </button>
                        </div>
                    </label>

                    {form.matKhauMoi.length > 0 && (
                        <label style={{ fontSize: 14, fontWeight: 600 }}>
                            Nhập lại mật khẩu mới
                            <div style={{ position: 'relative' }}>
                                <input
                                    type={showConfirmPass ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    placeholder="Nhập lại mật khẩu mới..."
                                    value={form.xacNhanMatKhauMoi}
                                    onChange={(e) => setForm({ ...form, xacNhanMatKhauMoi: e.target.value })}
                                    style={{ ...inputStyle, paddingRight: 42 }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowConfirmPass((prev) => !prev)}
                                    aria-label={showConfirmPass ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                                    style={eyeButtonStyle}
                                >
                                    {showConfirmPass ? '🙈' : '👁️'}
                                </button>
                            </div>
                        </label>
                    )}

                    <button
                        type="submit"
                        disabled={saving}
                        style={{
                            marginTop: 4,
                            padding: '11px 18px',
                            borderRadius: 10,
                            border: 'none',
                            background: 'linear-gradient(90deg, #0284c7, #0ea5e9)',
                            color: '#fff',
                            fontWeight: 700,
                            cursor: 'pointer',
                        }}
                    >
                        {saving ? 'Đang lưu...' : 'Lưu thông tin'}
                    </button>
                </form>

                {!isAdmin && (
                    <div style={{ background: '#fff', padding: 24, borderRadius: 16, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>
                            Mã khuyến mãi dành cho bạn ({eligiblePromos.length})
                        </h3>

                        {eligiblePromos.length === 0 ? (
                            <p style={{ color: '#64748b', fontSize: 14, margin: 0 }}>Hiện chưa có mã khuyến mãi áp dụng cho hạng của bạn.</p>
                        ) : (
                            eligiblePromos.map((p) => (
                                <div
                                    key={p.maKhuyenMai || p.maCode}
                                    style={{
                                        padding: 14,
                                        borderRadius: 12,
                                        border: '1px solid #e2e8f0',
                                        background: '#f8fafc',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 12,
                                    }}
                                >
                                    <div>
                                        <div style={{ fontWeight: 800, color: '#0284c7', fontSize: 15 }}>{p.maCode}</div>
                                        <div style={{ fontSize: 13, fontWeight: 600 }}>{p.tenChuongTrinh || 'Ưu đãi đặt tour'}</div>
                                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                            Giảm {p.loaiGiam === 'PhanTram' ? `${p.giaTriGiam}%` : `${Number(p.giaTriGiam || 0).toLocaleString('vi-VN')}đ`} · Đơn từ {Number(p.donToiThieu || 0).toLocaleString('vi-VN')}đ
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => handleCopyCode(p.maCode)}
                                        style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #0284c7', background: '#fff', color: '#0284c7', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                                    >
                                        Sao chép
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}