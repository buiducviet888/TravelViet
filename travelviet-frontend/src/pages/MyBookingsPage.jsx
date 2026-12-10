import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/api';

function formatDateVi(rawDate) {
    if (!rawDate) return '';
    const str = String(rawDate).slice(0, 10);
    const parts = str.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return str;
}

export default function MyBookingsPage() {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const [bookings, setBookings] = useState([]);
    const [cancellingId, setCancellingId] = useState(null);
    const [activeQrBooking, setActiveQrBooking] = useState(null);
    const [copiedMemo, setCopiedMemo] = useState(false);

    const fetchMyBookings = () => {
        if (user?.maNguoiDung) {
            api.get(`/bookings/user/${user.maNguoiDung}`).then((res) => setBookings(res.data || []));
        }
    };

    useEffect(() => {
        fetchMyBookings();
    }, []);

    const handleCancelBooking = async (booking) => {
        const isPaid =
            booking.trangThaiThanhToan === 'Đã thanh toán' ||
            booking.trangThaiThanhToan === 'Đã cọc 50%' ||
            Number(booking.soTienDaThanhToan || 0) > 0;

        const confirmMsg = isPaid
            ? `Đơn #${booking.maDonDat} đã thanh toán. Hủy đơn sẽ chuyển trạng thái sang "Chờ hoàn tiền" để Admin xác nhận. Bạn có chắc muốn hủy không?`
            : `Bạn có chắc muốn hủy đơn #${booking.maDonDat} không?`;

        if (!window.confirm(confirmMsg)) return;

        setCancellingId(booking.maDonDat);
        try {
            const res = await api.put(`/bookings/${booking.maDonDat}/cancel`);
            alert(res.data.message);
            fetchMyBookings();
        } catch (err) {
            alert(err.response?.data?.message || 'Hủy đơn thất bại.');
        } finally {
            setCancellingId(null);
        }
    };

    if (!user) {
        return (
            <div style={{ maxWidth: 960, margin: '40px auto', padding: 28, background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                Vui lòng <Link to="/auth" style={{ color: '#0284c7', fontWeight: 700 }}>đăng nhập</Link> để xem lịch sử đặt tour.
            </div>
        );
    }

    const qrAmount = activeQrBooking
        ? Math.max(0, Number(activeQrBooking.tongTien || 0) - Number(activeQrBooking.soTienDaThanhToan || 0))
        : 0;
    const qrMemo = activeQrBooking
        ? `TV DON ${activeQrBooking.maDonDat} ${user?.soDienThoai || ''}`.trim()
        : '';
    const qrImageUrl = activeQrBooking && qrAmount > 0
        ? `https://img.vietqr.io/image/VCB-0123456789-compact2.png?amount=${qrAmount}&addInfo=${encodeURIComponent(qrMemo)}&accountName=${encodeURIComponent('CONG TY DU LICH TRAVELVIET')}`
        : '';

    const handleCopyMemo = () => {
        if (navigator.clipboard && qrMemo) {
            navigator.clipboard.writeText(qrMemo).catch(() => { });
        }
        setCopiedMemo(true);
        setTimeout(() => setCopiedMemo(false), 2000);
    };

    return (
        <div style={{ maxWidth: 1080, width: '100%', margin: '32px auto 56px', padding: '0 28px' }}>
            <h2 style={{ fontSize: 26, fontWeight: 800, marginBottom: 20 }}>🎒 Lịch Sử Đặt Tour Của Tôi</h2>

            {bookings.length === 0 ? (
                <div style={{ background: '#fff', padding: 36, borderRadius: 16, border: '1px solid #e2e8f0', textAlign: 'center', color: '#64748b' }}>
                    Bạn chưa có đơn đặt tour nào. <Link to="/" style={{ color: '#0284c7', fontWeight: 700 }}>Khám phá tour ngay</Link>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {bookings.map((b) => {
                        const isCancelled = b.trangThaiDon === 'Đã hủy';
                        const isPendingRefund = b.trangThaiThanhToan === 'Chờ hoàn tiền';
                        const isRefunded = b.trangThaiThanhToan === 'Đã hoàn tiền';
                        const hasRefundFlow = isPendingRefund || isRefunded;

                        const totalPrice = Number(b.tongTien || 0);
                        const paidAmount = Number(b.soTienDaThanhToan || 0);
                        const remainingAmount = Math.max(0, totalPrice - paidAmount);

                        const canCancel =
                            !isCancelled &&
                            b.trangThaiDon !== 'Hoàn thành' &&
                            (b.trangThaiDon === 'Chờ xác nhận' ||
                                b.trangThaiDon === 'Đã xác nhận' ||
                                b.trangThaiDon === 'Chờ xác nhận đoàn riêng');

                        const isAlreadyPaid =
                            b.trangThaiThanhToan === 'Đã thanh toán' ||
                            b.trangThaiThanhToan === 'Đã cọc 50%' ||
                            paidAmount > 0;

                        const canPayRemaining =
                            !isCancelled &&
                            b.trangThaiDon !== 'Hoàn thành' &&
                            remainingAmount > 0;

                        return (
                            <div
                                key={b.maDonDat}
                                style={{
                                    background: '#fff',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 16,
                                    padding: 20,
                                    boxShadow: '0 6px 18px rgba(15, 23, 42, 0.05)',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 16,
                                    flexWrap: 'wrap',
                                }}
                            >
                                <div>
                                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                                        <span style={{ background: '#e0f2fe', color: '#0369a1', fontWeight: 800, fontSize: 12, padding: '4px 10px', borderRadius: 999 }}>
                                            #{b.maDonDat}
                                        </span>
                                        <strong style={{ fontSize: 17, color: '#0f172a' }}>{b.tenTour}</strong>
                                    </div>

                                    <div style={{ fontSize: 14, color: '#475569', marginTop: 8 }}>
                                        📅 Ngày đi: <strong>{formatDateVi(b.ngayDi)}</strong> • 👥 Khách: <strong>{b.soNguoiLon}</strong> người lớn, <strong>{b.soTreEm}</strong> trẻ em
                                        {b.phuongThucThanhToan && (
                                            <> • 💳 <strong>{b.phuongThucThanhToan}</strong></>
                                        )}
                                    </div>

                                    <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, fontWeight: 700 }}>
                                        <span
                                            style={{
                                                background: isCancelled ? '#fee2e2' : '#f1f5f9',
                                                color: isCancelled ? '#b91c1c' : '#0f172a',
                                                padding: '4px 10px',
                                                borderRadius: 8,
                                            }}
                                        >
                                            Đơn: {b.trangThaiDon}
                                        </span>

                                        {isCancelled ? (
                                            hasRefundFlow && (
                                                <span
                                                    style={{
                                                        background: isPendingRefund ? '#ffedd5' : '#fef3c7',
                                                        color: isPendingRefund ? '#c2410c' : '#b45309',
                                                        padding: '4px 10px',
                                                        borderRadius: 8,
                                                    }}
                                                >
                                                    {isPendingRefund ? 'Chờ hoàn tiền' : 'Đã hoàn tiền'}
                                                </span>
                                            )
                                        ) : (
                                            <span
                                                style={{
                                                    background: b.trangThaiThanhToan === 'Đã thanh toán' ? '#dcfce7' : '#fef3c7',
                                                    color: b.trangThaiThanhToan === 'Đã thanh toán' ? '#166534' : '#92400e',
                                                    padding: '4px 10px',
                                                    borderRadius: 8,
                                                }}
                                            >
                                                {b.trangThaiThanhToan}
                                            </span>
                                        )}

                                        {canPayRemaining && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setCopiedMemo(false);
                                                    setActiveQrBooking(b);
                                                }}
                                                style={{
                                                    padding: '4px 12px',
                                                    borderRadius: 8,
                                                    border: '1px solid #bae6fd',
                                                    background: '#e0f2fe',
                                                    color: '#0369a1',
                                                    fontWeight: 700,
                                                    fontSize: 12,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                QR thanh toán ({remainingAmount.toLocaleString('vi-VN')}đ)
                                            </button>
                                        )}

                                        {canCancel && (
                                            <button
                                                type="button"
                                                disabled={cancellingId === b.maDonDat}
                                                onClick={() => handleCancelBooking(b)}
                                                style={{
                                                    padding: '4px 12px',
                                                    borderRadius: 8,
                                                    border: '1px solid #fecaca',
                                                    background: '#fef2f2',
                                                    color: '#dc2626',
                                                    fontWeight: 700,
                                                    fontSize: 12,
                                                    cursor: cancellingId === b.maDonDat ? 'not-allowed' : 'pointer',
                                                }}
                                            >
                                                {cancellingId === b.maDonDat
                                                    ? 'Đang hủy...'
                                                    : isAlreadyPaid
                                                        ? 'Hủy & hoàn tiền'
                                                        : 'Hủy đơn'}
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: 12, color: isPendingRefund ? '#c2410c' : '#64748b', fontWeight: isPendingRefund ? 700 : 400 }}>
                                        {isPendingRefund
                                            ? 'Số tiền chờ hoàn lại'
                                            : isRefunded
                                                ? 'Đã hoàn tiền'
                                                : 'Tổng thanh toán'}
                                    </div>
                                    <div
                                        style={{
                                            fontWeight: 800,
                                            color: isPendingRefund ? '#c2410c' : isCancelled ? '#64748b' : '#e11d48',
                                            fontSize: 20,
                                            textDecoration: isCancelled && !hasRefundFlow ? 'line-through' : 'none',
                                        }}
                                    >
                                        {(isPendingRefund ? paidAmount : totalPrice).toLocaleString('vi-VN')}đ
                                    </div>

                                    {isPendingRefund && (
                                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                            Tổng đơn ban đầu: {totalPrice.toLocaleString('vi-VN')}đ
                                        </div>
                                    )}

                                    {!isCancelled && (
                                        <div style={{ fontSize: 12, color: '#334155', marginTop: 4 }}>
                                            Đã trả: <strong style={{ color: '#15803d' }}>{paidAmount.toLocaleString('vi-VN')}đ</strong>
                                            {remainingAmount > 0 && (
                                                <> · Còn lại: <strong style={{ color: '#b45309' }}>{remainingAmount.toLocaleString('vi-VN')}đ</strong></>
                                            )}
                                        </div>
                                    )}

                                    {b.soTienGiam > 0 && (
                                        <div style={{ fontSize: 12, color: '#15803d', fontWeight: 600, marginTop: 2 }}>
                                            Đã giảm: {Number(b.soTienGiam).toLocaleString('vi-VN')}đ
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {activeQrBooking && (
                <div
                    onClick={() => setActiveQrBooking(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.55)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20,
                        zIndex: 1000,
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: 400,
                            background: '#fff',
                            borderRadius: 18,
                            padding: 24,
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.25)',
                            textAlign: 'center',
                        }}
                    >
                        <h3 style={{ margin: '0 0 6px', fontSize: 19, fontWeight: 800, color: '#0f172a' }}>
                            Thanh toán đơn #{activeQrBooking.maDonDat}
                        </h3>
                        <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                            {activeQrBooking.tenTour}
                        </p>

                        {qrImageUrl && (
                            <img
                                src={qrImageUrl}
                                alt={`QR đơn #${activeQrBooking.maDonDat}`}
                                style={{ width: 200, height: 200, objectFit: 'contain', margin: '0 auto 12px', display: 'block', borderRadius: 10, border: '1px solid #e2e8f0', padding: 6 }}
                            />
                        )}

                        <div style={{ background: '#f8fafc', borderRadius: 12, padding: 12, textAlign: 'left', fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
                            <div>Ngân hàng: <strong>Vietcombank · 0123456789</strong></div>
                            <div>Số tiền cần thanh toán: <strong style={{ color: '#e11d48' }}>{qrAmount.toLocaleString('vi-VN')}đ</strong></div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 4 }}>
                                <span>Nội dung: <strong>{qrMemo}</strong></span>
                                <button
                                    type="button"
                                    onClick={handleCopyMemo}
                                    style={{
                                        padding: '3px 8px',
                                        borderRadius: 6,
                                        border: '1px solid #cbd5e1',
                                        background: '#fff',
                                        color: '#0369a1',
                                        fontSize: 11,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        flexShrink: 0,
                                    }}
                                >
                                    {copiedMemo ? 'Đã chép' : 'Chép'}
                                </button>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setActiveQrBooking(null)}
                            style={{
                                marginTop: 16,
                                width: '100%',
                                padding: 11,
                                borderRadius: 10,
                                border: 'none',
                                background: '#0284c7',
                                color: '#fff',
                                fontWeight: 700,
                                fontSize: 14,
                                cursor: 'pointer',
                            }}
                        >
                            Đóng
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}