import { useMemo, useState } from 'react';
import api from '../../api/api';

const EMPTY_TIER_FORM = {
    maHang: '',
    tenHang: '',
    chiTieuToiThieu: 0,
    phanTramGiam: 0,
    moTa: '',
};

const EMPTY_USER_FORM = {
    hoTen: '',
    email: '',
    matKhau: '',
    soDienThoai: '',
    vaiTro: 'KhachHang',
    hangThanhVien: 'Dong',
};

const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    marginTop: 6,
    borderRadius: 10,
    border: '1px solid #cbd5e1',
    fontSize: 14,
};

const primaryBtn = {
    padding: '11px 20px',
    background: 'linear-gradient(90deg, #0284c7, #0ea5e9)',
    color: '#fff',
    border: 'none',
    borderRadius: 10,
    fontWeight: 700,
    cursor: 'pointer',
};

const filterControlStyle = {
    padding: '9px 12px',
    borderRadius: 9,
    border: '1px solid #cbd5e1',
    background: '#f8fafc',
    color: '#0f172a',
    fontSize: 13,
    fontWeight: 600,
};

function getBookingPaidAmount(b) {
    if (
        b.trangThaiDon === 'Đã hủy' ||
        b.trangThaiThanhToan === 'Chờ hoàn tiền' ||
        b.trangThaiThanhToan === 'Đã hoàn tiền'
    ) {
        return 0;
    }
    if (b.soTienDaThanhToan !== undefined && b.soTienDaThanhToan !== null) {
        return Number(b.soTienDaThanhToan || 0);
    }
    if (b.trangThaiThanhToan === 'Đã thanh toán') {
        return Number(b.tongTien || 0);
    }
    if (b.trangThaiThanhToan === 'Đã cọc 50%') {
        return Math.round(Number(b.tongTien || 0) * 0.5);
    }
    return 0;
}

export default function AdminUsersTab({ users, tiers, bookings = [], onReloadUsers, onReloadTiers, notify }) {
    const [tierForm, setTierForm] = useState(EMPTY_TIER_FORM);
    const [editingTierCode, setEditingTierCode] = useState(null);
    const [showTierModal, setShowTierModal] = useState(false);

    const [userForm, setUserForm] = useState(EMPTY_USER_FORM);
    const [editingUserId, setEditingUserId] = useState(null);
    const [showUserForm, setShowUserForm] = useState(false);
    const [busyUserId, setBusyUserId] = useState(null);

    const [searchKeyword, setSearchKeyword] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [tierFilter, setTierFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [userSortBy, setUserSortBy] = useState('default');

    // Chỉ đếm khách hàng (bỏ qua quản trị viên)
    const tierCustomerCounts = useMemo(() => {
        const map = new Map();
        for (const u of users) {
            if (u.vaiTro === 'QuanTri') continue;
            const code = u.hangThanhVien || 'Dong';
            map.set(code, (map.get(code) || 0) + 1);
        }
        return map;
    }, [users]);

    const customerSpentMap = useMemo(() => {
        const map = new Map();
        for (const b of bookings) {
            const paid = getBookingPaidAmount(b);
            if (paid <= 0) continue;

            const userId = b.maNguoiDung ?? b.MaNguoiDung;
            if (userId !== undefined && userId !== null) {
                const idKey = `id:${Number(userId)}`;
                map.set(idKey, (map.get(idKey) || 0) + paid);
            } else {
                const nameKey = `name:${(b.khachHang || '').trim().toLowerCase()}`;
                map.set(nameKey, (map.get(nameKey) || 0) + paid);
            }
        }
        return map;
    }, [bookings]);

    const getCustomerSpent = (u) => {
        if (u.vaiTro === 'QuanTri') return 0;
        const byId = customerSpentMap.get(`id:${Number(u.maNguoiDung)}`);
        if (byId !== undefined) return byId;
        return customerSpentMap.get(`name:${(u.hoTen || '').trim().toLowerCase()}`) || 0;
    };

    const hasActiveUserFilters =
        Boolean(searchKeyword.trim()) ||
        roleFilter !== 'all' ||
        tierFilter !== 'all' ||
        statusFilter !== 'all' ||
        userSortBy !== 'default';

    const handleResetUserFilters = () => {
        setSearchKeyword('');
        setRoleFilter('all');
        setTierFilter('all');
        setStatusFilter('all');
        setUserSortBy('default');
    };

    const filteredUsers = useMemo(() => {
        const kw = searchKeyword.trim().toLowerCase();

        const list = users.filter((u) => {
            if (kw) {
                const idText = `#${u.maNguoiDung}`;
                const matchKeyword =
                    idText.includes(kw) ||
                    String(u.maNguoiDung).includes(kw) ||
                    (u.hoTen || '').toLowerCase().includes(kw) ||
                    (u.email || '').toLowerCase().includes(kw) ||
                    (u.soDienThoai || '').toLowerCase().includes(kw);
                if (!matchKeyword) return false;
            }

            if (roleFilter !== 'all' && u.vaiTro !== roleFilter) {
                return false;
            }

            if (tierFilter !== 'all') {
                if (u.vaiTro === 'QuanTri') return false;
                const userTier = u.hangThanhVien || 'Dong';
                if (userTier !== tierFilter) return false;
            }

            const isLocked = Boolean(u.biKhoa ?? u.BiKhoa);
            if (statusFilter === 'locked' && !isLocked) return false;
            if (statusFilter === 'active' && isLocked) return false;

            return true;
        });

        if (userSortBy === 'spent_desc') {
            list.sort((a, b) => getCustomerSpent(b) - getCustomerSpent(a));
        } else if (userSortBy === 'spent_asc') {
            list.sort((a, b) => getCustomerSpent(a) - getCustomerSpent(b));
        } else if (userSortBy === 'name_asc') {
            list.sort((a, b) => (a.hoTen || '').localeCompare(b.hoTen || '', 'vi'));
        }

        return list;
    }, [users, searchKeyword, roleFilter, tierFilter, statusFilter, userSortBy, customerSpentMap]);

    const openCreateTierModal = () => {
        setEditingTierCode(null);
        setTierForm(EMPTY_TIER_FORM);
        setShowTierModal(true);
    };

    const openEditTierModal = (tier) => {
        setEditingTierCode(tier.maHang);
        setTierForm({
            maHang: tier.maHang,
            tenHang: tier.tenHang || '',
            chiTieuToiThieu: tier.chiTieuToiThieu ?? 0,
            phanTramGiam: tier.phanTramGiam ?? 0,
            moTa: tier.moTa || '',
        });
        setShowTierModal(true);
    };

    const closeTierModal = () => {
        setShowTierModal(false);
        setEditingTierCode(null);
        setTierForm(EMPTY_TIER_FORM);
    };

    const handleSaveTier = async (e) => {
        e.preventDefault();
        const payload = {
            maHang: (editingTierCode || tierForm.maHang).trim(),
            tenHang: tierForm.tenHang.trim(),
            chiTieuToiThieu: Number(tierForm.chiTieuToiThieu || 0),
            phanTramGiam: Number(tierForm.phanTramGiam || 0),
            moTa: tierForm.moTa.trim() || null,
        };

        try {
            if (editingTierCode) {
                await api.put(`/membershiptiers/${editingTierCode}`, payload);
                notify(`Đã cập nhật hạng "${payload.tenHang}" (giảm ${payload.phanTramGiam}% tour)!`);
            } else {
                await api.post('/membershiptiers', payload);
                notify(`Đã thêm hạng thành viên mới "${payload.tenHang}"!`);
            }
            closeTierModal();
            onReloadTiers();
        } catch (err) {
            notify(err.response?.data?.message || 'Lưu hạng thành viên thất bại.', true);
        }
    };

    const openAddUserForm = () => {
        setEditingUserId(null);
        setUserForm({
            ...EMPTY_USER_FORM,
            hangThanhVien: tiers[0]?.maHang || 'Dong',
        });
        setShowUserForm(true);
    };

    const closeUserForm = () => {
        setEditingUserId(null);
        setUserForm(EMPTY_USER_FORM);
        setShowUserForm(false);
    };

    const handleSelectEditUser = (u) => {
        setEditingUserId(u.maNguoiDung);
        setUserForm({
            hoTen: u.hoTen || '',
            email: u.email || '',
            matKhau: '',
            soDienThoai: u.soDienThoai || '',
            vaiTro: u.vaiTro || 'KhachHang',
            hangThanhVien: u.hangThanhVien || tiers[0]?.maHang || 'Dong',
        });
        setShowUserForm(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSaveUser = async (e) => {
        e.preventDefault();
        try {
            if (editingUserId) {
                await api.put(`/auth/users/${editingUserId}`, {
                    hoTen: userForm.hoTen.trim(),
                    email: userForm.email.trim(),
                    soDienThoai: userForm.soDienThoai.trim() || null,
                    vaiTro: userForm.vaiTro,
                    hangThanhVien: userForm.hangThanhVien,
                    ...(userForm.matKhau.trim() ? { matKhau: userForm.matKhau.trim() } : {}),
                });
                notify(`Đã cập nhật người dùng #${editingUserId}!`);
            } else {
                await api.post('/auth/register', {
                    hoTen: userForm.hoTen.trim(),
                    email: userForm.email.trim(),
                    matKhau: userForm.matKhau.trim() || '123456',
                    soDienThoai: userForm.soDienThoai.trim() || null,
                    vaiTro: userForm.vaiTro,
                    hangThanhVien: userForm.hangThanhVien,
                });
                notify('Đã thêm người dùng mới!');
            }
            closeUserForm();
            onReloadUsers();
        } catch (err) {
            notify(err.response?.data?.message || 'Lưu người dùng thất bại.', true);
        }
    };

    const handleToggleLockUser = async (u) => {
        const isLocked = Boolean(u.biKhoa ?? u.BiKhoa);
        const actionLabel = isLocked ? 'mở khóa' : 'khóa';
        if (!window.confirm(`Xác nhận ${actionLabel} tài khoản #${u.maNguoiDung} (${u.hoTen})?`)) return;

        setBusyUserId(u.maNguoiDung);
        try {
            const res = await api.put(`/auth/users/${u.maNguoiDung}/toggle-lock`);
            notify(res.data?.message || `Đã ${actionLabel} tài khoản #${u.maNguoiDung}.`);
            onReloadUsers();
        } catch (err) {
            notify(err.response?.data?.message || `Không ${actionLabel} được tài khoản.`, true);
        } finally {
            setBusyUserId(null);
        }
    };

    const handleResetPasswordDefault = async (u) => {
        if (!window.confirm(`Đặt lại mật khẩu của #${u.maNguoiDung} (${u.hoTen}) thành "123456"?`)) return;

        setBusyUserId(u.maNguoiDung);
        try {
            const res = await api.put(`/auth/users/${u.maNguoiDung}/reset-password`);
            notify(res.data?.message || `Đã đặt lại mật khẩu tài khoản #${u.maNguoiDung} về 123456!`);
            onReloadUsers();
        } catch (err) {
            notify(err.response?.data?.message || 'Đặt lại mật khẩu thất bại.', true);
        } finally {
            setBusyUserId(null);
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div style={{ background: '#fff', padding: 24, borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 6px 20px rgba(15,23,42,0.04)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                    <div>
                        <h3 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>Cấu hình Hạng thành viên & Số lượng khách</h3>
                        <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                            Chỉ tính khách hàng theo hạng, chỉnh mốc chi tiêu hoặc % giảm giá tour tự động.
                        </div>
                    </div>

                    <button type="button" onClick={openCreateTierModal} style={primaryBtn}>
                        + Thêm hạng
                    </button>
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                        <thead>
                            <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Mã hạng</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Tên hạng</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Số khách</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Số tiền đạt hạng</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Giảm % tour</th>
                                <th style={{ padding: '12px 14px' }}>Mô tả</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tiers.length === 0 ? (
                                <tr>
                                    <td colSpan="7" style={{ padding: 16, color: '#64748b' }}>
                                        Chưa có hạng thành viên hoặc chưa chạy API /api/membershiptiers.
                                    </td>
                                </tr>
                            ) : (
                                tiers.map((tier) => {
                                    const countInTier = tierCustomerCounts.get(tier.maHang) || 0;
                                    return (
                                        <tr key={tier.maHang} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '12px 14px', fontWeight: 800, color: '#0284c7', whiteSpace: 'nowrap' }}>{tier.maHang}</td>
                                            <td style={{ padding: '12px 14px', fontWeight: 700, whiteSpace: 'nowrap' }}>{tier.tenHang}</td>
                                            <td style={{ padding: '12px 14px', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                <span style={{ background: '#f1f5f9', padding: '4px 10px', borderRadius: 999 }}>
                                                    {countInTier} khách
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 14px', fontWeight: 700, color: '#15803d', whiteSpace: 'nowrap' }}>
                                                {Number(tier.chiTieuToiThieu || 0).toLocaleString('vi-VN')}đ
                                            </td>
                                            <td style={{ padding: '12px 14px', fontWeight: 800, color: '#e11d48', whiteSpace: 'nowrap' }}>
                                                {Number(tier.phanTramGiam || 0)}%
                                            </td>
                                            <td style={{ padding: '12px 14px', color: '#475569' }}>{tier.moTa || '—'}</td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditTierModal(tier)}
                                                    style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #0284c7', background: '#f0f9ff', color: '#0369a1', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
                                                >
                                                    Sửa
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {showTierModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.55)',
                        zIndex: 1000,
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        padding: 20,
                    }}
                >
                    <div
                        style={{
                            background: '#fff',
                            width: '100%',
                            maxWidth: 520,
                            padding: 24,
                            borderRadius: 18,
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <h3 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>
                                {editingTierCode ? `Sửa hạng thành viên (${editingTierCode})` : 'Thêm hạng thành viên mới'}
                            </h3>
                            <button
                                type="button"
                                onClick={closeTierModal}
                                style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', fontWeight: 700 }}
                            >
                                Đóng
                            </button>
                        </div>

                        <form onSubmit={handleSaveTier} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Mã hạng (viết liền, VD: KimCuong)
                                <input
                                    type="text"
                                    required
                                    disabled={Boolean(editingTierCode)}
                                    placeholder="VD: KimCuong"
                                    value={tierForm.maHang}
                                    onChange={(e) => setTierForm({ ...tierForm, maHang: e.target.value })}
                                    style={{ ...inputStyle, background: editingTierCode ? '#f1f5f9' : '#fff' }}
                                />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Tên hạng
                                <input type="text" required placeholder="VD: Hạng Kim Cương" value={tierForm.tenHang} onChange={(e) => setTierForm({ ...tierForm, tenHang: e.target.value })} style={inputStyle} />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Số tiền chi tiêu tối thiểu để đạt hạng (đ)
                                <input type="number" min="0" step="100000" required value={tierForm.chiTieuToiThieu} onChange={(e) => setTierForm({ ...tierForm, chiTieuToiThieu: e.target.value })} style={inputStyle} />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Ưu đãi giảm giá tour tự động (%)
                                <input type="number" min="0" max="90" step="0.5" required value={tierForm.phanTramGiam} onChange={(e) => setTierForm({ ...tierForm, phanTramGiam: e.target.value })} style={inputStyle} />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Mô tả quyền lợi
                                <input type="text" placeholder="VD: Tổng chi tiêu tour từ 50.000.000đ" value={tierForm.moTa} onChange={(e) => setTierForm({ ...tierForm, moTa: e.target.value })} style={inputStyle} />
                            </label>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                                <button
                                    type="button"
                                    onClick={closeTierModal}
                                    style={{ padding: '10px 16px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700, cursor: 'pointer' }}
                                >
                                    Hủy
                                </button>
                                <button type="submit" style={primaryBtn}>
                                    {editingTierCode ? 'Lưu thay đổi' : 'Thêm hạng'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div style={{ background: '#fff', padding: 24, borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 6px 20px rgba(15,23,42,0.04)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                    <div>
                        <h3 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>
                            Danh sách người dùng ({filteredUsers.length}{filteredUsers.length !== users.length ? `/${users.length}` : ''})
                        </h3>
                        <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                            Nhấn "+ Thêm người dùng" để mở biểu mẫu thêm mới, bấm "Sửa", "Khóa" hoặc đặt lại MK mặc định 123456.
                        </div>
                    </div>

                    {!showUserForm ? (
                        <button type="button" onClick={openAddUserForm} style={primaryBtn}>
                            + Thêm người dùng
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={closeUserForm}
                            style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', fontWeight: 700 }}
                        >
                            Đóng biểu mẫu
                        </button>
                    )}
                </div>

                {/* Thanh lọc tìm kiếm theo tên, vai trò, hạng, trạng thái */}
                <div
                    style={{
                        display: 'flex',
                        gap: 10,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        marginBottom: 16,
                    }}
                >
                    <input
                        type="text"
                        placeholder="🔍 Tìm theo tên, email, SĐT hoặc #ID..."
                        value={searchKeyword}
                        onChange={(e) => setSearchKeyword(e.target.value)}
                        style={{
                            flex: '1 1 230px',
                            minWidth: 200,
                            padding: '9px 12px',
                            borderRadius: 9,
                            border: '1px solid #cbd5e1',
                            background: '#fff',
                            fontSize: 13,
                        }}
                    />

                    <select
                        aria-label="Lọc vai trò"
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        style={filterControlStyle}
                    >
                        <option value="all">Vai trò: Tất cả</option>
                        <option value="KhachHang">Khách hàng</option>
                        <option value="QuanTri">Quản trị viên</option>
                    </select>

                    <select
                        aria-label="Lọc hạng thành viên"
                        value={tierFilter}
                        onChange={(e) => setTierFilter(e.target.value)}
                        style={filterControlStyle}
                    >
                        <option value="all">Hạng: Tất cả</option>
                        {tiers.length > 0 ? (
                            tiers.map((t) => (
                                <option key={t.maHang} value={t.maHang}>
                                    {t.tenHang} ({t.maHang})
                                </option>
                            ))
                        ) : (
                            <>
                                <option value="Dong">Hạng Đồng (Dong)</option>
                                <option value="Bac">Hạng Bạc (Bac)</option>
                                <option value="Vang">Hạng Vàng (Vang)</option>
                                <option value="BachKim">Hạng Bạch Kim (BachKim)</option>
                            </>
                        )}
                    </select>

                    <select
                        aria-label="Lọc trạng thái"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        style={filterControlStyle}
                    >
                        <option value="all">Trạng thái: Tất cả</option>
                        <option value="active">Đang hoạt động</option>
                        <option value="locked">Đang khóa</option>
                    </select>

                    <select
                        aria-label="Sắp xếp người dùng"
                        value={userSortBy}
                        onChange={(e) => setUserSortBy(e.target.value)}
                        style={filterControlStyle}
                    >
                        <option value="default">Sắp xếp: Mặc định</option>
                        <option value="spent_desc">Chi tiêu: Cao → Thấp</option>
                        <option value="spent_asc">Chi tiêu: Thấp → Cao</option>
                        <option value="name_asc">Tên: A → Z</option>
                    </select>

                    {hasActiveUserFilters && (
                        <button
                            type="button"
                            onClick={handleResetUserFilters}
                            style={{
                                padding: '8px 12px',
                                borderRadius: 9,
                                border: '1px solid #fecaca',
                                background: '#fef2f2',
                                color: '#dc2626',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            × Xóa lọc
                        </button>
                    )}
                </div>

                {showUserForm && (
                    <div style={{ padding: 18, borderRadius: 14, background: '#f8fafc', border: '1px solid #cbd5e1', marginBottom: 18 }}>
                        <h4 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 12px' }}>
                            {editingUserId ? `Sửa người dùng #${editingUserId}` : 'Thêm người dùng mới'}
                        </h4>

                        <form onSubmit={handleSaveUser} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Họ và tên
                                <input type="text" required value={userForm.hoTen} onChange={(e) => setUserForm({ ...userForm, hoTen: e.target.value })} style={{ ...inputStyle, background: '#fff' }} />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Email
                                <input type="email" required value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} style={{ ...inputStyle, background: '#fff' }} />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                {editingUserId ? 'Mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu'}
                                <input
                                    type="password"
                                    required={!editingUserId}
                                    value={userForm.matKhau}
                                    onChange={(e) => setUserForm({ ...userForm, matKhau: e.target.value })}
                                    style={{ ...inputStyle, background: '#fff' }}
                                />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Số điện thoại
                                <input type="text" value={userForm.soDienThoai} onChange={(e) => setUserForm({ ...userForm, soDienThoai: e.target.value })} style={{ ...inputStyle, background: '#fff' }} />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Vai trò
                                <select value={userForm.vaiTro} onChange={(e) => setUserForm({ ...userForm, vaiTro: e.target.value })} style={{ ...inputStyle, background: '#fff' }}>
                                    <option value="KhachHang">KhachHang</option>
                                    <option value="QuanTri">QuanTri</option>
                                </select>
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Hạng thành viên
                                <select value={userForm.hangThanhVien} onChange={(e) => setUserForm({ ...userForm, hangThanhVien: e.target.value })} style={{ ...inputStyle, background: '#fff' }}>
                                    {tiers.length > 0 ? (
                                        tiers.map((t) => (
                                            <option key={t.maHang} value={t.maHang}>
                                                {t.tenHang} ({t.maHang})
                                            </option>
                                        ))
                                    ) : (
                                        <>
                                            <option value="Dong">Dong</option>
                                            <option value="Bac">Bac</option>
                                            <option value="Vang">Vang</option>
                                            <option value="BachKim">BachKim</option>
                                        </>
                                    )}
                                </select>
                            </label>

                            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10 }}>
                                <button type="submit" style={primaryBtn}>
                                    {editingUserId ? 'Cập nhật người dùng' : 'Lưu người dùng'}
                                </button>
                                <button
                                    type="button"
                                    onClick={closeUserForm}
                                    style={{ padding: '11px 18px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, cursor: 'pointer' }}
                                >
                                    Hủy
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                <div style={{ overflowX: 'auto', marginTop: 14 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                        <thead>
                            <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>ID</th>
                                <th style={{ padding: '12px 14px' }}>Họ và tên</th>
                                <th style={{ padding: '12px 14px' }}>Email</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>SĐT</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Vai trò</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Hạng</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Đã chi tiêu</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredUsers.length === 0 ? (
                                <tr>
                                    <td colSpan="8" style={{ padding: 20, color: '#64748b', textAlign: 'center' }}>
                                        Không tìm thấy người dùng nào khớp với bộ lọc.
                                    </td>
                                </tr>
                            ) : (
                                filteredUsers.map((u) => {
                                    const isLocked = Boolean(u.biKhoa ?? u.BiKhoa);
                                    const isBusy = busyUserId === u.maNguoiDung;
                                    const spentAmount = getCustomerSpent(u);

                                    return (
                                        <tr
                                            key={u.maNguoiDung}
                                            style={{
                                                borderBottom: '1px solid #f1f5f9',
                                                background: isLocked ? '#fff5f5' : 'transparent',
                                            }}
                                        >
                                            <td style={{ padding: '12px 14px', fontWeight: 700, whiteSpace: 'nowrap' }}>#{u.maNguoiDung}</td>
                                            <td style={{ padding: '12px 14px', fontWeight: 600 }}>
                                                <span>{u.hoTen}</span>
                                                {isLocked && (
                                                    <span
                                                        style={{
                                                            marginLeft: 8,
                                                            background: '#fee2e2',
                                                            color: '#991b1b',
                                                            padding: '2px 8px',
                                                            borderRadius: 999,
                                                            fontSize: 11,
                                                            fontWeight: 800,
                                                        }}
                                                    >
                                                        Đang khóa
                                                    </span>
                                                )}
                                            </td>
                                            <td style={{ padding: '12px 14px' }}>{u.email}</td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{u.soDienThoai || '—'}</td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{u.vaiTro}</td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                                {u.vaiTro === 'QuanTri' ? '—' : (u.hangThanhVien || 'Dong')}
                                            </td>
                                            <td style={{ padding: '12px 14px', fontWeight: 700, color: '#15803d', whiteSpace: 'nowrap' }}>
                                                {u.vaiTro === 'QuanTri' ? '—' : `${spentAmount.toLocaleString('vi-VN')}đ`}
                                            </td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => handleSelectEditUser(u)}
                                                        style={{ padding: '6px 11px', borderRadius: 8, border: '1px solid #0284c7', background: '#f0f9ff', color: '#0369a1', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
                                                    >
                                                        Sửa
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => handleResetPasswordDefault(u)}
                                                        title="Đặt lại mật khẩu thành 123456"
                                                        style={{ padding: '6px 11px', borderRadius: 8, border: '1px solid #d97706', background: '#fffbeb', color: '#b45309', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
                                                    >
                                                        Reset MK
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => handleToggleLockUser(u)}
                                                        style={{
                                                            padding: '6px 11px',
                                                            borderRadius: 8,
                                                            border: isLocked ? '1px solid #16a34a' : '1px solid #ef4444',
                                                            background: isLocked ? '#f0fdf4' : '#fef2f2',
                                                            color: isLocked ? '#15803d' : '#dc2626',
                                                            fontWeight: 600,
                                                            fontSize: 12,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        {isLocked ? 'Mở khóa' : 'Khóa'}
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}