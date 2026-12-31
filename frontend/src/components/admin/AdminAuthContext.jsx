import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, SITE } from '../../lib/supabase';
import { DEMO_KEY, adminLogout, adminMyRole } from '../../lib/api';

const AdminAuthContext = createContext(null);

// Session comes from Supabase Auth. `role` is owner | editor | demo | null.
export function AdminAuthProvider({ children }) {
    const [token, setToken] = useState('');
    const [role, setRole] = useState(null);
    const [ready, setReady] = useState(false);
    const [email, setEmail] = useState('');
    const navigate = useNavigate();

    const refresh = useCallback(async () => {
        if (localStorage.getItem(DEMO_KEY) === '1') {
            setToken('demo'); setRole('demo'); setEmail('Demo visitor'); setReady(true);
            return;
        }
        const { data } = await supabase.auth.getSession();
        const session = data.session;
        if (!session) { setToken(''); setRole(null); setEmail(''); setReady(true); return; }
        try {
            const r = await adminMyRole();
            setRole(r || null);
            setToken(r ? session.access_token : '');
            setEmail(session.user.email || '');
        } catch {
            setRole(null); setToken('');
        }
        setReady(true);
    }, []);

    useEffect(() => {
        refresh();
        const { data: sub } = supabase.auth.onAuthStateChange(() => { refresh(); });
        return () => sub.subscription.unsubscribe();
    }, [refresh]);

    const login = useCallback(() => { refresh(); }, [refresh]);

    const enterDemo = useCallback(() => {
        localStorage.setItem(DEMO_KEY, '1');
        refresh();
    }, [refresh]);

    const logout = useCallback(async () => {
        await adminLogout();
        setToken(''); setRole(null);
        navigate('/admin/login');
    }, [navigate]);

    return (
        <AdminAuthContext.Provider value={{ token, role, email, ready, site: SITE, isDemo: role === 'demo', isOwner: role === 'owner', login, logout, enterDemo }}>
            {children}
        </AdminAuthContext.Provider>
    );
}

export function useAdminAuth() {
    const ctx = useContext(AdminAuthContext);
    if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
    return ctx;
}
