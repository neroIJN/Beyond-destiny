import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { adminLogin, adminRequestAccess } from '../../lib/api';
import { useAdminAuth } from '../../components/admin/AdminAuthContext';
import './AdminLogin.css';

export default function AdminLogin() {
    const { login, enterDemo } = useAdminAuth();
    const navigate = useNavigate();
    const [mode, setMode] = useState('signin'); // signin | request
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setNotice('');
        try {
            if (mode === 'signin') {
                const data = await adminLogin(email, password);
                login(data.token);
                navigate('/admin', { replace: true });
            } else {
                const res = await adminRequestAccess(email, password);
                setNotice(res.message);
                setMode('signin');
                setPassword('');
            }
        } catch (err) {
            setError(err.message || 'Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const openDemo = () => {
        enterDemo();
        navigate('/admin', { replace: true });
    };

    return (
        <div className="adm-login-page">
            <div className="adm-login-card">
                <div className="adm-login-logo">
                    <span className="adm-login-logo-text">captured</span>
                    <span className="adm-login-logo-sub">moments</span>
                </div>

                <h1 className="adm-login-title">{mode === 'signin' ? 'Admin Login' : 'Create an admin account'}</h1>
                <p className="adm-login-sub">
                    {mode === 'signin'
                        ? 'Sign in to manage albums, client galleries and guest uploads'
                        : 'After you confirm your email, the site owner can give you access'}
                </p>

                {error && <div className="adm-login-error">{error}</div>}
                {notice && <div className="adm-login-notice">{notice}</div>}

                <form onSubmit={handleSubmit} className="adm-login-form">
                    <div className="adm-login-field">
                        <label className="adm-login-label" htmlFor="adm-email">Email</label>
                        <input id="adm-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                            placeholder="your@email.com" required autoFocus autoComplete="email" className="adm-login-input" />
                    </div>

                    <div className="adm-login-field">
                        <label className="adm-login-label" htmlFor="adm-password">Password</label>
                        <input id="adm-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••" required minLength={8}
                            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} className="adm-login-input" />
                    </div>

                    <button type="submit" disabled={loading} className="btn-accent" style={{ marginTop: '1.5rem', width: '100%' }}>
                        {loading ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create account'}
                    </button>
                </form>

                <div className="adm-login-alt">
                    {mode === 'signin' ? (
                        <button type="button" className="adm-login-link" onClick={() => { setMode('request'); setError(''); }}>
                            New team member? Create an account
                        </button>
                    ) : (
                        <button type="button" className="adm-login-link" onClick={() => { setMode('signin'); setError(''); }}>
                            Already have an account? Sign in
                        </button>
                    )}
                </div>

                <div className="adm-login-demo">
                    <span>Just looking around?</span>
                    <button type="button" className="adm-login-demo-btn" onClick={openDemo}>Explore the demo dashboard</button>
                    <small>Read-only. Nothing you change is saved.</small>
                </div>

                <Link to="/" className="adm-login-back">← Back to the website</Link>
            </div>
        </div>
    );
}
