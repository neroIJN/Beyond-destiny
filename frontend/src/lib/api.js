// Data layer for the site and its admin panel, backed by Supabase.
// Function names and return shapes match the original Go API, so pages did not
// have to change. The `token` argument is kept for compatibility; the signed-in
// Supabase session is what the database actually checks.
import { supabase, SITE, SUPABASE_URL, SUPABASE_KEY } from './supabase';
import { compressImage, deviceId } from './image';
import { DEMO_INQUIRIES, DEMO_EVENTS, DEMO_GUEST_UPLOADS } from './demoData';

// ─── Helpers ─────────────────────────────────────────────────────────────────

export const DEMO_KEY = `studio-demo-${SITE}`;
export const isDemo = () => localStorage.getItem(DEMO_KEY) === '1';

export class DemoModeError extends Error {
    constructor() {
        super('This is the demo dashboard, so changes are not saved. Sign in as an admin to edit the site.');
        this.name = 'DemoModeError';
    }
}

function guardWrite() {
    if (isDemo()) throw new DemoModeError();
}

function unwrap({ data, error }) {
    if (error) throw new Error(error.message || 'Something went wrong. Please try again.');
    return data;
}

const byOrder = (q) => q.order('display_order', { ascending: true }).order('created_at', { ascending: true });

function pick(obj, keys) {
    const out = {};
    keys.forEach((k) => { if (obj[k] !== undefined) out[k] = obj[k]; });
    return out;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export async function fetchAlbums() {
    return unwrap(await byOrder(
        supabase.from('albums').select('*').eq('site', SITE).eq('is_published', true).eq('visibility', 'public')
    ));
}

export async function fetchAlbum(slug) {
    const album = unwrap(await supabase.from('albums').select('*')
        .eq('site', SITE).eq('slug', slug).eq('is_published', true).eq('visibility', 'public').maybeSingle());
    if (!album) throw new Error('Album not found');
    const photos = unwrap(await byOrder(supabase.from('photos').select('*').eq('album_id', album.id)));
    return { ...album, photos };
}

export async function submitContact(data) {
    unwrap(await supabase.from('inquiries').insert({
        site: SITE, kind: 'contact',
        name: data.name, email: data.email, phone: data.phone || '',
        event_date: data.wedding_date || null, venue: data.venue || '',
        message: data.message || '',
    }));
    return { message: 'Submission received' };
}

export async function submitQuote(data) {
    unwrap(await supabase.from('inquiries').insert({
        site: SITE, kind: 'quote',
        name: data.names, email: data.email, phone: data.phone || '',
        event_type: data.event_type || '', event_date: data.event_date || null,
        venue: data.event_venue || '', budget: data.budget || '',
        source: data.hear_about_us || '', message: data.message || '',
    }));
    return { message: 'Quote request received' };
}

// ─── Admin auth ──────────────────────────────────────────────────────────────

export async function adminLogin(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Email not confirmed'
        ? 'Please confirm your email first, using the link we sent you.'
        : 'Wrong email or password.');
    const staff = unwrap(await supabase.rpc('is_site_staff', { p_site: SITE }));
    if (!staff) {
        await supabase.auth.signOut();
        throw new Error("This account doesn't have admin access to this site yet. Ask the site owner to add you.");
    }
    localStorage.removeItem(DEMO_KEY);
    return { token: data.session.access_token };
}

export async function adminRequestAccess(email, password) {
    const { error } = await supabase.auth.signUp({
        email, password,
        options: { emailRedirectTo: `${window.location.origin}/admin/login` },
    });
    if (error) throw new Error(error.message);
    return { message: 'Account created. Confirm your email, then ask the site owner to give you access.' };
}

export async function adminLogout() {
    localStorage.removeItem(DEMO_KEY);
    await supabase.auth.signOut();
}

export async function adminMyRole() {
    if (isDemo()) return 'demo';
    return unwrap(await supabase.rpc('my_role', { p_site: SITE }));
}

// ─── Admin uploads ───────────────────────────────────────────────────────────

export async function adminUploadImage(_token, file) {
    guardWrite();
    const ready = await compressImage(file);
    const ext = (ready.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${SITE}/${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
    unwrap(await supabase.storage.from('media').upload(path, ready, { contentType: ready.type, upsert: false }));
    const { data } = supabase.storage.from('media').getPublicUrl(path);
    return { url: data.publicUrl, path };
}

// ─── Albums & photos ─────────────────────────────────────────────────────────

const ALBUM_FIELDS = ['title', 'slug', 'category', 'cover_image_url', 'description', 'location', 'event_date',
    'display_order', 'is_published', 'is_featured', 'visibility', 'client_name', 'allow_downloads'];

export async function adminListAlbums() {
    if (isDemo()) return fetchAlbums();
    return unwrap(await byOrder(supabase.from('albums').select('*').eq('site', SITE)));
}

export async function adminCreateAlbum(_t, data) {
    guardWrite();
    return unwrap(await supabase.from('albums').insert({ site: SITE, ...pick(data, ALBUM_FIELDS) }).select().single());
}

export async function adminUpdateAlbum(_t, id, data) {
    guardWrite();
    return unwrap(await supabase.from('albums').update(pick(data, ALBUM_FIELDS)).eq('id', id).select().single());
}

export async function adminDeleteAlbum(_t, id) {
    guardWrite();
    const photos = unwrap(await supabase.from('photos').select('storage_path').eq('album_id', id));
    const paths = photos.map((p) => p.storage_path).filter(Boolean);
    if (paths.length) await supabase.storage.from('media').remove(paths);
    unwrap(await supabase.from('albums').delete().eq('id', id));
    return { message: 'Album deleted' };
}

export async function adminGetAlbumPhotos(_t, albumId) {
    return unwrap(await byOrder(supabase.from('photos').select('*').eq('album_id', albumId)));
}

export async function adminAddPhoto(_t, albumId, data) {
    guardWrite();
    return unwrap(await supabase.from('photos').insert({
        site: SITE, album_id: albumId, url: data.url, storage_path: data.storage_path || null,
        alt_text: data.alt_text || '', display_order: data.display_order || 0,
    }).select().single());
}

export async function adminDeletePhoto(_t, _albumId, photoId) {
    guardWrite();
    const row = unwrap(await supabase.from('photos').select('storage_path').eq('id', photoId).maybeSingle());
    if (row?.storage_path) await supabase.storage.from('media').remove([row.storage_path]);
    unwrap(await supabase.from('photos').delete().eq('id', photoId));
    return { message: 'Photo deleted' };
}

export async function adminReorderPhotos(_t, _albumId, photos) {
    guardWrite();
    await Promise.all(photos.map((p) =>
        supabase.from('photos').update({ display_order: p.display_order }).eq('id', p.id).then(unwrap)));
    return { message: 'Photos reordered' };
}

// Client galleries: the access code lives in a staff-only table.
export async function adminGetAlbumCode(albumId) {
    if (isDemo()) return 'DEMO2027';
    const row = unwrap(await supabase.from('access_codes').select('code').eq('target_id', albumId).maybeSingle());
    return row?.code || '';
}

export async function adminSetAccessCode(targetId, kind, code) {
    guardWrite();
    const clean = String(code || '').trim();
    if (!clean) {
        unwrap(await supabase.from('access_codes').delete().eq('target_id', targetId));
        return '';
    }
    unwrap(await supabase.from('access_codes').upsert({ target_id: targetId, site: SITE, kind, code: clean, updated_at: new Date().toISOString() }));
    return clean;
}

export async function adminGetAlbumFavorites(albumId) {
    if (isDemo()) return [];
    return unwrap(await supabase.from('client_favorites').select('photo_id,client_label').eq('album_id', albumId));
}

export async function fetchClientAlbum(slug, code) {
    const data = unwrap(await supabase.rpc('get_client_album', { p_site: SITE, p_slug: slug, p_code: code || '' }));
    if (!data) throw new Error("We couldn't open that gallery. Check the link and the access code.");
    return data;
}

export async function toggleClientFavorite(slug, code, photoId, label) {
    return unwrap(await supabase.rpc('toggle_client_favorite', {
        p_site: SITE, p_slug: slug, p_code: code || '', p_photo_id: photoId, p_label: label || '',
    }));
}

// ─── Inquiries (quotes + contact messages) ───────────────────────────────────

function toQuote(r) {
    return {
        id: r.id, names: r.name, email: r.email, phone: r.phone, event_type: r.event_type,
        event_date: r.event_date, event_venue: r.venue, budget: r.budget, hear_about_us: r.source,
        message: r.message, is_read: r.status !== 'new', status: r.status, admin_notes: r.admin_notes,
        submitted_at: r.created_at,
    };
}

function toContact(r) {
    return {
        id: r.id, name: r.name, email: r.email, phone: r.phone, wedding_date: r.event_date,
        venue: r.venue, message: r.message, is_read: r.status !== 'new', status: r.status,
        admin_notes: r.admin_notes, submitted_at: r.created_at,
    };
}

async function listInquiries(kind) {
    if (isDemo()) return DEMO_INQUIRIES.filter((i) => i.kind === kind);
    return unwrap(await supabase.from('inquiries').select('*').eq('site', SITE).eq('kind', kind)
        .order('created_at', { ascending: false }));
}

export async function adminListQuotes() { return (await listInquiries('quote')).map(toQuote); }
export async function adminListContacts() { return (await listInquiries('contact')).map(toContact); }

async function markRead(id, isRead) {
    guardWrite();
    unwrap(await supabase.from('inquiries').update({ status: isRead ? 'read' : 'new' }).eq('id', id));
    return { is_read: isRead };
}

export const adminMarkQuoteRead = (_t, id, isRead) => markRead(id, isRead);
export const adminMarkContactRead = (_t, id, isRead) => markRead(id, isRead);

async function deleteInquiry(id) {
    guardWrite();
    unwrap(await supabase.from('inquiries').delete().eq('id', id));
    return { message: 'Deleted' };
}

export const adminDeleteQuote = (_t, id) => deleteInquiry(id);
export const adminDeleteContact = (_t, id) => deleteInquiry(id);

export async function adminUpdateInquiry(id, changes) {
    guardWrite();
    return unwrap(await supabase.from('inquiries').update(pick(changes, ['status', 'admin_notes'])).eq('id', id).select().single());
}

// ─── Generic CMS tables ──────────────────────────────────────────────────────

function cms(table, fields) {
    return {
        publicList: async () => unwrap(await byOrder(supabase.from(table).select('*').eq('site', SITE).eq('is_active', true))),
        adminList: async () => {
            if (isDemo()) return unwrap(await byOrder(supabase.from(table).select('*').eq('site', SITE).eq('is_active', true)));
            return unwrap(await byOrder(supabase.from(table).select('*').eq('site', SITE)));
        },
        create: async (_t, data) => {
            guardWrite();
            return unwrap(await supabase.from(table).insert({ site: SITE, is_active: true, ...pick(data, fields) }).select().single());
        },
        update: async (_t, id, data) => {
            guardWrite();
            return unwrap(await supabase.from(table).update(pick(data, fields)).eq('id', id).select().single());
        },
        remove: async (_t, id) => {
            guardWrite();
            unwrap(await supabase.from(table).delete().eq('id', id));
            return { message: 'Deleted' };
        },
    };
}

const hero = cms('hero_slides', ['image_url', 'alt_text', 'title', 'subtitle', 'display_order', 'is_active']);
const testimonials = cms('testimonials', ['image_url', 'quote', 'couple', 'location', 'rating', 'display_order', 'is_active']);
const showcase = cms('showcase_items', ['image_url', 'title', 'category', 'display_order', 'is_active']);
const team = cms('team_members', ['name', 'role', 'image_url', 'bio', 'display_order', 'is_active']);
const services = cms('services', ['title', 'icon_name', 'image_url', 'description', 'features', 'price_from', 'display_order', 'is_active']);

export const fetchHeroSlides = hero.publicList;
export const adminListHeroSlides = hero.adminList;
export const adminCreateHeroSlide = hero.create;
export const adminUpdateHeroSlide = hero.update;
export const adminDeleteHeroSlide = hero.remove;

export const fetchTestimonials = testimonials.publicList;
export const adminListTestimonials = testimonials.adminList;
export const adminCreateTestimonial = testimonials.create;
export const adminUpdateTestimonial = testimonials.update;
export const adminDeleteTestimonial = testimonials.remove;

export const fetchShowcaseItems = showcase.publicList;
export const adminListShowcaseItems = showcase.adminList;
export const adminCreateShowcaseItem = showcase.create;
export const adminUpdateShowcaseItem = showcase.update;
export const adminDeleteShowcaseItem = showcase.remove;

export const fetchTeamMembers = team.publicList;
export const adminListTeamMembers = team.adminList;
export const adminCreateTeamMember = team.create;
export const adminUpdateTeamMember = team.update;
export const adminDeleteTeamMember = team.remove;

export const fetchServices = services.publicList;
export const adminListServices = services.adminList;
export const adminCreateService = services.create;
export const adminUpdateService = services.update;
export const adminDeleteService = services.remove;

// ─── Settings ────────────────────────────────────────────────────────────────

export async function fetchSiteSettings() {
    const rows = unwrap(await supabase.from('site_settings').select('key,value').eq('site', SITE));
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export const adminGetSettings = () => fetchSiteSettings();

export async function adminUpdateSettings(_t, updates) {
    guardWrite();
    const rows = Object.entries(updates).map(([key, value]) => ({ site: SITE, key, value: String(value ?? '') }));
    unwrap(await supabase.from('site_settings').upsert(rows));
    return { message: 'Settings updated' };
}

// ─── Categories ──────────────────────────────────────────────────────────────

export async function fetchAlbumCategories() {
    return unwrap(await byOrder(supabase.from('categories').select('*').eq('site', SITE)));
}

export const adminListCategories = () => fetchAlbumCategories();

export async function adminCreateCategory(_t, data) {
    guardWrite();
    return unwrap(await supabase.from('categories').insert({ site: SITE, name: data.name, display_order: data.display_order || 0 }).select().single());
}

export async function adminUpdateCategory(_t, id, data) {
    guardWrite();
    return unwrap(await supabase.from('categories').update(pick(data, ['name', 'display_order'])).eq('id', id).select().single());
}

export async function adminDeleteCategory(_t, id) {
    guardWrite();
    unwrap(await supabase.from('categories').delete().eq('id', id));
    return { message: 'Category deleted' };
}

// ─── Guest upload events (QR) ────────────────────────────────────────────────

const EVENT_FIELDS = ['name', 'slug', 'couple_names', 'event_date', 'venue', 'cover_image_url', 'welcome_message',
    'is_active', 'upload_enabled', 'require_approval', 'gallery_public', 'max_photos_per_guest',
    'max_total_uploads', 'max_file_mb', 'expires_at'];

export async function adminListEvents() {
    if (isDemo()) return DEMO_EVENTS;
    const events = unwrap(await supabase.from('events').select('*').eq('site', SITE).order('event_date', { ascending: false, nullsFirst: true }));
    if (!events.length) return [];
    const ids = events.map((e) => e.id);
    const [codes, uploads] = await Promise.all([
        supabase.from('access_codes').select('target_id,code').in('target_id', ids).then(unwrap),
        supabase.from('guest_uploads').select('event_id,status').in('event_id', ids).then(unwrap),
    ]);
    return events.map((e) => {
        const mine = uploads.filter((u) => u.event_id === e.id);
        return {
            ...e,
            access_code: codes.find((c) => c.target_id === e.id)?.code || '',
            counts: {
                pending: mine.filter((u) => u.status === 'pending').length,
                approved: mine.filter((u) => u.status === 'approved').length,
                rejected: mine.filter((u) => u.status === 'rejected').length,
            },
        };
    });
}

export async function adminSaveEvent(id, data, code) {
    guardWrite();
    const payload = pick(data, EVENT_FIELDS);
    if (payload.expires_at === '') payload.expires_at = null;
    if (payload.event_date === '') payload.event_date = null;
    const row = id
        ? unwrap(await supabase.from('events').update(payload).eq('id', id).select().single())
        : unwrap(await supabase.from('events').insert({ site: SITE, ...payload }).select().single());
    await adminSetAccessCode(row.id, 'event', code);
    return row;
}

export async function adminDeleteEvent(id) {
    guardWrite();
    const uploads = unwrap(await supabase.from('guest_uploads').select('storage_path').eq('event_id', id));
    const paths = uploads.map((u) => u.storage_path);
    for (let i = 0; i < paths.length; i += 100) await supabase.storage.from('guest-uploads').remove(paths.slice(i, i + 100));
    unwrap(await supabase.from('events').delete().eq('id', id));
}

export async function adminListGuestUploads(eventId, status) {
    if (isDemo()) return DEMO_GUEST_UPLOADS.filter((u) => u.event_id === eventId && (!status || u.status === status));
    let q = supabase.from('guest_uploads').select('*').eq('event_id', eventId).order('created_at', { ascending: false });
    if (status) q = q.eq('status', status);
    return unwrap(await q);
}

export async function adminSetGuestUploadStatus(ids, status) {
    guardWrite();
    unwrap(await supabase.from('guest_uploads').update({ status }).in('id', ids));
}

export async function adminToggleGuestFavorite(id, isFavorite) {
    guardWrite();
    unwrap(await supabase.from('guest_uploads').update({ is_favorite: isFavorite }).eq('id', id));
}

export async function adminDeleteGuestUploads(rows) {
    guardWrite();
    if (!rows.length) return;
    await supabase.storage.from('guest-uploads').remove(rows.map((r) => r.storage_path));
    unwrap(await supabase.from('guest_uploads').delete().in('id', rows.map((r) => r.id)));
}

export async function fetchEvent(slug) {
    const event = unwrap(await supabase.from('events')
        .select('id,site,name,slug,couple_names,event_date,venue,cover_image_url,welcome_message,is_active,upload_enabled,require_approval,gallery_public,max_photos_per_guest,max_file_mb,expires_at')
        .eq('site', SITE).eq('slug', slug).eq('is_active', true).maybeSingle());
    if (!event) throw new Error("This event page isn't available.");
    return event;
}

export async function verifyEventCode(slug, code) {
    return unwrap(await supabase.rpc('verify_event_code', { p_site: SITE, p_slug: slug, p_code: code || '' }));
}

export async function fetchEventStats(eventId) {
    return unwrap(await supabase.rpc('event_public_stats', { p_event: eventId }));
}

export async function fetchApprovedGuestPhotos(eventId, limit = 200) {
    return unwrap(await supabase.from('guest_uploads').select('id,url,guest_name,message,created_at,is_favorite')
        .eq('event_id', eventId).eq('status', 'approved').order('created_at', { ascending: false }).limit(limit));
}

// Uploads one guest photo through the guest-upload function, reporting progress.
export async function uploadGuestPhoto({ slug, code, guestName, message, file, onProgress }) {
    const ready = await compressImage(file, { maxSize: 2400, quality: 0.85 });
    const form = new FormData();
    form.append('site', SITE);
    form.append('slug', slug);
    form.append('code', code);
    form.append('guest_name', guestName || '');
    form.append('message', message || '');
    form.append('device_id', deviceId());
    form.append('file', ready);
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${SUPABASE_URL}/functions/v1/guest-upload`);
        xhr.setRequestHeader('apikey', SUPABASE_KEY);
        xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
        xhr.onload = () => {
            let body = {};
            try { body = JSON.parse(xhr.responseText); } catch { /* ignore */ }
            if (xhr.status >= 200 && xhr.status < 300) resolve(body);
            else reject(new Error(body.error || 'The upload failed. Please try again.'));
        };
        xhr.onerror = () => reject(new Error('No connection. Please check your internet and try again.'));
        xhr.send(form);
    });
}

// ─── Team access ─────────────────────────────────────────────────────────────

export async function adminListStaff() {
    if (isDemo()) return [{ user_id: 'demo', email: 'owner@example.com', role: 'owner', site: SITE }];
    return unwrap(await supabase.rpc('list_site_staff', { p_site: SITE }));
}

export async function adminGrantRole(email, role) {
    guardWrite();
    return unwrap(await supabase.rpc('grant_site_role', { p_site: SITE, p_email: email, p_role: role }));
}

export async function adminRevokeRole(userId) {
    guardWrite();
    return unwrap(await supabase.rpc('revoke_site_role', { p_site: SITE, p_user: userId }));
}
