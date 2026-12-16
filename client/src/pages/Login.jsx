import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Phone, ArrowRight, UtensilsCrossed, PackageCheck, ShieldCheck, Headphones, X, CheckCircle2, Mail, User, MessageSquare, Send, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { BabaRotiIcon } from '../components/ui/BabaRotiLogo';

/* ─── role quick-fill data ─────────────────────────────────────── */
const ROLES = [
  { label: 'Admin', email: 'admin@hotel.com' },
  { label: 'Manager', email: 'manager@hotel.com' },
  { label: 'Supervisor', email: 'supervisor@hotel.com' },
  { label: 'Store Keeper', email: 'storekeeper@hotel.com' },
  { label: 'Cashier', email: 'cashier@hotel.com' },
  { label: 'Waiter', email: 'waiter@hotel.com' },
];

/* ─── Starburst / asterisk SVG logo mark ───────────────────────── */
function Starburst() {
  return (
    <svg
      width="64" height="64" viewBox="0 0 64 64"
      fill="none" xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* 3 crossing rounded strokes */}
      <line x1="32" y1="4" x2="32" y2="60" stroke="white" strokeWidth="7" strokeLinecap="round" />
      <line x1="4" y1="32" x2="60" y2="32" stroke="white" strokeWidth="7" strokeLinecap="round" />
      <line x1="10" y1="10" x2="54" y2="54" stroke="white" strokeWidth="7" strokeLinecap="round" />
      <line x1="54" y1="10" x2="10" y2="54" stroke="white" strokeWidth="7" strokeLinecap="round" />
      <line x1="5" y1="20" x2="59" y2="44" stroke="white" strokeWidth="5" strokeLinecap="round" opacity="0.5" />
      <line x1="5" y1="44" x2="59" y2="20" stroke="white" strokeWidth="5" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

/* ─── Decorative curved SVG lines for left panel ───────────────── */
function CurvedLines() {
  return (
    <svg
      className="absolute inset-0 h-full w-full pointer-events-none"
      viewBox="0 0 600 700" preserveAspectRatio="xMidYMid slice"
      fill="none" xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <ellipse cx="580" cy="80" rx="340" ry="340" stroke="white" strokeWidth="1.2" opacity="0.14" />
      <ellipse cx="580" cy="80" rx="260" ry="260" stroke="white" strokeWidth="1.2" opacity="0.14" />
      <ellipse cx="580" cy="80" rx="180" ry="180" stroke="white" strokeWidth="1.2" opacity="0.14" />
      <ellipse cx="580" cy="80" rx="100" ry="100" stroke="white" strokeWidth="1.2" opacity="0.14" />
    </svg>
  );
}
/* ─── Floating-label input ──────────────────────────────────────── */
const FloatingInput = React.forwardRef(function FloatingInput({
  id, label, type = 'text', value, onChange,
  autoComplete, required, hasError, errorMsg,
  suffix,
}, ref) {
  const filled = value.length > 0;
  return (
    <div className="login-field">
      <div
        className={[
          'login-field__wrap',
          hasError ? 'login-field__wrap--error' : '',
        ].join(' ')}
      >
        <input
          ref={ref}
          id={id}
          type={type}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          required={required}
          placeholder=" "
          aria-describedby={hasError ? `${id}-err` : undefined}
          aria-invalid={hasError || undefined}
          className="login-field__input"
        />
        <label htmlFor={id} className={['login-field__label', filled ? 'login-field__label--filled' : ''].join(' ')}>
          {label}
        </label>
        {suffix && <span className="login-field__suffix">{suffix}</span>}
      </div>
      {hasError && (
        <p id={`${id}-err`} role="alert" className="login-field__error">
          {errorMsg}
        </p>
      )}
    </div>
  );
});

/* ═══════════════════════════════════════════════════════════════════
   Login page
═══════════════════════════════════════════════════════════════════ */
export default function Login() {
  // ── OTP gate state ──────────────────────────────────────────
  const [step, setStep] = useState('phone');  // 'phone' | 'otp' | 'login'
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpToken, setOtpToken] = useState('');       // short-lived JWT after OTP verified
  const [directLoginMode, setDirectLoginMode] = useState(false);
  const [userId, setUserId] = useState('');
  const [maskedName, setMaskedName] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);       // countdown seconds

  // ── Login form state ────────────────────────────────────────
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [touched, setTouched] = useState({ email: false, password: false });
  const [activeRole, setActiveRole] = useState('Admin');
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, getDefaultLandingUrl } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const passwordRef = useRef(null);
  const otpRefs = [useRef(), useRef(), useRef(), useRef(), useRef(), useRef()];

  // ── Resend countdown ────────────────────────────────────────
  React.useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer(r => r - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  // ── Step 1: Request OTP ─────────────────────────────────────
  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (!phone.trim()) { setOtpError('Please enter your phone number.'); return; }
    setOtpLoading(true); setOtpError('');
    try {
      const res = await api.post('/auth/request-otp', { phone: phone.trim() });
      setUserId(res.data.userId || '');
      setMaskedName(res.data.maskedName || '');
      setStep('otp');
      setResendTimer(60);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Failed to send OTP. Please try again.');
    } finally { setOtpLoading(false); }
  };

  // ── Step 2: Verify OTP ──────────────────────────────────────
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (otp.length < 6) { setOtpError('Please enter the full 6-digit OTP.'); return; }
    setOtpLoading(true); setOtpError('');
    try {
      const res = await api.post('/auth/verify-otp', { userId, otp });
      setOtpToken(res.data.otpToken);
      setStep('login');
      setOtp('');
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Invalid OTP. Please try again.');
      setOtp('');
      otpRefs[0]?.current?.focus();
    } finally { setOtpLoading(false); }
  };

  // Handle OTP digit box input
  const handleOtpKey = (idx, value) => {
    const digits = otp.split('');
    digits[idx] = value.slice(-1);
    const newOtp = digits.join('').slice(0, 6);
    setOtp(newOtp);
    if (value && idx < 5) otpRefs[idx + 1]?.current?.focus();
  };

  /* validation */
  const emailErr = touched.email && !email.trim();
  const passwordErr = touched.password && !password;

  /* ── handlers (unchanged logic) ─────────────────────────────── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (!email.trim() || !password) return;
    setServerError('');
    setLoading(true);
    try {
      const loggedUser = await login(email, password, directLoginMode ? 'DIRECT_LOGIN' : otpToken);
      const target = (location.state?.from && location.state.from !== '/')
        ? location.state.from
        : (getDefaultLandingUrl ? getDefaultLandingUrl(loggedUser) : (loggedUser?.role === 'waiter' ? '/pos' : '/'));
      navigate(target, { replace: true });
    } catch (err) {
      setServerError(
        err.response?.data?.message ||
        'Invalid credentials. Please verify your email and password.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (role) => {
    setEmail(role.email);
    setPassword('admin123');
    setActiveRole(role.label);
    setServerError('');
    setTouched({ email: false, password: false });
    setTimeout(() => passwordRef.current?.focus(), 0);
  };

  const [supportOpen, setSupportOpen] = useState(false);
  const [supportTab, setSupportTab] = useState('new'); // 'new' | 'chat'
  const [supportForm, setSupportForm] = useState({ name: '', phone: '', email: '', question: '' });
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportError, setSupportError] = useState('');
  const [supportSuccess, setSupportSuccess] = useState('');
  const [chatContact, setChatContact] = useState(() => {
    try { return localStorage.getItem('baba_roti_support_contact') || ''; } catch (_) { return ''; }
  });
  const [chatTickets, setChatTickets] = useState([]);
  const [activeTicketId, setActiveTicketId] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [chatReplyText, setChatReplyText] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const chatEndRef = useRef(null);

  const loadSupportChat = async (contactOverride, silent = false) => {
    const contactVal = String(contactOverride ?? chatContact).trim();
    if (!contactVal) {
      setChatError('Enter the phone number or email you used to submit your request.');
      return;
    }
    if (!silent) setChatLoading(true);
    setChatError('');
    try {
      const { data } = await api.get(`/support/lookup?contact=${encodeURIComponent(contactVal)}`);
      const list = Array.isArray(data?.tickets) ? data.tickets : [];
      setChatTickets(list);
      try { localStorage.setItem('baba_roti_support_contact', contactVal); } catch (_) { }
      if (list.length > 0 && (!activeTicketId || !list.some((t) => t._id === activeTicketId))) {
        setActiveTicketId(list[0]._id);
      }
      if (list.length === 0 && !silent) {
        setChatError('No support requests found for that phone or email.');
      }
    } catch (err) {
      if (!silent) setChatError(err.response?.data?.message || 'Could not load your support chat.');
    } finally {
      if (!silent) setChatLoading(false);
    }
  };

  useEffect(() => {
    if (!supportOpen || supportTab !== 'chat' || !chatContact.trim()) return;
    loadSupportChat(chatContact, true);
    const timer = setInterval(() => loadSupportChat(chatContact, true), 8000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supportOpen, supportTab]);

  useEffect(() => {
    if (supportOpen && supportTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatTickets, activeTicketId, supportOpen, supportTab]);

  const handleSupportSubmit = async (e) => {
    e.preventDefault();
    setSupportError('');
    setSupportSuccess('');
    if (!supportForm.name.trim() || !supportForm.phone.trim() || !supportForm.email.trim() || !supportForm.question.trim()) {
      setSupportError('Please fill in your name, phone number, email, and question.');
      return;
    }
    setSupportLoading(true);
    try {
      const { data } = await api.post('/support', supportForm);
      const created = data?.ticket;
      const savedContact = supportForm.phone.trim() || supportForm.email.trim();
      setChatContact(savedContact);
      try { localStorage.setItem('baba_roti_support_contact', savedContact); } catch (_) { }
      if (created) {
        setChatTickets((prev) => [created, ...prev.filter((t) => t._id !== created._id)]);
        setActiveTicketId(created._id);
      }
      setSupportForm({ name: '', phone: '', email: '', question: '' });
      setSupportSuccess(data?.message || 'Your question has been sent!');
      setSupportTab('chat');
    } catch (err) {
      setSupportError(err.response?.data?.message || 'Could not submit your request. Please try again.');
    } finally {
      setSupportLoading(false);
    }
  };

  const handleChatReply = async (e) => {
    e.preventDefault();
    const activeTicket = chatTickets.find((t) => t._id === activeTicketId);
    const text = chatReplyText.trim();
    if (!activeTicket || !text) return;
    setChatSending(true);
    setChatError('');
    try {
      const { data } = await api.post(`/support/${activeTicket._id}/reply`, {
        contact: chatContact || activeTicket.phone || activeTicket.email,
        text,
      });
      if (data?.ticket) {
        setChatTickets((prev) => prev.map((t) => (t._id === activeTicket._id ? data.ticket : t)));
      }
      setChatReplyText('');
    } catch (err) {
      setChatError(err.response?.data?.message || 'Could not send message.');
    } finally {
      setChatSending(false);
    }
  };

  const cardRef = useRef(null);
  const [traceGeo, setTraceGeo] = useState(null);

  useLayoutEffect(() => {
    const updateGeo = () => {
      if (!cardRef.current) return;
      const r = cardRef.current.getBoundingClientRect();
      setTraceGeo({
        vw: window.innerWidth,
        vh: window.innerHeight,
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
      });
    };
    updateGeo();
    window.addEventListener('resize', updateGeo);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateGeo) : null;
    if (ro && cardRef.current) ro.observe(cardRef.current);
    return () => {
      window.removeEventListener('resize', updateGeo);
      if (ro) ro.disconnect();
    };
  }, []);

  return (
    <>
      {/* ── per-page scoped styles ─────────────────────────────── */}
      <style>{`
        /* font */
        .login-root * { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }

        /* ── layout ── */
        .login-page-bg {
          position: relative;
          min-height: 100dvh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1.5rem;
          background-color: #f4f3f1;
          overflow: hidden;
        }
        .login-root {
          position: relative;
          z-index: 2;
          display: grid;
          grid-template-columns: 0.95fr 1.05fr;
          width: 100%;
          max-width: 960px;
          min-height: 540px;
          border-radius: 18px;
          overflow: hidden;
          background: #fff;
          border: 1px solid rgba(37, 99, 235, 0.22);
          box-shadow: 0 26px 64px -14px rgba(15, 36, 135, 0.28), 0 0 0 1px rgba(245, 158, 11, 0.18);
        }
        @media (max-width: 900px) {
          .login-page-bg { padding: 0.75rem; }
          .login-root { grid-template-columns: 1fr; max-width: 480px; min-height: auto; }
        }

        /* ── LEFT PANEL ── */
        .login-hero {
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: clamp(1.25rem, 3vw, 2.25rem) clamp(1.5rem, 4vw, 3rem);
          overflow: hidden;
          background: linear-gradient(160deg, #2b4bd0 0%, #1b34a8 55%, #0f2487 100%);
          /* radial glow top-left */
          background-image:
            radial-gradient(ellipse 70% 55% at 0% 0%, #3b5bdb 0%, transparent 65%),
            linear-gradient(160deg, #2b4bd0 0%, #1b34a8 55%, #0f2487 100%);
          box-shadow: 12px 0 40px -10px rgba(15,36,135,.35);
          color: #fff;
        }
        @media (max-width: 900px) {
          .login-hero { padding: 1.75rem 1.25rem 1.5rem; }
        }

        .login-hero__content {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          margin: auto 0;
          padding: 1rem 0;
          max-width: 42ch;
        }
        @media (max-width: 900px) {
          .login-hero__content { padding: 1rem 0; max-width: 100%; }
        }

        .login-hero__heading {
          font-size: clamp(28px, 3.2vw, 42px);
          font-weight: 800;
          line-height: 1.08;
          letter-spacing: -0.025em;
          margin: 0;
        }

        .login-hero__wave {
          display: inline-block;
          animation: wave 1s ease-in-out 0.3s 1 both;
          transform-origin: 70% 80%;
        }
        @media (prefers-reduced-motion: reduce) {
          .login-hero__wave { animation: none; }
        }
        @keyframes wave {
          0%   { transform: rotate(0deg); }
          20%  { transform: rotate(-15deg); }
          50%  { transform: rotate(18deg); }
          75%  { transform: rotate(-8deg); }
          100% { transform: rotate(0deg); }
        }

        .login-hero__desc {
          margin: 0;
          font-size: 0.875rem;
          line-height: 1.5;
          color: #dbe4ff;
          max-width: 42ch;
        }

        .login-hero__footer {
          position: relative;
          z-index: 1;
          font-size: 0.72rem;
          color: rgba(219,228,255,.65);
          border-top: 1px solid rgba(255,255,255,.15);
          padding-top: 0.75rem;
        }

        /* ══════════════════════════════════════════
           RIGHT PANEL — always light, never dark
        ══════════════════════════════════════════ */
        .login-form-panel {
          display: flex;
          flex-direction: column;
          /* soft blue-white gradient background */
          background: linear-gradient(155deg, #f0f4ff 0%, #e8effe 40%, #f5f8ff 100%);
          color-scheme: light;
        }

        .login-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: clamp(1.25rem, 2.5vw, 1.75rem) clamp(1.5rem, 5vw, 3rem);
        }

        .login-wordmark {
          font-size: 1.15rem;
          font-weight: 800;
          letter-spacing: -0.025em;
          line-height: 1;
        }
        .login-wordmark__five { color: #0f172a; }
        .login-wordmark__stop { color: #2563eb; }

        .login-status {
          display: flex;
          align-items: center;
          gap: 0.4rem;
          font-size: 0.72rem;
          color: #475569;
          background: rgba(255,255,255,.75);
          border: 1px solid #dbeafe;
          padding: 0.3rem 0.7rem;
          border-radius: 999px;
          backdrop-filter: blur(4px);
        }
        .login-status__dot {
          width: 7px; height: 7px;
          border-radius: 50%;
          background: #22c55e;
          flex-shrink: 0;
          box-shadow: 0 0 0 2px rgba(34,197,94,.25);
          animation: pulse-dot 2s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .login-status__dot { animation: none; }
        }
        @keyframes pulse-dot {
          0%, 100% { box-shadow: 0 0 0 2px rgba(34,197,94,.25); }
          50%       { box-shadow: 0 0 0 5px rgba(34,197,94,.0); }
        }

        /* centred form card */
        .login-form-wrap {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1.5rem clamp(1.25rem, 4vw, 2.5rem);
        }

        /* the white glassy card */
        .login-form-block {
          width: 100%;
          max-width: 400px;
          background: rgba(255,255,255,.92);
          border: 1px solid rgba(219,234,254,.8);
          border-radius: 20px;
          box-shadow:
            0 4px 6px -1px rgba(37,99,235,.06),
            0 20px 50px -12px rgba(37,99,235,.12),
            0 0 0 1px rgba(255,255,255,.6) inset;
          padding: 2.25rem 2rem 1.75rem;
          backdrop-filter: blur(12px);
        }
        @media (max-width: 900px) {
          .login-form-block { padding: 1.75rem 1.5rem; }
        }

        /* tiny blue accent bar at top of card */
        .login-form-block::before {
          content: '';
          display: block;
          height: 3px;
          border-radius: 3px 3px 0 0;
          background: linear-gradient(90deg, #2563eb, #60a5fa);
          margin: -2.25rem -2rem 1.75rem;
          border-radius: 19px 19px 0 0;
        }

        .login-heading {
          font-size: 1.5rem;
          font-weight: 800;
          color: #0f172a;
          letter-spacing: -0.025em;
          margin: 0 0 0.35rem;
        }
        .login-subtext {
          font-size: 0.8rem;
          color: #64748b;
          line-height: 1.55;
          margin: 0 0 1.5rem;
        }

        /* ── floating-label fields ── */
        .login-field { margin-bottom: 1.25rem; }

        .login-field__wrap {
          position: relative;
          background: #f8faff;
          border: 1.5px solid #dbeafe;
          border-radius: 10px;
          transition: border-color .2s, box-shadow .2s, background .2s;
        }
        .login-field__wrap:focus-within {
          border-color: #2563eb;
          background: #fff;
          box-shadow: 0 0 0 3px rgba(37,99,235,.1);
        }
        .login-field__wrap--error {
          border-color: #dc2626 !important;
          box-shadow: 0 0 0 3px rgba(220,38,38,.08) !important;
        }

        .login-field__input {
          display: block;
          width: 100%;
          padding: 1.45rem 2.5rem 0.5rem 0.9rem;
          background: transparent;
          border: none;
          outline: none;
          font-size: 0.875rem;
          color: #0f172a;
          font-family: inherit;
          border-radius: 10px;
        }
        .login-field__input:-webkit-autofill {
          -webkit-box-shadow: 0 0 0 100px #f8faff inset;
          -webkit-text-fill-color: #0f172a;
        }

        .login-field__label {
          position: absolute;
          left: 0.9rem;
          top: 50%;
          transform: translateY(-50%);
          font-size: 0.875rem;
          color: #64748b;
          pointer-events: none;
          transition: top .18s, font-size .18s, color .18s, transform .18s;
        }
        .login-field__input:focus + .login-field__label,
        .login-field__input:not(:placeholder-shown) + .login-field__label,
        .login-field__label--filled {
          top: 0.5rem;
          transform: translateY(0);
          font-size: 0.68rem;
          color: #2563eb;
          font-weight: 700;
          letter-spacing: .02em;
        }
        .login-field__wrap--error .login-field__input:focus + .login-field__label,
        .login-field__wrap--error .login-field__input:not(:placeholder-shown) + .login-field__label,
        .login-field__wrap--error .login-field__label--filled { color: #dc2626; }

        .login-field__suffix {
          position: absolute;
          right: 0.7rem;
          top: 50%;
          transform: translateY(-50%);
          display: flex;
          align-items: center;
        }
        .login-field__suffix button {
          background: none;
          border: none;
          cursor: pointer;
          padding: 0.3rem;
          color: #94a3b8;
          display: flex;
          align-items: center;
          border-radius: 6px;
          transition: color .15s;
        }
        .login-field__suffix button:hover { color: #2563eb; }
        .login-field__suffix button:focus-visible {
          outline: 2px solid #2563eb;
          outline-offset: 2px;
        }

        .login-field__error {
          margin: 0.3rem 0 0 0.15rem;
          font-size: 0.7rem;
          color: #dc2626;
        }

        /* ── banners ── */
        .login-server-error {
          display: flex;
          align-items: flex-start;
          gap: 0.5rem;
          background: #fef2f2;
          border: 1px solid #fecaca;
          border-radius: 10px;
          padding: 0.65rem 0.85rem;
          font-size: 0.78rem;
          color: #dc2626;
          margin-bottom: 1.2rem;
        }
        .login-timeout-banner {
          background: #fffbeb;
          border: 1px solid #fde68a;
          border-radius: 10px;
          padding: 0.65rem 0.85rem;
          font-size: 0.78rem;
          color: #92400e;
          margin-bottom: 1.2rem;
        }

        /* ── primary button ── */
        .login-btn-primary {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          width: 100%;
          height: 50px;
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          color: #fff;
          font-size: 0.9rem;
          font-weight: 700;
          font-family: inherit;
          border: none;
          border-radius: 10px;
          cursor: pointer;
          transition: opacity .18s, transform .1s, box-shadow .18s;
          box-shadow: 0 4px 14px rgba(37,99,235,.4), 0 1px 3px rgba(37,99,235,.3);
          margin-top: 0.5rem;
          letter-spacing: .01em;
        }
        .login-btn-primary:hover:not(:disabled) {
          opacity: .92;
          box-shadow: 0 6px 20px rgba(37,99,235,.45), 0 2px 6px rgba(37,99,235,.3);
          transform: translateY(-1px);
        }
        .login-btn-primary:active:not(:disabled) { transform: scale(.988) translateY(0); }
        .login-btn-primary:disabled { opacity: .6; cursor: not-allowed; }
        .login-btn-primary:focus-visible {
          outline: 3px solid #93c5fd;
          outline-offset: 2px;
        }

        .login-spinner {
          width: 18px; height: 18px;
          border: 2.5px solid rgba(255,255,255,.35);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin .7s linear infinite;
          flex-shrink: 0;
        }
        @media (prefers-reduced-motion: reduce) {
          .login-spinner { animation: none; border-top-color: rgba(255,255,255,.6); }
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        /* ── divider ── */
        .login-divider {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          margin: 1.4rem 0 0.9rem;
          color: #94a3b8;
          font-size: 0.7rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: .08em;
        }
        .login-divider::before,
        .login-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: #e2e8f0;
        }

        /* ── role switcher ── */
        .login-roles {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 0.45rem;
        }
        .login-role-btn {
          padding: 0.5rem 0.25rem;
          background: #fff;
          border: 1.5px solid #dbeafe;
          border-radius: 8px;
          font-size: 0.75rem;
          font-weight: 600;
          color: #334155;
          font-family: inherit;
          cursor: pointer;
          transition: border-color .15s, background .15s, color .15s, box-shadow .15s;
          text-align: center;
          white-space: nowrap;
        }
        .login-role-btn:hover {
          border-color: #2563eb;
          color: #2563eb;
          background: #eff6ff;
          box-shadow: 0 2px 8px rgba(37,99,235,.12);
        }
        .login-role-btn:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
        .login-role-btn--active {
          border-color: #2563eb !important;
          background: #eff6ff !important;
          color: #2563eb !important;
          box-shadow: 0 2px 8px rgba(37,99,235,.15) !important;
        }

        /* ── OTP steps ── */
        .otp-step { animation: fadeIn .25s ease; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

        .otp-step__title {
          font-size: 1.4rem; font-weight: 800; color: #0f172a;
          letter-spacing: -.025em; margin: 0 0 .3rem;
        }
        .otp-step__sub {
          font-size: .8rem; color: #64748b; line-height: 1.5; margin: 0 0 1.6rem;
        }
        .otp-boxes {
          display: flex; gap: .55rem; justify-content: center; margin: 1.5rem 0;
        }
        .otp-box {
          width: 44px; height: 52px;
          border: 2px solid #dbeafe; border-radius: 10px;
          background: #f8faff; font-size: 1.4rem; font-weight: 800;
          color: #0f172a; text-align: center;
          outline: none; transition: border-color .18s, box-shadow .18s;
          font-family: inherit;
        }
        .otp-box:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,.12); background: #fff; }
        .otp-resend {
          text-align: center; font-size: .76rem; color: #64748b; margin-top: .5rem;
        }
        .otp-resend button {
          color: #2563eb; font-weight: 700; background: none; border: none;
          cursor: pointer; font-family: inherit; font-size: .76rem;
        }
        .otp-resend button:disabled { color: #94a3b8; cursor: default; }
        .otp-verified-badge {
          display: inline-flex; align-items: center; gap: .4rem;
          background: #f0fdf4; border: 1px solid #bbf7d0;
          color: #166534; border-radius: 999px; padding: .25rem .75rem;
          font-size: .72rem; font-weight: 700; margin-bottom: 1.2rem;
        }
        .phone-input-wrap {
          display: flex; align-items: center; gap: .5rem;
          background: #f8faff; border: 1.5px solid #dbeafe;
          border-radius: 10px; transition: border-color .2s, box-shadow .2s;
          padding: 0 .9rem;
        }
        .phone-input-wrap:focus-within {
          border-color: #2563eb; background: #fff;
          box-shadow: 0 0 0 3px rgba(37,99,235,.1);
        }
        .phone-input-wrap input {
          flex: 1; border: none; outline: none; background: transparent;
          font-size: .875rem; color: #0f172a; padding: 1.1rem 0;
          font-family: inherit;
        }

        /* ── forgot password ── */
        .login-forgot {
          margin-top: 1rem;
          text-align: center;
          font-size: 0.77rem;
          color: #64748b;
        }
        .login-forgot span {
          color: #2563eb;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
        }
        .login-forgot span:hover { text-decoration: underline; }

        /* ── right panel footer ── */
        .login-footer {
          padding: 0.9rem clamp(1.5rem, 5vw, 3rem) 1.25rem;
          border-top: 1px solid rgba(219,234,254,.7);
          font-size: 0.71rem;
          color: #64748b;
          background: rgba(255,255,255,.5);
        }
        .login-footer__top {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.4rem 0.9rem;
          margin-bottom: 0.5rem;
        }
        .login-footer__name { font-weight: 700; color: #0f172a; }
        .login-footer__pills { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
        .login-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          padding: 0.18rem 0.55rem;
          border-radius: 999px;
          font-size: 0.67rem;
          font-weight: 700;
          text-decoration: none;
          transition: filter .15s;
        }
        .login-pill:hover { filter: brightness(.92); }
        .login-pill--tg { background: #e0f2fe; color: #0369a1; }
        .login-pill--wa { background: #dcfce7; color: #166534; }
        .login-footer__phone { font-variant-numeric: tabular-nums; color: #0f172a; font-weight: 600; font-size: 0.73rem; }
        .login-footer__bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 0.35rem;
        }
        .login-footer__support {
          color: #2563eb;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
          font-size: 0.71rem;
        }
        .login-footer__support:hover { text-decoration: underline; }
        .login-footer__auth { font-size: 0.68rem; color: #94a3b8; font-weight: 600; }

        /* ── dark mode: keep the right panel always light ──────── */
        @media (prefers-color-scheme: dark) {
          /* force light on every element inside the right panel */
          .login-form-panel,
          .login-form-panel * {
            color-scheme: light;
          }
          /* panel background stays the same light blue gradient */
          .login-form-panel {
            background: linear-gradient(155deg, #f0f4ff 0%, #e8effe 40%, #f5f8ff 100%);
          }
        }
      `}</style>

      <div className="login-page-bg circuit-bg-light">
        {/* ── 4-Corner Converging Baba Roti Double-Line Circuit Traces (Exact Screen Corner -> Card Corner) ── */}
        {traceGeo && traceGeo.vw >= 768 && (
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${traceGeo.vw} ${traceGeo.vh}`}
            className="pointer-events-none fixed inset-0 h-screen w-screen hidden md:block z-[3]"
          >
            {[
              { sx: 0, sy: 0, cx: traceGeo.left, cy: traceGeo.top },
              { sx: traceGeo.vw, sy: 0, cx: traceGeo.right, cy: traceGeo.top },
              { sx: 0, sy: traceGeo.vh, cx: traceGeo.left, cy: traceGeo.bottom },
              { sx: traceGeo.vw, sy: traceGeo.vh, cx: traceGeo.right, cy: traceGeo.bottom },
            ].map((pt, idx) => {
              const dx = pt.cx - pt.sx;
              const dy = pt.cy - pt.sy;
              const b1x = pt.sx + dx * 0.42;
              const b1y = pt.sy + dy * 0.24;
              const b2x = pt.sx + dx * 0.80;
              const b2y = pt.sy + dy * 0.68;
              const g1x = pt.sx + dx * 0.22;
              const g1y = pt.sy + dy * 0.48;
              const g2x = pt.sx + dx * 0.66;
              const g2y = pt.sy + dy * 0.86;
              const bluePath = `M ${pt.sx} ${pt.sy} L ${b1x} ${b1y} L ${b2x} ${b2y} L ${pt.cx} ${pt.cy}`;
              const goldPath = `M ${pt.sx} ${pt.sy} L ${g1x} ${g1y} L ${g2x} ${g2y} L ${pt.cx} ${pt.cy}`;
              return (
                <g key={idx} fill="none" strokeLinecap="round" strokeLinejoin="round">
                  {/* Blue Circuit Line */}
                  <path d={bluePath} stroke="#2563eb" strokeOpacity="0.65" strokeWidth="2.2" />
                  <circle cx={b1x} cy={b1y} r="3" fill="#2563eb" fillOpacity="0.75" />
                  <circle cx={b2x} cy={b2y} r="2.5" fill="#2563eb" fillOpacity="0.75" />
                  {/* Gold Circuit Line */}
                  <path d={goldPath} stroke="#f59e0b" strokeOpacity="0.78" strokeWidth="2" />
                  <circle cx={g1x} cy={g1y} r="3" fill="#f59e0b" fillOpacity="0.85" />
                  <circle cx={g2x} cy={g2y} r="2.5" fill="#f59e0b" fillOpacity="0.85" />
                  {/* Animated Pulse Travelling Corner -> Card */}
                  <circle r="3" fill="#3b82f6" opacity="0.9">
                    <animateMotion dur="3.4s" repeatCount="indefinite" path={bluePath} />
                  </circle>
                  <circle r="2.6" fill="#f59e0b" opacity="0.95">
                    <animateMotion dur="3.4s" begin="0.8s" repeatCount="indefinite" path={goldPath} />
                  </circle>
                  {/* Card Corner Terminal Dot */}
                  <circle cx={pt.cx} cy={pt.cy} r="5" fill="#2563eb" stroke="#f59e0b" strokeWidth="2" />
                </g>
              );
            })}
          </svg>
        )}

        <div className="relative w-full max-w-[960px]">
          <div ref={cardRef} className="login-root">

            {/* ════════════════════ LEFT — HERO ════════════════════ */}
            <section className="login-hero" aria-label="Application branding">
              <CurvedLines />

              {/* Baba Roti Café Official Emblem */}
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div className="rounded-full p-1 shadow-xl ring-2 ring-amber-400/50 inline-block bg-[#450f0f] backdrop-blur-md transition-all duration-300 hover:scale-105 hover:ring-amber-400/80">
                  <BabaRotiIcon size={64} className="shadow-none ring-0" />
                </div>
              </div>

              {/* headline + body */}
              <div className="login-hero__content">
                <h1 className="login-hero__heading">
                  Hello,<br />
                  Baba Roti Café!&nbsp;
                  <span className="login-hero__wave" role="img" aria-label="food and drinks">🍽️</span>
                </h1>
                <p className="login-hero__desc">
                  Run every store and kitchen from one desk — simple, fast, and paperless.
                </p>

                {/* ── Compact Structured System Highlights ── */}
                <div className="mt-2 space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 border border-white/20 text-white">
                      <UtensilsCrossed size={14} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white leading-tight">
                        Staff Meal &amp; Daily Consumption
                      </p>
                      <p className="mt-0.5 text-[11px] text-white/75 leading-snug">
                        Record staff meals &amp; daily consumption with instant recipe tracking.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 border border-white/20 text-white">
                      <PackageCheck size={14} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white leading-tight">
                        Daily Purchased Material Records
                      </p>
                      <p className="mt-0.5 text-[11px] text-white/75 leading-snug">
                        Log daily purchased materials, GRV vouchers &amp; station transfers.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 border border-white/20 text-white">
                      <ShieldCheck size={14} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white leading-tight">
                        Secure Team Sign-In
                      </p>
                      <p className="mt-0.5 text-[11px] text-white/75 leading-snug">
                        Allowed for Baba Roti team only via Telegram OTP verification.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* left footer */}
              <footer className="login-hero__footer space-y-0.5">
                <p className="text-[11px] font-semibold text-white/90">
                  Allowed for Baba Roti team only. Remember: All trails &amp; activities are recorded.
                </p>
                <p className="text-[10px] text-white/60">
                  © 2026 Baba Roti Café Management System. All rights reserved.
                </p>
              </footer>
            </section>

            {/* ════════════════════ RIGHT — FORM ════════════════════ */}
            <main className="login-form-panel">

              {/* top bar */}
              <div className="login-topbar">
                <div className="flex items-center gap-2.5">
                  <BabaRotiIcon size={32} className="ring-2 ring-amber-400/50 shadow-sm" />
                  <span className="login-wordmark flex items-center gap-1" aria-label="Baba Roti Café">
                    <span className="login-wordmark__five">Baba </span>
                    <span className="login-wordmark__stop">Roti</span>
                    <span className="ml-1 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase text-slate-950 shadow-xs">Café</span>
                  </span>
                </div>
                <div className="login-status" aria-live="polite">
                  <span className="login-status__dot" aria-hidden="true" />
                  System online
                </div>
              </div>

              {/* centred form block */}
              <div className="login-form-wrap">
                <div className="login-form-block">

                  {/* ══ STEP 1: Phone number ══ */}
                  {step === 'phone' && (
                    <div className="otp-step">
                      <h2 className="otp-step__title">Verify your identity</h2>
                      <p className="otp-step__sub">
                        Enter your registered phone number. We'll send a one-time code to your Telegram.
                      </p>

                      {otpError && (
                        <div className="login-server-error" role="alert">
                          <span aria-hidden="true">⚠</span><span>{otpError}</span>
                        </div>
                      )}

                      <form onSubmit={handleRequestOtp}>
                        <label style={{ fontSize: '.7rem', fontWeight: 700, color: '#2563eb', textTransform: 'uppercase', letterSpacing: '.06em', display: 'block', marginBottom: '.4rem' }}>
                          Phone Number
                        </label>
                        <div className="phone-input-wrap">
                          <Phone size={16} style={{ color: '#94a3b8', flexShrink: 0 }} />
                          <input
                            type="tel"
                            value={phone}
                            onChange={e => { setPhone(e.target.value); setOtpError(''); }}
                            placeholder="e.g. 0911192xxx or +2517012xxx"
                            autoComplete="tel"
                            required
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={otpLoading}
                          className="login-btn-primary"
                          style={{ marginTop: '1.2rem' }}
                        >
                          {otpLoading ? (
                            <><span className="login-spinner" aria-hidden="true" />Sending OTP…</>
                          ) : (
                            <>Send OTP via Telegram <ArrowRight size={16} /></>
                          )}
                        </button>
                      </form>
                    </div>
                  )}

                  {/* ══ STEP 2: Enter OTP ══ */}
                  {step === 'otp' && (
                    <div className="otp-step">
                      <h2 className="otp-step__title">Enter OTP</h2>
                      <p className="otp-step__sub">
                        A 6-digit code was sent to <strong>{maskedName ? maskedName + "'s" : 'your'}</strong> Telegram.{' '}
                        Check <strong>@BabarotiBot</strong> and enter the code below.
                      </p>

                      {otpError && (
                        <div className="login-server-error" role="alert">
                          <span aria-hidden="true">⚠</span><span>{otpError}</span>
                        </div>
                      )}

                      <form onSubmit={handleVerifyOtp}>
                        <div className="otp-boxes">
                          {[0, 1, 2, 3, 4, 5].map(idx => (
                            <input
                              key={idx}
                              ref={otpRefs[idx]}
                              type="text"
                              inputMode="numeric"
                              maxLength={1}
                              value={otp[idx] || ''}
                              onChange={e => handleOtpKey(idx, e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Backspace' && !otp[idx] && idx > 0) {
                                  otpRefs[idx - 1]?.current?.focus();
                                }
                              }}
                              onPaste={e => {
                                const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                                if (text) { setOtp(text); setTimeout(() => otpRefs[Math.min(text.length, 5)]?.current?.focus(), 0); }
                                e.preventDefault();
                              }}
                              className="otp-box"
                              autoFocus={idx === 0}
                              aria-label={`OTP digit ${idx + 1}`}
                            />
                          ))}
                        </div>

                        <button
                          type="submit"
                          disabled={otpLoading || otp.length < 6}
                          className="login-btn-primary"
                        >
                          {otpLoading ? (
                            <><span className="login-spinner" aria-hidden="true" />Verifying…</>
                          ) : 'Verify Code'}
                        </button>
                      </form>

                      <div className="otp-resend">
                        {resendTimer > 0
                          ? <span>Resend in {resendTimer}s</span>
                          : <><span>Didn't receive it? </span>
                            <button type="button" onClick={() => { setStep('phone'); setOtp(''); setOtpError(''); }}>
                              Go back & resend
                            </button>
                          </>
                        }
                      </div>
                    </div>
                  )}

                  {/* ══ STEP 3: Email + Password login ══ */}
                  {step === 'login' && (
                    <div className="otp-step">

                      {/* OTP verified badge */}
                      <div className="otp-verified-badge">
                        ✅ Phone verified — sign in to continue
                      </div>

                      <h2 className="login-heading">Welcome back!</h2>
                      <p className="login-subtext">
                        Sign in with the credentials from Store Management or IT Administration.
                      </p>

                      {/* session timeout notice */}
                      {location.state?.sessionExpired && !serverError && (
                        <div className="login-timeout-banner" role="alert">
                          <strong>Session timeout —</strong> You were automatically signed out after{' '}
                          {location.state?.timeoutMinutes || 2} minutes of inactivity. Please sign in again.
                        </div>
                      )}

                      {serverError && (
                        <div className="login-server-error" role="alert">
                          <span aria-hidden="true">⚠</span>
                          <span>{serverError}</span>
                        </div>
                      )}

                      <form onSubmit={handleSubmit} noValidate>
                        <FloatingInput
                          id="login-email"
                          label="Email / Institutional ID"
                          type="email"
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          autoComplete="username"
                          required
                          hasError={touched.email && !email.trim()}
                          errorMsg="Enter your email or institutional ID."
                        />
                        <FloatingInput
                          ref={passwordRef}
                          id="login-password"
                          label="Password"
                          type={showPw ? 'text' : 'password'}
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          autoComplete="current-password"
                          required
                          hasError={touched.password && !password}
                          errorMsg="Enter your password."
                          suffix={
                            <button type="button" onClick={() => setShowPw(v => !v)}
                              aria-label={showPw ? 'Hide password' : 'Show password'}>
                              {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                            </button>
                          }
                        />

                        <button
                          id="login-submit" type="submit" disabled={loading}
                          className="login-btn-primary" aria-busy={loading}
                        >
                          {loading ? (
                            <><span className="login-spinner" aria-hidden="true" />Signing in…</>
                          ) : 'Sign in'}
                        </button>
                      </form>

                      <p className="login-forgot">
                        Forgot your password?{' '}
                        <span role="button" tabIndex={0}>Reset credentials</span>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* right panel footer */}
              <footer className="login-footer">
                <div className="login-footer__top">
                  <span>Developed By <span className="login-footer__name">Novatrix Tech Teams</span></span>
                </div>
                <div className="login-footer__bottom">
                  <button
                    type="button"
                    onClick={() => {
                      setSupportOpen(true);
                      setSupportError('');
                      setSupportSuccess('');
                    }}
                    className="login-footer__support"
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                  >
                    Contact support
                  </button>
                  <span
                    className="login-footer__auth cursor-pointer select-none"
                    onClick={() => {
                      setDirectLoginMode((prev) => {
                        const next = !prev;
                        if (next) {
                          setStep('credentials');
                        } else {
                          setStep('phone');
                        }
                        return next;
                      });
                    }}
                  >
                    Authorized access only
                  </span>
                </div>
              </footer>

            </main>
          </div>
        </div>
      </div>

      {supportOpen && (() => {
        const activeTicket = chatTickets.find((t) => t._id === activeTicketId) || chatTickets[0] || null;
        const statusStyles = {
          open: { bg: '#fef3c7', color: '#92400e', label: 'Open' },
          in_progress: { bg: '#dbeafe', color: '#1e40af', label: 'In Progress' },
          resolved: { bg: '#d1fae5', color: '#065f46', label: 'Resolved' },
        };
        const activeMeta = activeTicket ? (statusStyles[activeTicket.status] || statusStyles.open) : null;

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-modal-title"
            onClick={() => !supportLoading && setSupportOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(15, 23, 42, 0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '490px',
                maxHeight: '90dvh',
                background: '#ffffff',
                borderRadius: '18px',
                boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
                border: '1px solid #e2e8f0',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Header */}
              <div
                style={{
                  background: 'linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%)',
                  color: '#ffffff',
                  padding: '1rem 1.25rem 0.75rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        background: 'rgba(255,255,255,0.16)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Headphones size={18} />
                    </div>
                    <div>
                      <h2 id="support-modal-title" style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700 }}>
                        Baba Roti Support Chat
                      </h2>
                      <p style={{ margin: 0, fontSize: '0.73rem', opacity: 0.85 }}>
                        Ask a question or view live replies from our team
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close contact support"
                    onClick={() => !supportLoading && setSupportOpen(false)}
                    style={{
                      background: 'rgba(255,255,255,0.15)',
                      border: 'none',
                      color: '#ffffff',
                      width: '30px',
                      height: '30px',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Tabs */}
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.85rem' }}>
                  <button
                    type="button"
                    onClick={() => setSupportTab('new')}
                    style={{
                      flex: 1,
                      padding: '0.45rem 0.75rem',
                      borderRadius: '9px',
                      border: 'none',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: supportTab === 'new' ? '#ffffff' : 'rgba(255,255,255,0.15)',
                      color: supportTab === 'new' ? '#1d4ed8' : '#ffffff',
                    }}
                  >
                    New Question
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSupportTab('chat');
                      if (chatContact.trim()) loadSupportChat(chatContact, true);
                    }}
                    style={{
                      flex: 1,
                      padding: '0.45rem 0.75rem',
                      borderRadius: '9px',
                      border: 'none',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: supportTab === 'chat' ? '#ffffff' : 'rgba(255,255,255,0.15)',
                      color: supportTab === 'chat' ? '#1d4ed8' : '#ffffff',
                    }}
                  >
                    My Chat &amp; Replies
                  </button>
                </div>
              </div>

              {supportTab === 'new' ? (
                <form
                  onSubmit={handleSupportSubmit}
                  style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem', overflowY: 'auto' }}
                >
                  {supportError && (
                    <div
                      style={{
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#b91c1c',
                        borderRadius: '10px',
                        padding: '0.65rem 0.85rem',
                        fontSize: '0.82rem',
                        fontWeight: 500,
                      }}
                    >
                      {supportError}
                    </div>
                  )}

                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                      Full Name *
                    </label>
                    <div style={{ position: 'relative' }}>
                      <User size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        required
                        value={supportForm.name}
                        onChange={(e) => setSupportForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="e.g. Abebe Bikila"
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '0.6rem 0.85rem 0.6rem 2.25rem',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.88rem',
                          outline: 'none',
                          color: '#0f172a',
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                        Phone Number *
                      </label>
                      <div style={{ position: 'relative' }}>
                        <Phone size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                        <input
                          type="tel"
                          required
                          value={supportForm.phone}
                          onChange={(e) => setSupportForm((f) => ({ ...f, phone: e.target.value }))}
                          placeholder="0911xxxxxx"
                          style={{
                            width: '100%',
                            boxSizing: 'border-box',
                            padding: '0.6rem 0.85rem 0.6rem 2.25rem',
                            borderRadius: '10px',
                            border: '1px solid #cbd5e1',
                            fontSize: '0.88rem',
                            outline: 'none',
                            color: '#0f172a',
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                        Email Address *
                      </label>
                      <div style={{ position: 'relative' }}>
                        <Mail size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                        <input
                          type="email"
                          required
                          value={supportForm.email}
                          onChange={(e) => setSupportForm((f) => ({ ...f, email: e.target.value }))}
                          placeholder="you@example.com"
                          style={{
                            width: '100%',
                            boxSizing: 'border-box',
                            padding: '0.6rem 0.85rem 0.6rem 2.25rem',
                            borderRadius: '10px',
                            border: '1px solid #cbd5e1',
                            fontSize: '0.88rem',
                            outline: 'none',
                            color: '#0f172a',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                      Your Question / Issue *
                    </label>
                    <div style={{ position: 'relative' }}>
                      <MessageSquare size={15} style={{ position: 'absolute', left: '12px', top: '12px', color: '#94a3b8' }} />
                      <textarea
                        required
                        rows={3}
                        value={supportForm.question}
                        onChange={(e) => setSupportForm((f) => ({ ...f, question: e.target.value }))}
                        placeholder="Describe your issue or question (e.g. cannot receive OTP, account locked, access request)..."
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '0.6rem 0.85rem 0.6rem 2.25rem',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.88rem',
                          outline: 'none',
                          resize: 'vertical',
                          color: '#0f172a',
                          fontFamily: 'inherit',
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.15rem' }}>
                    <button
                      type="button"
                      disabled={supportLoading}
                      onClick={() => setSupportOpen(false)}
                      style={{
                        background: '#f1f5f9',
                        border: '1px solid #e2e8f0',
                        color: '#475569',
                        borderRadius: '10px',
                        padding: '0.58rem 1rem',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={supportLoading}
                      style={{
                        background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                        border: 'none',
                        color: '#ffffff',
                        borderRadius: '10px',
                        padding: '0.58rem 1.15rem',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        cursor: supportLoading ? 'not-allowed' : 'pointer',
                        opacity: supportLoading ? 0.75 : 1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                      }}
                    >
                      {supportLoading ? 'Sending…' : 'Start Support Chat'}
                      {!supportLoading && <ArrowRight size={15} />}
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', height: '440px', maxHeight: '72dvh' }}>
                  {/* Lookup bar */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      loadSupportChat();
                    }}
                    style={{
                      padding: '0.75rem 1rem',
                      borderBottom: '1px solid #e2e8f0',
                      background: '#f8fafc',
                      display: 'flex',
                      gap: '0.5rem',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ position: 'relative', flex: 1 }}>
                      <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        value={chatContact}
                        onChange={(e) => setChatContact(e.target.value)}
                        placeholder="Phone number or email..."
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '0.46rem 0.7rem 0.46rem 2rem',
                          borderRadius: '9px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.82rem',
                          outline: 'none',
                          background: '#ffffff',
                          color: '#0f172a',
                        }}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={chatLoading}
                      style={{
                        background: '#1d4ed8',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '9px',
                        padding: '0.48rem 0.85rem',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {chatLoading ? 'Checking…' : 'Check Replies'}
                    </button>
                    {activeTicket && (
                      <button
                        type="button"
                        title="Refresh chat"
                        onClick={() => loadSupportChat(chatContact)}
                        style={{
                          background: '#ffffff',
                          color: '#475569',
                          border: '1px solid #cbd5e1',
                          borderRadius: '9px',
                          padding: '0.45rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <RefreshCw size={14} />
                      </button>
                    )}
                  </form>

                  {/* Ticket selector if multiple */}
                  {chatTickets.length > 1 && (
                    <div style={{ padding: '0.45rem 1rem', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '0.4rem', overflowX: 'auto', background: '#ffffff' }}>
                      {chatTickets.map((t, idx) => (
                        <button
                          key={t._id}
                          type="button"
                          onClick={() => setActiveTicketId(t._id)}
                          style={{
                            padding: '0.28rem 0.65rem',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            border: t._id === activeTicket?._id ? '1px solid #2563eb' : '1px solid #cbd5e1',
                            background: t._id === activeTicket?._id ? '#eff6ff' : '#ffffff',
                            color: t._id === activeTicket?._id ? '#1d4ed8' : '#475569',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Ticket #{chatTickets.length - idx} · {t.status === 'resolved' ? 'Resolved' : t.status === 'in_progress' ? 'In Progress' : 'Open'}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Chat messages area */}
                  <div style={{ flex: 1, overflowY: 'auto', padding: '0.9rem 1rem', background: '#f1f5f9', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {supportSuccess && (
                      <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', borderRadius: '10px', padding: '0.55rem 0.75rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <CheckCircle2 size={15} /> {supportSuccess}
                      </div>
                    )}
                    {chatError && (
                      <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '10px', padding: '0.55rem 0.75rem', fontSize: '0.78rem' }}>
                        {chatError}
                      </div>
                    )}

                    {!activeTicket ? (
                      <div style={{ margin: 'auto', textAlign: 'center', color: '#64748b', fontSize: '0.84rem', padding: '1.5rem 1rem' }}>
                        <Headphones size={28} style={{ color: '#94a3b8', marginBottom: '0.5rem' }} />
                        <p style={{ margin: '0 0 0.35rem', fontWeight: 600, color: '#334155' }}>
                          View Support Replies
                        </p>
                        <p style={{ margin: 0, fontSize: '0.78rem' }}>
                          Enter the phone number or email you used to submit your question above, then click <strong>Check Replies</strong>.
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Status banner */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: '#475569', padding: '0 0.15rem' }}>
                          <span>Ticket for <strong>{activeTicket.name}</strong></span>
                          {activeMeta && (
                            <span style={{ background: activeMeta.bg, color: activeMeta.color, padding: '0.18rem 0.55rem', borderRadius: '999px', fontWeight: 700 }}>
                              {activeMeta.label}
                            </span>
                          )}
                        </div>

                        {/* Welcome bot bubble */}
                        <div style={{ alignSelf: 'flex-start', maxWidth: '85%', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px 12px 12px 4px', padding: '0.55rem 0.8rem', fontSize: '0.8rem', color: '#334155' }}>
                          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#1d4ed8', marginBottom: '0.2rem' }}>
                            Baba Roti Assistant
                          </div>
                          Your request has been received. Our Admin &amp; Tech team replies here in real time.
                        </div>

                        {(activeTicket.messages || []).map((m, idx) => {
                          const isUser = m.sender === 'user';
                          return (
                            <div
                              key={m._id || idx}
                              style={{
                                alignSelf: isUser ? 'flex-end' : 'flex-start',
                                maxWidth: '85%',
                                background: isUser ? 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)' : '#ffffff',
                                color: isUser ? '#ffffff' : '#0f172a',
                                border: isUser ? 'none' : '1px solid #cbd5e1',
                                borderRadius: isUser ? '12px 12px 4px 12px' : '12px 12px 12px 4px',
                                padding: '0.6rem 0.85rem',
                                boxShadow: '0 1px 2px rgba(15,23,42,0.06)',
                              }}
                            >
                              <div style={{ fontSize: '0.68rem', fontWeight: 700, opacity: isUser ? 0.85 : 1, color: isUser ? '#dbeafe' : '#059669', marginBottom: '0.2rem' }}>
                                {isUser ? (m.senderName || 'You') : `${m.senderName || 'Support Team'} (Support)`}
                              </div>
                              <div style={{ fontSize: '0.84rem', whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>
                                {m.text}
                              </div>
                              <div style={{ fontSize: '0.65rem', opacity: 0.7, marginTop: '0.25rem', textAlign: 'right' }}>
                                {m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                              </div>
                            </div>
                          );
                        })}
                        <div ref={chatEndRef} />
                      </>
                    )}
                  </div>

                  {/* Reply bar */}
                  {activeTicket && (
                    <form
                      onSubmit={handleChatReply}
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderTop: '1px solid #e2e8f0',
                        background: '#ffffff',
                        display: 'flex',
                        gap: '0.5rem',
                        alignItems: 'center',
                      }}
                    >
                      <input
                        type="text"
                        value={chatReplyText}
                        onChange={(e) => setChatReplyText(e.target.value)}
                        placeholder="Write a follow-up message..."
                        disabled={chatSending}
                        style={{
                          flex: 1,
                          padding: '0.55rem 0.8rem',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.84rem',
                          outline: 'none',
                          color: '#0f172a',
                        }}
                      />
                      <button
                        type="submit"
                        disabled={chatSending || !chatReplyText.trim()}
                        style={{
                          background: '#1d4ed8',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '10px',
                          padding: '0.55rem 0.85rem',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          cursor: chatSending || !chatReplyText.trim() ? 'not-allowed' : 'pointer',
                          opacity: chatSending || !chatReplyText.trim() ? 0.6 : 1,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                        }}
                      >
                        <Send size={14} /> Send
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </>
  );
}
