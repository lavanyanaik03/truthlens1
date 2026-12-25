import type {
  AiDetectorResult,
  ImageMetadataReport,
  VerdictCategory,
  VerificationRecord,
} from '../types/truthlens';

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const VERDICT_CATEGORIES: VerdictCategory[] = [
  'LIKELY AUTHENTIC',
  'POSSIBLY AI-GENERATED',
  'POSSIBLY MANIPULATED',
  'INSUFFICIENT EVIDENCE',
];

export const MISSING_EXIF_NOTE =
  'Missing EXIF metadata does not automatically indicate manipulation. Social media platforms, messaging apps, screenshots, and privacy tools routinely strip camera metadata.';

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImageFileInput(input: {
  name: string;
  type: string;
  size: number;
}): FileValidationResult {
  const lowerType = (input.type || '').toLowerCase().trim();
  const extMatch = (input.name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';

  const mimeAllowed = ALLOWED_MIME_TYPES.has(lowerType);
  const extAllowed = ALLOWED_EXTENSIONS.has(ext);

  if (!mimeAllowed && !extAllowed) {
    return {
      valid: false,
      error: 'Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.',
    };
  }

  if (lowerType && !mimeAllowed) {
    return {
      valid: false,
      error: `Unsupported MIME type (${lowerType}). Accepted types are JPG, JPEG, PNG, and WEBP.`,
    };
  }

  if (!Number.isFinite(input.size) || input.size <= 0) {
    return {
      valid: false,
      error: 'The selected image appears to be empty or unreadable.',
    };
  }

  if (input.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size (${formatFileSize(input.size)}) exceeds the 10 MB limit.`,
    };
  }

  return { valid: true };
}

export function detectImageFormatFromBytes(bytes: Uint8Array): string {
  if (bytes.length < 12) return 'unknown';

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'JPEG';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'PNG';
  }

  // WEBP: "RIFF" .... "WEBP"
  const riff =
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  const webp =
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  if (riff && webp) {
    return 'WEBP';
  }

  return 'unknown';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeVerdict(raw: unknown): VerdictCategory {
  if (typeof raw !== 'string') return 'INSUFFICIENT EVIDENCE';
  const normalized = raw.trim().toUpperCase().replace(/_/g, ' ');
  if (normalized === 'LIKELY AUTHENTIC') return 'LIKELY AUTHENTIC';
  if (normalized === 'POSSIBLY AI-GENERATED' || normalized === 'POSSIBLY AI GENERATED') {
    return 'POSSIBLY AI-GENERATED';
  }
  if (normalized === 'POSSIBLY MANIPULATED') return 'POSSIBLY MANIPULATED';
  return 'INSUFFICIENT EVIDENCE';
}

export function getDisplayDetectionScore(detector: AiDetectorResult): number | null {
  // Never expose a numeric score unless a genuine external detector returned status === 'available'
  if (detector.status !== 'available') return null;
  if (typeof detector.aiGeneratedScore !== 'number' || !Number.isFinite(detector.aiGeneratedScore)) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round(detector.aiGeneratedScore)));
}

export function sanitizeExternalUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'external source';
  }
}

export function escapeHtml(input: unknown): string {
  const str = String(input ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function inspectMetadataInconsistencies(meta: {
  declaredMime: string;
  detectedFormat: string;
  software: string | null;
  captureDate: string | null;
  cameraMake: string | null;
  exifPresent: boolean;
}): { inconsistencies: string[]; notes: string[] } {
  const inconsistencies: string[] = [];
  const notes: string[] = [];

  if (meta.detectedFormat === 'unknown') {
    inconsistencies.push('File signature bytes could not be matched to standard JPEG, PNG, or WEBP headers.');
  } else {
    const mimeUpper = meta.declaredMime.toUpperCase();
    const expected =
      meta.detectedFormat === 'JPEG'
        ? mimeUpper.includes('JPEG') || mimeUpper.includes('JPG')
        : mimeUpper.includes(meta.detectedFormat);
    if (meta.declaredMime && !expected) {
      inconsistencies.push(
        `Declared file type (${meta.declaredMime}) differs from detected binary signature (${meta.detectedFormat}).`
      );
    }
  }

  if (meta.software) {
    const sw = meta.software.toLowerCase();
    const editingKeywords = [
      'photoshop',
      'gimp',
      'lightroom',
      'snapseed',
      'canva',
      'midjourney',
      'stable diffusion',
      'dall-e',
      'dalle',
      'firefly',
      'comfyui',
      'automatic1111',
      'imagen',
      'affinity',
      'pixlr',
      'remini',
    ];
    const matched = editingKeywords.find((k) => sw.includes(k));
    if (matched) {
      inconsistencies.push(
        `Software metadata tag ("${meta.software}") references image-editing or generative tooling. This indicates post-processing or generation software, though editing alone does not confirm deception.`
      );
    }
  }

  if (meta.captureDate) {
    const parsedDate = new Date(meta.captureDate);
    if (!Number.isNaN(parsedDate.getTime())) {
      const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
      if (parsedDate.getTime() > tomorrow) {
        inconsistencies.push(
          `Embedded capture timestamp (${meta.captureDate}) lies in the future relative to current clock time.`
        );
      }
    }
  }

  if (!meta.exifPresent) {
    notes.push(MISSING_EXIF_NOTE);
  } else if (!meta.cameraMake && !meta.captureDate) {
    notes.push(
      'Partial metadata was found without camera make or capture date. Re-saving or exporting images commonly drops those fields.'
    );
  }

  if (meta.detectedFormat === 'PNG' || meta.detectedFormat === 'WEBP') {
    notes.push(
      `${meta.detectedFormat} files often omit traditional camera EXIF fields even when authentic (for instance, graphics exports or web captures).`
    );
  }

  return { inconsistencies, notes };
}

export function filterHistoryRecords(
  records: VerificationRecord[],
  query: string,
  verdictFilter: VerdictCategory | 'ALL'
): VerificationRecord[] {
  const q = query.trim().toLowerCase();
  return records.filter((rec) => {
    if (verdictFilter !== 'ALL' && rec.verdict !== verdictFilter) {
      return false;
    }
    if (!q) return true;
    return (
      rec.fileName.toLowerCase().includes(q) ||
      rec.originalCaption.toLowerCase().includes(q) ||
      rec.verdict.toLowerCase().includes(q) ||
      rec.aiAssessment.imageDescription.toLowerCase().includes(q)
    );
  });
}

export function formatAnalysisDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeEyeTrackingOffset(
  cursorX: number,
  cursorY: number,
  centerX: number,
  centerY: number,
  maxOffsetX: number,
  maxOffsetY: number
): { x: number; y: number } {
  const dx = cursorX - centerX;
  const dy = cursorY - centerY;
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < 1) {
    return { x: 0, y: 0 };
  }
  // Smooth falloff so eye moves naturally without snapping
  const responseRadius = 420;
  const factor = Math.min(1, dist / responseRadius);
  const eased = Math.sin((factor * Math.PI) / 2);
  return {
    x: (dx / dist) * maxOffsetX * eased,
    y: (dy / dist) * maxOffsetY * eased,
  };
}

export function buildEmptyMetadata(
  fileName: string,
  declaredMime: string,
  fileSizeBytes: number
): ImageMetadataReport {
  return {
    fileName,
    fileType: declaredMime,
    declaredMime,
    detectedFormat: 'unknown',
    fileSizeBytes,
    width: null,
    height: null,
    exifPresent: false,
    cameraMake: null,
    cameraModel: null,
    lensModel: null,
    captureDate: null,
    software: null,
    orientation: null,
    colorSpace: null,
    exposureTime: null,
    fNumber: null,
    iso: null,
    hasGpsData: false,
    inconsistencies: [],
    notes: [MISSING_EXIF_NOTE],
  };
}
