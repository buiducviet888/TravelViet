import { Link, useNavigate } from 'react-router-dom';

export default function Navbar() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user') || 'null');

    const handleLogout = () => {
        localStorage.removeItem('user');
        navigate('/auth');
        window.location.reload();
    };

    return (
        <nav
            style={{
                background: 'linear-gradient(90deg, #0f172a 0%, #0369a1 55%, #0284c7 100%)',
                color: '#fff',
                padding: '14px 36px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                boxShadow: '0 4px 16px rgba(15, 23, 42, 0.18)',
                position: 'sticky',
                top: 0,
                zIndex: 100,
            }}
        >
            <Link
                to="/"
                style={{
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: 22,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    letterSpacing: '-0.3px',
                }}
            >
                <span
                    style={{
                        background: 'rgba(255,255,255,0.16)',
                        padding: '6px 10px',
                        borderRadius: 10,
                        fontSize: 18,
                    }}
                >
                    🧭
                </span>
                <span>TravelViet</span>
                <span
                    style={{
                        fontSize: 11,
                        background: '#f59e0b',
                        color: '#0f172a',
                        padding: '2px 8px',
                        borderRadius: 999,
                        fontWeight: 700,
                    }}
                >
                    PRO
                </span>
            </Link>

            <div style={{ display: 'flex', gap: 18, alignItems: 'center', fontSize: 15 }}>
                <Link to="/" style={{ color: '#f8fafc', textDecoration: 'none', fontWeight: 600 }}>
                    Trang chủ
                </Link>

                {user ? (
                    <>
                        {user.vaiTro !== 'QuanTri' && (
                            <Link to="/my-bookings" style={{ color: '#f8fafc', textDecoration: 'none', fontWeight: 500 }}>
                                🎒 Tour đã đặt
                            </Link>
                        )}
                        {user.vaiTro === 'QuanTri' && (
                            <Link
                                to="/admin"
                                style={{
                                    color: '#fde047',
                                    fontWeight: 700,
                                    textDecoration: 'none',
                                    background: 'rgba(253, 224, 71, 0.14)',
                                    padding: '6px 12px',
                                    borderRadius: 8,
                                }}
                            >
                                ⚙️ Quản trị
                            </Link>
                        )}
                        <Link
                            to="/profile"
                            style={{
                                color: '#e0f2fe',
                                fontSize: 14,
                                textDecoration: 'none',
                                background: 'rgba(255, 255, 255, 0.12)',
                                padding: '6px 12px',
                                borderRadius: 8,
                            }}
                        >
                            Xin chào, <strong>{user.hoTen}</strong>
                        </Link>
                        <button
                            onClick={handleLogout}
                            style={{
                                background: '#fff',
                                color: '#0f172a',
                                border: 'none',
                                padding: '7px 14px',
                                borderRadius: 8,
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            Đăng xuất
                        </button>
                    </>
                ) : (
                    <Link
                        to="/auth"
                        style={{
                            background: 'linear-gradient(90deg, #f59e0b, #f97316)',
                            color: '#fff',
                            textDecoration: 'none',
                            padding: '9px 18px',
                            borderRadius: 10,
                            fontWeight: 700,
                            boxShadow: '0 4px 12px rgba(249, 115, 22, 0.35)',
                        }}
                    >
                        Đăng nhập / Đăng ký
                    </Link>
                )}
            </div>
        </nav>
    );
}