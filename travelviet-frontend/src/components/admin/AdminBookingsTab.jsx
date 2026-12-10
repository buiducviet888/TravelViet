import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../api/api';

function getStartOfWeek(dateObj) {
    const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
    const day = d.getDay(); // 0 = CN, 1 = T2 ... 6 = T7
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
}

function isOrderInTimeRange(orderDateRaw, rangeMode, now = new Date()) {
    if (!rangeMode || rangeMode === 'all') return true;
    if (!orderDateRaw) return false;

    const d = new Date(orderDateRaw);
    if (Number.isNaN(d.getTime())) return false;

    if (rangeMode === 'day') {
        return (
            d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate()
        );
    }

    if (rangeMode === 'week') {
        const startWeek = getStartOfWeek(now);
        const endWeek = new Date(startWeek);
        endWeek.setDate(startWeek.getDate() + 7);
        return d >= startWeek && d < endWeek;
    }

    if (rangeMode === 'month') {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }

    if (rangeMode === 'year') {
        return d.getFullYear() === now.getFullYear();
    }

    return true;
}

function formatDateVi(rawDate) {
    if (!rawDate) return '—';
    const str = String(rawDate).slice(0, 10);
    const parts = str.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    const d = new Date(rawDate);
    return Number.isNaN(d.getTime()) ? str : d.toLocaleDateString('vi-VN');
}

export default function AdminBookingsTab({ bookings, onReloadBookings, onReloadUsers, notify }) {
    const [bookingFilterStatus, setBookingFilterStatus] = useState('TatCa');
    const [bookingFilterPayment, setBookingFilterPayment] = useState('TatCa');
    const [bookingFilterLoaiDat, setBookingFilterLoaiDat] = useState('TatCa'); // 'TatCa' | 'CoDinh' | 'KhachDoan'
    const [bookingTimeRange, setBookingTimeRange] = useState('all'); // 'all' | 'day' | 'week' | 'month' | 'year'
    const [bookingSearch, setBookingSearch] = useState('');
    const [bookingDrafts, setBookingDrafts] = useState({});
    const [refundingId, setRefundingId] = useState(null);
    const [savingId, setSavingId] = useState(null);
    const [toast, setToast] = useState(null); // { text, isError }
    const toastTimerRef = useRef(null);

    const showLocalToast = (text, isError = false) => {
        notify?.(text, isError);
        setToast({ text, isError });
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => {
            setToast(null);
        }, 3500);
    };

    useEffect(() => {
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    useEffect(() => {
        const nextDrafts = {};
        for (const b of bookings) {
            nextDrafts[b.maDonDat] = {
                trangThaiDon: b.trangThaiDon || 'Chờ xác nhận',
                trangThaiThanhToan: b.trangThaiThanhToan || 'Chưa thanh toán',
            };
        }
        setBookingDrafts(nextDrafts);
    }, [bookings]);

    const pendingRefundCount = useMemo(
        () => bookings.filter((b) => b.trangThaiThanhToan === 'Chờ hoàn tiền').length,
        [bookings]
    );

    const handleDraftBookingChange = (booking, field, value) => {
        const maDonDat = booking.maDonDat;
        setBookingDrafts((prev) => {
            const current = prev[maDonDat] || {};
            const next = { ...current, [field]: value };

            // Nếu Admin chuyển đơn sang "Đã hủy" mà trước đó đã thanh toán/cọc -> tự gợi ý "Chờ hoàn tiền"
            if (field === 'trangThaiDon' && value === 'Đã hủy') {
                if (
                    current.trangThaiThanhToan === 'Đã thanh toán' ||
                    current.trangThaiThanhToan === 'Đã cọc 50%' ||
                    Number(booking.soTienDaThanhToan || 0) > 0
                ) {
                    next.trangThaiThanhToan = 'Chờ hoàn tiền';
                }
            }

            return {
                ...prev,
                [maDonDat]: next,
            };
        });
    };

    const handleUpdateBookingStatus = async (maDonDat) => {
        const draft = bookingDrafts[maDonDat];
        if (!draft || savingId === maDonDat) return;
        setSavingId(maDonDat);
        try {
            await api.put(`/bookings/${maDonDat}/status`, {
                trangThaiDon: draft.trangThaiDon,
                trangThaiThanhToan: draft.trangThaiThanhToan,
            });
            showLocalToast(`Đã lưu đơn #${maDonDat} (${draft.trangThaiDon} • ${draft.trangThaiThanhToan})!`);
            await Promise.all([onReloadBookings(), onReloadUsers()]);
        } catch (err) {
            showLocalToast(err.response?.data?.message || 'Cập nhật trạng thái đơn thất bại.', true);
        } finally {
            setSavingId(null);
        }
    };

    const handleConfirmRefund = async (booking) => {
        const refundAmount = Number(booking.soTienDaThanhToan || booking.tongTien || 0).toLocaleString('vi-VN');
        if (
            !window.confirm(
                `Xác nhận đã hoàn trả ${refundAmount}đ cho đơn #${booking.maDonDat} (${booking.khachHang})?`
            )
        ) {
            return;
        }

        setRefundingId(booking.maDonDat);
        try {
            const res = await api.put(`/bookings/${booking.maDonDat}/confirm-refund`);
            showLocalToast(res.data?.message || `Đã xác nhận hoàn tiền cho đơn #${booking.maDonDat}!`);
            await Promise.all([onReloadBookings(), onReloadUsers()]);
        } catch (err) {
            showLocalToast(err.response?.data?.message || 'Duyệt hoàn tiền thất bại.', true);
        } finally {
            setRefundingId(null);
        }
    };

    const filteredBookings = useMemo(() => {
        const now = new Date();
        return bookings.filter((b) => {
            if (!isOrderInTimeRange(b.ngayDat, bookingTimeRange, now)) {
                return false;
            }
            const loaiDat = b.loaiDat || b.LoaiDat || 'CoDinh';
            if (bookingFilterLoaiDat !== 'TatCa' && loaiDat !== bookingFilterLoaiDat) {
                return false;
            }
            if (bookingFilterStatus !== 'TatCa' && b.trangThaiDon !== bookingFilterStatus) {
                return false;
            }
            if (bookingFilterPayment !== 'TatCa' && b.trangThaiThanhToan !== bookingFilterPayment) {
                return false;
            }
            if (bookingSearch.trim()) {
                const q = bookingSearch.trim().toLowerCase();
                const matchId = `#${b.maDonDat}`.includes(q) || String(b.maDonDat).includes(q);
                const matchCustomer = (b.khachHang || '').toLowerCase().includes(q);
                const matchPhone = (b.soDienThoai || '').toLowerCase().includes(q);
                const matchTour = (b.tenTour || '').toLowerCase().includes(q);
                return matchId || matchCustomer || matchPhone || matchTour;
            }
            return true;
        });
    }, [bookings, bookingTimeRange, bookingFilterLoaiDat, bookingFilterStatus, bookingFilterPayment, bookingSearch]);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {toast && (
                <div
                    role="status"
                    style={{
                        position: 'fixed',
                        bottom: 24,
                        right: 24,
                        zIndex: 1200,
                        maxWidth: 380,
                        padding: '12px 16px',
                        borderRadius: 12,
                        background: toast.isError ? '#fef2f2' : '#0f172a',
                        color: toast.isError ? '#991b1b' : '#fff',
                        border: toast.isError ? '1px solid #fecaca' : '1px solid #1e293b',
                        boxShadow: '0 12px 30px rgba(15, 23, 42, 0.25)',
                        fontSize: 13,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                    }}
                >
                    <span>{toast.isError ? '⚠️' : '✓'}</span>
                    <span style={{ flex: 1 }}>{toast.text}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'inherit',
                            fontWeight: 800,
                            cursor: 'pointer',
                            padding: '0 2px',
                        }}
                    >
                        ✕
                    </button>
                </div>
            )}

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
                    gap: 14,
                }}
            >
                <div>
                    <h3 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>
                        Danh sách đơn đặt tour ({filteredBookings.length}/{bookings.length})
                    </h3>
                    <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                        Xác nhận đơn, duyệt hoàn tiền và theo dõi đơn cố định / khách đoàn.
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                        type="text"
                        placeholder="Tìm mã đơn, tên khách, SĐT, tour..."
                        value={bookingSearch}
                        onChange={(e) => setBookingSearch(e.target.value)}
                        style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14, minWidth: 210 }}
                    />

                    <select
                        value={bookingFilterLoaiDat}
                        onChange={(e) => setBookingFilterLoaiDat(e.target.value)}
                        style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14, fontWeight: 600 }}
                    >
                        <option value="TatCa">Tất cả loại đơn</option>
                        <option value="CoDinh">Đơn cố định</option>
                        <option value="KhachDoan">Đơn khách đoàn</option>
                    </select>

                    <select
                        value={bookingTimeRange}
                        onChange={(e) => setBookingTimeRange(e.target.value)}
                        style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14, fontWeight: 600 }}
                    >
                        <option value="all">Tất cả thời gian</option>
                        <option value="day">Hôm nay</option>
                        <option value="week">Tuần này</option>
                        <option value="month">Tháng này</option>
                        <option value="year">Năm nay</option>
                    </select>

                    <select
                        value={bookingFilterStatus}
                        onChange={(e) => setBookingFilterStatus(e.target.value)}
                        style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14, fontWeight: 600 }}
                    >
                        <option value="TatCa">Tất cả trạng thái đơn</option>
                        <option value="Chờ xác nhận">Chờ xác nhận</option>
                        <option value="Chờ xác nhận đoàn riêng">Chờ xác nhận đoàn riêng</option>
                        <option value="Đã xác nhận">Đã xác nhận</option>
                        <option value="Hoàn thành">Hoàn thành</option>
                        <option value="Đã hủy">Đã hủy</option>
                    </select>

                    <select
                        value={bookingFilterPayment}
                        onChange={(e) => setBookingFilterPayment(e.target.value)}
                        style={{
                            padding: '9px 12px',
                            borderRadius: 10,
                            border: bookingFilterPayment === 'Chờ hoàn tiền' ? '1px solid #ea580c' : '1px solid #cbd5e1',
                            background: pendingRefundCount > 0 ? '#fff7ed' : '#fff',
                            color: pendingRefundCount > 0 ? '#9a3412' : '#0f172a',
                            fontSize: 14,
                            fontWeight: 700,
                        }}
                    >
                        <option value="TatCa">Tất cả thanh toán</option>
                        <option value="Chờ hoàn tiền">
                            Chờ hoàn tiền {pendingRefundCount > 0 ? `(${pendingRefundCount})` : ''}
                        </option>
                        <option value="Đã hoàn tiền">Đã hoàn tiền</option>
                        <option value="Đã thanh toán">Đã thanh toán</option>
                        <option value="Đã cọc 50%">Đã cọc 50%</option>
                        <option value="Chưa thanh toán">Chưa thanh toán</option>
                    </select>
                </div>
            </div>

            <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', overflowX: 'auto', boxShadow: '0 6px 20px rgba(15,23,42,0.04)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                    <thead>
                        <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Mã đơn</th>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Loại</th>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Khách hàng</th>
                            <th style={{ padding: '10px 8px', minWidth: 165, maxWidth: 215 }}>Tên tour</th>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Ngày đi</th>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Khách</th>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Tổng tiền</th>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Trạng thái đơn</th>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Thanh toán</th>
                            <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredBookings.length === 0 ? (
                            <tr>
                                <td colSpan="10" style={{ padding: 20, color: '#64748b', textAlign: 'center' }}>
                                    Không có đơn đặt tour nào phù hợp.
                                </td>
                            </tr>
                        ) : (
                            filteredBookings.map((b) => {
                                const draft = bookingDrafts[b.maDonDat] || {
                                    trangThaiDon: b.trangThaiDon,
                                    trangThaiThanhToan: b.trangThaiThanhToan,
                                };
                                const isGroupOrder = (b.loaiDat || b.LoaiDat) === 'KhachDoan';
                                const isPendingRefund = b.trangThaiThanhToan === 'Chờ hoàn tiền';
                                const isCancelled = b.trangThaiDon === 'Đã hủy';
                                const paidAmount = Number(b.soTienDaThanhToan || 0);

                                return (
                                    <tr
                                        key={b.maDonDat}
                                        style={{
                                            borderBottom: '1px solid #f1f5f9',
                                            background: isPendingRefund ? '#fffaf5' : 'transparent',
                                        }}
                                    >
                                        <td style={{ padding: '10px 8px', fontWeight: 800, color: '#0284c7', whiteSpace: 'nowrap' }}>
                                            #{b.maDonDat}
                                            <div style={{ fontSize: 10.5, fontWeight: 500, color: '#64748b' }}>
                                                {formatDateVi(b.ngayDat)}
                                            </div>
                                        </td>
                                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                            {isGroupOrder ? (
                                                <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '3px 7px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
                                                    🏢 Đoàn
                                                </span>
                                            ) : (
                                                <span style={{ background: '#f1f5f9', color: '#475569', padding: '3px 7px', borderRadius: 999, fontSize: 11, fontWeight: 700 }}>
                                                    📅 Cố định
                                                </span>
                                            )}
                                        </td>
                                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                            <div style={{ fontWeight: 700 }}>{b.khachHang}</div>
                                            <div style={{ fontSize: 11, color: '#64748b' }}>{b.soDienThoai || 'Chưa có SĐT'}</div>
                                        </td>
                                        <td style={{ padding: '10px 8px', fontWeight: 600, minWidth: 165, maxWidth: 215, whiteSpace: 'normal', lineHeight: 1.35 }}>
                                            <div>{b.tenTour}</div>
                                            {b.phuongThucThanhToan && (
                                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 500, marginTop: 2 }}>
                                                    {b.phuongThucThanhToan}
                                                </div>
                                            )}
                                        </td>
                                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                            {formatDateVi(b.ngayDi)}
                                        </td>
                                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                            {b.soNguoiLon} NL{b.soTreEm > 0 ? `, ${b.soTreEm} TE` : ''}
                                        </td>
                                        <td style={{ padding: '10px 8px', fontWeight: 800, color: '#e11d48', whiteSpace: 'nowrap' }}>
                                            {Number(b.tongTien || 0).toLocaleString('vi-VN')}đ
                                            {isPendingRefund && paidAmount > 0 && (
                                                <div style={{ fontSize: 11, fontWeight: 700, color: '#c2410c', marginTop: 2 }}>
                                                    Cần hoàn: {paidAmount.toLocaleString('vi-VN')}đ
                                                </div>
                                            )}
                                            {!isCancelled && !isPendingRefund && (
                                                <div style={{ fontSize: 11, fontWeight: 600, color: '#15803d', marginTop: 2 }}>
                                                    Đã trả: {paidAmount.toLocaleString('vi-VN')}đ
                                                </div>
                                            )}
                                        </td>
                                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                            <select
                                                value={draft.trangThaiDon}
                                                onChange={(e) => handleDraftBookingChange(b, 'trangThaiDon', e.target.value)}
                                                style={{ padding: '5px 6px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 11.5, fontWeight: 600 }}
                                            >
                                                <option value="Chờ xác nhận">Chờ xác nhận</option>
                                                <option value="Chờ xác nhận đoàn riêng">Chờ xác nhận đoàn riêng</option>
                                                <option value="Đã xác nhận">Đã xác nhận</option>
                                                <option value="Hoàn thành">Hoàn thành</option>
                                                <option value="Đã hủy">Đã hủy</option>
                                            </select>
                                        </td>
                                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                            <select
                                                value={draft.trangThaiThanhToan}
                                                onChange={(e) => handleDraftBookingChange(b, 'trangThaiThanhToan', e.target.value)}
                                                style={{
                                                    padding: '5px 6px',
                                                    borderRadius: 8,
                                                    border: isPendingRefund ? '1px solid #fb923c' : '1px solid #cbd5e1',
                                                    background: isPendingRefund ? '#fff7ed' : '#fff',
                                                    color: isPendingRefund ? '#c2410c' : '#0f172a',
                                                    fontSize: 11.5,
                                                    fontWeight: 700,
                                                }}
                                            >
                                                <option value="Chưa thanh toán">Chưa thanh toán</option>
                                                <option value="Đã cọc 50%">Đã cọc 50%</option>
                                                <option value="Đã thanh toán">Đã thanh toán</option>
                                                <option value="Chờ hoàn tiền">Chờ hoàn tiền</option>
                                                <option value="Đã hoàn tiền">Đã hoàn tiền</option>
                                            </select>
                                        </td>
                                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                                                {isPendingRefund && (
                                                    <button
                                                        type="button"
                                                        disabled={refundingId === b.maDonDat}
                                                        onClick={() => handleConfirmRefund(b)}
                                                        style={{
                                                            padding: '5px 8px',
                                                            borderRadius: 8,
                                                            border: '1px solid #fdba74',
                                                            background: '#fff7ed',
                                                            color: '#c2410c',
                                                            fontWeight: 700,
                                                            fontSize: 11,
                                                            cursor: refundingId === b.maDonDat ? 'not-allowed' : 'pointer',
                                                        }}
                                                    >
                                                        {refundingId === b.maDonDat ? 'Đang duyệt...' : 'Duyệt hoàn tiền'}
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    disabled={savingId === b.maDonDat}
                                                    onClick={() => handleUpdateBookingStatus(b.maDonDat)}
                                                    style={{
                                                        padding: '5px 10px',
                                                        borderRadius: 8,
                                                        border: 'none',
                                                        background: '#0f172a',
                                                        color: '#fff',
                                                        fontWeight: 700,
                                                        fontSize: 11.5,
                                                        cursor: savingId === b.maDonDat ? 'not-allowed' : 'pointer',
                                                    }}
                                                >
                                                    {savingId === b.maDonDat ? 'Đang lưu...' : 'Lưu'}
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