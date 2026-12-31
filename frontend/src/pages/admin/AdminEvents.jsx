import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { adminListEvents, adminSaveEvent, adminDeleteEvent } from '../../lib/api';
import { useAdminAuth } from '../../components/admin/AdminAuthContext';
import ImageUploader from '../../components/admin/ImageUploader';
import './AdminStudio.css';

const blank = {
    name: '', slug: '', couple_names: '', event_date: '', venue: '', cover_image_url: '', welcome_message: '',
    is_active: true, upload_enabled: true, require_approval: true, gallery_public: true,
    max_photos_per_guest: 25, max_total_uploads: 300, max_file_mb: 15, expires_at: '',
};

const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-');
const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

export function eventLink(slug, code) {
    return `${window.location.origin}/e/${slug}${code ? `?code=${encodeURIComponent(code)}` : ''}`;
}

function QrCard({ event, onClose }) {
    const [qr, setQr] = useState('');
    const link = eventLink(event.slug, event.access_code);
    useEffect(() => { QRCode.toDataURL(link, { width: 640, margin: 2 }).then(setQr); }, [link]);
    const printCard = () => {
        const w = window.open('', '_blank', 'width=600,height=800');
        if (!w) return;
        w.document.write(`<html><head><title>${event.couple_names || event.name}</title><style>
            body{font-family:Georgia,serif;text-align:center;padding:60px 40px;color:#111}
            h1{font-weight:400;font-size:34px;margin:0 0 8px} p{color:#555;font-size:16px;line-height:1.5}
            img{width:320px;margin:28px auto;display:block} .code{font-family:monospace;font-size:22px;letter-spacing:4px;border:1px solid #ccc;display:inline-block;padding:10px 18px;border-radius:10px}
            </style></head><body><p style="letter-spacing:.3em;text-transform:uppercase;font-size:12px">Share your photos</p>
            <h1>${event.couple_names || event.name}</h1><p>Scan with your phone camera to add your photos to our album.</p>
            <img src="${qr}"/><p>Event code</p><div class="code">${event.access_code}</div>
            <script>window.onload=()=>window.print()</script></body></html>`);
        w.document.close();
    };
    return (
        <div className="adm-modal-backdrop" onClick={onClose}>
            <div className="adm-modal adm-qr-modal" onClick={(e) => e.stopPropagation()}>
                <h2 className="adm-modal-title">QR code for guests</h2>
                <p className="adm-muted-text">Put this on tables, the welcome sign or the invitation. Guests scan it and upload, with no app or account.</p>
                {qr && <img src={qr} alt="Guest upload QR code" className="adm-qr-img" />}
                <div className="adm-code-pill">Event code: <b>{event.access_code || 'not set'}</b></div>
                <input className="adm-input" readOnly value={link} onFocus={(e) => e.target.select()} />
                <div className="adm-modal-actions">
                    <button className="adm-btn adm-btn-ghost" onClick={() => navigator.clipboard?.writeText(link)}>Copy link</button>
                    {qr && <a className="adm-btn adm-btn-ghost" href={qr} download={`${event.slug}-qr.png`}>Download PNG</a>}
                    <button className="adm-btn adm-btn-primary" onClick={printCard}>Print table card</button>
                </div>
            </div>
        </div>
    );
}

export default function AdminEvents() {
    const { token, isDemo } = useAdminAuth();
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [editing, setEditing] = useState(null); // { id, form, code }
    const [saving, setSaving] = useState(false);
    const [qrFor, setQrFor] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);

    const load = () => {
        setLoading(true);
        adminListEvents().then(setEvents).catch((e) => setError(e.message)).finally(() => setLoading(false));
    };
    useEffect(load, []);

    const openNew = () => setEditing({ id: null, form: { ...blank }, code: makeCode() });
    const openEdit = (ev) => setEditing({
        id: ev.id,
        form: { ...blank, ...ev, event_date: ev.event_date || '', expires_at: ev.expires_at ? ev.expires_at.slice(0, 16) : '' },
        code: ev.access_code,
    });
    const setField = (k, v) => setEditing((e) => {
        const form = { ...e.form, [k]: v };
        if (k === 'name' && !e.id) form.slug = slugify(v);
        return { ...e, form };
    });

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError('');
        try {
            const f = editing.form;
            await adminSaveEvent(editing.id, {
                ...f,
                max_photos_per_guest: Number(f.max_photos_per_guest),
                max_total_uploads: Number(f.max_total_uploads),
                max_file_mb: Number(f.max_file_mb),
                expires_at: f.expires_at ? new Date(f.expires_at).toISOString() : '',
            }, editing.code);
            setEditing(null);
            load();
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const remove = async (id) => {
        try { await adminDeleteEvent(id); setConfirmDelete(null); load(); } catch (err) { setError(err.message); }
    };

    return (
        <div>
            <div className="adm-page-header">
                <div>
                    <h1 className="adm-page-title">Guest uploads</h1>
                    <p className="adm-muted-text">Create an event, print its QR code, and guests share their photos from their phones. You approve what appears.</p>
                </div>
                <button className="adm-btn adm-btn-primary" onClick={openNew}>+ New event</button>
            </div>
            {error && <div className="adm-error">{error}</div>}
            {isDemo && <div className="adm-demo-note">Demo dashboard: you can open everything, but changes aren't saved.</div>}

            {loading ? <p className="adm-loading-text">Loading events...</p> : events.length === 0 ? (
                <div className="adm-card adm-empty-state">
                    <p>No events yet. Create one for the next wedding and print its QR code for the tables.</p>
                    <button className="adm-btn adm-btn-primary" style={{ marginTop: 16 }} onClick={openNew}>Create the first event</button>
                </div>
            ) : (
                <div className="adm-event-grid">
                    {events.map((ev) => (
                        <div key={ev.id} className="adm-card adm-event-card">
                            <div className="adm-event-cover" style={{ backgroundImage: ev.cover_image_url ? `url(${ev.cover_image_url})` : undefined }}>
                                <span className={`adm-badge ${ev.is_active && ev.upload_enabled ? 'adm-badge-published' : 'adm-badge-draft'}`}>
                                    {!ev.is_active ? 'Hidden' : ev.upload_enabled ? 'Uploads open' : 'Uploads closed'}
                                </span>
                            </div>
                            <div className="adm-event-body">
                                <h3>{ev.couple_names || ev.name}</h3>
                                <p className="adm-muted-text">{[ev.event_date, ev.venue].filter(Boolean).join(' · ') || ev.name}</p>
                                <div className="adm-event-counts">
                                    <Link to={`/admin/events/${ev.id}?tab=pending`} className={ev.counts.pending ? 'adm-count-hot' : ''}><b>{ev.counts.pending}</b> waiting</Link>
                                    <Link to={`/admin/events/${ev.id}?tab=approved`}><b>{ev.counts.approved}</b> approved</Link>
                                </div>
                                <div className="adm-event-actions">
                                    <Link className="adm-btn adm-btn-primary" to={`/admin/events/${ev.id}`}>Review photos</Link>
                                    <button className="adm-btn adm-btn-ghost" onClick={() => setQrFor(ev)}>QR code</button>
                                    <a className="adm-btn adm-btn-ghost" href={`/e/${ev.slug}/live?code=${encodeURIComponent(ev.access_code)}`} target="_blank" rel="noreferrer">Live slideshow</a>
                                    <button className="adm-btn adm-btn-ghost" onClick={() => openEdit(ev)}>Edit</button>
                                    {confirmDelete === ev.id ? (
                                        <>
                                            <button className="adm-btn adm-btn-danger" onClick={() => remove(ev.id)}>Delete event and photos</button>
                                            <button className="adm-btn adm-btn-ghost" onClick={() => setConfirmDelete(null)}>Cancel</button>
                                        </>
                                    ) : <button className="adm-btn adm-btn-danger" onClick={() => setConfirmDelete(ev.id)}>Delete</button>}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {qrFor && <QrCard event={qrFor} onClose={() => setQrFor(null)} />}

            {editing && (
                <div className="adm-modal-backdrop" onClick={() => setEditing(null)}>
                    <form className="adm-modal adm-modal-wide" onClick={(e) => e.stopPropagation()} onSubmit={save}>
                        <h2 className="adm-modal-title">{editing.id ? 'Edit event' : 'New guest upload event'}</h2>
                        <div className="adm-form-grid">
                            <div className="adm-field"><label className="adm-label">Event name *</label>
                                <input className="adm-input" required value={editing.form.name} onChange={(e) => setField('name', e.target.value)} placeholder="Wedding reception" /></div>
                            <div className="adm-field"><label className="adm-label">Couple names</label>
                                <input className="adm-input" value={editing.form.couple_names} onChange={(e) => setField('couple_names', e.target.value)} placeholder="Nimesha & Kasun" /></div>
                            <div className="adm-field"><label className="adm-label">Page address *</label>
                                <input className="adm-input" required pattern="[a-z0-9-]+" value={editing.form.slug} onChange={(e) => setField('slug', slugify(e.target.value))} />
                                <span className="adm-field-hint">/e/{editing.form.slug || 'your-event'}</span></div>
                            <div className="adm-field"><label className="adm-label">Event code *</label>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <input className="adm-input" required minLength={4} value={editing.code} onChange={(e) => setEditing((x) => ({ ...x, code: e.target.value.toUpperCase() }))} />
                                    <button type="button" className="adm-btn adm-btn-ghost" onClick={() => setEditing((x) => ({ ...x, code: makeCode() }))}>New</button>
                                </div>
                                <span className="adm-field-hint">Guests need this code, so strangers can't upload.</span></div>
                            <div className="adm-field"><label className="adm-label">Date</label>
                                <input className="adm-input" type="date" value={editing.form.event_date} onChange={(e) => setField('event_date', e.target.value)} /></div>
                            <div className="adm-field"><label className="adm-label">Venue</label>
                                <input className="adm-input" value={editing.form.venue} onChange={(e) => setField('venue', e.target.value)} /></div>
                        </div>
                        <div className="adm-field"><label className="adm-label">Welcome message</label>
                            <textarea className="adm-textarea" rows={2} value={editing.form.welcome_message} onChange={(e) => setField('welcome_message', e.target.value)} placeholder="Thank you for celebrating with us. Share the moments you captured!" /></div>
                        <div className="adm-field"><label className="adm-label">Cover photo</label>
                            <ImageUploader key={editing.form.cover_image_url || 'none'} token={token} initialUrl={editing.form.cover_image_url} onUploaded={(url) => setField('cover_image_url', url)} /></div>

                        <div className="adm-form-grid">
                            {[
                                ['upload_enabled', 'Uploads open', 'Guests can add photos now'],
                                ['require_approval', 'Approve before showing', 'New photos wait for your review'],
                                ['gallery_public', 'Show guest gallery', 'Approved photos appear on the event page'],
                                ['is_active', 'Event page visible', 'Turn off to hide the page'],
                            ].map(([k, label, sub]) => (
                                <div key={k} className="adm-toggle-row">
                                    <div><div className="adm-toggle-label">{label}</div><div className="adm-toggle-sub">{sub}</div></div>
                                    <label className="adm-toggle"><input type="checkbox" checked={!!editing.form[k]} onChange={(e) => setField(k, e.target.checked)} /><span className="adm-toggle-slider" /></label>
                                </div>
                            ))}
                        </div>

                        <div className="adm-form-grid adm-form-grid-4">
                            <div className="adm-field"><label className="adm-label">Photos per guest</label>
                                <input className="adm-input" type="number" min={1} max={500} value={editing.form.max_photos_per_guest} onChange={(e) => setField('max_photos_per_guest', e.target.value)} /></div>
                            <div className="adm-field"><label className="adm-label">Album limit</label>
                                <input className="adm-input" type="number" min={1} max={5000} value={editing.form.max_total_uploads} onChange={(e) => setField('max_total_uploads', e.target.value)} /></div>
                            <div className="adm-field"><label className="adm-label">Max MB per photo</label>
                                <input className="adm-input" type="number" min={1} max={50} value={editing.form.max_file_mb} onChange={(e) => setField('max_file_mb', e.target.value)} /></div>
                            <div className="adm-field"><label className="adm-label">Close uploads at</label>
                                <input className="adm-input" type="datetime-local" value={editing.form.expires_at} onChange={(e) => setField('expires_at', e.target.value)} /></div>
                        </div>

                        <div className="adm-modal-actions">
                            <button type="button" className="adm-btn adm-btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
                            <button type="submit" className="adm-btn adm-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save event'}</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
