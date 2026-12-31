import React, { useEffect, useState } from 'react';
import { adminListStaff, adminGrantRole, adminRevokeRole } from '../../lib/api';
import { useAdminAuth } from '../../components/admin/AdminAuthContext';
import './AdminStudio.css';

export default function AdminTeamAccess() {
    const { isOwner, isDemo, email: myEmail } = useAdminAuth();
    const [staff, setStaff] = useState([]);
    const [email, setEmail] = useState('');
    const [role, setRole] = useState('editor');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const load = () => adminListStaff().then(setStaff).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);

    const add = async (e) => {
        e.preventDefault();
        setError(''); setNotice('');
        try { await adminGrantRole(email, role); setNotice(`${email} can now sign in as ${role === 'owner' ? 'an owner' : 'an editor'}.`); setEmail(''); load(); }
        catch (err) { setError(err.message); }
    };
    const remove = async (s) => {
        if (!window.confirm(`Remove ${s.email}'s access to this site?`)) return;
        try { await adminRevokeRole(s.user_id); load(); } catch (err) { setError(err.message); }
    };

    return (
        <div>
            <div className="adm-page-header">
                <div>
                    <h1 className="adm-page-title">Team access</h1>
                    <p className="adm-muted-text">Owners manage everything, including who has access. Editors manage albums, galleries, guest photos and inquiries.</p>
                </div>
            </div>
            {error && <div className="adm-error">{error}</div>}
            {notice && <div className="adm-success">{notice}</div>}
            {isDemo && <div className="adm-demo-note">Demo dashboard: this shows how roles work, but nothing is saved.</div>}

            <div className="adm-card">
                <table className="adm-table">
                    <thead><tr><th>Email</th><th>Role</th><th>Scope</th><th /></tr></thead>
                    <tbody>
                        {staff.map((s) => (
                            <tr key={`${s.user_id}-${s.site}`}>
                                <td>{s.email}{s.email === myEmail && <span className="adm-you"> (you)</span>}</td>
                                <td><span className={`adm-role adm-role-${s.role}`}>{s.role}</span></td>
                                <td className="adm-muted-text">{s.site === '*' ? 'All sites' : 'This site'}</td>
                                <td style={{ textAlign: 'right' }}>
                                    {isOwner && s.site !== '*' && s.email !== myEmail && <button className="adm-btn adm-btn-ghost" onClick={() => remove(s)}>Remove</button>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {(isOwner || isDemo) && (
                <form className="adm-card" style={{ marginTop: 20 }} onSubmit={add}>
                    <h2 className="adm-editor-section-title">Add a team member</h2>
                    <p className="adm-muted-text" style={{ marginBottom: 14 }}>They first create an account on the admin sign-in page, then you add their email here.</p>
                    <div className="adm-form-grid">
                        <div className="adm-field"><label className="adm-label">Email</label>
                            <input className="adm-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                        <div className="adm-field"><label className="adm-label">Role</label>
                            <select className="adm-select" value={role} onChange={(e) => setRole(e.target.value)}>
                                <option value="editor">Editor</option><option value="owner">Owner</option>
                            </select></div>
                    </div>
                    <button className="adm-btn adm-btn-primary" type="submit">Give access</button>
                </form>
            )}
        </div>
    );
}
