// Sample records shown only in the read-only demo dashboard, so visitors can
// explore the admin tools without seeing real client data. Nothing here is saved.
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const img = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=75`;

export const DEMO_INQUIRIES = [
    { id: 'demo-q1', kind: 'quote', name: 'Sample couple A', email: 'couple.a@example.com', phone: '', event_type: 'Wedding', event_date: '2027-03-14', venue: 'Galle Fort', budget: 'Premium', source: 'Instagram', message: 'Sample quote request for the demo dashboard.', status: 'new', admin_notes: '', created_at: day(1) },
    { id: 'demo-q2', kind: 'quote', name: 'Sample couple B', email: 'couple.b@example.com', phone: '', event_type: 'Pre-shoot', event_date: '2027-02-02', venue: 'Ella', budget: 'Standard', source: 'Friend', message: 'Sample quote request for the demo dashboard.', status: 'replied', admin_notes: 'Sent the pre-shoot brochure.', created_at: day(4) },
    { id: 'demo-c1', kind: 'contact', name: 'Sample visitor', email: 'visitor@example.com', phone: '', event_type: '', event_date: '2027-05-20', venue: 'Kandy', budget: '', source: '', message: 'Sample contact message for the demo dashboard.', status: 'new', admin_notes: '', created_at: day(2) },
];

export const DEMO_EVENTS = [
    {
        id: 'demo-event', site: 'demo', name: 'Sample wedding', slug: 'sample-wedding', couple_names: 'A & B',
        event_date: '2027-03-14', venue: 'Galle Fort', cover_image_url: img('photo-1519741497674-611481863552'),
        welcome_message: 'Share your photos from the day.', is_active: true, upload_enabled: true,
        require_approval: true, gallery_public: true, max_photos_per_guest: 5, max_total_uploads: 60,
        max_file_mb: 5, expires_at: null, access_code: 'DESTINY', counts: { pending: 2, approved: 3, rejected: 0 },
    },
];

const DEMO_IMAGES = ['photo-1511285560929-80b456fea0bc', 'photo-1465495976277-4387d4b0b4c6', 'photo-1606216794074-735e91aa2c92',
    'photo-1583939003579-730e3918a45a', 'photo-1606800052052-a08af7148866'];

export const DEMO_GUEST_UPLOADS = DEMO_IMAGES.map((id, i) => ({
    id: `demo-up-${i}`, event_id: 'demo-event', guest_name: `Guest ${i + 1}`, message: '',
    url: img(id), storage_path: '', status: i < 2 ? 'pending' : 'approved', is_favorite: i === 3,
    size_bytes: 0, created_at: day(i / 10),
}));
