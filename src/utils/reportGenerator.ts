import type { VerificationRecord } from '../types/truthlens';
import {
  escapeHtml,
  formatAnalysisDate,
  formatFileSize,
  getDisplayDetectionScore,
  sanitizeExternalUrl,
} from './verificationLogic';

export function generateHtmlReport(record: VerificationRecord): string {
  const score = getDisplayDetectionScore(record.detector);
  const verdictLabel = escapeHtml(record.verdict);
  const analyzedDate = escapeHtml(formatAnalysisDate(record.analyzedAt));

  const renderList = (items: string[], emptyMsg: string) => {
    if (!items || items.length === 0) {
      return `<p class="muted">${escapeHtml(emptyMsg)}</p>`;
    }
    return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
  };

  const renderSources = (
    items: Array<{ title: string; url: string; domain: string; publishedDate?: string | null; snippet?: string | null }>,
    emptyMsg: string
  ) => {
    if (!items || items.length === 0) {
      return `<p class="muted">${escapeHtml(emptyMsg)}</p>`;
    }
    return `<ul class="source-list">${items
      .map((src) => {
        const safeUrl = sanitizeExternalUrl(src.url);
        const link = safeUrl
          ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.title || src.domain)}</a>`
          : `<span>${escapeHtml(src.title || src.domain)}</span>`;
        const meta = [src.domain, src.publishedDate].filter(Boolean).map(escapeHtml).join(' · ');
        return `<li>${link}<div class="source-meta">${meta}</div>${src.snippet ? `<div class="source-snippet">${escapeHtml(src.snippet)}</div>` : ''}</li>`;
      })
      .join('')}</ul>`;
  };

  const thumbnailBlock =
    record.thumbnailDataUrl && record.thumbnailDataUrl.startsWith('data:image/')
      ? `<img class="preview" src="${escapeHtml(record.thumbnailDataUrl)}" alt="Submitted image preview" />`
      : '';

  const metadataRows: Array<[string, string]> = [
    ['File Name', record.metadata.fileName],
    ['Declared File Type', record.metadata.declaredMime || 'Not specified'],
    ['Detected Binary Format', record.metadata.detectedFormat],
    ['File Size', formatFileSize(record.metadata.fileSizeBytes)],
    [
      'Dimensions',
      record.metadata.width && record.metadata.height
        ? `${record.metadata.width} × ${record.metadata.height} px`
        : 'Not available',
    ],
    ['EXIF Metadata Present', record.metadata.exifPresent ? 'Yes' : 'No'],
    ['Camera Manufacturer', record.metadata.cameraMake || 'Not available'],
    ['Camera Model', record.metadata.cameraModel || 'Not available'],
    ['Lens Model', record.metadata.lensModel || 'Not available'],
    ['Capture Date', record.metadata.captureDate || 'Not available'],
    ['Software', record.metadata.software || 'Not available'],
    ['Color Space', record.metadata.colorSpace || 'Not available'],
    ['Orientation', record.metadata.orientation || 'Not available'],
    ['GPS Metadata Flag', record.metadata.hasGpsData ? 'Coordinates embedded (omitted for privacy)' : 'None detected'],
  ];

  const allSources = [
    ...record.evidence.matchingPages,
    ...record.evidence.webCitations,
    ...record.evidence.similarImages,
  ];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TRUTHLENS Verification Report — ${escapeHtml(record.fileName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 24px;
      background: #F2E4D6;
      color: #2A0811;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.65;
    }
    .sheet {
      max-width: 880px;
      margin: 0 auto;
      background: #FBF4ED;
      border: 1px solid #C9AE85;
      padding: 48px;
    }
    header {
      border-bottom: 1px solid #A1732C;
      padding-bottom: 24px;
      margin-bottom: 32px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
      flex-wrap: wrap;
    }
    .brand {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 32px;
      letter-spacing: 0.14em;
      color: #4E1221;
      margin: 0;
    }
    .tagline {
      margin: 4px 0 0;
      font-size: 13px;
      letter-spacing: 0.08em;
      color: #724F19;
    }
    .meta-head {
      text-align: right;
      font-size: 12px;
      color: #5C3A41;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .verdict-band {
      background: #4E1221;
      color: #F2E4D6;
      padding: 28px 32px;
      margin-bottom: 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 24px;
      flex-wrap: wrap;
    }
    .verdict-label {
      font-size: 12px;
      letter-spacing: 0.12em;
      color: #FFD44D;
      text-transform: uppercase;
      margin: 0 0 6px;
    }
    .verdict-value {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 30px;
      margin: 0;
      color: #F2E4D6;
    }
    .verdict-rationale {
      margin: 10px 0 0;
      font-size: 14px;
      color: #E7D4C0;
      max-width: 560px;
    }
    .score-box {
      border: 1px solid #A1732C;
      padding: 14px 20px;
      min-width: 170px;
      text-align: center;
    }
    .score-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 28px;
      color: #FFD44D;
      margin: 0;
    }
    .score-cap {
      font-size: 11px;
      color: #E7D4C0;
      margin: 4px 0 0;
    }
    .top-grid {
      display: grid;
      grid-template-columns: 220px 1fr;
      gap: 28px;
      margin-bottom: 32px;
      align-items: start;
    }
    @media (max-width: 680px) {
      .sheet { padding: 28px 20px; }
      .top-grid { grid-template-columns: 1fr; }
      .meta-head { text-align: left; }
    }
    .preview {
      width: 100%;
      max-height: 220px;
      object-fit: cover;
      border: 1px solid #A1732C;
      display: block;
    }
    section {
      border-top: 1px solid #D9C3A3;
      padding-top: 24px;
      margin-top: 24px;
    }
    h2 {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 22px;
      color: #4E1221;
      margin: 0 0 12px;
      font-weight: 600;
    }
    p { margin: 0 0 12px; font-size: 14px; }
    .muted { color: #6B5056; font-style: italic; }
    ul { margin: 8px 0 0; padding-left: 20px; font-size: 14px; }
    li { margin-bottom: 6px; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th, td {
      text-align: left;
      padding: 8px 10px;
      border-bottom: 1px solid #E2CEB1;
      vertical-align: top;
    }
    th {
      width: 34%;
      color: #5C3A41;
      font-weight: 600;
    }
    td {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12.5px;
      word-break: break-word;
    }
    .source-list { list-style: none; padding-left: 0; }
    .source-list li {
      padding: 10px 0;
      border-bottom: 1px solid #E7D4C0;
    }
    .source-list a {
      color: #4E1221;
      font-weight: 600;
      text-decoration: underline;
    }
    .source-meta {
      font-size: 12px;
      color: #724F19;
      margin-top: 2px;
    }
    .source-snippet {
      font-size: 13px;
      color: #3D1F27;
      margin-top: 4px;
    }
    footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #A1732C;
      font-size: 12px;
      color: #6B5056;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }
  </style>
</head>
<body>
  <article class="sheet">
    <header>
      <div>
        <h1 class="brand">TRUTHLENS</h1>
        <p class="tagline">See Beyond the Image.</p>
      </div>
      <div class="meta-head">
        <div>Report ID: ${escapeHtml(record.id)}</div>
        <div>Analyzed: ${analyzedDate}</div>
      </div>
    </header>

    <div class="verdict-band">
      <div>
        <p class="verdict-label">Assessment Verdict</p>
        <p class="verdict-value">${verdictLabel}</p>
        <p class="verdict-rationale">${escapeHtml(record.verdictRationale)}</p>
      </div>
      <div class="score-box">
        <p class="score-num">${score !== null ? `${score}%` : 'N/A'}</p>
        <p class="score-cap">${
          score !== null
            ? `Dedicated detector (${escapeHtml(record.detector.provider || 'External')})`
            : 'Dedicated AI detector unavailable'
        }</p>
      </div>
    </div>

    <div class="top-grid">
      <div>${thumbnailBlock || '<p class="muted">No preview embedded</p>'}</div>
      <div>
        <h2>Image Details &amp; Original Caption</h2>
        <p><strong>File:</strong> ${escapeHtml(record.fileName)}</p>
        <p><strong>Original Caption:</strong> ${
          record.originalCaption
            ? escapeHtml(record.originalCaption)
            : '<span class="muted">No caption provided.</span>'
        }</p>
        <p><strong>Image Description:</strong> ${escapeHtml(record.aiAssessment.imageDescription)}</p>
      </div>
    </div>

    <section>
      <h2>Authenticity &amp; Visual Findings</h2>
      <p>${escapeHtml(record.aiAssessment.authenticityAssessment)}</p>
      <p><strong>Visual Observations</strong></p>
      ${renderList(record.aiAssessment.visualObservations, 'No specific visual observations were recorded.')}
      <p style="margin-top:16px;"><strong>Potential AI-Generation Indicators</strong></p>
      ${renderList(record.aiAssessment.aiGenerationIndicators, 'No notable AI-generation indicators were reported during visual review.')}
      <p style="margin-top:16px;"><strong>Potential Manipulation Indicators</strong></p>
      ${renderList(record.aiAssessment.manipulationIndicators, 'No notable editing or splicing indicators were reported during visual review.')}
    </section>

    <section>
      <h2>Caption Consistency Assessment</h2>
      <p><strong>Status:</strong> ${escapeHtml(record.aiAssessment.captionConsistency.status.replace(/-/g, ' '))}</p>
      <p>${escapeHtml(record.aiAssessment.captionConsistency.explanation)}</p>
    </section>

    <section>
      <h2>Dedicated AI-Image Detection Status</h2>
      <p><strong>Status:</strong> ${escapeHtml(record.detector.status)}</p>
      ${score !== null ? `<p><strong>Returned AI-Generation Score:</strong> ${score}% (${escapeHtml(record.detector.provider || 'Unknown provider')})</p>` : ''}
      <p>${escapeHtml(record.detector.message)}</p>
      <p class="muted">Note: A low AI-detection score is not proof that an image is authentic, unedited, or accurately captioned.</p>
    </section>

    <section>
      <h2>Image Metadata &amp; File Inspection</h2>
      <table>
        <tbody>
          ${metadataRows
            .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
            .join('')}
        </tbody>
      </table>
      ${
        record.metadata.inconsistencies.length > 0
          ? `<p style="margin-top:16px;"><strong>Metadata Inconsistencies</strong></p>${renderList(record.metadata.inconsistencies, '')}`
          : ''
      }
      ${
        record.metadata.notes.length > 0
          ? `<p style="margin-top:16px;"><strong>Metadata Notes</strong></p>${renderList(record.metadata.notes, '')}`
          : ''
      }
    </section>

    <section>
      <h2>External Evidence &amp; Sources</h2>
      <p>${escapeHtml(record.evidence.statusMessage)}</p>
      ${record.evidence.summary ? `<p>${escapeHtml(record.evidence.summary)}</p>` : ''}
      ${renderSources(allSources, 'No verified external source links were returned for this image.')}
    </section>

    <section>
      <h2>Limitations</h2>
      ${renderList(
        record.limitations,
        'Automated image analysis cannot establish absolute certainty regarding authenticity or provenance.'
      )}
    </section>

    <footer>
      <span>TRUTHLENS — Look closer. Question deeper. See beyond the image.</span>
      <span>Generated locally from your verification record</span>
    </footer>
  </article>
</body>
</html>`;
}

export function triggerHtmlReportDownload(record: VerificationRecord): void {
  const html = generateHtmlReport(record);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeBase = record.fileName.replace(/[^a-z0-9-_]/gi, '_').slice(0, 48) || 'image';
  a.href = url;
  a.download = `truthlens-report-${safeBase}-${record.id.slice(0, 8)}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
