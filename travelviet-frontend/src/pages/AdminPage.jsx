import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/api';
import AdminToursTab from '../components/admin/AdminToursTab';
import AdminPromotionsTab from '../components/admin/AdminPromotionsTab';
import AdminUsersTab from '../components/admin/AdminUsersTab';
import AdminBookingsTab from '../components/admin/AdminBookingsTab';
import AdminStatsTab from '../components/AdminStatsTab';

export default function AdminPage() {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const [activeTab, setActiveTab] = useState('tours');

    const [tours, setTours] = useState([]);
    const [locations, setLocations] = useState([]);
    const [tiers, setTiers] = useState([]);
    const [users, setUsers] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [promotions, setPromotions] = useState([]);

    const [statusMsg, setStatusMsg] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const notifyTimerRef = useRef(null);

    const clearNotice = () => {
        if (notifyTimerRef.current) {
            clearTimeout(notifyTimerRef.current);
            notifyTimerRef.current = null;
        }
        setStatusMsg('');
        setErrorMsg('');
    };

    const notify = (msg, isError = false) => {
        if (notifyTimerRef.current) {
            clearTimeout(notifyTimerRef.current);
            notifyTimerRef.current = null;
        }

        if (isError) {
            setErrorMsg(msg);
            setStatusMsg('');
        } else {
            setStatusMsg(msg);
            setErrorMsg('');
        }

        notifyTimerRef.current = setTimeout(() => {
            setStatusMsg('');
            setErrorMsg('');
            notifyTimerRef.current = null;
        }, 3000);
    };

    const handleSelectTab = (tabKey) => {
        clearNotice();
        setActiveTab(tabKey);
    };

    useEffect(() => {
        return () => {
            if (notifyTimerRef.current) {
                clearTimeout(notifyTimerRef.current);
            }
        };
    }, []);

    const loadTours = async () => {
        try {
            const res = await api.get('/tours', { params: { includeHidden: true } });
            setTours(res.data || []);
        } catch {
            setTours([]);
        }
    };

    const loadLocations = async () => {
        try {
            const res = await api.get('/tours/locations');
            setLocations(res.data || []);
        } catch {
            setLocations([]);
        }
    };

    const loadTiers = async () => {
        try {
            const res = await api.get('/membershiptiers');
            setTiers(res.data || []);
        } catch {
            setTiers([]);
        }
    };

    const loadUsers = async () => {
        try {
            const res = await api.get('/auth/users');
            setUsers(res.data || []);
        } catch {
            setUsers([]);
        }
    };

    const loadBookings = async () => {
        try {
            const res = await api.get('/bookings');
            setBookings(res.data || []);
        } catch {
            setBookings([]);
        }
    };

    const loadPromotions = async () => {
        try {
            const res = await api.get('/promotions');
            setPromotions(res.data || []);
        } catch {
            setPromotions([]);
        }
    };

    useEffect(() => {
        loadTours();
        loadLocations();
        loadTiers();
        loadUsers();
        loadBookings();
        loadPromotions();
    }, []);

    const pendingCount = useMemo(
        () => bookings.filter((b) => b.trangThaiDon === 'Chờ xác nhận').length,
        [bookings]
    );

    if (!user || user.vaiTro !== 'QuanTri') {
        return (
            <div style={{ maxWidth: 680, margin: '48px auto', padding: 28, background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 10 }}>Khu vực dành cho Quản trị viên</h2>
                <p style={{ color: '#64748b', marginBottom: 18 }}>
                    Vui lòng đăng nhập bằng tài khoản có quyền <strong>QuanTri</strong>.
                </p>
                <Link to="/auth" style={{ color: '#0284c7', fontWeight: 700 }}>
                    Đi tới trang đăng nhập
                </Link>
            </div>
        );
    }

    const tabStyle = (key) => ({
        padding: '11px 18px',
        borderRadius: 10,
        border: activeTab === key ? 'none' : '1px solid #cbd5e1',
        background: activeTab === key ? 'linear-gradient(90deg, #0284c7, #0ea5e9)' : '#fff',
        color: activeTab === key ? '#fff' : '#334155',
        fontWeight: 700,
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
    });

    return (
        <div style={{ maxWidth: 1280, width: '100%', margin: '28px auto 56px', padding: '0 28px' }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <button type="button" onClick={() => handleSelectTab('tours')} style={tabStyle('tours')}>
                    1. Quản lý tour
                </button>
                <button type="button" onClick={() => handleSelectTab('promotions')} style={tabStyle('promotions')}>
                    2. Tạo khuyến mãi
                </button>
                <button type="button" onClick={() => handleSelectTab('users')} style={tabStyle('users')}>
                    3. Quản lý người dùng
                </button>
                <button type="button" onClick={() => handleSelectTab('bookings')} style={tabStyle('bookings')}>
                    <span>4. Quản lý đơn đặt</span>
                    {pendingCount > 0 && (
                        <span
                            style={{
                                background: activeTab === 'bookings' ? '#fff' : '#ef4444',
                                color: activeTab === 'bookings' ? '#0284c7' : '#fff',
                                padding: '2px 8px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 800,
                            }}
                        >
                            {pendingCount}
                        </span>
                    )}
                </button>
                <button type="button" onClick={() => handleSelectTab('stats')} style={tabStyle('stats')}>
                    5. Thống kê
                </button>
            </div>

            {statusMsg && (
                <div style={{ background: '#dcfce7', color: '#166534', padding: 12, borderRadius: 10, fontWeight: 700, marginBottom: 16 }}>
                    {statusMsg}
                </div>
            )}
            {errorMsg && (
                <div style={{ background: '#fee2e2', color: '#991b1b', padding: 12, borderRadius: 10, fontWeight: 700, marginBottom: 16 }}>
                    {errorMsg}
                </div>
            )}

            {activeTab === 'tours' && (
                <AdminToursTab
                    tours={tours}
                    locations={locations}
                    onReloadTours={loadTours}
                    onReloadLocations={loadLocations}
                    notify={notify}
                />
            )}

            {activeTab === 'promotions' && (
                <AdminPromotionsTab
                    promotions={promotions}
                    tiers={tiers}
                    onReloadPromotions={loadPromotions}
                    notify={notify}
                />
            )}

            {activeTab === 'users' && (
                <AdminUsersTab
                    users={users}
                    tiers={tiers}
                    bookings={bookings}
                    onReloadUsers={loadUsers}
                    onReloadTiers={loadTiers}
                    notify={notify}
                />
            )}

            {activeTab === 'bookings' && (
                <AdminBookingsTab
                    bookings={bookings}
                    onReloadBookings={loadBookings}
                    onReloadUsers={loadUsers}
                    notify={notify}
                />
            )}

            {activeTab === 'stats' && <AdminStatsTab bookings={bookings} />}
        </div>
    );
}