import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import '../components/studio/studio.css';

// Entry page for couples: they type the gallery name and code from their email.
export default function ClientAccess() {
    const navigate = useNavigate();
    const [gallery, setGallery] = useState('');
    const [code, setCode] = useState('');

    const submit = (e) => {
        e.preventDefault();
        const slug = gallery.trim().toLowerCase().replace(/^.*\/gallery\//, '').replace(/[^a-z0-9-]/g, '');
        if (!slug) return;
        sessionStorage.setItem(`gallery-code-${slug}`, code.trim());
        navigate(`/gallery/${slug}`);
    };

    return (
        <main className="st-page">
            <motion.div className="st-narrow" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
                <div style={{ textAlign: 'center', marginBottom: 28 }}>
                    <div className="st-eyebrow">Client galleries</div>
                    <h1 className="st-title">Your photos are waiting</h1>
                    <p className="st-sub">Enter the gallery name and access code we sent you. You can view, favourite and download your photos.</p>
                </div>
                <form className="st-card" onSubmit={submit}>
                    <div className="st-field">
                        <label htmlFor="g-name">Gallery name or link</label>
                        <input id="g-name" className="st-input" value={gallery} onChange={(e) => setGallery(e.target.value)} placeholder="e.g. nimesha-and-kasun" required />
                    </div>
                    <div className="st-field">
                        <label htmlFor="g-code">Access code</label>
                        <input id="g-code" className="st-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="From your email" autoComplete="off" />
                    </div>
                    <button className="st-btn st-btn-full" type="submit">Open my gallery</button>
                </form>
            </motion.div>
        </main>
    );
}
