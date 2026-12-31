import React, { useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import { fetchEvent, fetchApprovedGuestPhotos } from '../lib/api';
import '../components/studio/studio.css';

// Live slideshow for a screen or projector at the venue. Newly approved
// guest photos jump to the front of the loop.
export default function EventLive() {
    const { slug } = useParams();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const code = params.get('code') || '';
    const [event, setEvent] = useState(null);
    const [photos, setPhotos] = useState([]);
    const [index, setIndex] = useState(0);
    const [qr, setQr] = useState('');
    const seen = useRef(new Set());

    useEffect(() => { fetchEvent(slug).then(setEvent).catch(() => {}); }, [slug]);

    useEffect(() => {
        const url = `${window.location.origin}/e/${slug}${code ? `?code=${encodeURIComponent(code)}` : ''}`;
        QRCode.toDataURL(url, { margin: 1, width: 360 }).then(setQr).catch(() => {});
    }, [slug, code]);

    useEffect(() => {
        if (!event) return undefined;
        const load = () => fetchApprovedGuestPhotos(event.id, 300).then((rows) => {
            const fresh = rows.filter((r) => !seen.current.has(r.id));
            fresh.forEach((r) => seen.current.add(r.id));
            if (fresh.length) {
                setPhotos((prev) => {
                    if (!prev.length) return rows.slice().reverse();
                    setIndex(prev.length);
                    return [...prev, ...fresh.reverse()];
                });
            }
        }).catch(() => {});
        load();
        const t = setInterval(load, 10000);
        return () => clearInterval(t);
    }, [event]);

    useEffect(() => {
        if (photos.length < 2) return undefined;
        const t = setInterval(() => setIndex((i) => (i + 1) % photos.length), 6000);
        return () => clearInterval(t);
    }, [photos.length]);

    const current = photos[index % Math.max(photos.length, 1)];

    return (
        <div className="st-live">
            <AnimatePresence>
                {current && (
                    <motion.div key={current.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.2 }}>
                        <div className="st-live-blur" style={{ backgroundImage: `url(${current.url})` }} />
                        <motion.img className="st-live-img" src={current.url} alt="" initial={{ scale: 1.04 }} animate={{ scale: 1 }} transition={{ duration: 6 }} />
                        {current.guest_name && <div className="st-live-caption"><small>Shared by</small>{current.guest_name}</div>}
                    </motion.div>
                )}
            </AnimatePresence>
            {!current && <div className="st-live-empty">{event ? `Scan the code to share your photos of ${event.couple_names || event.name}` : 'Loading…'}</div>}
            {event && <div className="st-live-title">{event.couple_names || event.name}</div>}
            {qr && (
                <div className="st-live-qr">
                    <img src={qr} alt="QR code to upload photos" />
                    <p>Scan to share your photos{code ? <><br />Code: <b>{code}</b></> : ''}</p>
                </div>
            )}
            <button className="st-live-exit" onClick={() => navigate(`/e/${slug}`)}>Exit slideshow</button>
        </div>
    );
}
