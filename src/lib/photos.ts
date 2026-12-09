import type { PhotoRecord } from '../types';

// 手机原图先在本地压缩：最长边 1600px、JPEG 质量 0.8，一张约 200–400KB，
// 手机上看和原图几乎没区别，传得也快。
export function compressImage(file: File, maxEdge = 1600, quality = 0.8): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('浏览器不支持 canvas'));
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('图片压缩失败'))),
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('读不到这张图片'));
    };
    img.src = url;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(blob);
  });
}

// 压缩后发给 /api/upload（Vercel 函数 → Vercel Blob），返回共享索引里的那条记录
export async function uploadPhoto(
  file: File,
  meta: { goalId: string; date: string; title: string; subject: string }
): Promise<PhotoRecord> {
  const compressed = await compressImage(file);
  const image = await blobToDataUrl(compressed);
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ image, ...meta }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `上传失败（${res.status}）`);
  return data.entry as PhotoRecord;
}

// 读共享照片索引：任何手机打开网站都能看到已上传的照片。
// 读失败时带回 error，让界面能说"读失败了"而不是假装一张照片都没有。
export async function fetchPhotoIndex(): Promise<{
  photos: PhotoRecord[];
  unconfigured: boolean;
  error?: string;
}> {
  let res: Response;
  try {
    res = await fetch('/api/photos', { cache: 'no-store' });
  } catch {
    return { photos: [], unconfigured: false, error: '照片列表读取失败，请检查网络后刷新' };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      photos: [],
      unconfigured: false,
      error: typeof data.error === 'string' ? data.error : '照片列表读取失败，请稍后刷新',
    };
  }
  return {
    photos: Array.isArray(data.photos) ? (data.photos as PhotoRecord[]) : [],
    unconfigured: Boolean(data.unconfigured),
    error: typeof data.error === 'string' ? data.error : undefined,
  };
}
