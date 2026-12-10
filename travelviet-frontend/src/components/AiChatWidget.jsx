import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api/api';

const QUICK_PROMPTS = [
    'Gợi ý tour giá tốt còn chỗ',
    'Lịch trình du lịch 3 ngày 2 đêm',
    'Chính sách đặt cọc & mã giảm giá',
];

export default function AiChatWidget() {
    const location = useLocation();
    const user = JSON.parse(localStorage.getItem('user') || 'null');

    const [open, setOpen] = useState(false);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [messages, setMessages] = useState([
        {
            role: 'assistant',
            content: 'Xin chào! Mình là trợ lý AI của TravelViet. Bạn cần tư vấn tour, ước tính chi phí hay lên lịch trình chuyến đi?',
            tours: [],
        },
    ]);

    if (location.pathname.startsWith('/admin') || user?.vaiTro === 'QuanTri') {
        return null;
    }

    const sendMessage = async (textOverride) => {
        const text = (textOverride ?? input).trim();
        if (!text || loading) return;

        const nextHistory = [
            ...messages.map((m) => ({ role: m.role, content: m.content })),
            { role: 'user', content: text },
        ];

        setMessages((prev) => [...prev, { role: 'user', content: text, tours: [] }]);
        if (!textOverride) setInput('');
        setLoading(true);

        try {
            const res = await api.post('/ai/chat', {
                message: text,
                maNguoiDung: user?.maNguoiDung || null,
                history: nextHistory.slice(-6),
            });

            setMessages((prev) => [
                ...prev,
                {
                    role: 'assistant',
                    content: res.data?.reply || 'Mình chưa nhận được phản hồi.',
                    tours: Array.isArray(res.data?.suggestedTours) ? res.data.suggestedTours : [],
                },
            ]);
        } catch {
            setMessages((prev) => [
                ...prev,
                {
                    role: 'assistant',
                    content: 'Không kết nối được tới dịch vụ AI. Bạn kiểm tra lại Backend nhé.',
                    tours: [],
                },
            ]);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        sendMessage();
    };

    return (
        <div style={{ position: 'fixed', right: 22, bottom: 22, zIndex: 999 }}>
            {open && (
                <div
                    style={{
                        width: 360,
                        maxWidth: 'calc(100vw - 32px)',
                        height: 490,
                        background: '#fff',
                        borderRadius: 18,
                        border: '1px solid #cbd5e1',
                        boxShadow: '0 20px 50px rgba(15, 23, 42, 0.24)',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                        marginBottom: 12,
                    }}
                >
                    <div
                        style={{
                            background: 'linear-gradient(90deg, #0f172a, #0284c7)',
                            color: '#fff',
                            padding: '12px 16px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                        }}
                    >
                        <div>
                            <div style={{ fontWeight: 800, fontSize: 15 }}>Trợ lý AI TravelViet</div>
                            <div style={{ fontSize: 11, opacity: 0.85 }}>Tư vấn tour · Lịch trình · Ưu đãi</div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            style={{ background: 'rgba(255,255,255,0.16)', border: 'none', color: '#fff', borderRadius: 8, padding: '4px 10px', cursor: 'pointer', fontWeight: 700 }}
                        >
                            ×
                        </button>
                    </div>

                    <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, background: '#f8fafc' }}>
                        {messages.map((m, idx) => (
                            <div
                                key={idx}
                                style={{
                                    alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                                    maxWidth: '88%',
                                    background: m.role === 'user' ? '#0284c7' : '#fff',
                                    color: m.role === 'user' ? '#fff' : '#0f172a',
                                    border: m.role === 'user' ? 'none' : '1px solid #e2e8f0',
                                    padding: '10px 12px',
                                    borderRadius: 12,
                                    fontSize: 13,
                                    lineHeight: 1.5,
                                    whiteSpace: 'pre-line',
                                }}
                            >
                                <div>{m.content}</div>
                                {m.tours?.length > 0 && (
                                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        {m.tours.map((t) => (
                                            <Link
                                                key={t.maTour}
                                                to={`/tours/${t.maTour}`}
                                                onClick={() => setOpen(false)}
                                                style={{
                                                    display: 'block',
                                                    padding: '7px 10px',
                                                    borderRadius: 8,
                                                    background: '#f0f9ff',
                                                    border: '1px solid #bae6fd',
                                                    color: '#0369a1',
                                                    textDecoration: 'none',
                                                    fontWeight: 700,
                                                    fontSize: 12,
                                                }}
                                            >
                                                {t.tenTour} — {Number(t.giaNguoiLon || 0).toLocaleString('vi-VN')}đ
                                            </Link>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                        {loading && (
                            <div style={{ fontSize: 12, color: '#64748b', fontStyle: 'italic' }}>
                                AI đang suy nghĩ...
                            </div>
                        )}
                    </div>

                    <div style={{ padding: '6px 12px', display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid #f1f5f9', background: '#fff' }}>
                        {QUICK_PROMPTS.map((q) => (
                            <button
                                key={q}
                                type="button"
                                onClick={() => sendMessage(q)}
                                style={{
                                    padding: '4px 8px',
                                    borderRadius: 999,
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    color: '#334155',
                                    fontSize: 11,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {q}
                            </button>
                        ))}
                    </div>

                    <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 8, padding: 10, borderTop: '1px solid #e2e8f0', background: '#fff' }}>
                        <input
                            type="text"
                            placeholder="Hỏi về tour, ngân sách, lịch trình..."
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            style={{ flex: 1, padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13 }}
                        />
                        <button
                            type="submit"
                            disabled={loading}
                            style={{ padding: '9px 14px', borderRadius: 10, border: 'none', background: '#0284c7', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                        >
                            Gửi
                        </button>
                    </form>
                </div>
            )}

            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                style={{
                    padding: '12px 18px',
                    borderRadius: 999,
                    border: 'none',
                    background: 'linear-gradient(90deg, #0284c7, #0ea5e9)',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: 14,
                    cursor: 'pointer',
                    boxShadow: '0 10px 24px rgba(2, 132, 199, 0.35)',
                }}
            >
                {open ? 'Đóng AI' : '🤖 Chat AI'}
            </button>
        </div>
    );
}