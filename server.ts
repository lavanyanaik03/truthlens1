import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import exifr from 'exifr';
import { GoogleGenAI } from '@google/genai';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MISSING_EXIF_NOTE,
  detectImageFormatFromBytes,
  extractDomain,
  inspectMetadataInconsistencies,
  normalizeVerdict,
  sanitizeExternalUrl,
} from './src/utils/verificationLogic';
import type {
  AiDetectorResult,
  AiVisualAssessment,
  EvidenceSourceItem,
  ExternalEvidenceResult,
  ImageMetadataReport,
  ServiceHealthStatus,
  StreamEvent,
  VerificationRecord,
} from './src/types/truthlens';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const GEMINI_MODEL = 'gemini-helium';

function hasValidEnvKey(val: string | undefined): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('MY_') || trimmed.includes('YOUR_')) return false;
  return true;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!hasValidEnvKey(apiKey)) return null;
  return new GoogleGenAI({
    apiKey: apiKey!.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getServiceHealth(): ServiceHealthStatus {
  const geminiReady = hasValidEnvKey(process.env.GEMINI_API_KEY);
  const visionReady = hasValidEnvKey(process.env.GOOGLE_VISION_API_KEY);
  const sightengineReady =
    hasValidEnvKey(process.env.SIGHTENGINE_API_USER) &&
    hasValidEnvKey(process.env.SIGHTENGINE_API_SECRET);
  const hiveReady = hasValidEnvKey(process.env.HIVE_API_KEY);

  return {
    geminiAnalysis: {
      configured: geminiReady,
      model: GEMINI_MODEL,
      note: geminiReady
        ? 'Connected on the server for visual reasoning, caption evaluation, and structured findings.'
        : 'GEMINI_API_KEY is not configured in server environment secrets.',
    },
    searchGrounding: {
      configured: geminiReady,
      provider: 'Gemini Google Search Grounding',
      note: geminiReady
        ? 'Available on the server to look up contextual web sources based on visual observations and caption.'
        : 'Requires GEMINI_API_KEY in server environment secrets.',
    },
    visionWebDetection: {
      configured: visionReady,
      provider: 'Google Cloud Vision Web Detection',
      note: visionReady
        ? 'Configured for reverse image page matching and visually similar image discovery.'
        : 'Optional reverse image matching is not configured. Add GOOGLE_VISION_API_KEY to server secrets to enable exact matching-page search.',
    },
    dedicatedAiDetector: {
      configured: sightengineReady || hiveReady,
      provider: sightengineReady ? 'Sightengine GenAI' : hiveReady ? 'Hive AI Detection' : null,
      note: sightengineReady
        ? 'Sightengine GenAI detection is active and supplies numerical AI-generation probabilities.'
        : hiveReady
        ? 'Hive AI detection is active and supplies numerical AI-generation probabilities.'
        : 'No dedicated AI-image detector credentials are configured. Visual reasoning will run separately without fabricated numeric detection scores.',
    },
    serverTimestamp: new Date().toISOString(),
  };
}

// Sliding-window in-memory rate limiter for /api/analyze
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 25;

function rateLimitAnalyze(req: Request, res: Response, next: NextFunction): void {
  const ip =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.socket.remoteAddress) || 'unknown';
  const now = Date.now();
  const timestamps = (rateBuckets.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Too many verification requests from this connection. Please wait a few minutes and try again.',
    });
    return;
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  next();
}

function sendNdjsonEvent(res: Response, event: StreamEvent): void {
  if (!res.writableEnded) {
    res.write(`${JSON.stringify(event)}\n`);
  }
}

function parseDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  const cleanBase64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0) return null;
  return { mimeType, buffer };
}

function normalizeMimeForGemini(detectedFormat: string, declaredMime: string): string {
  if (detectedFormat === 'JPEG') return 'image/jpeg';
  if (detectedFormat === 'PNG') return 'image/png';
  if (detectedFormat === 'WEBP') return 'image/webp';
  return declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime;
}

async function extractServerMetadata(
  buffer: Buffer,
  fileName: string,
  declaredMime: string,
  detectedFormat: string,
  width: number | null,
  height: number | null,
  clientExif: Record<string, unknown> | null
): Promise<ImageMetadataReport> {
  let parsed: Record<string, unknown> | null = null;
  try {
    const raw = await exifr.parse(buffer, {
      tiff: true,
      exif: true,
      gps: true,
      xmp: true,
      icc: false,
      iptc: true,
    });
    if (raw && typeof raw === 'object') {
      parsed = raw as Record<string, unknown>;
    }
  } catch {
    parsed = null;
  }

  const pickString = (key: string, fallbackKey?: string): string | null => {
    const v = parsed?.[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (v != null && (typeof v === 'number' || typeof v === 'boolean')) return String(v);
    if (fallbackKey && clientExif && typeof clientExif[fallbackKey] === 'string') {
      const cv = (clientExif[fallbackKey] as string).trim();
      return cv || null;
    }
    return null;
  };

  let captureDate: string | null = null;
  const rawDate = parsed?.DateTimeOriginal ?? parsed?.CreateDate ?? parsed?.ModifyDate;
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    captureDate = rawDate.toISOString();
  } else if (typeof rawDate === 'string' && rawDate.trim()) {
    captureDate = rawDate.trim();
  } else if (clientExif && typeof clientExif.captureDate === 'string') {
    captureDate = clientExif.captureDate;
  }

  const cameraMake = pickString('Make', 'cameraMake');
  const cameraModel = pickString('Model', 'cameraModel');
  const lensModel = pickString('LensModel', 'lensModel');
  const software = pickString('Software', 'software') ?? pickString('CreatorTool');
  const orientation = pickString('Orientation', 'orientation');
  const colorSpace = pickString('ColorSpace', 'colorSpace');
  const exposureTime = pickString('ExposureTime', 'exposureTime');
  const fNumber = parsed?.FNumber != null ? `f/${parsed.FNumber}` : (typeof clientExif?.fNumber === 'string' ? clientExif.fNumber : null);
  const iso = pickString('ISO', 'iso');
  const hasGpsData = Boolean(
    (parsed?.latitude != null && parsed?.longitude != null) || clientExif?.hasGpsData === true
  );

  const exifPresent = Boolean(
    parsed && Object.keys(parsed).length > 0 &&
      (cameraMake || cameraModel || captureDate || software || lensModel || exposureTime || fNumber || iso || hasGpsData)
  );

  const { inconsistencies, notes } = inspectMetadataInconsistencies({
    declaredMime,
    detectedFormat,
    software,
    captureDate,
    cameraMake,
    exifPresent,
  });

  return {
    fileName,
    fileType: declaredMime,
    declaredMime,
    detectedFormat,
    fileSizeBytes: buffer.length,
    width: typeof width === 'number' && Number.isFinite(width) ? width : null,
    height: typeof height === 'number' && Number.isFinite(height) ? height : null,
    exifPresent,
    cameraMake,
    cameraModel,
    lensModel,
    captureDate,
    software,
    orientation,
    colorSpace,
    exposureTime,
    fNumber,
    iso,
    hasGpsData,
    inconsistencies,
    notes: notes.length > 0 ? notes : [MISSING_EXIF_NOTE],
  };
}

async function runGeminiVisualAnalysis(
  ai: GoogleGenAI,
  imageBase64: string,
  mimeType: string,
  originalCaption: string,
  metadata: ImageMetadataReport
): Promise<AiVisualAssessment> {
  const captionText = originalCaption.trim()
    ? `Original Caption provided by user: "${originalCaption.trim()}"`
    : 'Original Caption provided by user: NONE (no caption supplied).';

  const metadataSummary = [
    `File format: ${metadata.detectedFormat}`,
    `Dimensions: ${metadata.width && metadata.height ? `${metadata.width}x${metadata.height}` : 'unknown'}`,
    `EXIF present: ${metadata.exifPresent ? 'yes' : 'no'}`,
    metadata.cameraMake ? `Camera: ${metadata.cameraMake} ${metadata.cameraModel || ''}`.trim() : null,
    metadata.software ? `Software tag: ${metadata.software}` : null,
    metadata.captureDate ? `Embedded capture date: ${metadata.captureDate}` : null,
  ]
    .filter(Boolean)
    .join('; ');

  const prompt = `Analyze this image carefully as an objective, conservative image-authenticity analyst.
${captionText}
Technical metadata snapshot: ${metadataSummary}.

Examine:
1. Exactly what is visibly depicted in the image (subjects, setting, text, signage, lighting, weather, era clues).
2. Whether the Original Caption (if provided) matches the visible visual content. If no caption was provided, set captionConsistency.status to "no-caption".
3. Objective visual observations (lighting consistency, shadows, perspective, reflections, depth of field, typography/text accuracy, anatomy, repeating patterns, edge blending).
4. Potential AI-generation indicators (only cite genuinely visible cues; if none appear, return an empty array or explicitly state none were observed).
5. Potential manipulation/editing indicators (splicing edges, inconsistent noise, cloning, color mismatches, compositing halos).
6. Preliminary verdict strictly from these 4 categories:
   - "LIKELY AUTHENTIC" (natural optical characteristics, no clear manipulation/AI anomalies, and caption is consistent if provided)
   - "POSSIBLY AI-GENERATED" (multiple visual cues suggestive of synthetic image generation)
   - "POSSIBLY MANIPULATED" (clear indicators of editing, splicing, alteration, or strong mismatch with stated caption context)
   - "INSUFFICIENT EVIDENCE" (ambiguous, low-res, screenshot, graphic, or inconclusive — prefer this whenever uncertain!)
7. Honest limitations (remember: visual inspection alone cannot prove authenticity, cannot replace provenance verification, and missing EXIF does NOT prove manipulation).

NEVER fabricate numerical AI-detection probabilities or claim absolute certainty. Keep every statement grounded in what is actually visible.`;

  const schema = {
    type: 'object',
    properties: {
      imageDescription: { type: 'string' },
      authenticityAssessment: { type: 'string' },
      captionConsistency: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['consistent', 'partially-consistent', 'inconsistent', 'no-caption', 'unverifiable'],
          },
          explanation: { type: 'string' },
        },
        required: ['status', 'explanation'],
      },
      visualObservations: { type: 'array', items: { type: 'string' } },
      aiGenerationIndicators: { type: 'array', items: { type: 'string' } },
      manipulationIndicators: { type: 'array', items: { type: 'string' } },
      preliminaryVerdict: {
        type: 'string',
        enum: [
          'LIKELY AUTHENTIC',
          'POSSIBLY AI-GENERATED',
          'POSSIBLY MANIPULATED',
          'INSUFFICIENT EVIDENCE',
        ],
      },
      verdictRationale: { type: 'string' },
      limitations: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'imageDescription',
      'authenticityAssessment',
      'captionConsistency',
      'visualObservations',
      'aiGenerationIndicators',
      'manipulationIndicators',
      'preliminaryVerdict',
      'verdictRationale',
      'limitations',
    ],
  };

  const interaction = await withTimeout(
    ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are TRUTHLENS, an objective forensic visual analyst. Be cautious, evidence-based, and transparent about uncertainty. Never invent URLs, publication dates, or numerical detector scores. Respond strictly in JSON matching the requested schema.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: imageBase64,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
      store: false,
    }),
    60000,
    'Visual analysis'
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response during visual analysis.');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Gemini returned malformed JSON during visual analysis.');
  }

  const capObj = (parsed.captionConsistency ?? {}) as Record<string, unknown>;
  const validCapStatuses = new Set([
    'consistent',
    'partially-consistent',
    'inconsistent',
    'no-caption',
    'unverifiable',
  ]);
  const capStatusRaw = typeof capObj.status === 'string' ? capObj.status : 'unverifiable';
  const captionStatus = !originalCaption.trim()
    ? 'no-caption'
    : (validCapStatuses.has(capStatusRaw)
        ? (capStatusRaw as AiVisualAssessment['captionConsistency']['status'])
        : 'unverifiable');

  const toStringArray = (val: unknown): string[] =>
    Array.isArray(val) ? val.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()) : [];

  return {
    imageDescription:
      typeof parsed.imageDescription === 'string'
        ? parsed.imageDescription.trim()
        : 'No description returned.',
    authenticityAssessment:
      typeof parsed.authenticityAssessment === 'string'
        ? parsed.authenticityAssessment.trim()
        : 'No authenticity narrative returned.',
    captionConsistency: {
      status: captionStatus,
      explanation: !originalCaption.trim()
        ? 'No original caption was provided for comparison.'
        : typeof capObj.explanation === 'string' && capObj.explanation.trim()
        ? capObj.explanation.trim()
        : 'Caption consistency could not be determined from visual evidence alone.',
    },
    visualObservations: toStringArray(parsed.visualObservations),
    aiGenerationIndicators: toStringArray(parsed.aiGenerationIndicators),
    manipulationIndicators: toStringArray(parsed.manipulationIndicators),
    preliminaryVerdict: normalizeVerdict(parsed.preliminaryVerdict),
    verdictRationale:
      typeof parsed.verdictRationale === 'string'
        ? parsed.verdictRationale.trim()
        : 'Assessment based on visual inspection and available metadata.',
    limitations: toStringArray(parsed.limitations),
  };
}

async function runGoogleVisionWebDetection(imageBase64: string): Promise<{
  status: 'available' | 'unavailable' | 'error';
  bestGuessLabels: string[];
  matchingPages: EvidenceSourceItem[];
  similarImages: EvidenceSourceItem[];
  message: string;
}> {
  const visionKey = process.env.GOOGLE_VISION_API_KEY;
  if (!hasValidEnvKey(visionKey)) {
    return {
      status: 'unavailable',
      bestGuessLabels: [],
      matchingPages: [],
      similarImages: [],
      message:
        'Reverse image matching (Google Cloud Vision Web Detection) is unavailable because GOOGLE_VISION_API_KEY is not configured on the server.',
    };
  }

  try {
    const endpoint = `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(
      visionKey!.trim()
    )}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        requests: [
          {
            image: { content: imageBase64 },
            features: [{ type: 'WEB_DETECTION', maxResults: 10 }],
          },
        ],
      }),
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return {
        status: 'error',
        bestGuessLabels: [],
        matchingPages: [],
        similarImages: [],
        message: `Google Vision Web Detection returned HTTP ${resp.status}. Verify that the Vision API is enabled and billed on your Google Cloud project.`,
      };
    }

    const data = (await resp.json()) as {
      responses?: Array<{
        webDetection?: {
          bestGuessLabels?: Array<{ label?: string }>;
          pagesWithMatchingImages?: Array<{ url?: string; pageTitle?: string }>;
          visuallySimilarImages?: Array<{ url?: string }>;
        };
      }>;
    };

    const wd = data.responses?.[0]?.webDetection;
    const bestGuessLabels = (wd?.bestGuessLabels ?? [])
      .map((l) => l.label?.trim())
      .filter((x): x is string => Boolean(x));

    const matchingPages: EvidenceSourceItem[] = [];
    for (const p of wd?.pagesWithMatchingImages ?? []) {
      const safe = sanitizeExternalUrl(p.url);
      if (!safe) continue;
      matchingPages.push({
        title: (p.pageTitle || '').replace(/<[^>]*>/g, '').trim() || extractDomain(safe),
        url: safe,
        domain: extractDomain(safe),
        sourceType: 'matching-page',
      });
    }

    const similarImages: EvidenceSourceItem[] = [];
    for (const img of wd?.visuallySimilarImages ?? []) {
      const safe = sanitizeExternalUrl(img.url);
      if (!safe) continue;
      similarImages.push({
        title: extractDomain(safe),
        url: safe,
        domain: extractDomain(safe),
        sourceType: 'similar-image',
      });
    }

    return {
      status: 'available',
      bestGuessLabels,
      matchingPages: matchingPages.slice(0, 8),
      similarImages: similarImages.slice(0, 6),
      message: `Google Vision Web Detection completed (${matchingPages.length} matching page${matchingPages.length === 1 ? '' : 's'}, ${similarImages.length} similar image${similarImages.length === 1 ? '' : 's'}).`,
    };
  } catch (err) {
    return {
      status: 'error',
      bestGuessLabels: [],
      matchingPages: [],
      similarImages: [],
      message: `Reverse image matching encountered an error: ${err instanceof Error ? err.message : 'Network timeout'}.`,
    };
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)} seconds.`));
    }, ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function runGeminiSearchGrounding(
  ai: GoogleGenAI,
  imageDescription: string,
  originalCaption: string
): Promise<{
  status: 'available' | 'unavailable' | 'error';
  summary: string;
  webCitations: EvidenceSourceItem[];
  message: string;
}> {
  if (!imageDescription && !originalCaption.trim()) {
    return {
      status: 'unavailable',
      summary: '',
      webCitations: [],
      message: 'Not enough descriptive text to perform contextual web search.',
    };
  }

  try {
    const queryPrompt = originalCaption.trim()
      ? `Search the web to check whether there is public reporting, fact-checks, or original context matching this image description and caption. Note that this is a text-based web context lookup, not a pixel-level reverse image match.\nImage description: ${imageDescription}\nCaption: "${originalCaption.trim()}"\nProvide a concise, neutral summary of what web sources confirm, contradict, or fail to show. Mention publication dates only when explicitly shown in sources.`
      : `Search the web for public context or news matching what is visibly described here (note clearly that this is a text-based web context search, not a pixel-level reverse image match):\nImage description: ${imageDescription}\nKeep the summary concise and neutral. Do not fabricate matches or URLs.`;

    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: queryPrompt,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }),
      16000,
      'Contextual web search'
    );

    const seen = new Set<string>();
    const webCitations: EvidenceSourceItem[] = [];

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                const safe = sanitizeExternalUrl(ann.url);
                if (safe && !seen.has(safe)) {
                  seen.add(safe);
                  webCitations.push({
                    title: ann.title?.trim() || extractDomain(safe),
                    url: safe,
                    domain: extractDomain(safe),
                    sourceType: 'web-citation',
                  });
                }
              }
            }
          }
        }
      }
    }

    const summary = interaction.output_text?.trim() || '';
    return {
      status: 'available',
      summary,
      webCitations: webCitations.slice(0, 8),
      message:
        webCitations.length > 0
          ? `Contextual web search returned ${webCitations.length} grounded source link${webCitations.length === 1 ? '' : 's'}.`
          : 'Contextual web search completed without direct matching source citations.',
    };
  } catch (err) {
    return {
      status: 'error',
      summary: '',
      webCitations: [],
      message: `Contextual web search could not be completed: ${err instanceof Error ? err.message : 'Service error'}.`,
    };
  }
}

async function runDedicatedAiDetection(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<AiDetectorResult> {
  const seUser = process.env.SIGHTENGINE_API_USER;
  const seSecret = process.env.SIGHTENGINE_API_SECRET;
  const hiveKey = process.env.HIVE_API_KEY;

  if (hasValidEnvKey(seUser) && hasValidEnvKey(seSecret)) {
    try {
      const form = new FormData();
      form.append('media', new Blob([new Uint8Array(buffer)], { type: mimeType }), fileName);
      form.append('models', 'genai');
      form.append('api_user', seUser!.trim());
      form.append('api_secret', seSecret!.trim());

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const resp = await fetch('https://api.sightengine.com/1.0/check.json', {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!resp.ok) {
        return {
          status: 'error',
          provider: 'Sightengine GenAI',
          aiGeneratedScore: null,
          scoreInterpretation: null,
          message: `Sightengine detector returned HTTP ${resp.status}. Check your Sightengine credentials and quota.`,
        };
      }

      const data = (await resp.json()) as {
        status?: string;
        type?: { ai_generated?: number };
        error?: { message?: string };
      };
      if (data.status === 'success' && typeof data.type?.ai_generated === 'number') {
        const pct = Math.round(data.type.ai_generated * 100);
        return {
          status: 'available',
          provider: 'Sightengine GenAI',
          aiGeneratedScore: pct,
          scoreInterpretation:
            pct >= 70
              ? 'Elevated synthetic-generation signal returned by Sightengine.'
              : pct >= 35
              ? 'Ambiguous/mixed synthetic-generation signal returned by Sightengine.'
              : 'Low synthetic-generation signal returned by Sightengine. Remember: a low score does not prove authenticity.',
          message: 'Dedicated AI-image detection completed via Sightengine GenAI.',
        };
      }
      return {
        status: 'error',
        provider: 'Sightengine GenAI',
        aiGeneratedScore: null,
        scoreInterpretation: null,
        message: data.error?.message || 'Sightengine response did not contain a valid genai score.',
      };
    } catch (err) {
      return {
        status: 'error',
        provider: 'Sightengine GenAI',
        aiGeneratedScore: null,
        scoreInterpretation: null,
        message: `Sightengine request failed: ${err instanceof Error ? err.message : 'Network error'}.`,
      };
    }
  }

  if (hasValidEnvKey(hiveKey)) {
    try {
      const form = new FormData();
      form.append('media', new Blob([new Uint8Array(buffer)], { type: mimeType }), fileName);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const resp = await fetch('https://api.thehive.ai/api/v2/task/sync', {
        method: 'POST',
        headers: { Authorization: `Token ${hiveKey!.trim()}` },
        body: form,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!resp.ok) {
        return {
          status: 'error',
          provider: 'Hive AI Detection',
          aiGeneratedScore: null,
          scoreInterpretation: null,
          message: `Hive AI detector returned HTTP ${resp.status}. Verify your HIVE_API_KEY and quota.`,
        };
      }

      const data = (await resp.json()) as {
        status?: Array<{
          response?: {
            output?: Array<{ classes?: Array<{ class?: string; score?: number }> }>;
          };
        }>;
      };
      const classes = data.status?.[0]?.response?.output?.[0]?.classes ?? [];
      const aiClass = classes.find((c) => c.class === 'ai_generated');
      if (aiClass && typeof aiClass.score === 'number') {
        const pct = Math.round(aiClass.score * 100);
        return {
          status: 'available',
          provider: 'Hive AI Detection',
          aiGeneratedScore: pct,
          scoreInterpretation:
            pct >= 70
              ? 'Elevated synthetic-generation signal returned by Hive.'
              : pct >= 35
              ? 'Ambiguous/mixed synthetic-generation signal returned by Hive.'
              : 'Low synthetic-generation signal returned by Hive. Remember: a low score does not prove authenticity.',
          message: 'Dedicated AI-image detection completed via Hive.',
        };
      }
      return {
        status: 'error',
        provider: 'Hive AI Detection',
        aiGeneratedScore: null,
        scoreInterpretation: null,
        message: 'Hive response did not include an ai_generated score class.',
      };
    } catch (err) {
      return {
        status: 'error',
        provider: 'Hive AI Detection',
        aiGeneratedScore: null,
        scoreInterpretation: null,
        message: `Hive request failed: ${err instanceof Error ? err.message : 'Network error'}.`,
      };
    }
  }

  return {
    status: 'unavailable',
    provider: null,
    aiGeneratedScore: null,
    scoreInterpretation: null,
    message:
      'Dedicated AI-image detector is unavailable. Configure SIGHTENGINE_API_USER + SIGHTENGINE_API_SECRET or HIVE_API_KEY in server secrets to enable genuine numerical detection scores. Visual analysis remains strictly separate.',
  };
}

function classifyUpstreamGeminiError(err: unknown): { message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      code: 'GEMINI_AUTH_ERROR',
      message:
        'Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets and try again.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      code: 'GEMINI_QUOTA_ERROR',
      message:
        'Gemini API quota has been reached for this key. Please check your quota or API tier in Settings > Secrets.',
    };
  }
  return {
    code: 'GEMINI_ERROR',
    message: `Visual analysis failed: ${raw}`,
  };
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self)');
    next();
  });

  app.use(express.json({ limit: '18mb' }));

  app.get('/api/health', (_req, res) => {
    res.json(getServiceHealth());
  });

  app.post('/api/analyze', rateLimitAnalyze, async (req, res) => {
    const body = (req.body ?? {}) as {
      imageDataUrl?: unknown;
      fileName?: unknown;
      fileType?: unknown;
      width?: unknown;
      height?: unknown;
      originalCaption?: unknown;
      thumbnailDataUrl?: unknown;
      clientExif?: unknown;
    };

    if (typeof body.imageDataUrl !== 'string' || !body.imageDataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'A valid base64 image data URL (JPG, PNG, or WEBP) is required.' });
      return;
    }

    const parsed = parseDataUrl(body.imageDataUrl);
    if (!parsed) {
      res.status(400).json({ error: 'The uploaded image data could not be decoded.' });
      return;
    }

    const declaredMime =
      typeof body.fileType === 'string' && body.fileType.trim()
        ? body.fileType.trim().toLowerCase()
        : parsed.mimeType;

    if (!ALLOWED_MIME_TYPES.has(parsed.mimeType) && !ALLOWED_MIME_TYPES.has(declaredMime)) {
      res.status(400).json({ error: 'Unsupported format. Please submit a JPG, JPEG, PNG, or WEBP image.' });
      return;
    }

    if (parsed.buffer.length > MAX_FILE_SIZE_BYTES) {
      res.status(413).json({ error: 'Image exceeds the 10 MB upload limit.' });
      return;
    }

    const detectedFormat = detectImageFormatFromBytes(new Uint8Array(parsed.buffer));
    if (detectedFormat === 'unknown') {
      res.status(400).json({
        error: 'The uploaded file content does not match a valid JPEG, PNG, or WEBP image signature.',
      });
      return;
    }

    const fileName =
      typeof body.fileName === 'string' && body.fileName.trim()
        ? body.fileName.trim().slice(0, 120)
        : `image.${detectedFormat.toLowerCase()}`;
    const originalCaption =
      typeof body.originalCaption === 'string' ? body.originalCaption.trim().slice(0, 600) : '';
    const width = typeof body.width === 'number' && Number.isFinite(body.width) ? Math.round(body.width) : null;
    const height = typeof body.height === 'number' && Number.isFinite(body.height) ? Math.round(body.height) : null;
    const thumbnailDataUrl =
      typeof body.thumbnailDataUrl === 'string' && body.thumbnailDataUrl.startsWith('data:image/')
        ? body.thumbnailDataUrl
        : '';
    const clientExif =
      body.clientExif && typeof body.clientExif === 'object'
        ? (body.clientExif as Record<string, unknown>)
        : null;

    // Stream NDJSON real stage events
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const ai = getGeminiClient();
    const mimeForApis = normalizeMimeForGemini(detectedFormat, parsed.mimeType);
    const imageBase64 = parsed.buffer.toString('base64');

    try {
      // 1. Image Processing
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'processing',
        status: 'active',
        detail: 'Validating binary signature and decoding image buffer...',
      });
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'processing',
        status: 'completed',
        detail: `Verified ${detectedFormat} image (${Math.round(parsed.buffer.length / 1024)} KB).`,
      });

      // 2. Metadata Inspection (runs immediately on real buffer)
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'metadata',
        status: 'active',
        detail: 'Parsing EXIF, TIFF, XMP, and software tags...',
      });
      const metadata = await extractServerMetadata(
        parsed.buffer,
        fileName,
        declaredMime,
        detectedFormat,
        width,
        height,
        clientExif
      );
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'metadata',
        status: 'completed',
        detail: metadata.exifPresent
          ? `Found EXIF metadata${metadata.cameraMake ? ` (${metadata.cameraMake})` : ''}.`
          : 'No embedded camera EXIF metadata found.',
      });

      // 3. Visual Analysis (real Gemini call)
      if (!ai) {
        sendNdjsonEvent(res, {
          type: 'stage',
          stage: 'visual',
          status: 'error',
          detail: 'GEMINI_API_KEY is not configured in server secrets.',
        });
        sendNdjsonEvent(res, {
          type: 'error',
          code: 'GEMINI_MISSING',
          message:
            'Gemini AI visual analysis cannot run because GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets (or your local .env file) and retry.',
        });
        res.end();
        return;
      }

      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'visual',
        status: 'active',
        detail: 'Examining visible subjects, lighting, edges, and synthetic cues with Gemini...',
      });
      const visualAssessment = await runGeminiVisualAnalysis(
        ai,
        imageBase64,
        mimeForApis,
        originalCaption,
        metadata
      );
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'visual',
        status: 'completed',
        detail: `Visual examination completed (${visualAssessment.visualObservations.length} observations).`,
      });

      // 4. Caption Assessment
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'caption',
        status: 'active',
        detail: originalCaption
          ? 'Evaluating consistency between visible scene and original caption...'
          : 'No original caption supplied; recording caption status...',
      });
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'caption',
        status: 'completed',
        detail: originalCaption
          ? `Caption status: ${visualAssessment.captionConsistency.status.replace(/-/g, ' ')}.`
          : 'Skipped caption comparison (no caption provided).',
      });

      // 5. External Evidence Retrieval + Dedicated AI Detector (parallel real calls)
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'evidence',
        status: 'active',
        detail: 'Checking configured web evidence and dedicated AI-detection services...',
      });

      const [visionResult, groundingResult, detectorResult] = await Promise.all([
        runGoogleVisionWebDetection(imageBase64),
        runGeminiSearchGrounding(ai, visualAssessment.imageDescription, originalCaption),
        runDedicatedAiDetection(parsed.buffer, fileName, mimeForApis),
      ]);

      const evidence: ExternalEvidenceResult = {
        visionWebDetectionStatus: visionResult.status,
        searchGroundingStatus: groundingResult.status,
        summary: groundingResult.summary,
        bestGuessLabels: visionResult.bestGuessLabels,
        matchingPages: visionResult.matchingPages,
        similarImages: visionResult.similarImages,
        webCitations: groundingResult.webCitations,
        statusMessage: `${visionResult.message} ${groundingResult.message}`.trim(),
      };

      const evidenceWarning =
        visionResult.status === 'unavailable' && groundingResult.status !== 'available';
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'evidence',
        status: evidenceWarning ? 'warning' : 'completed',
        detail:
          visionResult.status === 'available'
            ? `Matched ${visionResult.matchingPages.length} pages & ${groundingResult.webCitations.length} web citations.`
            : groundingResult.status === 'available'
            ? `Reverse image search unavailable; web context returned ${groundingResult.webCitations.length} citations.`
            : 'External evidence services unavailable.',
      });

      // 6. Final Assessment
      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'final',
        status: 'active',
        detail: 'Assembling structured report and recording limitations...',
      });

      const limitations = Array.from(
        new Set([
          ...visualAssessment.limitations,
          'Automated visual reasoning and AI detectors are probabilistic tools and can miss sophisticated edits or misclassify authentic photographs.',
          'A low AI-detection score does not prove an image is authentic, unedited, or accurately captioned.',
          MISSING_EXIF_NOTE,
          ...(visionResult.status !== 'available'
            ? ['Pixel-level reverse image search (matching pages & visually similar images) was unavailable for this check.']
            : []),
          ...(detectorResult.status !== 'available'
            ? ['No dedicated numerical AI-image detector score was returned for this check.']
            : []),
        ])
      );

      // Combine conservatively: do not upgrade to authentic if strong caption mismatch exists
      let finalVerdict = visualAssessment.preliminaryVerdict;
      if (
        detectorResult.status === 'available' &&
        typeof detectorResult.aiGeneratedScore === 'number' &&
        detectorResult.aiGeneratedScore >= 80 &&
        finalVerdict === 'LIKELY AUTHENTIC'
      ) {
        finalVerdict = 'POSSIBLY AI-GENERATED';
      }

      const record: VerificationRecord = {
        id: crypto.randomUUID(),
        analyzedAt: new Date().toISOString(),
        fileName,
        thumbnailDataUrl,
        originalCaption,
        verdict: finalVerdict,
        verdictRationale: visualAssessment.verdictRationale,
        aiAssessment: visualAssessment,
        metadata,
        detector: detectorResult,
        evidence,
        limitations,
        serviceSummary: {
          geminiAnalysis: true,
          dedicatedAiDetector: detectorResult.status === 'available',
          visionWebDetection: visionResult.status === 'available',
          searchGrounding: groundingResult.status === 'available',
        },
      };

      sendNdjsonEvent(res, {
        type: 'stage',
        stage: 'final',
        status: 'completed',
        detail: `Assessment ready: ${finalVerdict}.`,
      });
      sendNdjsonEvent(res, { type: 'result', record });
      res.end();
    } catch (err) {
      const classified = classifyUpstreamGeminiError(err);
      sendNdjsonEvent(res, {
        type: 'error',
        code: classified.code,
        message: classified.message,
      });
      res.end();
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TRUTHLENS server running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start TRUTHLENS server:', err);
  process.exit(1);
});
