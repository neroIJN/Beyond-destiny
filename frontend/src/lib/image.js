// Resize large photos in the browser before upload so galleries stay fast
// and storage stays small. Falls back to the original file if the browser
// can't decode it (for example HEIC outside Safari).
export async function compressImage(file, { maxSize = 2560, quality = 0.86 } = {}) {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
    try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
        if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
        if (!blob || blob.size >= file.size) return file;
        return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch {
        return file;
    }
}

export function deviceId() {
    let id = localStorage.getItem('studio-device-id');
    if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem('studio-device-id', id);
    }
    return id;
}
