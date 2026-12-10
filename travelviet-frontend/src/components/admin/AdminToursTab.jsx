import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/api';

function getDefaultStartDateStr() {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
}

function createEmptyTourForm() {
    return {
        tenTour: '',
        maDiaDiem: 1,
        thoiGian: '3 ngày 2 đêm',
        giaNguoiLon: 2500000,
        giaTreEm: 1500000,
        phanTramGiam: 0,
        soChoToiDa: 20,
        ngayKhoiHanh: getDefaultStartDateStr(),
        ngayHanChotDangKy: '', // '' => tự tính mặc định (-3 ngày trong nước / -7 ngày nước ngoài)
        loaiHinhTour: 'CaHai', // 'CaHai' | 'CoDinh' | 'KhachDoan'
        anhDaiDien: '',
        lichTrinh: '',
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

function renderLoaiHinhBadge(loaiHinhTour) {
    const val = loaiHinhTour || 'CaHai';
    if (val === 'KhachDoan') {
        return (
            <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '4px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
                🏢 Khách đoàn
            </span>
        );
    }
    if (val === 'CoDinh') {
        return (
            <span style={{ background: '#f1f5f9', color: '#334155', padding: '4px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
                📅 Cố định
            </span>
        );
    }
    return (
        <span style={{ background: '#dcfce7', color: '#15803d', padding: '4px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
            ✨ Cả hai
        </span>
    );
}

function getEffectiveDeadlineLabel(tour) {
    const rawDeadline = tour.ngayHanChotHieuLuc || tour.ngayHanChotDangKy;
    if (rawDeadline) {
        const d = new Date(String(rawDeadline).slice(0, 10) + 'T00:00:00');
        if (!Number.isNaN(d.getTime())) {
            const isCustom = Boolean(tour.ngayHanChotDangKy);
            return `${d.toLocaleDateString('vi-VN')}${isCustom ? ' (tùy chọn)' : ' (mặc định)'}`;
        }
    }
    if (tour.ngayKhoiHanh) {
        const start = new Date(String(tour.ngayKhoiHanh).slice(0, 10) + 'T00:00:00');
        if (!Number.isNaN(start.getTime())) {
            const daysBefore = tour.loaiTour === 'NuocNgoai' ? 7 : 3;
            start.setDate(start.getDate() - daysBefore);
            return `${start.toLocaleDateString('vi-VN')} (mặc định)`;
        }
    }
    return '—';
}

export default function AdminToursTab({ tours, locations, onReloadTours, onReloadLocations, notify }) {
    const [tourForm, setTourForm] = useState(createEmptyTourForm);
    const [editingTourId, setEditingTourId] = useState(null);
    const [showTourModal, setShowTourModal] = useState(false);
    const [savingTour, setSavingTour] = useState(false);
    const [uploadingCover, setUploadingCover] = useState(false);
    const [busyTourId, setBusyTourId] = useState(null);

    const [galleryItems, setGalleryItems] = useState([]);
    const [newGalleryUrl, setNewGalleryUrl] = useState('');
    const [uploadingGallery, setUploadingGallery] = useState(false);

    const [showQuickLocation, setShowQuickLocation] = useState(false);
    const [newLoc, setNewLoc] = useState({ tenDiaDiem: '', khuVuc: 'Châu Á', loaiTour: 'NuocNgoai' });

    const isGroupOnly = tourForm.loaiHinhTour === 'KhachDoan';

    const selectedLocation = locations.find((l) => Number(l.maDiaDiem) === Number(tourForm.maDiaDiem));
    const defaultDaysBefore = selectedLocation?.loaiTour === 'NuocNgoai' ? 7 : 3;

    const openCreateModal = () => {
        setEditingTourId(null);
        setShowQuickLocation(false);
        setGalleryItems([]);
        setNewGalleryUrl('');
        setTourForm({
            ...createEmptyTourForm(),
            maDiaDiem: locations[0]?.maDiaDiem || 1,
        });
        setShowTourModal(true);
    };

    const closeModal = () => {
        setShowTourModal(false);
        setShowQuickLocation(false);
        setEditingTourId(null);
        setGalleryItems([]);
        setNewGalleryUrl('');
        setTourForm(createEmptyTourForm());
    };

    const handleQuickCreateLocation = async () => {
        if (!newLoc.tenDiaDiem.trim()) return;
        try {
            const res = await api.post('/tours/locations', newLoc);
            await onReloadLocations();
            setTourForm((prev) => ({ ...prev, maDiaDiem: res.data.maDiaDiem }));
            setNewLoc({ tenDiaDiem: '', khuVuc: 'Châu Á', loaiTour: 'NuocNgoai' });
            setShowQuickLocation(false);
            notify(`Đã thêm và chọn địa điểm "${res.data.tenDiaDiem}"!`);
        } catch (err) {
            notify(err.response?.data?.message || 'Thêm địa điểm thất bại.', true);
        }
    };

    const handleUploadCoverFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingCover(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/upload', formData);
            setTourForm((prev) => ({ ...prev, anhDaiDien: res.data.url }));
            notify('Đã tải ảnh bìa từ máy lên thành công!');
        } catch (err) {
            notify(err.response?.data?.message || 'Upload ảnh bìa thất bại.', true);
        } finally {
            setUploadingCover(false);
            e.target.value = '';
        }
    };

    const handleAddGalleryUrl = () => {
        const url = newGalleryUrl.trim();
        if (!url) return;
        setGalleryItems((prev) => [...prev, { id: `tmp-${Date.now()}-${Math.random()}`, url, isNew: true }]);
        setNewGalleryUrl('');
    };

    const handleUploadGalleryFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingGallery(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/upload', formData);
            setGalleryItems((prev) => [
                ...prev,
                { id: `tmp-${Date.now()}-${Math.random()}`, url: res.data.url, isNew: true },
            ]);
            notify('Đã thêm ảnh phụ vào danh sách! Nhấn "Lưu tour" để áp dụng.');
        } catch (err) {
            notify(err.response?.data?.message || 'Upload ảnh phụ thất bại.', true);
        } finally {
            setUploadingGallery(false);
            e.target.value = '';
        }
    };

    const handleRemoveGalleryItem = async (item) => {
        if (!item.isNew && editingTourId && item.maHinhAnh) {
            try {
                await api.delete(`/tours/${editingTourId}/images/${item.maHinhAnh}`);
                notify('Đã xóa ảnh phụ cũ khỏi tour!');
            } catch (err) {
                notify(err.response?.data?.message || 'Không xóa được ảnh phụ trên server.', true);
                return;
            }
        }
        setGalleryItems((prev) => prev.filter((x) => x.id !== item.id));
    };

    const handleSelectEditTour = async (t) => {
        const matchedLoc = locations.find((l) => l.tenDiaDiem === t.diaDiem);
        setEditingTourId(t.maTour);
        setShowQuickLocation(false);
        setNewGalleryUrl('');
        setTourForm({
            tenTour: t.tenTour || '',
            maDiaDiem: t.maDiaDiem || matchedLoc?.maDiaDiem || locations[0]?.maDiaDiem || 1,
            thoiGian: t.thoiGian || '3 ngày 2 đêm',
            giaNguoiLon: t.giaNguoiLon ?? 0,
            giaTreEm: t.giaTreEm ?? 0,
            phanTramGiam: t.phanTramGiam ?? 0,
            soChoToiDa: t.soChoToiDa ?? 20,
            ngayKhoiHanh: t.ngayKhoiHanh ? String(t.ngayKhoiHanh).slice(0, 10) : getDefaultStartDateStr(),
            ngayHanChotDangKy: t.ngayHanChotDangKy ? String(t.ngayHanChotDangKy).slice(0, 10) : '',
            loaiHinhTour: t.loaiHinhTour || t.LoaiHinhTour || 'CaHai',
            anhDaiDien: t.anhDaiDien || '',
            lichTrinh: t.lichTrinh || '',
        });

        try {
            const detailRes = await api.get(`/tours/${t.maTour}`, { params: { includeHidden: true } });
            const detail = detailRes.data || {};
            if (detail.ngayHanChotDangKy) {
                setTourForm((prev) => ({
                    ...prev,
                    ngayHanChotDangKy: String(detail.ngayHanChotDangKy).slice(0, 10),
                }));
            }
            if (Array.isArray(detail.chiTietHinhAnhPhu)) {
                setGalleryItems(
                    detail.chiTietHinhAnhPhu.map((img) => ({
                        id: img.maHinhAnh,
                        maHinhAnh: img.maHinhAnh,
                        url: img.duongDanAnh,
                        isNew: false,
                    }))
                );
            } else {
                const extraUrls = Array.isArray(detail.hinhAnhPhu) ? detail.hinhAnhPhu : [];
                setGalleryItems(extraUrls.map((url, idx) => ({ id: `ex-${idx}-${url}`, url, isNew: false })));
            }
        } catch {
            setGalleryItems([]);
        }

        setShowTourModal(true);
    };

    const handleSaveTour = async (e) => {
        e.preventDefault();
        if (savingTour) return;

        const groupMode = tourForm.loaiHinhTour === 'KhachDoan';
        const fallbackDate = getDefaultStartDateStr();

        const payload = {
            tenTour: tourForm.tenTour.trim(),
            maDiaDiem: Number(tourForm.maDiaDiem),
            thoiGian: tourForm.thoiGian.trim(),
            giaNguoiLon: Number(tourForm.giaNguoiLon),
            giaTreEm: Number(tourForm.giaTreEm),
            soChoToiDa: groupMode ? Math.max(10, Number(tourForm.soChoToiDa) || 50) : Number(tourForm.soChoToiDa),
            ngayKhoiHanh: groupMode ? (tourForm.ngayKhoiHanh || fallbackDate) : (tourForm.ngayKhoiHanh || null),
            ngayHanChotDangKy: tourForm.ngayHanChotDangKy ? tourForm.ngayHanChotDangKy : null,
            phanTramGiam: Number(tourForm.phanTramGiam),
            loaiHinhTour: tourForm.loaiHinhTour || 'CaHai',
            anhDaiDien: tourForm.anhDaiDien.trim() || null,
            lichTrinh: tourForm.lichTrinh,
        };

        setSavingTour(true);
        try {
            let targetTourId = editingTourId;
            if (editingTourId) {
                await api.put(`/tours/${editingTourId}`, payload);
            } else {
                const createRes = await api.post('/tours', payload);
                targetTourId = createRes.data?.maTour || createRes.data?.data?.maTour;
            }

            const pendingNewImages = galleryItems.filter((g) => g.isNew && g.url?.trim());
            if (targetTourId && pendingNewImages.length > 0) {
                await Promise.all(
                    pendingNewImages.map((img) =>
                        api.post(`/tours/${Number(targetTourId)}/images`, { duongDanAnh: img.url.trim() })
                    )
                );
            }

            notify(editingTourId ? `Đã cập nhật tour #${editingTourId} thành công!` : 'Đã thêm tour mới thành công!');
            closeModal();
            onReloadTours();
        } catch (err) {
            notify(err.response?.data?.message || 'Lưu tour thất bại.', true);
        } finally {
            setSavingTour(false);
        }
    };

    const handleToggleHideTour = async (t) => {
        const isHidden = Boolean(t.biAn ?? t.BiAn);
        const actionText = isHidden ? 'hiện lại' : 'ẩn';
        if (!window.confirm(`Xác nhận ${actionText} tour #${t.maTour} (${t.tenTour})?`)) return;

        setBusyTourId(t.maTour);
        try {
            const res = await api.put(`/tours/${t.maTour}/toggle-hide`);
            notify(res.data?.message || `Đã ${actionText} tour #${t.maTour}.`);
            if (!isHidden && editingTourId === t.maTour) closeModal();
            onReloadTours();
        } catch (err) {
            notify(err.response?.data?.message || `Không ${actionText} được tour.`, true);
        } finally {
            setBusyTourId(null);
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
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
                    <h3 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>Danh sách tour ({tours.length})</h3>
                    <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                        Nhấn nút Thêm tour để mở biểu mẫu tạo tour mới hoặc bấm Sửa / Ẩn trên từng dòng.
                    </div>
                </div>
                <button type="button" onClick={openCreateModal} style={primaryBtn}>
                    + Thêm tour
                </button>
            </div>

            {showTourModal && (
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
                            maxWidth: 860,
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
                                {editingTourId ? `Sửa tour #${editingTourId}` : 'Thêm tour mới'}
                            </h3>
                            <button
                                type="button"
                                onClick={closeModal}
                                style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', fontWeight: 700 }}
                            >
                                Đóng
                            </button>
                        </div>

                        <form onSubmit={handleSaveTour} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
                            <label style={{ gridColumn: '1 / -1', fontSize: 14, fontWeight: 600 }}>
                                Tên tour
                                <input type="text" required value={tourForm.tenTour} onChange={(e) => setTourForm({ ...tourForm, tenTour: e.target.value })} style={inputStyle} />
                            </label>

                            <div style={{ fontSize: 14, fontWeight: 600 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span>Địa điểm</span>
                                    <button
                                        type="button"
                                        onClick={() => setShowQuickLocation((v) => !v)}
                                        style={{ border: 'none', background: 'transparent', color: '#0284c7', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}
                                    >
                                        {showQuickLocation ? 'Đóng' : '+ Thêm địa điểm'}
                                    </button>
                                </div>

                                <select value={tourForm.maDiaDiem} onChange={(e) => setTourForm({ ...tourForm, maDiaDiem: e.target.value })} style={inputStyle}>
                                    {locations.length > 0 ? (
                                        locations.map((loc) => (
                                            <option key={loc.maDiaDiem} value={loc.maDiaDiem}>
                                                #{loc.maDiaDiem} - {loc.tenDiaDiem} ({loc.loaiTour === 'NuocNgoai' ? 'Nước ngoài' : 'Trong nước'})
                                            </option>
                                        ))
                                    ) : (
                                        <option value={tourForm.maDiaDiem}>Mã địa điểm #{tourForm.maDiaDiem}</option>
                                    )}
                                </select>

                                {showQuickLocation && (
                                    <div style={{ marginTop: 8, padding: 10, background: '#f8fafc', borderRadius: 10, border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', gap: 8 }}>
                                        <input
                                            type="text"
                                            placeholder="Tên địa điểm (VD: Nhật Bản)"
                                            value={newLoc.tenDiaDiem}
                                            onChange={(e) => setNewLoc({ ...newLoc, tenDiaDiem: e.target.value })}
                                            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                                        />
                                        <div style={{ display: 'flex', gap: 6 }}>
                                            <select
                                                value={newLoc.loaiTour}
                                                onChange={(e) => setNewLoc({ ...newLoc, loaiTour: e.target.value })}
                                                style={{ minWidth: 0, flex: 1, padding: '7px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
                                            >
                                                <option value="NuocNgoai">Nước ngoài</option>
                                                <option value="TrongNuoc">Trong nước</option>
                                            </select>
                                            <input
                                                type="text"
                                                placeholder="Khu vực (VD: Châu Á)"
                                                value={newLoc.khuVuc}
                                                onChange={(e) => setNewLoc({ ...newLoc, khuVuc: e.target.value })}
                                                style={{ minWidth: 0, flex: 1, padding: '7px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleQuickCreateLocation}
                                            style={{ padding: '7px 12px', borderRadius: 8, border: 'none', background: '#0f172a', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                                        >
                                            Lưu địa điểm mới
                                        </button>
                                    </div>
                                )}
                            </div>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Hình thức phục vụ
                                <select
                                    value={tourForm.loaiHinhTour}
                                    onChange={(e) => setTourForm({ ...tourForm, loaiHinhTour: e.target.value })}
                                    style={inputStyle}
                                >
                                    <option value="CaHai">Cả tour cố định & khách đoàn</option>
                                    <option value="CoDinh">Chỉ tour cố định</option>
                                    <option value="KhachDoan">Chỉ tour khách đoàn</option>
                                </select>
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Thời gian
                                <input type="text" required value={tourForm.thoiGian} onChange={(e) => setTourForm({ ...tourForm, thoiGian: e.target.value })} style={inputStyle} />
                            </label>

                            {isGroupOnly ? (
                                <div
                                    style={{
                                        gridColumn: 'span 2',
                                        padding: '10px 14px',
                                        borderRadius: 10,
                                        background: '#f0f9ff',
                                        border: '1px solid #bae6fd',
                                        color: '#0369a1',
                                        fontSize: 13,
                                        fontWeight: 600,
                                        display: 'flex',
                                        alignItems: 'center',
                                    }}
                                >
                                    Tour khách đoàn tự chọn ngày đi khi đặt (tối thiểu 10 khách) nên không cần nhập ngày khởi hành cố định hay số chỗ tối đa.
                                </div>
                            ) : (
                                <>
                                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                                        Ngày khởi hành
                                        <input type="date" required value={tourForm.ngayKhoiHanh} onChange={(e) => setTourForm({ ...tourForm, ngayKhoiHanh: e.target.value })} style={inputStyle} />
                                    </label>

                                    <label style={{ fontSize: 14, fontWeight: 600 }}>
                                        Số chỗ tối đa
                                        <input type="number" min="1" required value={tourForm.soChoToiDa} onChange={(e) => setTourForm({ ...tourForm, soChoToiDa: e.target.value })} style={inputStyle} />
                                    </label>
                                </>
                            )}

                            <div style={{ fontSize: 14, fontWeight: 600 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span>Hạn chót đăng ký</span>
                                    {tourForm.ngayHanChotDangKy && (
                                        <button
                                            type="button"
                                            onClick={() => setTourForm({ ...tourForm, ngayHanChotDangKy: '' })}
                                            style={{ border: 'none', background: 'transparent', color: '#0284c7', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}
                                        >
                                            Dùng mặc định
                                        </button>
                                    )}
                                </div>
                                <input
                                    type="date"
                                    value={tourForm.ngayHanChotDangKy}
                                    onChange={(e) => setTourForm({ ...tourForm, ngayHanChotDangKy: e.target.value })}
                                    style={inputStyle}
                                />
                                <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b', marginTop: 4 }}>
                                    {tourForm.ngayHanChotDangKy
                                        ? 'Đang dùng ngày hạn chót tùy chọn.'
                                        : `Để trống: tự động trừ ${defaultDaysBefore} ngày trước ngày khởi hành.`}
                                </div>
                            </div>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Giá người lớn (đ)
                                <input type="number" min="0" required value={tourForm.giaNguoiLon} onChange={(e) => setTourForm({ ...tourForm, giaNguoiLon: e.target.value })} style={inputStyle} />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Giá trẻ em (đ)
                                <input type="number" min="0" required value={tourForm.giaTreEm} onChange={(e) => setTourForm({ ...tourForm, giaTreEm: e.target.value })} style={inputStyle} />
                            </label>

                            <label style={{ fontSize: 14, fontWeight: 600 }}>
                                Phần trăm giảm (%)
                                <input type="number" min="0" max="90" value={tourForm.phanTramGiam} onChange={(e) => setTourForm({ ...tourForm, phanTramGiam: e.target.value })} style={inputStyle} />
                            </label>

                            <div style={{ gridColumn: 'span 2', fontSize: 14, fontWeight: 600 }}>
                                Ảnh bìa đại diện
                                <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        placeholder="Dán link ảnh hoặc chọn file từ máy..."
                                        value={tourForm.anhDaiDien}
                                        onChange={(e) => setTourForm({ ...tourForm, anhDaiDien: e.target.value })}
                                        style={{ flex: 1, minWidth: 200, padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14 }}
                                    />
                                    <label
                                        style={{
                                            padding: '10px 14px',
                                            borderRadius: 10,
                                            background: '#0f172a',
                                            color: '#fff',
                                            fontWeight: 700,
                                            fontSize: 13,
                                            cursor: uploadingCover ? 'not-allowed' : 'pointer',
                                        }}
                                    >
                                        {uploadingCover ? 'Đang tải...' : '📁 Chọn ảnh bìa'}
                                        <input type="file" accept="image/*" onChange={handleUploadCoverFile} disabled={uploadingCover} style={{ display: 'none' }} />
                                    </label>
                                </div>
                            </div>

                            {tourForm.anhDaiDien && (
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <img
                                        src={tourForm.anhDaiDien}
                                        alt="Preview"
                                        style={{ width: 160, height: 100, objectFit: 'cover', borderRadius: 10, border: '1px solid #cbd5e1' }}
                                    />
                                </div>
                            )}

                            <div
                                style={{
                                    gridColumn: '1 / -1',
                                    padding: 14,
                                    borderRadius: 12,
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 10,
                                }}
                            >
                                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                                    Thư viện ảnh phụ ({galleryItems.length} ảnh)
                                </div>

                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        placeholder="Dán link ảnh phụ (https://...)..."
                                        value={newGalleryUrl}
                                        onChange={(e) => setNewGalleryUrl(e.target.value)}
                                        style={{ flex: 1, minWidth: 220, padding: '9px 12px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddGalleryUrl}
                                        style={{ padding: '9px 14px', borderRadius: 9, border: '1px solid #0284c7', background: '#f0f9ff', color: '#0369a1', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                                    >
                                        + Thêm link
                                    </button>
                                    <label
                                        style={{
                                            padding: '9px 14px',
                                            borderRadius: 9,
                                            background: '#0f172a',
                                            color: '#fff',
                                            fontWeight: 700,
                                            fontSize: 13,
                                            cursor: uploadingGallery ? 'not-allowed' : 'pointer',
                                        }}
                                    >
                                        {uploadingGallery ? 'Đang tải...' : '📁 Tải ảnh phụ từ máy'}
                                        <input type="file" accept="image/*" onChange={handleUploadGalleryFile} disabled={uploadingGallery} style={{ display: 'none' }} />
                                    </label>
                                </div>

                                {galleryItems.length > 0 && (
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))', gap: 10, marginTop: 4 }}>
                                        {galleryItems.map((item) => (
                                            <div
                                                key={item.id}
                                                style={{
                                                    background: '#fff',
                                                    border: '1px solid #cbd5e1',
                                                    borderRadius: 10,
                                                    padding: 6,
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: 6,
                                                }}
                                            >
                                                <img
                                                    src={item.url}
                                                    alt="Ảnh phụ tour"
                                                    style={{ width: '100%', height: 84, objectFit: 'cover', borderRadius: 7, display: 'block' }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveGalleryItem(item)}
                                                    style={{
                                                        width: '100%',
                                                        padding: '4px 8px',
                                                        borderRadius: 7,
                                                        border: '1px solid #ef4444',
                                                        background: '#fef2f2',
                                                        color: '#dc2626',
                                                        fontWeight: 700,
                                                        fontSize: 11,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    Xóa ảnh
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <label style={{ gridColumn: '1 / -1', fontSize: 14, fontWeight: 600 }}>
                                Lịch trình chi tiết
                                <textarea rows="3" value={tourForm.lichTrinh} onChange={(e) => setTourForm({ ...tourForm, lichTrinh: e.target.value })} style={inputStyle} />
                            </label>

                            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                                <button
                                    type="button"
                                    onClick={closeModal}
                                    style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700, cursor: 'pointer' }}
                                >
                                    Hủy
                                </button>
                                <button type="submit" disabled={savingTour} style={{ ...primaryBtn, opacity: savingTour ? 0.7 : 1, cursor: savingTour ? 'not-allowed' : 'pointer' }}>
                                    {savingTour ? 'Đang lưu...' : editingTourId ? 'Cập nhật tour' : 'Lưu tour'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', overflowX: 'auto', boxShadow: '0 6px 20px rgba(15,23,42,0.04)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                    <thead>
                        <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Mã</th>
                            <th style={{ padding: '12px 14px' }}>Tên tour</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Hình thức</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Địa điểm</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Khởi hành</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Hạn chót ĐK</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Giá NL</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Chỗ trống</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {tours.length === 0 ? (
                            <tr>
                                <td colSpan="9" style={{ padding: 20, color: '#64748b', textAlign: 'center' }}>
                                    Chưa có tour nào.
                                </td>
                            </tr>
                        ) : (
                            tours.map((t) => {
                                const loaiHinh = t.loaiHinhTour || t.LoaiHinhTour;
                                const isHidden = Boolean(t.biAn ?? t.BiAn);
                                const isBusy = busyTourId === t.maTour;

                                return (
                                    <tr
                                        key={t.maTour}
                                        style={{
                                            borderBottom: '1px solid #f1f5f9',
                                            background: isHidden ? '#f8fafc' : 'transparent',
                                        }}
                                    >
                                        <td style={{ padding: '12px 14px', fontWeight: 700, whiteSpace: 'nowrap' }}>#{t.maTour}</td>
                                        <td style={{ padding: '12px 14px', fontWeight: 700 }}>
                                            <Link to={`/tours/${t.maTour}`} style={{ color: '#0f172a', textDecoration: 'none' }}>
                                                {t.tenTour}
                                            </Link>
                                            {isHidden && (
                                                <span
                                                    style={{
                                                        marginLeft: 8,
                                                        background: '#e2e8f0',
                                                        color: '#475569',
                                                        padding: '2px 8px',
                                                        borderRadius: 999,
                                                        fontSize: 11,
                                                        fontWeight: 800,
                                                    }}
                                                >
                                                    Đang ẩn
                                                </span>
                                            )}
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                            {renderLoaiHinhBadge(loaiHinh)}
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{t.diaDiem}</td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                            {t.ngayKhoiHanh ? new Date(String(t.ngayKhoiHanh).slice(0, 10) + 'T00:00:00').toLocaleDateString('vi-VN') : '—'}
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', fontSize: 12, fontWeight: 600, color: '#334155' }}>
                                            {getEffectiveDeadlineLabel(t)}
                                        </td>
                                        <td style={{ padding: '12px 14px', fontWeight: 700, color: '#0284c7', whiteSpace: 'nowrap' }}>
                                            {Number(t.giaNguoiLon || 0).toLocaleString('vi-VN')}đ
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                            {loaiHinh === 'KhachDoan'
                                                ? 'Đoàn (≥10 khách)'
                                                : `${t.soChoConLai ?? t.soChoToiDa}/${t.soChoToiDa}`}
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => handleSelectEditTour(t)}
                                                    style={{
                                                        padding: '6px 12px',
                                                        borderRadius: 8,
                                                        border: '1px solid #0284c7',
                                                        background: '#f0f9ff',
                                                        color: '#0369a1',
                                                        fontWeight: 700,
                                                        fontSize: 12,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    Sửa
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => handleToggleHideTour(t)}
                                                    style={{
                                                        padding: '6px 12px',
                                                        borderRadius: 8,
                                                        border: isHidden ? '1px solid #16a34a' : '1px solid #ef4444',
                                                        background: isHidden ? '#f0fdf4' : '#fef2f2',
                                                        color: isHidden ? '#15803d' : '#dc2626',
                                                        fontWeight: 700,
                                                        fontSize: 12,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    {isHidden ? 'Hiện' : 'Ẩn'}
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
    );
}