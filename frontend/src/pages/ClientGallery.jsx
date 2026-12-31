import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { fetchClientAlbum, toggleClientFavorite } from '../lib/api';
import Lightbox, { downloadPhoto } from '../components/studio/Lightbox';
import '../components/studio/studio.css';

// A couple's private gallery: unlock with a code, favourite photos (the
// photographer sees the picks in the admin), and download if allowed.
export default function ClientGallery() {
    const { slug } = useParams();
    const [params] = useSearchParams();
    const storedCode = params.get('code') || sessionStorage.getItem(`gallery-code-${slug}`) || '';
    const [code, setCode] = useState(storedCode);
    const [draftCode, setDraftCode] = useState(storedCode);
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all');
    const [viewer, setViewer] = useState(null);
    const [label, setLabel] = useState(() => localStorage.getItem('gallery-client-name') || '');

    const load = useCallback(async (c) => {
        setLoading(true);
        setError('');
        try {
            const res = await fetchClientAlbum(slug, c);
            setData(res);
            sessionStorage.setItem(`gallery-code-${slug}`, c);
        } catch (err) {
            setData(null);
            if (c) setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [slug]);

    useEffect(() => { load(code); }, [code, load]);

    const favIds = useMemo(() => new Set((data?.favorites || [])
        .filter((f) => f.client_label === label.trim()).map((f) => f.photo_id)), [data, label]);
    const photos = data?.photos || [];
    const shown = filter === 'favorites' ? photos.filter((p) => favIds.has(p.id)) : photos;

    const toggleFav = async (photo) => {
        try {
            const added = await toggleClientFavorite(slug, code, photo.id, label.trim());
            setData((d) => ({
                ...d,
                favorites: added
                    ? [...d.favorites, { photo_id: photo.id, client_label: label.trim() }]
                    : d.favorites.filter((f) => !(f.photo_id === photo.id && f.client_label === label.trim())),
            }));
        } catch (err) {
            setError(err.message);
        }
    };

    const saveLabel = (v) => { setLabel(v); localStorage.setItem('gallery-client-name', v); };

    if (loading && !data) {
        return <main className="st-page"><p className="st-empty">Opening your gallery…</p></main>;
    }

    if (!data) {
        return (
            <main className="st-page">
                <div className="st-narrow" style={{ textAlign: 'center' }}>
                    <div className="st-eyebrow">Private gallery</div>
                    <h1 className="st-title">Enter your access code</h1>
                    <p className="st-sub" style={{ marginBottom: 24 }}>This gallery is private. Use the code from your email.</p>
                    <form className="st-card" onSubmit={(e) => { e.preventDefault(); setCode(draftCode.trim()); }}>
                        {error && <div className="st-error">{error}</div>}
                        <div className="st-field">
                            <label htmlFor="cg-code">Access code</label>
                            <input id="cg-code" className="st-input" value={draftCode} onChange={(e) => setDraftCode(e.target.value)} autoFocus autoComplete="off" required />
                        </div>
                        <button className="st-btn st-btn-full" type="submit">Unlock gallery</button>
                    </form>
                    <p className="st-sub" style={{ marginTop: 18 }}><Link to="/gallery">Open a different gallery</Link></p>
                </div>
            </main>
        );
    }

    const album = data.album;
    const allowDownloads = album.allow_downloads;
    const fileName = (p, i) => `${album.slug}-${String(i + 1).padStart(3, '0')}.jpg`;

    return (
        <main className="st-page">
            <motion.header initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} style={{ textAlign: 'center' }}>
                <div className="st-eyebrow">{album.visibility === 'client' ? 'Private gallery' : album.category}</div>
                <h1 className="st-title">{album.title}</h1>
                <p className="st-sub">
                    {[album.client_name, album.location, album.event_date && new Date(album.event_date).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })]
                        .filter(Boolean).join(' · ')}
                    {' · '}{photos.length} photos
                </p>
                {album.description && <p className="st-sub" style={{ maxWidth: 640, margin: '12px auto 0' }}>{album.description}</p>}
            </motion.header>

            <div className="st-toolbar">
                <div className="st-chips">
                    <button className={`st-chip ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All photos</button>
                    <button className={`st-chip ${filter === 'favorites' ? 'active' : ''}`} onClick={() => setFilter('favorites')}>♥ My favourites ({favIds.size})</button>
                </div>
                <input className="st-input" style={{ maxWidth: 260 }} value={label} onChange={(e) => saveLabel(e.target.value)}
                    placeholder="Your name (for favourites)" aria-label="Your name for favourites" />
            </div>
            {error && <div className="st-error">{error}</div>}

            {shown.length === 0 ? (
                <p className="st-empty">{filter === 'favorites' ? 'Tap the heart on any photo to add it to your favourites.' : 'Photos are on their way.'}</p>
            ) : (
                <div className="st-masonry">
                    {shown.map((p, i) => (
                        <motion.figure key={p.id} className="st-masonry-item" onClick={() => setViewer(i)}
                            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }}
                            transition={{ duration: 0.5, delay: (i % 6) * 0.04 }}>
                            <img src={p.url} alt={p.alt_text || `${album.title} photo ${i + 1}`} loading="lazy" />
                            <div className="st-tile-actions" onClick={(e) => e.stopPropagation()}>
                                <button className={`st-icon-btn ${favIds.has(p.id) ? 'st-fav' : ''}`} onClick={() => toggleFav(p)}
                                    aria-label={favIds.has(p.id) ? 'Remove from favourites' : 'Add to favourites'}>{favIds.has(p.id) ? '♥' : '♡'}</button>
                                {allowDownloads && <button className="st-icon-btn" onClick={() => downloadPhoto(p.url, fileName(p, i))} aria-label="Download photo">↓</button>}
                            </div>
                        </motion.figure>
                    ))}
                </div>
            )}

            <Lightbox photos={shown} index={viewer} onClose={() => setViewer(null)} onIndex={setViewer}
                actions={(p) => (
                    <>
                        <button className={`st-icon-btn ${favIds.has(p.id) ? 'st-fav' : ''}`} onClick={() => toggleFav(p)} aria-label="Favourite">{favIds.has(p.id) ? '♥' : '♡'}</button>
                        {allowDownloads && <button className="st-icon-btn" onClick={() => downloadPhoto(p.url, fileName(p, shown.indexOf(p)))} aria-label="Download">↓</button>}
                    </>
                )} />
        </main>
    );
}
