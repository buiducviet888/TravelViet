import { useMemo, useState } from 'react';
import api from '../../api/api';

function formatLocalDateStr(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function createEmptyPromoForm() {
    const start = new Date();
    const end = new Date();
    end.setDate(end.getDate() + 30);

    return {
        maCode: '',
        tenChuongTrinh: '',
        hangThanhVien: 'TatCa',
        loaiGiam: 'PhanTram',
        giaTriGiam: 10,
        donToiThieu: 0,
        soLuongConLai: 50,
        ngayBatDau: formatLocalDateStr(start),
        ngayKetThuc: formatLocalDateStr(end),
    };
}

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

function getPromoStatusInfo(promo) {
    const isActiveFlag = promo.trangThai ?? promo.TrangThai ?? true;
    const remaining = Number(promo.soLuongConLai ?? promo.SoLuongConLai ?? 0);
    const rawStart = promo.ngayBatDau ?? promo.NgayBatDau;
    const rawEnd = promo.ngayKetThuc ?? promo.NgayKetThuc;

    const todayStr = formatLocalDateStr(new Date());
    const startStr = rawStart ? String(rawStart).slice(0, 10) : '';
    const endStr = rawEnd ? String(rawEnd).slice(0, 10) : '';

    if (!isActiveFlag) {
        return { usable: false, label: 'Đã tắt / hủy', bg: '#fee2e2', color: '#991b1b' };
    }
    if (remaining <= 0) {
        return { usable: false, label: 'Hết lượt', bg: '#ffedd5', color: '#9a3412' };
    }
    if (endStr && endStr < todayStr) {
        return { usable: false, label: 'Hết hạn', bg: '#e2e8f0', color: '#334155' };
    }
    if (startStr && startStr > todayStr) {
        return { usable: false, label: 'Chưa mở', bg: '#e0f2fe', color: '#0369a1' };
    }
    return { usable: true, label: 'Đang áp dụng', bg: '#dcfce7', color: '#166534' };
}

export default function AdminPromotionsTab({ promotions, tiers, onReloadPromotions, notify }) {
    const [promoForm, setPromoForm] = useState(createEmptyPromoForm);
    const [promoFilter, setPromoFilter] = useState('all'); // 'all' | 'active' | 'unusable'
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [savingPromo, setSavingPromo] = useState(false);

    const openCreateModal = () => {
        setPromoForm(createEmptyPromoForm());
        setShowCreateModal(true);
    };

    const closeCreateModal = () => {
        setShowCreateModal(false);
        setPromoForm(createEmptyPromoForm());
    };

    const handleCreatePromo = async (e) => {
        e.preventDefault();
        if (savingPromo) return;

        const code = promoForm.maCode.trim().toUpperCase();
        const valueNum = Number(promoForm.giaTriGiam);

        if (promoForm.loaiGiam === 'PhanTram' && (valueNum < 1 || valueNum > 90)) {
            notify('Giá trị giảm theo phần trăm nên nằm trong khoảng 1% – 90%.', true);
            return;
        }
        if (promoForm.ngayKetThuc < promoForm.ngayBatDau) {
            notify('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.', true);
            return;
        }

        setSavingPromo(true);
        try {
            await api.post('/promotions', {
                maCode: code,
                tenChuongTrinh: promoForm.tenChuongTrinh.trim() || `Ưu đãi ${code}`,
                hangThanhVien: promoForm.hangThanhVien,
                loaiGiam: promoForm.loaiGiam,
                giaTriGiam: valueNum,
                donToiThieu: Number(promoForm.donToiThieu),
                soLuongConLai: Number(promoForm.soLuongConLai),
                ngayBatDau: promoForm.ngayBatDau,
                ngayKetThuc: promoForm.ngayKetThuc,
            });
            notify(`Đã tạo mã khuyến mãi ${code} cho hạng ${promoForm.hangThanhVien}!`);
            closeCreateModal();
            onReloadPromotions();
        } catch (err) {
            notify(err.response?.data?.message || 'Tạo mã khuyến mãi thất bại.', true);
        } finally {
            setSavingPromo(false);
        }
    };

    const handleTogglePromo = async (promo) => {
        const id = promo.maKhuyenMai ?? promo.MaKhuyenMai;
        if (!id) return;
        try {
            await api.put(`/promotions/${id}/toggle`);
            notify(`Đã cập nhật trạng thái mã ${promo.maCode}!`);
            onReloadPromotions();
        } catch (err) {
            notify(err.response?.data?.message || 'Không cập nhật được trạng thái mã.', true);
        }
    };

    const enrichedPromotions = useMemo(
        () => promotions.map((p) => ({ ...p, statusInfo: getPromoStatusInfo(p) })),
        [promotions]
    );

    const activePromosCount = useMemo(
        () => enrichedPromotions.filter((p) => p.statusInfo.usable).length,
        [enrichedPromotions]
    );

    const unusablePromosCount = useMemo(
        () => enrichedPromotions.filter((p) => !p.statusInfo.usable).length,
        [enrichedPromotions]
    );

    const filteredPromotions = useMemo(() => {
        if (promoFilter === 'active') return enrichedPromotions.filter((p) => p.statusInfo.usable);
        if (promoFilter === 'unusable') return enrichedPromotions.filter((p) => !p.statusInfo.usable);
        return enrichedPromotions;
    }, [enrichedPromotions, promoFilter]);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Thanh tiêu đề + nút mở modal tạo mã khuyến mãi */}
            <div
                style={{
                    background: '#fff',
                    padding: '18px 22px',
                    borderRadius: 16,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 6px 20px rgba(15,23,42,0.04)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                }}
            >
                <div>
                    <h3 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>
                        Danh sách mã khuyến mãi ({filteredPromotions.length})
                    </h3>
                    <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                        Quản lý mã giảm giá theo hạng thành viên, bật/tắt trạng thái hoặc tạo mã mới.
                    </div>
                </div>

                <button type="button" onClick={openCreateModal} style={primaryBtn}>
                    + Thêm khuyến mãi
                </button>
            </div>

            {/* Modal form tạo mã khuyến mãi (chỉ hiện khi bấm + Thêm khuyến mãi) */}
            {showCreateModal && (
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
                        overflowY: 'auto',
                    }}
                >
                    <div
                        style={{
                            background: '#fff',
                            width: '100%',
                            maxWidth: 640,
                            maxHeight: '90vh',
                            overflowY: 'auto',
                            padding: 26,
                            borderRadius: 18,
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                            <h3 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>
                                Tạo mã khuyến mãi theo hạng thành viên
                            </h3>
                            <button
                                type="button"
                                onClick={closeCreateModal}
                                style={{
                                    padding: '6px 12px',
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                Đóng
                            </button>
                        </div>

                        <form onSubmit={handleCreatePromo} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Mã code khuyến mãi
                                <input
                                    type="text"
                                    required
                                    placeholder="VD: VIPBAC20"
                                    value={promoForm.maCode}
                                    onChange={(e) => setPromoForm({ ...promoForm, maCode: e.target.value })}
                                    style={inputStyle}
                                />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Áp dụng cho hạng thành viên
                                <select
                                    value={promoForm.hangThanhVien}
                                    onChange={(e) => setPromoForm({ ...promoForm, hangThanhVien: e.target.value })}
                                    style={inputStyle}
                                >
                                    <option value="TatCa">Tất cả hạng thành viên</option>
                                    {tiers.length > 0 ? (
                                        tiers.map((t) => (
                                            <option key={t.maHang} value={t.maHang}>
                                                {t.tenHang} ({t.maHang})
                                            </option>
                                        ))
                                    ) : (
                                        <>
                                            <option value="Dong">Hạng Đồng</option>
                                            <option value="Bac">Hạng Bạc</option>
                                            <option value="Vang">Hạng Vàng</option>
                                            <option value="BachKim">Hạng Bạch Kim / VIP</option>
                                        </>
                                    )}
                                </select>
                            </label>

                            <label style={{ gridColumn: '1 / -1', fontSize: 14, fontWeight: 600 }}>
                                Tên chương trình khuyến mãi
                                <input
                                    type="text"
                                    required
                                    placeholder="VD: Ưu đãi riêng cho hạng Bạc"
                                    value={promoForm.tenChuongTrinh}
                                    onChange={(e) => setPromoForm({ ...promoForm, tenChuongTrinh: e.target.value })}
                                    style={inputStyle}
                                />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Loại giảm
                                <select
                                    value={promoForm.loaiGiam}
                                    onChange={(e) => setPromoForm({ ...promoForm, loaiGiam: e.target.value })}
                                    style={inputStyle}
                                >
                                    <option value="PhanTram">Phần trăm (%)</option>
                                    <option value="SoTienCoDinh">Số tiền cố định (đ)</option>
                                </select>
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Giá trị giảm (% hoặc đ)
                                <input
                                    type="number"
                                    min="1"
                                    max={promoForm.loaiGiam === 'PhanTram' ? 90 : undefined}
                                    required
                                    value={promoForm.giaTriGiam}
                                    onChange={(e) => setPromoForm({ ...promoForm, giaTriGiam: e.target.value })}
                                    style={inputStyle}
                                />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Đơn tối thiểu (đ)
                                <input
                                    type="number"
                                    min="0"
                                    required
                                    value={promoForm.donToiThieu}
                                    onChange={(e) => setPromoForm({ ...promoForm, donToiThieu: e.target.value })}
                                    style={inputStyle}
                                />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Số lượng mã
                                <input
                                    type="number"
                                    min="1"
                                    required
                                    value={promoForm.soLuongConLai}
                                    onChange={(e) => setPromoForm({ ...promoForm, soLuongConLai: e.target.value })}
                                    style={inputStyle}
                                />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Ngày bắt đầu
                                <input
                                    type="date"
                                    required
                                    value={promoForm.ngayBatDau}
                                    onChange={(e) => setPromoForm({ ...promoForm, ngayBatDau: e.target.value })}
                                    style={inputStyle}
                                />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Ngày kết thúc
                                <input
                                    type="date"
                                    required
                                    value={promoForm.ngayKetThuc}
                                    onChange={(e) => setPromoForm({ ...promoForm, ngayKetThuc: e.target.value })}
                                    style={inputStyle}
                                />
                            </label>

                            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                                <button
                                    type="button"
                                    onClick={closeCreateModal}
                                    style={{
                                        padding: '10px 18px',
                                        borderRadius: 10,
                                        border: '1px solid #cbd5e1',
                                        background: '#f8fafc',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingPromo}
                                    style={{ ...primaryBtn, opacity: savingPromo ? 0.7 : 1, cursor: savingPromo ? 'not-allowed' : 'pointer' }}
                                >
                                    {savingPromo ? 'Đang lưu...' : 'Lưu mã khuyến mãi'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Bảng danh sách khuyến mãi rộng toàn màn hình */}
            <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 6px 20px rgba(15,23,42,0.04)', overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {[
                        { key: 'all', label: `Tất cả (${enrichedPromotions.length})` },
                        { key: 'active', label: `Đang áp dụng (${activePromosCount})` },
                        { key: 'unusable', label: `Không sử dụng được (${unusablePromosCount})` },
                    ].map((f) => (
                        <button
                            key={f.key}
                            type="button"
                            onClick={() => setPromoFilter(f.key)}
                            style={{
                                padding: '7px 14px',
                                borderRadius: 8,
                                border: promoFilter === f.key ? 'none' : '1px solid #cbd5e1',
                                background: promoFilter === f.key ? '#0f172a' : '#f8fafc',
                                color: promoFilter === f.key ? '#fff' : '#334155',
                                fontWeight: 700,
                                fontSize: 12,
                                cursor: 'pointer',
                            }}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                        <thead>
                            <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Mã</th>
                                <th style={{ padding: '12px 14px', minWidth: 220 }}>Chương trình</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Hạng</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Giảm</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Còn lại</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Trạng thái</th>
                                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPromotions.length === 0 ? (
                                <tr>
                                    <td colSpan="7" style={{ padding: 20, color: '#64748b', textAlign: 'center' }}>
                                        Không có mã khuyến mãi nào trong mục này.
                                    </td>
                                </tr>
                            ) : (
                                filteredPromotions.map((p) => {
                                    const isFlagOn = p.trangThai ?? p.TrangThai ?? true;
                                    return (
                                        <tr key={p.maKhuyenMai || p.maCode} style={{ borderBottom: '1px solid #f1f5f9', opacity: p.statusInfo.usable ? 1 : 0.85 }}>
                                            <td style={{ padding: '12px 14px', fontWeight: 800, color: '#0284c7', whiteSpace: 'nowrap' }}>{p.maCode}</td>
                                            <td style={{ padding: '12px 14px', lineHeight: 1.5 }}>{p.tenChuongTrinh || '—'}</td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{p.hangThanhVien || 'TatCa'}</td>
                                            <td style={{ padding: '12px 14px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                                {p.loaiGiam === 'PhanTram' ? `${p.giaTriGiam}%` : `${Number(p.giaTriGiam || 0).toLocaleString('vi-VN')}đ`}
                                            </td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{p.soLuongConLai}</td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                                <span
                                                    style={{
                                                        background: p.statusInfo.bg,
                                                        color: p.statusInfo.color,
                                                        padding: '4px 10px',
                                                        borderRadius: 999,
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                    }}
                                                >
                                                    {p.statusInfo.label}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleTogglePromo(p)}
                                                    style={{
                                                        padding: '6px 12px',
                                                        borderRadius: 8,
                                                        border: '1px solid #cbd5e1',
                                                        background: isFlagOn ? '#fef2f2' : '#f0fdf4',
                                                        color: isFlagOn ? '#dc2626' : '#15803d',
                                                        fontWeight: 700,
                                                        fontSize: 12,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    {isFlagOn ? 'Tắt mã' : 'Bật mã'}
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
        </div>
    );
}