import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateImageFileInput,
  detectImageFormatFromBytes,
  normalizeVerdict,
  getDisplayDetectionScore,
  sanitizeExternalUrl,
  escapeHtml,
  inspectMetadataInconsistencies,
  filterHistoryRecords,
  computeEyeTrackingOffset,
  buildEmptyMetadata,
  MISSING_EXIF_NOTE,
} from './verificationLogic';
import type { VerificationRecord } from '../types/truthlens';

test('validateImageFileInput accepts JPG, PNG, WEBP under 10 MB', () => {
  assert.equal(validateImageFileInput({ name: 'photo.jpg', type: 'image/jpeg', size: 2048 }).valid, true);
  assert.equal(validateImageFileInput({ name: 'scan.png', type: 'image/png', size: 50000 }).valid, true);
  assert.equal(validateImageFileInput({ name: 'asset.webp', type: 'image/webp', size: 12000 }).valid, true);
});

test('validateImageFileInput rejects unsupported formats, empty files, and oversized files', () => {
  assert.equal(validateImageFileInput({ name: 'doc.pdf', type: 'application/pdf', size: 1024 }).valid, false);
  assert.equal(validateImageFileInput({ name: 'script.svg', type: 'image/svg+xml', size: 1024 }).valid, false);
  assert.equal(validateImageFileInput({ name: 'empty.jpg', type: 'image/jpeg', size: 0 }).valid, false);
  assert.equal(validateImageFileInput({ name: 'huge.png', type: 'image/png', size: 11 * 1024 * 1024 }).valid, false);
});

test('detectImageFormatFromBytes identifies JPEG, PNG, and WEBP magic bytes', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const unknown = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0, 0, 0, 0, 0, 0, 0, 0]);

  assert.equal(detectImageFormatFromBytes(jpeg), 'JPEG');
  assert.equal(detectImageFormatFromBytes(png), 'PNG');
  assert.equal(detectImageFormatFromBytes(webp), 'WEBP');
  assert.equal(detectImageFormatFromBytes(unknown), 'unknown');
});

test('normalizeVerdict maps known labels and defaults safely to INSUFFICIENT EVIDENCE', () => {
  assert.equal(normalizeVerdict('likely authentic'), 'LIKELY AUTHENTIC');
  assert.equal(normalizeVerdict('POSSIBLY_AI-GENERATED'), 'POSSIBLY AI-GENERATED');
  assert.equal(normalizeVerdict('Possibly Manipulated'), 'POSSIBLY MANIPULATED');
  assert.equal(normalizeVerdict('UNKNOWN_VALUE'), 'INSUFFICIENT EVIDENCE');
  assert.equal(normalizeVerdict(null), 'INSUFFICIENT EVIDENCE');
});

test('getDisplayDetectionScore refuses to return a numeric score when detector is unavailable', () => {
  assert.equal(
    getDisplayDetectionScore({
      status: 'unavailable',
      provider: null,
      aiGeneratedScore: 87,
      scoreInterpretation: null,
      message: 'Unavailable',
    }),
    null
  );
  assert.equal(
    getDisplayDetectionScore({
      status: 'available',
      provider: 'Sightengine',
      aiGeneratedScore: 63.6,
      scoreInterpretation: 'Moderate signal',
      message: 'Completed',
    }),
    64
  );
});

test('sanitizeExternalUrl allows only http/https schemes', () => {
  assert.equal(sanitizeExternalUrl('https://example.com/article?id=1'), 'https://example.com/article?id=1');
  assert.equal(sanitizeExternalUrl('http://news.org/story'), 'http://news.org/story');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('not-a-url'), null);
});

test('escapeHtml neutralizes HTML injection payloads', () => {
  const escaped = escapeHtml('<script>alert("xss")</script> & \'test\'');
  assert.equal(escaped, '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;');
});

test('inspectMetadataInconsistencies flags software editing hints and explains missing EXIF', () => {
  const missing = inspectMetadataInconsistencies({
    declaredMime: 'image/jpeg',
    detectedFormat: 'JPEG',
    software: null,
    captureDate: null,
    cameraMake: null,
    exifPresent: false,
  });
  assert.equal(missing.inconsistencies.length, 0);
  assert.ok(missing.notes.includes(MISSING_EXIF_NOTE));

  const photoshop = inspectMetadataInconsistencies({
    declaredMime: 'image/jpeg',
    detectedFormat: 'PNG',
    software: 'Adobe Photoshop 25.0',
    captureDate: '2099-01-01T00:00:00Z',
    cameraMake: 'Nikon',
    exifPresent: true,
  });
  assert.ok(photoshop.inconsistencies.length >= 3);
});

test('computeEyeTrackingOffset bounds iris translation within maximum radius', () => {
  const center = computeEyeTrackingOffset(500, 500, 500, 500, 18, 12);
  assert.equal(center.x, 0);
  assert.equal(center.y, 0);

  const farRight = computeEyeTrackingOffset(2000, 500, 500, 500, 18, 12);
  assert.ok(farRight.x <= 18 && farRight.x > 17);
  assert.ok(Math.abs(farRight.y) < 0.001);
});

test('filterHistoryRecords filters by search term and verdict category', () => {
  const makeRec = (id: string, fileName: string, caption: string, verdict: VerificationRecord['verdict']): VerificationRecord => ({
    id,
    analyzedAt: '2026-12-25T10:00:00Z',
    fileName,
    thumbnailDataUrl: '',
    originalCaption: caption,
    verdict,
    verdictRationale: 'Test rationale',
    aiAssessment: {
      imageDescription: 'Sample description',
      authenticityAssessment: 'Assessment',
      captionConsistency: { status: 'no-caption', explanation: 'None' },
      visualObservations: [],
      aiGenerationIndicators: [],
      manipulationIndicators: [],
      preliminaryVerdict: verdict,
      verdictRationale: 'Test rationale',
      limitations: [],
    },
    metadata: buildEmptyMetadata(fileName, 'image/jpeg', 1024),
    detector: { status: 'unavailable', provider: null, aiGeneratedScore: null, scoreInterpretation: null, message: 'Unavailable' },
    evidence: {
      visionWebDetectionStatus: 'unavailable',
      searchGroundingStatus: 'unavailable',
      summary: '',
      bestGuessLabels: [],
      matchingPages: [],
      similarImages: [],
      webCitations: [],
      statusMessage: '',
    },
    limitations: [],
    serviceSummary: { geminiAnalysis: true, dedicatedAiDetector: false, visionWebDetection: false, searchGrounding: false },
  });

  const records = [
    makeRec('1', 'harbor.jpg', 'Sunset at Mumbai harbor', 'LIKELY AUTHENTIC'),
    makeRec('2', 'portrait.png', 'Historic conference photo', 'POSSIBLY AI-GENERATED'),
  ];

  assert.equal(filterHistoryRecords(records, '', 'ALL').length, 2);
  assert.equal(filterHistoryRecords(records, 'mumbai', 'ALL').length, 1);
  assert.equal(filterHistoryRecords(records, '', 'POSSIBLY AI-GENERATED').length, 1);
  assert.equal(filterHistoryRecords(records, 'mumbai', 'POSSIBLY AI-GENERATED').length, 0);
});
