import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/api';

export default function AuthPage() {
    // 'login' | 'register' | 'forgot'
    const [mode, setMode] = useState('login');
    // Trong 'forgot': 'sendOtp' | 'resetPass'
    const [forgotStep, setForgotStep] = useState('sendOtp');

    const [hoTen, setHoTen] = useState('');
    const [email, setEmail] = useState('');
    const [matKhau, setMatKhau] = useState('');
    const [xacNhanMatKhau, setXacNhanMatKhau] = useState('');
    const [otp, setOtp] = useState('');
    const [matKhauMoi, setMatKhauMoi] = useState('');
    const [xacNhanMatKhauMoi, setXacNhanMatKhauMoi] = useState('');

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);

    const [soDienThoai, setSoDienThoai] = useState('');
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [loading, setLoading] = useState(false);

    const navigate = useNavigate();
    const isRegister = mode === 'register';
    const isForgot = mode === 'forgot';

    const resetVisibility = () => {
        setShowPassword(false);
        setShowConfirmPassword(false);
        setShowNewPassword(false);
    };

    const switchMode = (nextMode) => {
        setMode(nextMode);
        setForgotStep('sendOtp');
        setOtp('');
        setMatKhauMoi('');
        setXacNhanMatKhauMoi('');
        setXacNhanMatKhau('');
        setError('');
        setSuccessMsg('');
        resetVisibility();
        if (nextMode === 'register') {
            setEmail('');
            setMatKhau('');
        }
    };

    const handleLoginOrRegister = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');
        setLoading(true);

        try {
            if (isRegister) {
                if (soDienThoai.trim() && !/^0\d{9,10}$/.test(soDienThoai.trim())) {
                    setError('Số điện thoại không hợp lệ (gồm 10–11 chữ số, bắt đầu bằng 0).');
                    return;
                }
                if (matKhau.length < 6) {
                    setError('Mật khẩu phải có ít nhất 6 ký tự.');
                    return;
                }
                if (matKhau !== xacNhanMatKhau) {
                    setError('Mật khẩu nhập lại không khớp.');
                    return;
                }

                await api.post('/auth/register', {
                    hoTen: hoTen.trim(),
                    email: email.trim(),
                    matKhau,
                    soDienThoai: soDienThoai.trim() || null,
                });

                const registeredEmail = email.trim();
                switchMode('login');
                setEmail(registeredEmail);
                setMatKhau('');
                setSuccessMsg('Đăng ký thành công! Vui lòng đăng nhập.');
                return;
            }

            const res = await api.post('/auth/login', {
                email: email.trim(),
                matKhau,
            });
            localStorage.setItem('user', JSON.stringify(res.data.user));
            navigate(res.data.user.vaiTro === 'QuanTri' ? '/admin' : '/');
            window.location.reload();
        } catch (err) {
            setError(err.response?.data?.message || 'Có lỗi xảy ra.');
        } finally {
            setLoading(false);
        }
    };

    const handleSendOtp = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');

        if (!email.trim()) {
            setError('Vui lòng nhập email đã đăng ký.');
            return;
        }

        setLoading(true);
        try {
            const res = await api.post('/auth/forgot-password', { email: email.trim() });
            setForgotStep('resetPass');
            setSuccessMsg(res.data?.message || 'Đã gửi mã OTP 6 số đến email của bạn.');
        } catch (err) {
            setError(err.response?.data?.message || 'Không gửi được mã OTP.');
        } finally {
            setLoading(false);
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');

        if (otp.trim().length !== 6) {
            setError('Mã OTP gồm 6 chữ số.');
            return;
        }
        if (matKhauMoi.length < 6) {
            setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
            return;
        }
        if (matKhauMoi !== xacNhanMatKhauMoi) {
            setError('Mật khẩu mới nhập lại không khớp.');
            return;
        }

        setLoading(true);
        try {
            const res = await api.post('/auth/reset-password', {
                email: email.trim(),
                otp: otp.trim(),
                matKhauMoi,
            });
            const targetEmail = email.trim();
            switchMode('login');
            setEmail(targetEmail);
            setMatKhau('');
            setSuccessMsg(res.data?.message || 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập.');
        } catch (err) {
            setError(err.response?.data?.message || 'Đặt lại mật khẩu thất bại.');
        } finally {
            setLoading(false);
        }
    };

    const inputStyle = {
        padding: '11px 14px',
        borderRadius: 10,
        border: '1px solid #cbd5e1',
        fontSize: 14,
    };

    const eyeButtonStyle = {
        position: 'absolute',
        right: 10,
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        fontSize: 16,
        padding: 4,
        lineHeight: 1,
        color: '#475569',
    };

    const titleText = isRegister
        ? 'Đăng ký tài khoản mới'
        : isForgot
            ? 'Quên mật khẩu'
            : 'Đăng nhập hệ thống';

    const subtitleText = isRegister
        ? 'Tạo tài khoản để đặt tour và theo dõi hành trình dễ dàng.'
        : isForgot
            ? forgotStep === 'sendOtp'
                ? 'Nhập email để nhận mã OTP 6 số đặt lại mật khẩu (hiệu lực 10 phút).'
                : `Nhập mã OTP đã gửi tới ${email} và thiết lập mật khẩu mới.`
            : 'Nhập thông tin tài khoản để tiếp tục đặt tour hoặc quản trị.';

    return (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <div
                style={{
                    width: '100%',
                    maxWidth: 440,
                    background: '#fff',
                    padding: 32,
                    borderRadius: 18,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 14px 34px rgba(15, 23, 42, 0.08)',
                }}
            >
                <div style={{ display: 'inline-block', background: '#e0f2fe', color: '#0369a1', fontWeight: 700, fontSize: 12, padding: '5px 12px', borderRadius: 999, marginBottom: 10 }}>
                    🧭 TravelViet Account
                </div>
                <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 8 }}>
                    {titleText}
                </h2>
                <p style={{ color: '#64748b', fontSize: 14, marginBottom: 20 }}>
                    {subtitleText}
                </p>

                {successMsg && (
                    <div style={{ background: '#dcfce7', color: '#166534', padding: 12, borderRadius: 10, fontWeight: 600, fontSize: 14, marginBottom: 14 }}>
                        {successMsg}
                    </div>
                )}

                {error && (
                    <div style={{ background: '#fee2e2', color: '#991b1b', padding: 12, borderRadius: 10, fontWeight: 600, fontSize: 14, marginBottom: 14 }}>
                        {error}
                    </div>
                )}

                {isForgot ? (
                    forgotStep === 'sendOtp' ? (
                        <form onSubmit={handleSendOtp} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <input
                                type="email"
                                placeholder="Email tài khoản đã đăng ký"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                style={inputStyle}
                            />

                            <button
                                type="submit"
                                disabled={loading}
                                style={{
                                    padding: 12,
                                    background: loading ? '#94a3b8' : 'linear-gradient(90deg, #0284c7, #0ea5e9)',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 10,
                                    fontWeight: 700,
                                    fontSize: 15,
                                    cursor: loading ? 'not-allowed' : 'pointer',
                                    boxShadow: '0 6px 14px rgba(2, 132, 199, 0.28)',
                                }}
                            >
                                {loading ? 'Đang gửi OTP...' : 'Gửi mã OTP'}
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                style={{ ...inputStyle, background: '#f8fafc' }}
                            />

                            <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                placeholder="Nhập mã OTP 6 chữ số"
                                value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                                required
                                style={{ ...inputStyle, letterSpacing: 4, fontWeight: 700 }}
                            />

                            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <input
                                    type={showNewPassword ? 'text' : 'password'}
                                    placeholder="Mật khẩu mới (ít nhất 6 ký tự)"
                                    autoComplete="new-password"
                                    value={matKhauMoi}
                                    onChange={(e) => setMatKhauMoi(e.target.value)}
                                    required
                                    style={{ ...inputStyle, width: '100%', paddingRight: 42 }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowNewPassword((prev) => !prev)}
                                    aria-label={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                                    title={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                                    style={eyeButtonStyle}
                                >
                                    {showNewPassword ? '🙈' : '👁️'}
                                </button>
                            </div>

                            <input
                                type={showNewPassword ? 'text' : 'password'}
                                placeholder="Nhập lại mật khẩu mới"
                                autoComplete="new-password"
                                value={xacNhanMatKhauMoi}
                                onChange={(e) => setXacNhanMatKhauMoi(e.target.value)}
                                required
                                style={inputStyle}
                            />

                            <button
                                type="submit"
                                disabled={loading}
                                style={{
                                    padding: 12,
                                    background: loading ? '#94a3b8' : 'linear-gradient(90deg, #0284c7, #0ea5e9)',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 10,
                                    fontWeight: 700,
                                    fontSize: 15,
                                    cursor: loading ? 'not-allowed' : 'pointer',
                                    boxShadow: '0 6px 14px rgba(2, 132, 199, 0.28)',
                                }}
                            >
                                {loading ? 'Đang cập nhật...' : 'Xác nhận đặt lại mật khẩu'}
                            </button>

                            <button
                                type="button"
                                disabled={loading}
                                onClick={handleSendOtp}
                                style={{
                                    background: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    color: '#334155',
                                    borderRadius: 10,
                                    padding: '9px 12px',
                                    fontWeight: 600,
                                    fontSize: 13,
                                    cursor: loading ? 'not-allowed' : 'pointer',
                                }}
                            >
                                Gửi lại mã OTP
                            </button>
                        </form>
                    )
                ) : (
                    <form onSubmit={handleLoginOrRegister} autoComplete={isRegister ? 'off' : 'on'} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {isRegister && (
                            <>
                                <input
                                    type="text"
                                    placeholder="Họ và tên"
                                    value={hoTen}
                                    onChange={(e) => setHoTen(e.target.value)}
                                    required
                                    style={inputStyle}
                                />
                                <input
                                    type="text"
                                    placeholder="Số điện thoại"
                                    value={soDienThoai}
                                    onChange={(e) => setSoDienThoai(e.target.value)}
                                    style={inputStyle}
                                />
                            </>
                        )}

                        <input
                            type="email"
                            placeholder="Email"
                            autoComplete={isRegister ? 'off' : 'email'}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            style={inputStyle}
                        />

                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                placeholder="Mật khẩu"
                                autoComplete={isRegister ? 'new-password' : 'current-password'}
                                value={matKhau}
                                onChange={(e) => setMatKhau(e.target.value)}
                                required
                                style={{ ...inputStyle, width: '100%', paddingRight: 42 }}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                style={eyeButtonStyle}
                            >
                                {showPassword ? '🙈' : '👁️'}
                            </button>
                        </div>

                        {isRegister && (
                            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <input
                                    type={showConfirmPassword ? 'text' : 'password'}
                                    placeholder="Nhập lại mật khẩu"
                                    autoComplete="new-password"
                                    value={xacNhanMatKhau}
                                    onChange={(e) => setXacNhanMatKhau(e.target.value)}
                                    required
                                    style={{ ...inputStyle, width: '100%', paddingRight: 42 }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                                    aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                                    title={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                                    style={eyeButtonStyle}
                                >
                                    {showConfirmPassword ? '🙈' : '👁️'}
                                </button>
                            </div>
                        )}

                        {!isRegister && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    onClick={() => switchMode('forgot')}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        color: '#0284c7',
                                        fontWeight: 600,
                                        fontSize: 13,
                                        cursor: 'pointer',
                                        padding: 0,
                                    }}
                                >
                                    Quên mật khẩu?
                                </button>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            style={{
                                padding: 12,
                                background: loading ? '#94a3b8' : 'linear-gradient(90deg, #0284c7, #0ea5e9)',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 10,
                                fontWeight: 700,
                                fontSize: 15,
                                cursor: loading ? 'not-allowed' : 'pointer',
                                boxShadow: '0 6px 14px rgba(2, 132, 199, 0.28)',
                            }}
                        >
                            {loading ? 'Đang xử lý...' : isRegister ? 'Đăng ký ngay' : 'Đăng nhập'}
                        </button>
                    </form>
                )}

                <button
                    type="button"
                    onClick={() => switchMode(isRegister ? 'login' : 'register')}
                    style={{ marginTop: 18, width: '100%', background: 'none', border: 'none', color: '#0284c7', fontWeight: 600, cursor: 'pointer', padding: 6 }}
                >
                    {isRegister ? 'Đã có tài khoản? Đăng nhập ngay' : 'Chưa có tài khoản? Đăng ký mới'}
                </button>

                {isForgot && (
                    <button
                        type="button"
                        onClick={() => switchMode('login')}
                        style={{ marginTop: 4, width: '100%', background: 'none', border: 'none', color: '#64748b', fontWeight: 600, fontSize: 13, cursor: 'pointer', padding: 4 }}
                    >
                        ← Quay lại đăng nhập
                    </button>
                )}
            </div>
        </div>
    );
}