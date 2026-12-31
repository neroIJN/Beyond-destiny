// Guest photo upload for QR wedding events.
// Guests never get write access to storage or tables directly: this function checks the
// event's access code, file type and size, per-guest and per-event limits, and a per-device
// hourly rate limit, then stores the photo with the service role.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif",
};
const HOURLY_LIMIT = 60;

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let form: FormData;
  try { form = await req.formData(); } catch { return json({ error: "Send the photo as form data." }, 400); }

  const site = String(form.get("site") ?? "").slice(0, 80);
  const slug = String(form.get("slug") ?? "").slice(0, 120);
  const code = String(form.get("code") ?? "").trim().slice(0, 40);
  const guestName = String(form.get("guest_name") ?? "").trim().slice(0, 80);
  const message = String(form.get("message") ?? "").trim().slice(0, 500);
  const device = String(form.get("device_id") ?? "").slice(0, 100);
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "No photo was attached." }, 400);

  const { data: event } = await db.from("events").select("*").eq("site", site).eq("slug", slug).maybeSingle();
  if (!event || !event.is_active) return json({ error: "This event isn't open." }, 404);
  if (!event.upload_enabled) return json({ error: "Uploads are closed for this event." }, 403);
  if (event.expires_at && new Date(event.expires_at) < new Date()) return json({ error: "Uploads for this event have ended." }, 403);

  const { data: secret } = await db.from("access_codes").select("code").eq("target_id", event.id).maybeSingle();
  if (!secret || secret.code.toLowerCase() !== code.toLowerCase()) return json({ error: "That event code isn't right." }, 401);

  const ext = ALLOWED[file.type];
  if (!ext) return json({ error: "Only JPG, PNG, WEBP or HEIC photos can be uploaded." }, 415);
  if (file.size > event.max_file_mb * 1024 * 1024) return json({ error: `Photos must be under ${event.max_file_mb} MB.` }, 413);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const uploaderHash = await sha256(`${event.id}|${ip}|${device}`);
  const since = new Date(Date.now() - 3600_000).toISOString();

  const [{ count: total }, { count: mine }, { count: lastHour }] = await Promise.all([
    db.from("guest_uploads").select("id", { count: "exact", head: true }).eq("event_id", event.id),
    db.from("guest_uploads").select("id", { count: "exact", head: true }).eq("event_id", event.id).eq("uploader_hash", uploaderHash),
    db.from("guest_uploads").select("id", { count: "exact", head: true }).eq("uploader_hash", uploaderHash).gte("created_at", since),
  ]);
  if ((total ?? 0) >= event.max_total_uploads) return json({ error: "This event's album is full." }, 429);
  if ((mine ?? 0) >= event.max_photos_per_guest) return json({ error: `You can share up to ${event.max_photos_per_guest} photos.` }, 429);
  if ((lastHour ?? 0) >= HOURLY_LIMIT) return json({ error: "You're uploading very fast. Please wait a little." }, 429);

  const path = `${event.site}/${event.id}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await db.storage.from("guest-uploads").upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) return json({ error: "The upload failed. Please try again." }, 500);
  const { data: pub } = db.storage.from("guest-uploads").getPublicUrl(path);

  const status = event.require_approval ? "pending" : "approved";
  const { data: row, error: insErr } = await db.from("guest_uploads").insert({
    site: event.site, event_id: event.id, guest_name: guestName, message,
    storage_path: path, url: pub.publicUrl, mime: file.type, size_bytes: file.size,
    status, uploader_hash: uploaderHash,
  }).select("id,status").single();
  if (insErr) {
    await db.storage.from("guest-uploads").remove([path]);
    return json({ error: "The upload failed. Please try again." }, 500);
  }
  return json({ ok: true, id: row.id, status: row.status, remaining: event.max_photos_per_guest - (mine ?? 0) - 1 });
});
