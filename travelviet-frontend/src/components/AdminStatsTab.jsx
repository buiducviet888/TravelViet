import { useMemo, useState } from 'react';

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function getMondayOfWeek(dateObj) {
    const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
}

function formatShortMoney(val) {
    const n = Number(val || 0);
    if (n <= 0) return '0đ';
    if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace('.', ',')} tỷ`;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}tr`;
    if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
    return `${n.toLocaleString('vi-VN')}đ`;
}

function isRefundedOrPendingRefund(b) {
    return (
        b.trangThaiThanhToan === 'Chờ hoàn tiền' ||
        b.trangThaiThanhToan === 'Đã hoàn tiền'
    );
}

function getCollectedAmount(b) {
    if (b.trangThaiDon === 'Đã hủy' || isRefundedOrPendingRefund(b)) return 0;
    if (b.soTienDaThanhToan !== undefined && b.soTienDaThanhToan !== null) {
        return Number(b.soTienDaThanhToan || 0);
    }
    return b.trangThaiThanhToan === 'Đã thanh toán' ? Number(b.tongTien || 0) : 0;
}

function parseOrderDate(b) {
    const raw = b.ngayDat || b.ngayDi;
    const d = raw ? new Date(raw) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
}

function isDateInOverviewRange(dateRaw, mode, now = new Date()) {
    if (!mode || mode === 'all') return true;
    if (!dateRaw) return false;

    const d = new Date(dateRaw);
    if (Number.isNaN(d.getTime())) return false;

    if (mode === 'day') {
        return (
            d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate()
        );
    }

    if (mode === 'week') {
        const startWeek = getMondayOfWeek(now);
        const endWeek = new Date(startWeek);
        endWeek.setDate(startWeek.getDate() + 7);
        return d >= startWeek && d < endWeek;
    }

    if (mode === 'month') {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }

    if (mode === 'year') {
        return d.getFullYear() === now.getFullYear();
    }

    return true;
}

export default function AdminStatsTab({ bookings = [] }) {
    const [overviewRange, setOverviewRange] = useState('all'); // 'all' | 'day' | 'week' | 'month' | 'year'
    const [timeRange, setTimeRange] = useState('ngay'); // 'ngay' | 'tuan' | 'thang' | 'nam'
    const [topSortBy, setTopSortBy] = useState('guests'); // 'guests' | 'orders'

    const scopedBookings = useMemo(() => {
        const now = new Date();
        return bookings.filter((b) => isDateInOverviewRange(b.ngayDat || b.ngayDi, overviewRange, now));
    }, [bookings, overviewRange]);

    const validBookings = useMemo(
        () => scopedBookings.filter((b) => b.trangThaiDon !== 'Đã hủy'),
        [scopedBookings]
    );

    const paidValidBookings = useMemo(
        () => validBookings.filter((b) => getCollectedAmount(b) > 0),
        [validBookings]
    );

    const cancelledBookings = useMemo(
        () => scopedBookings.filter((b) => b.trangThaiDon === 'Đã hủy'),
        [scopedBookings]
    );

    const pendingRefundAmount = useMemo(
        () =>
            scopedBookings
                .filter((b) => b.trangThaiThanhToan === 'Chờ hoàn tiền')
                .reduce((sum, b) => sum + Number(b.soTienDaThanhToan || 0), 0),
        [scopedBookings]
    );

    const kpis = useMemo(() => {
        const collected = validBookings.reduce((sum, b) => sum + getCollectedAmount(b), 0);
        const totalValidValue = validBookings.reduce((sum, b) => sum + Number(b.tongTien || 0), 0);
        const pendingValue = Math.max(0, totalValidValue - collected);
        const totalGuests = validBookings.reduce(
            (sum, b) => sum + Number(b.soNguoiLon || 0) + Number(b.soTreEm || 0),
            0
        );
        const cancelRate =
            scopedBookings.length > 0 ? Math.round((cancelledBookings.length / scopedBookings.length) * 100) : 0;

        return {
            collected,
            pendingValue,
            totalGuests,
            validOrdersCount: validBookings.length,
            cancelRate,
        };
    }, [validBookings, scopedBookings.length, cancelledBookings.length]);

    const { revenueSeries, contextSubtitle } = useMemo(() => {
        const referenceDate = new Date();
        const refYear = referenceDate.getFullYear();
        const refMonth = referenceDate.getMonth();

        if (timeRange === 'ngay') {
            const monday = getMondayOfWeek(referenceDate);
            const buckets = WEEKDAY_LABELS.map((label, idx) => {
                const dayDate = new Date(monday);
                dayDate.setDate(monday.getDate() + idx);
                return {
                    key: `${dayDate.getFullYear()}-${dayDate.getMonth()}-${dayDate.getDate()}`,
                    label,
                    subLabel: `${String(dayDate.getDate()).padStart(2, '0')}/${String(dayDate.getMonth() + 1).padStart(2, '0')}`,
                    revenue: 0,
                    orders: 0,
                    guests: 0,
                };
            });

            for (const b of paidValidBookings) {
                const d = parseOrderDate(b);
                const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
                const found = buckets.find((x) => x.key === k);
                if (found) {
                    found.revenue += getCollectedAmount(b);
                    found.orders += 1;
                    found.guests += Number(b.soNguoiLon || 0) + Number(b.soTreEm || 0);
                }
            }

            const sunday = new Date(monday);
            sunday.setDate(monday.getDate() + 6);
            return {
                revenueSeries: buckets,
                contextSubtitle: `Tuần ${monday.toLocaleDateString('vi-VN')} - ${sunday.toLocaleDateString('vi-VN')} (T2 → CN)`,
            };
        }

        if (timeRange === 'tuan') {
            const buckets = [1, 2, 3, 4].map((w) => ({
                key: String(w),
                label: `Tuần ${w}`,
                subLabel: w === 4 ? 'Ngày 22–cuối tháng' : `Ngày ${(w - 1) * 7 + 1}–${w * 7}`,
                revenue: 0,
                orders: 0,
                guests: 0,
            }));

            for (const b of paidValidBookings) {
                const d = parseOrderDate(b);
                if (d.getFullYear() === refYear && d.getMonth() === refMonth) {
                    const weekIdx = Math.min(3, Math.floor((d.getDate() - 1) / 7));
                    buckets[weekIdx].revenue += getCollectedAmount(b);
                    buckets[weekIdx].orders += 1;
                    buckets[weekIdx].guests += Number(b.soNguoiLon || 0) + Number(b.soTreEm || 0);
                }
            }

            return {
                revenueSeries: buckets,
                contextSubtitle: `Tháng ${String(refMonth + 1).padStart(2, '0')}/${refYear} (Tuần 1 → Tuần 4)`,
            };
        }

        if (timeRange === 'thang') {
            const buckets = Array.from({ length: 12 }, (_, idx) => ({
                key: String(idx),
                label: `T${idx + 1}`,
                subLabel: `Tháng ${idx + 1}/${refYear}`,
                revenue: 0,
                orders: 0,
                guests: 0,
            }));

            for (const b of paidValidBookings) {
                const d = parseOrderDate(b);
                if (d.getFullYear() === refYear) {
                    const m = d.getMonth();
                    buckets[m].revenue += getCollectedAmount(b);
                    buckets[m].orders += 1;
                    buckets[m].guests += Number(b.soNguoiLon || 0) + Number(b.soTreEm || 0);
                }
            }

            return {
                revenueSeries: buckets,
                contextSubtitle: `Năm ${refYear} (Tháng 1 → Tháng 12)`,
            };
        }

        const yearSet = new Set([refYear - 1, refYear, refYear + 1]);
        for (const b of paidValidBookings) {
            yearSet.add(parseOrderDate(b).getFullYear());
        }
        const years = Array.from(yearSet).sort((a, b) => a - b);
        const buckets = years.map((yr) => ({
            key: String(yr),
            label: `${yr}`,
            subLabel: `Năm ${yr}`,
            revenue: 0,
            orders: 0,
            guests: 0,
        }));

        for (const b of paidValidBookings) {
            const yr = parseOrderDate(b).getFullYear();
            const found = buckets.find((x) => x.key === String(yr));
            if (found) {
                found.revenue += getCollectedAmount(b);
                found.orders += 1;
                found.guests += Number(b.soNguoiLon || 0) + Number(b.soTreEm || 0);
            }
        }

        return {
            revenueSeries: buckets,
            contextSubtitle: `So sánh giữa các năm (${years[0]} → ${years[years.length - 1]})`,
        };
    }, [paidValidBookings, timeRange]);

    const tourStats = useMemo(() => {
        const map = new Map();
        for (const b of validBookings) {
            const name = b.tenTour || 'Tour chưa rõ tên';
            const adults = Number(b.soNguoiLon || 0);
            const children = Number(b.soTreEm || 0);
            const guests = adults + children;
            const collected = getCollectedAmount(b);

            const curr = map.get(name) || {
                tenTour: name,
                ordersCount: 0,
                adultsCount: 0,
                childrenCount: 0,
                guestsCount: 0,
                collectedRevenue: 0,
                totalValue: 0,
            };
            curr.ordersCount += 1;
            curr.adultsCount += adults;
            curr.childrenCount += children;
            curr.guestsCount += guests;
            curr.collectedRevenue += collected;
            curr.totalValue += Number(b.tongTien || 0);
            map.set(name, curr);
        }

        const list = Array.from(map.values());
        list.sort((a, b) => {
            if (topSortBy === 'orders') {
                return b.ordersCount - a.ordersCount || b.guestsCount - a.guestsCount;
            }
            return b.guestsCount - a.guestsCount || b.ordersCount - a.ordersCount;
        });
        return list;
    }, [validBookings, topSortBy]);

    const topCustomers = useMemo(() => {
        const map = new Map();
        for (const b of validBookings) {
            const key = b.khachHang || `Khách #${b.maNguoiDung || '?'}`;
            const curr = map.get(key) || {
                khachHang: key,
                soDienThoai: b.soDienThoai || '—',
                ordersCount: 0,
                guestsCount: 0,
                spent: 0,
            };
            curr.ordersCount += 1;
            curr.guestsCount += Number(b.soNguoiLon || 0) + Number(b.soTreEm || 0);
            curr.spent += getCollectedAmount(b);
            map.set(key, curr);
        }
        return Array.from(map.values())
            .sort((a, b) => b.spent - a.spent || b.ordersCount - a.ordersCount)
            .slice(0, 6);
    }, [validBookings]);

    const maxColumnRevenue = Math.max(1, ...revenueSeries.map((x) => x.revenue));
    const maxTourMetric = Math.max(
        1,
        ...tourStats.map((t) => (topSortBy === 'orders' ? t.ordersCount : t.guestsCount))
    );

    const svgHeight = 230;
    const padTop = 26;
    const padBottom = 42;
    const padLeft = 58;
    const padRight = 18;
    const plotHeight = svgHeight - padTop - padBottom;
    const colSlotWidth = 86;
    const svgWidth = Math.max(660, padLeft + padRight + revenueSeries.length * colSlotWidth);
    const plotWidth = svgWidth - padLeft - padRight;
    const slotW = plotWidth / Math.max(1, revenueSeries.length);
    const barW = Math.min(42, Math.max(20, slotW * 0.44));

    const cardStyle = {
        background: '#fff',
        padding: 20,
        borderRadius: 16,
        border: '1px solid #e2e8f0',
        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.04)',
    };

    const overviewRangeLabels = {
        all: 'Tất cả thời gian',
        day: 'Hôm nay',
        week: 'Tuần này',
        month: 'Tháng này',
        year: 'Năm nay',
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {/* THANH LỌC THỜI GIAN CHO 4 THẺ CHỈ SỐ TỔNG QUAN */}
            <div
                style={{
                    background: '#fff',
                    padding: '14px 20px',
                    borderRadius: 14,
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                }}
            >
                <div style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>
                    Số liệu tổng quan: <span style={{ color: '#0284c7' }}>{overviewRangeLabels[overviewRange]}</span>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {[
                        { key: 'all', label: 'Tất cả' },
                        { key: 'day', label: 'Hôm nay' },
                        { key: 'week', label: 'Tuần này' },
                        { key: 'month', label: 'Tháng này' },
                        { key: 'year', label: 'Năm nay' },
                    ].map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            onClick={() => setOverviewRange(item.key)}
                            style={{
                                padding: '7px 13px',
                                borderRadius: 8,
                                border: overviewRange === item.key ? 'none' : '1px solid #cbd5e1',
                                background: overviewRange === item.key ? '#0284c7' : '#f8fafc',
                                color: overviewRange === item.key ? '#fff' : '#334155',
                                fontWeight: 700,
                                fontSize: 12,
                                cursor: 'pointer',
                            }}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* 4 THẺ CHỈ SỐ TỔNG QUAN */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
                <div style={cardStyle}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>DOANH THU ĐÃ THU</div>
                    <div style={{ fontSize: 23, fontWeight: 800, color: '#15803d', marginTop: 6 }}>
                        {kpis.collected.toLocaleString('vi-VN')}đ
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                        Từ {kpis.validOrdersCount} đơn hợp lệ
                    </div>
                </div>

                <div style={cardStyle}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>TIỀN CỌC / CHỜ THU THÊM</div>
                    <div style={{ fontSize: 23, fontWeight: 800, color: '#0284c7', marginTop: 6 }}>
                        {kpis.pendingValue.toLocaleString('vi-VN')}đ
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                        Phần còn lại của đơn đã đặt
                    </div>
                </div>

                <div style={cardStyle}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>TỔNG KHÁCH ĐẶT TOUR</div>
                    <div style={{ fontSize: 23, fontWeight: 800, color: '#0f172a', marginTop: 6 }}>
                        {kpis.totalGuests} khách
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                        Không tính đơn đã hủy
                    </div>
                </div>

                <div style={cardStyle}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>ĐƠN ĐÃ HỦY</div>
                    <div style={{ fontSize: 23, fontWeight: 800, color: '#e11d48', marginTop: 6 }}>
                        {cancelledBookings.length} đơn ({kpis.cancelRate}%)
                    </div>
                    <div style={{ fontSize: 12, color: pendingRefundAmount > 0 ? '#c2410c' : '#64748b', marginTop: 4 }}>
                        {pendingRefundAmount > 0
                            ? `Chờ hoàn: ${pendingRefundAmount.toLocaleString('vi-VN')}đ`
                            : `Trên tổng ${scopedBookings.length} đơn`}
                    </div>
                </div>
            </div>

            {/* BIỂU ĐỒ CỘT SVG */}
            <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                    <div>
                        <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Biểu đồ cột doanh thu</h3>
                        <div style={{ fontSize: 13, color: '#64748b', marginTop: 3 }}>{contextSubtitle}</div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {[
                            { key: 'ngay', label: 'Theo ngày' },
                            { key: 'tuan', label: 'Theo tuần' },
                            { key: 'thang', label: 'Theo tháng' },
                            { key: 'nam', label: 'Theo năm' },
                        ].map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => setTimeRange(item.key)}
                                style={{
                                    padding: '8px 14px',
                                    borderRadius: 9,
                                    border: timeRange === item.key ? 'none' : '1px solid #cbd5e1',
                                    background: timeRange === item.key ? '#0f172a' : '#f8fafc',
                                    color: timeRange === item.key ? '#fff' : '#334155',
                                    fontWeight: 700,
                                    fontSize: 13,
                                    cursor: 'pointer',
                                }}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div style={{ overflowX: 'auto', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0', padding: '10px 6px 4px' }}>
                    <svg
                        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                        style={{ width: '100%', minWidth: 640, height: 'auto', display: 'block' }}
                    >
                        <defs>
                            <linearGradient id="tvBarGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#0ea5e9" />
                                <stop offset="100%" stopColor="#0369a1" />
                            </linearGradient>
                        </defs>

                        {[1, 0.5, 0].map((ratio) => {
                            const y = padTop + plotHeight * (1 - ratio);
                            const labelText = ratio === 0 ? '0đ' : formatShortMoney(maxColumnRevenue * ratio);
                            return (
                                <g key={ratio}>
                                    <line
                                        x1={padLeft}
                                        y1={y}
                                        x2={svgWidth - padRight}
                                        y2={y}
                                        stroke={ratio === 0 ? '#94a3b8' : '#e2e8f0'}
                                        strokeWidth={ratio === 0 ? 1.5 : 1}
                                        strokeDasharray={ratio === 0 ? undefined : '4 4'}
                                    />
                                    <text
                                        x={padLeft - 8}
                                        y={y + 4}
                                        textAnchor="end"
                                        fontSize="11"
                                        fontWeight="700"
                                        fill="#64748b"
                                    >
                                        {labelText}
                                    </text>
                                </g>
                            );
                        })}

                        {revenueSeries.map((pt, idx) => {
                            const cx = padLeft + slotW * idx + slotW / 2;
                            const hasValue = pt.revenue > 0;
                            const h = hasValue
                                ? Math.max(10, Math.round((pt.revenue / maxColumnRevenue) * plotHeight))
                                : 0;
                            const y = padTop + plotHeight - h;

                            return (
                                <g key={pt.key}>
                                    <title>
                                        {`${pt.label} (${pt.subLabel}): ${pt.revenue.toLocaleString('vi-VN')}đ (${pt.orders} đơn, ${pt.guests} khách)`}
                                    </title>
                                    {hasValue && (
                                        <>
                                            <rect
                                                x={cx - barW / 2}
                                                y={y}
                                                width={barW}
                                                height={h}
                                                rx={6}
                                                fill="url(#tvBarGrad)"
                                            />
                                            <text
                                                x={cx}
                                                y={y - 7}
                                                textAnchor="middle"
                                                fontSize="11"
                                                fontWeight="800"
                                                fill="#0369a1"
                                            >
                                                {formatShortMoney(pt.revenue)}
                                            </text>
                                        </>
                                    )}

                                    <text
                                        x={cx}
                                        y={svgHeight - 20}
                                        textAnchor="middle"
                                        fontSize="12"
                                        fontWeight="700"
                                        fill="#0f172a"
                                    >
                                        {pt.label}
                                    </text>
                                    <text
                                        x={cx}
                                        y={svgHeight - 6}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fill="#64748b"
                                    >
                                        {pt.orders > 0 ? `${pt.orders} đơn` : pt.subLabel}
                                    </text>
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>

            {/* HAI CỘT: TOUR ĐẶT NHIỀU NHẤT & TOP KHÁCH HÀNG CHI TIÊU */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: 22, alignItems: 'start' }}>
                <div style={cardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
                        <h3 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Tour đặt nhiều nhất</h3>
                        <div style={{ display: 'flex', gap: 6 }}>
                            <button
                                type="button"
                                onClick={() => setTopSortBy('guests')}
                                style={{
                                    padding: '6px 11px',
                                    borderRadius: 8,
                                    border: topSortBy === 'guests' ? 'none' : '1px solid #cbd5e1',
                                    background: topSortBy === 'guests' ? '#e11d48' : '#f8fafc',
                                    color: topSortBy === 'guests' ? '#fff' : '#334155',
                                    fontWeight: 700,
                                    fontSize: 12,
                                    cursor: 'pointer',
                                }}
                            >
                                Theo số khách
                            </button>
                            <button
                                type="button"
                                onClick={() => setTopSortBy('orders')}
                                style={{
                                    padding: '6px 11px',
                                    borderRadius: 8,
                                    border: topSortBy === 'orders' ? 'none' : '1px solid #cbd5e1',
                                    background: topSortBy === 'orders' ? '#e11d48' : '#f8fafc',
                                    color: topSortBy === 'orders' ? '#fff' : '#334155',
                                    fontWeight: 700,
                                    fontSize: 12,
                                    cursor: 'pointer',
                                }}
                            >
                                Theo số đơn
                            </button>
                        </div>
                    </div>

                    {tourStats.length === 0 ? (
                        <p style={{ color: '#64748b', margin: 0 }}>Chưa có dữ liệu đặt tour.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {tourStats.slice(0, 6).map((t, idx) => {
                                const metricVal = topSortBy === 'orders' ? t.ordersCount : t.guestsCount;
                                const pct = Math.max(8, Math.round((metricVal / maxTourMetric) * 100));
                                return (
                                    <div key={t.tenTour}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, fontWeight: 700, marginBottom: 5 }}>
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                #{idx + 1} {t.tenTour}
                                            </span>
                                            <span style={{ color: '#e11d48', whiteSpace: 'nowrap' }}>
                                                {t.guestsCount} khách ({t.ordersCount} đơn)
                                            </span>
                                        </div>
                                        <div style={{ width: '100%', height: 12, background: '#f1f5f9', borderRadius: 999, overflow: 'hidden' }}>
                                            <div
                                                style={{
                                                    width: `${pct}%`,
                                                    height: '100%',
                                                    background: 'linear-gradient(90deg, #f59e0b, #e11d48)',
                                                    borderRadius: 999,
                                                }}
                                            />
                                        </div>
                                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                                            {t.adultsCount} người lớn, {t.childrenCount} trẻ em · Thu về {t.collectedRevenue.toLocaleString('vi-VN')}đ
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div style={cardStyle}>
                    <h3 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 16px' }}>Khách hàng chi tiêu cao nhất</h3>
                    {topCustomers.length === 0 ? (
                        <p style={{ color: '#64748b', margin: 0 }}>Chưa có dữ liệu chi tiêu của khách hàng.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {topCustomers.map((c, idx) => (
                                <div
                                    key={`${c.khachHang}-${idx}`}
                                    style={{
                                        padding: '10px 12px',
                                        borderRadius: 12,
                                        background: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 10,
                                    }}
                                >
                                    <div>
                                        <div style={{ fontWeight: 800, fontSize: 14, color: '#0f172a' }}>
                                            #{idx + 1} {c.khachHang}
                                        </div>
                                        <div style={{ fontSize: 12, color: '#64748b' }}>
                                            SĐT: {c.soDienThoai} · {c.ordersCount} đơn ({c.guestsCount} khách)
                                        </div>
                                    </div>
                                    <div style={{ fontWeight: 800, color: '#15803d', fontSize: 14, whiteSpace: 'nowrap' }}>
                                        {c.spent.toLocaleString('vi-VN')}đ
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* BẢNG CHI TIẾT TỪNG TOUR */}
            <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', overflowX: 'auto', boxShadow: '0 6px 20px rgba(15, 23, 42, 0.04)' }}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', fontWeight: 800, fontSize: 16 }}>
                    Bảng thống kê chi tiết theo từng tour ({overviewRangeLabels[overviewRange]})
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                    <thead>
                        <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                            <th style={{ padding: '12px 14px' }}>Tên tour</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Số đơn</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Người lớn</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Trẻ em</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Tổng khách</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Đã thu</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Tổng giá trị đơn</th>
                        </tr>
                    </thead>
                    <tbody>
                        {tourStats.length === 0 ? (
                            <tr>
                                <td colSpan="7" style={{ padding: 18, color: '#64748b', textAlign: 'center' }}>
                                    Chưa có dữ liệu đơn đặt tour.
                                </td>
                            </tr>
                        ) : (
                            tourStats.map((t) => (
                                <tr key={t.tenTour} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: '12px 14px', fontWeight: 700 }}>{t.tenTour}</td>
                                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{t.ordersCount}</td>
                                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{t.adultsCount}</td>
                                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{t.childrenCount}</td>
                                    <td style={{ padding: '12px 14px', fontWeight: 800, color: '#e11d48', whiteSpace: 'nowrap' }}>
                                        {t.guestsCount}
                                    </td>
                                    <td style={{ padding: '12px 14px', fontWeight: 700, color: '#15803d', whiteSpace: 'nowrap' }}>
                                        {t.collectedRevenue.toLocaleString('vi-VN')}đ
                                    </td>
                                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                        {t.totalValue.toLocaleString('vi-VN')}đ
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* BẢNG CHI TIẾT CÁC MỐC */}
            <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', overflowX: 'auto', boxShadow: '0 6px 20px rgba(15, 23, 42, 0.04)' }}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', fontWeight: 800, fontSize: 16 }}>
                    Bảng doanh thu chi tiết ({contextSubtitle})
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                    <thead>
                        <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                            <th style={{ padding: '12px 14px' }}>Mốc</th>
                            <th style={{ padding: '12px 14px' }}>Chi tiết</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Số đơn</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Số khách</th>
                            <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Doanh thu đã thu</th>
                        </tr>
                    </thead>
                    <tbody>
                        {revenueSeries.map((r) => (
                            <tr key={r.key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '12px 14px', fontWeight: 700 }}>{r.label}</td>
                                <td style={{ padding: '12px 14px', color: '#64748b' }}>{r.subLabel}</td>
                                <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{r.orders}</td>
                                <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>{r.guests}</td>
                                <td style={{ padding: '12px 14px', fontWeight: 700, color: '#15803d', whiteSpace: 'nowrap' }}>
                                    {r.revenue.toLocaleString('vi-VN')}đ
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}