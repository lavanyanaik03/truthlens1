import exifr from 'exifr';

export interface ClientImageBundle {
  fileName: string;
  fileType: string;
  fileSize: number;
  width: number | null;
  height: number | null;
  dataUrl: string;
  thumbnailDataUrl: string;
  clientExif: Record<string, string | number | boolean | null> | null;
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

export function measureImageDimensionsAndThumbnail(
  dataUrl: string,
  maxThumbWidth = 420
): Promise<{ width: number | null; height: number | null; thumbnailDataUrl: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || null;
      const height = img.naturalHeight || null;
      try {
        const scale = width && width > maxThumbWidth ? maxThumbWidth / width : 1;
        const tw = Math.max(1, Math.round((width || maxThumbWidth) * scale));
        const th = Math.max(1, Math.round((height || maxThumbWidth) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, tw, th);
          const thumb = canvas.toDataURL('image/jpeg', 0.72);
          resolve({ width, height, thumbnailDataUrl: thumb });
          return;
        }
      } catch {
        // Fallback below
      }
      resolve({ width, height, thumbnailDataUrl: '' });
    };
    img.onerror = () => resolve({ width: null, height: null, thumbnailDataUrl: '' });
    img.src = dataUrl;
  });
}

export async function extractClientExifSummary(
  file: Blob
): Promise<Record<string, string | number | boolean | null> | null> {
  try {
    const parsed = await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: true,
      xmp: false,
      icc: false,
      iptc: false,
    });
    if (!parsed || typeof parsed !== 'object') return null;

    const record = parsed as Record<string, unknown>;
    const dateVal = record.DateTimeOriginal ?? record.CreateDate ?? record.ModifyDate;
    const captureDate =
      dateVal instanceof Date
        ? dateVal.toISOString()
        : typeof dateVal === 'string'
        ? dateVal
        : null;

    return {
      cameraMake: typeof record.Make === 'string' ? record.Make.trim() : null,
      cameraModel: typeof record.Model === 'string' ? record.Model.trim() : null,
      lensModel: typeof record.LensModel === 'string' ? record.LensModel.trim() : null,
      software: typeof record.Software === 'string' ? record.Software.trim() : null,
      captureDate,
      orientation: record.Orientation != null ? String(record.Orientation) : null,
      colorSpace: record.ColorSpace != null ? String(record.ColorSpace) : null,
      exposureTime: record.ExposureTime != null ? String(record.ExposureTime) : null,
      fNumber: record.FNumber != null ? `f/${record.FNumber}` : null,
      iso: record.ISO != null ? String(record.ISO) : null,
      hasGpsData: Boolean(record.latitude != null && record.longitude != null),
    };
  } catch {
    return null;
  }
}

export async function prepareClientImage(file: File): Promise<ClientImageBundle> {
  const dataUrl = await readFileAsDataUrl(file);
  const [{ width, height, thumbnailDataUrl }, clientExif] = await Promise.all([
    measureImageDimensionsAndThumbnail(dataUrl),
    extractClientExifSummary(file),
  ]);

  return {
    fileName: file.name || 'image.jpg',
    fileType: file.type || 'image/jpeg',
    fileSize: file.size,
    width,
    height,
    dataUrl,
    thumbnailDataUrl,
    clientExif,
  };
}
