import React, { useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import './studio.css';

// Full-screen photo viewer with keyboard and swipe navigation.
// `actions` renders extra buttons (favorite, download) for the current photo.
export default function Lightbox({ photos, index, onClose, onIndex, caption, actions }) {
    const open = index !== null && index >= 0 && index < photos.length;
    const go = useCallback((d) => {
        if (!open) return;
        onIndex((index + d + photos.length) % photos.length);
    }, [open, index, photos.length, onIndex]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowRight') go(1);
            if (e.key === 'ArrowLeft') go(-1);
        };
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
    }, [open, go, onClose]);

    let startX = null;
    const photo = open ? photos[index] : null;

    return (
        <AnimatePresence>
            {open && (
                <motion.div className="st-lightbox" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    onClick={onClose} role="dialog" aria-modal="true" aria-label="Photo viewer"
                    onTouchStart={(e) => { startX = e.touches[0].clientX; }}
                    onTouchEnd={(e) => { if (startX === null) return; const dx = e.changedTouches[0].clientX - startX; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); startX = null; }}>
                    <div className="st-lightbox-top" onClick={(e) => e.stopPropagation()}>
                        <span className="st-lightbox-count">{index + 1} / {photos.length}</span>
                        <div className="st-lightbox-actions">
                            {actions && actions(photo)}
                            <button className="st-icon-btn" onClick={onClose} aria-label="Close">✕</button>
                        </div>
                    </div>
                    <button className="st-lightbox-nav st-lightbox-prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Previous photo">‹</button>
                    <AnimatePresence mode="wait">
                        <motion.img key={photo.id || photo.url} src={photo.url} alt={photo.alt_text || caption?.(photo) || 'Photo'}
                            className="st-lightbox-img" onClick={(e) => e.stopPropagation()}
                            initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }} />
                    </AnimatePresence>
                    <button className="st-lightbox-nav st-lightbox-next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Next photo">›</button>
                    {caption && caption(photo) && <div className="st-lightbox-caption" onClick={(e) => e.stopPropagation()}>{caption(photo)}</div>}
                </motion.div>
            )}
        </AnimatePresence>
    );
}

export async function downloadPhoto(url, filename) {
    try {
        const res = await fetch(url, { mode: 'cors' });
        const blob = await res.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename || url.split('/').pop().split('?')[0] || 'photo.jpg';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
        window.open(url, '_blank', 'noopener');
    }
}
