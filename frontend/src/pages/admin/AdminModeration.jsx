import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { adminListEvents, adminListGuestUploads, adminSetGuestUploadStatus, adminDeleteGuestUploads, adminToggleGuestFavorite } from '../../lib/api';
import { useAdminAuth } from '../../components/admin/AdminAuthContext';
import Lightbox, { downloadPhoto } from '../../components/studio/Lightbox';
import './AdminStudio.css';

const TABS = [['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Hidden']];

export default function AdminModeration() {
    const { id } = useParams();
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') || 'pending';
    const { isDemo } = useAdminAuth();
    const [event, setEvent] = useState(null);
    const [rows, setRows] = useState([]);
    const [selected, setSelected] = useState(new Set());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [viewer, setViewer] = useState(null);

    const load = useCallback(() => {
        setLoading(true);
        setSelected(new Set());
        Promise.all([adminListEvents(), adminListGuestUploads(id, tab)])
            .then(([events, uploads]) => { setEvent(events.find((e) => e.id === id) || null); setRows(uploads); })
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
    }, [id, tab]);
    useEffect(load, [load]);

    const toggle = (rid) => setSelected((s) => { const n = new Set(s); n.has(rid) ? n.delete(rid) : n.add(rid); return n; });
    const act = async (status, ids = [...selected]) => {
        if (!ids.length) return;
        try { await adminSetGuestUploadStatus(ids, status); load(); } catch (e) { setError(e.message); }
    };
    const remove = async (list = rows.filter((r) => selected.has(r.id))) => {
        if (!list.length || !window.confirm(`Delete ${list.length} photo${list.length === 1 ? '' : 's'} for good?`)) return;
        try { await adminDeleteGuestUploads(list); load(); } catch (e) { setError(e.message); }
    };
    const fav = async (r) => {
        try { await adminToggleGuestFavorite(r.id, !r.is_favorite); setRows((x) => x.map((y) => (y.id === r.id ? { ...y, is_favorite: !r.is_favorite } : y))); } catch (e) { setError(e.message); }
    };

    return (
        <div>
            <div className="adm-page-header">
                <div>
                    <Link to="/admin/events" className="adm-breadcrumb-back">‹ Guest uploads</Link>
                    <h1 className="adm-page-title">{event ? event.couple_names || event.name : 'Event photos'}</h1>
                    {event && <p className="adm-muted-text">{event.counts.pending} waiting · {event.counts.approved} approved · {event.counts.rejected} hidden</p>}
                </div>
                {event && <a className="adm-btn adm-btn-ghost" href={`/e/${event.slug}`} target="_blank" rel="noreferrer">Open guest page</a>}
            </div>
            {error && <div className="adm-error">{error}</div>}
            {isDemo && <div className="adm-demo-note">Demo dashboard: buttons show how review works, but nothing is saved.</div>}

            <div className="adm-tabs">
                {TABS.map(([k, label]) => (
                    <button key={k} className={`adm-tab ${tab === k ? 'active' : ''}`} onClick={() => setParams({ tab: k })}>{label}</button>
                ))}
            </div>

            {rows.length > 0 && (
                <div className="adm-bulkbar">
                    <label className="adm-check"><input type="checkbox" checked={selected.size === rows.length} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /> Select all</label>
                    <span className="adm-muted-text">{selected.size} selected</span>
                    <div className="adm-bulk-actions">
                        {tab !== 'approved' && <button className="adm-btn adm-btn-primary" disabled={!selected.size} onClick={() => act('approved')}>Approve</button>}
                        {tab !== 'rejected' && <button className="adm-btn adm-btn-ghost" disabled={!selected.size} onClick={() => act('rejected')}>Hide</button>}
                        {tab === 'pending' && <button className="adm-btn adm-btn-ghost" onClick={() => act('approved', rows.map((r) => r.id))}>Approve all {rows.length}</button>}
                        <button className="adm-btn adm-btn-danger" disabled={!selected.size} onClick={() => remove()}>Delete</button>
                    </div>
                </div>
            )}

            {loading ? <p className="adm-loading-text">Loading photos...</p> : rows.length === 0 ? (
                <div className="adm-card adm-empty-state"><p>{tab === 'pending' ? 'Nothing waiting. New guest photos will show up here.' : 'No photos here yet.'}</p></div>
            ) : (
                <div className="adm-mod-grid">
                    {rows.map((r, i) => (
                        <div key={r.id} className={`adm-mod-tile ${selected.has(r.id) ? 'selected' : ''}`}>
                            <img src={r.url} alt={r.guest_name ? `From ${r.guest_name}` : 'Guest photo'} loading="lazy" onClick={() => setViewer(i)} />
                            <label className="adm-mod-check"><input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} aria-label="Select photo" /></label>
                            <button className={`adm-mod-fav ${r.is_favorite ? 'on' : ''}`} onClick={() => fav(r)} aria-label="Mark as favourite">{r.is_favorite ? '★' : '☆'}</button>
                            <div className="adm-mod-meta">
                                <span>{r.guest_name || 'Guest'}</span>
                                <span>{new Date(r.created_at).toLocaleString(undefined, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</span>
                            </div>
                            {r.message && <div className="adm-mod-msg">“{r.message}”</div>}
                            <div className="adm-mod-actions">
                                {r.status !== 'approved' && <button onClick={() => act('approved', [r.id])}>Approve</button>}
                                {r.status !== 'rejected' && <button onClick={() => act('rejected', [r.id])}>Hide</button>}
                                <button onClick={() => downloadPhoto(r.url)}>Download</button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
            <Lightbox photos={rows} index={viewer} onClose={() => setViewer(null)} onIndex={setViewer}
                caption={(p) => [p.guest_name, p.message].filter(Boolean).join(' · ')}
                actions={(p) => (
                    <>
                        {p.status !== 'approved' && <button className="st-icon-btn" onClick={() => act('approved', [p.id])} aria-label="Approve">✓</button>}
                        {p.status !== 'rejected' && <button className="st-icon-btn" onClick={() => act('rejected', [p.id])} aria-label="Hide">⦸</button>}
                    </>
                )} />
        </div>
    );
}
