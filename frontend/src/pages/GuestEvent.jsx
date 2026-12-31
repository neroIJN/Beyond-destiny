import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchEvent, verifyEventCode, uploadGuestPhoto, fetchApprovedGuestPhotos, fetchEventStats } from '../lib/api';
import Lightbox from '../components/studio/Lightbox';
import '../components/studio/studio.css';

// Wedding guests open this page from the QR code on their table, enter their
// name and share photos straight from their phone. No app or account needed.
export default function GuestEvent() {
    const { slug } = useParams();
    const [params] = useSearchParams();
    const [event, setEvent] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [step, setStep] = useState(1);
    const [code, setCode] = useState(params.get('code') || sessionStorage.getItem(`event-code-${slug}`) || '');
    const [name, setName] = useState(() => localStorage.getItem('guest-name') || '');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [queue, setQueue] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [summary, setSummary] = useState(null);
    const [wall, setWall] = useState([]);
    const [stats, setStats] = useState(null);
    const [viewer, setViewer] = useState(null);
    const [drag, setDrag] = useState(false);
    const inputRef = useRef(null);

    useEffect(() => {
        fetchEvent(slug).then(setEvent).catch((e) => setLoadError(e.message));
    }, [slug]);

    const refreshWall = useCallback(() => {
        if (!event) return;
        if (event.gallery_public) fetchApprovedGuestPhotos(event.id).then(setWall).catch(() => {});
        fetchEventStats(event.id).then(setStats).catch(() => {});
    }, [event]);

    useEffect(() => {
        refreshWall();
        const t = setInterval(refreshWall, 20000);
        return () => clearInterval(t);
    }, [refreshWall]);

    const start = async (e) => {
        e.preventDefault();
        setError('');
        const ok = await verifyEventCode(slug, code).catch(() => false);
        if (!ok) { setError("That event code isn't right. It's printed under the QR code."); return; }
        sessionStorage.setItem(`event-code-${slug}`, code.trim());
        localStorage.setItem('guest-name', name.trim());
        setStep(2);
    };

    const addFiles = (files) => {
        const list = Array.from(files || []).filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
        setQueue((q) => [...q, ...list.map((file) => ({
            id: crypto.randomUUID(), file, preview: URL.createObjectURL(file), progress: 0, state: 'ready', error: '',
        }))].slice(0, event?.max_photos_per_guest || 25));
        setSummary(null);
    };

    const uploadAll = async () => {
        setUploading(true);
        setError('');
        let sent = 0;
        const pending = queue.filter((q) => q.state === 'ready' || q.state === 'error');
        const update = (id, patch) => setQueue((q) => q.map((x) => (x.id === id ? { ...x, ...patch } : x)));
        let index = 0;
        const worker = async () => {
            while (index < pending.length) {
                const item = pending[index++];
                update(item.id, { state: 'uploading', progress: 0, error: '' });
                try {
                    await uploadGuestPhoto({
                        slug, code: code.trim(), guestName: name.trim(), message: message.trim(), file: item.file,
                        onProgress: (p) => update(item.id, { progress: p }),
                    });
                    update(item.id, { state: 'done', progress: 1 });
                    sent += 1;
                } catch (err) {
                    update(item.id, { state: 'error', error: err.message });
                }
            }
        };
        await Promise.all([worker(), worker()]);
        setUploading(false);
        setSummary({ sent, approval: event.require_approval });
        refreshWall();
    };

    if (loadError) {
        return <main className="st-page"><div className="st-narrow" style={{ textAlign: 'center' }}><h1 className="st-title">Event not found</h1><p className="st-sub">{loadError}</p><Link to="/" className="st-btn" style={{ marginTop: 20 }}>Visit the website</Link></div></main>;
    }
    if (!event) return <main className="st-page"><p className="st-empty">Loading…</p></main>;

    const closed = !event.upload_enabled || (event.expires_at && new Date(event.expires_at) < new Date());
    const dateText = event.event_date && new Date(event.event_date).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    const doneCount = queue.filter((q) => q.state === 'done').length;

    return (
        <main>
            <section className="st-event-hero">
                {event.cover_image_url && <div className="st-event-hero-bg" style={{ backgroundImage: `url(${event.cover_image_url})` }} />}
                <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9 }}>
                    <div className="st-eyebrow">{[dateText, event.venue].filter(Boolean).join(' · ') || 'Share the moment'}</div>
                    <h1 className="st-title">{event.couple_names || event.name}</h1>
                    <p className="st-sub">{event.welcome_message || 'Help us remember the day. Share the photos you took.'}</p>
                </motion.div>
            </section>

            <div className="st-event-body">
                <div className="st-narrow">
                    <div className="st-card">
                        {closed ? (
                            <div style={{ textAlign: 'center' }}>
                                <h2 className="st-section-title">Uploads are closed</h2>
                                <p className="st-sub">Thank you for being part of the day. You can still enjoy the photos below.</p>
                            </div>
                        ) : (
                            <>
                                <div className="st-steps"><span className={`st-step-dot ${step >= 1 ? 'active' : ''}`} /><span className={`st-step-dot ${step >= 2 ? 'active' : ''}`} /></div>
                                <AnimatePresence mode="wait">
                                    {step === 1 ? (
                                        <motion.form key="s1" onSubmit={start} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
                                            <h2 className="st-section-title">Share your photos</h2>
                                            <p className="st-sub" style={{ textAlign: 'center', marginBottom: 20 }}>No app, no sign-up. It takes a few seconds.</p>
                                            {error && <div className="st-error">{error}</div>}
                                            <div className="st-field">
                                                <label htmlFor="ge-name">Your name</label>
                                                <input id="ge-name" className="st-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="So the couple knows who took it" maxLength={80} />
                                            </div>
                                            <div className="st-field">
                                                <label htmlFor="ge-code">Event code</label>
                                                <input id="ge-code" className="st-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Printed under the QR code" required autoComplete="off" />
                                            </div>
                                            <button className="st-btn st-btn-full" type="submit">Continue</button>
                                        </motion.form>
                                    ) : (
                                        <motion.div key="s2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
                                            {summary && (
                                                <div className="st-ok">
                                                    {summary.sent > 0
                                                        ? `Thank you${name ? `, ${name.split(' ')[0]}` : ''}! ${summary.sent} photo${summary.sent === 1 ? '' : 's'} shared${summary.approval ? '. They appear once the couple approves them.' : '.'}`
                                                        : 'Nothing was uploaded. Check the messages on the photos below.'}
                                                </div>
                                            )}
                                            <div className={`st-drop ${drag ? 'drag' : ''}`} onClick={() => inputRef.current?.click()}
                                                onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                                                onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
                                                role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') inputRef.current?.click(); }}>
                                                <div className="st-drop-icon">📷</div>
                                                <p style={{ fontWeight: 600, color: 'var(--text-primary)', marginTop: 8 }}>Choose photos</p>
                                                <p className="st-sub" style={{ fontSize: '0.85rem' }}>Up to {event.max_photos_per_guest} photos, {event.max_file_mb} MB each</p>
                                            </div>
                                            <input ref={inputRef} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                                            {queue.length > 0 && (
                                                <>
                                                    <div className="st-queue">
                                                        {queue.map((q) => (
                                                            <div key={q.id} className="st-queue-item">
                                                                <img src={q.preview} alt="" />
                                                                {q.state === 'uploading' && <div className="st-queue-bar" style={{ width: `${Math.round(q.progress * 100)}%` }} />}
                                                                {q.state === 'done' && <div className="st-queue-badge">✓</div>}
                                                                {q.state === 'error' && <div className="st-queue-badge err">{q.error}</div>}
                                                                {q.state === 'ready' && !uploading && (
                                                                    <button className="st-queue-remove" onClick={() => setQueue((x) => x.filter((y) => y.id !== q.id))} aria-label="Remove photo">✕</button>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <div className="st-field">
                                                        <label htmlFor="ge-msg">A note for the couple (optional)</label>
                                                        <textarea id="ge-msg" className="st-textarea" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} />
                                                    </div>
                                                    <button className="st-btn st-btn-full" onClick={uploadAll}
                                                        disabled={uploading || !queue.some((q) => q.state === 'ready' || q.state === 'error')}>
                                                        {uploading ? `Uploading ${doneCount} of ${queue.length}…` : `Share ${queue.filter((q) => q.state !== 'done').length} photo${queue.filter((q) => q.state !== 'done').length === 1 ? '' : 's'}`}
                                                    </button>
                                                </>
                                            )}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </>
                        )}
                    </div>
                </div>

                {stats && (
                    <div className="st-stats">
                        <div className="st-stat"><b>{stats.approved}</b><span>Photos</span></div>
                        <div className="st-stat"><b>{stats.guests}</b><span>Guests sharing</span></div>
                    </div>
                )}

                {event.gallery_public && (
                    <section>
                        <h2 className="st-section-title">The day, through your eyes</h2>
                        <p className="st-sub" style={{ textAlign: 'center', marginBottom: 24 }}>New photos appear here as they're approved.</p>
                        {wall.length === 0 ? <p className="st-empty">Be the first to share a photo.</p> : (
                            <div className="st-masonry">
                                {wall.map((p, i) => (
                                    <motion.figure key={p.id} className="st-masonry-item" onClick={() => setViewer(i)}
                                        initial={{ opacity: 0, scale: 0.96 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}>
                                        <img src={p.url} alt={p.guest_name ? `Shared by ${p.guest_name}` : 'Guest photo'} loading="lazy" />
                                        {p.guest_name && <figcaption className="st-tile-caption">{p.guest_name}</figcaption>}
                                    </motion.figure>
                                ))}
                            </div>
                        )}
                    </section>
                )}
            </div>
            <Lightbox photos={wall} index={viewer} onClose={() => setViewer(null)} onIndex={setViewer}
                caption={(p) => (p.guest_name ? `Shared by ${p.guest_name}` : '')} />
        </main>
    );
}
