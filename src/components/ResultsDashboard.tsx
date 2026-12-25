import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  HelpCircle,
  Info,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type { EvidenceSourceItem, VerificationRecord } from '../types/truthlens';
import {
  formatAnalysisDate,
  formatFileSize,
  getDisplayDetectionScore,
  sanitizeExternalUrl,
} from '../utils/verificationLogic';
import { triggerHtmlReportDownload } from '../utils/reportGenerator';

interface ResultsDashboardProps {
  record: VerificationRecord;
  onVerifyAnother: () => void;
}

function getVerdictPresentation(verdict: VerificationRecord['verdict']) {
  switch (verdict) {
    case 'LIKELY AUTHENTIC':
      return {
        icon: CheckCircle2,
        accentText: 'text-[#FFD44D]',
        subtitle: 'No decisive visual manipulation or synthetic indicators were observed.',
      };
    case 'POSSIBLY AI-GENERATED':
      return {
        icon: AlertTriangle,
        accentText: 'text-[#FFD44D]',
        subtitle: 'Visual or detector signals suggest potential synthetic image generation.',
      };
    case 'POSSIBLY MANIPULATED':
      return {
        icon: ShieldAlert,
        accentText: 'text-[#FFD44D]',
        subtitle: 'Visual cues or caption discrepancies suggest possible alteration or misattribution.',
      };
    default:
      return {
        icon: HelpCircle,
        accentText: 'text-[#FFD44D]',
        subtitle: 'Available evidence is insufficient to establish authenticity with confidence.',
      };
  }
}

function SourceList({
  items,
  emptyMessage,
}: {
  items: EvidenceSourceItem[];
  emptyMessage: string;
}) {
  if (!items || items.length === 0) {
    return <p className="text-sm text-[#63454E] italic">{emptyMessage}</p>;
  }

  return (
    <ul className="divide-y divide-[#A1732C]/25">
      {items.map((item, idx) => {
        const safeUrl = sanitizeExternalUrl(item.url);
        return (
          <li key={`${item.url}-${idx}`} className="py-3.5 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                {safeUrl ? (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4E1221] underline underline-offset-4 hover:text-[#724F19] break-words"
                  >
                    <span>{item.title || item.domain}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="text-sm font-medium text-[#4E1221]">
                    {item.title || item.domain}
                  </span>
                )}
                <p className="mt-1 text-xs font-mono text-[#724F19]">
                  {item.domain}
                  {item.publishedDate ? ` · ${item.publishedDate}` : ''}
                </p>
                {item.snippet && (
                  <p className="mt-1 text-xs text-[#3D1D26] leading-relaxed">{item.snippet}</p>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ResultsDashboard({ record, onVerifyAnother }: ResultsDashboardProps) {
  const presentation = getVerdictPresentation(record.verdict);
  const VerdictIcon = presentation.icon;
  const detectionScore = getDisplayDetectionScore(record.detector);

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
    ['EXIF Present', record.metadata.exifPresent ? 'Yes' : 'No'],
    ['Camera Manufacturer', record.metadata.cameraMake || 'Not available'],
    ['Camera Model', record.metadata.cameraModel || 'Not available'],
    ['Lens Model', record.metadata.lensModel || 'Not available'],
    ['Capture Date', record.metadata.captureDate || 'Not available'],
    ['Software', record.metadata.software || 'Not available'],
    ['Color Space', record.metadata.colorSpace || 'Not available'],
    ['Orientation', record.metadata.orientation || 'Not available'],
    [
      'Exposure / Aperture / ISO',
      [record.metadata.exposureTime, record.metadata.fNumber, record.metadata.iso]
        .filter(Boolean)
        .join(' · ') || 'Not available',
    ],
    ['GPS Metadata Flag', record.metadata.hasGpsData ? 'Present (coordinates withheld)' : 'None detected'],
  ];

  return (
    <section
      id="results"
      data-testid="results-dashboard"
      aria-labelledby="results-heading"
      className="py-16 sm:py-24 bg-[#FBF4ED] border-t border-[#A1732C]/35"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Header action row */}
        <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs tracking-[0.18em] text-[#724F19] mb-2">
              Verification Dossier · {formatAnalysisDate(record.analyzedAt)}
            </p>
            <h2
              id="results-heading"
              className="font-serif text-4xl sm:text-5xl font-medium text-[#4E1221]"
            >
              Assessment Results
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => triggerHtmlReportDownload(record)}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#4E1221] text-[#FFD44D] text-xs font-semibold tracking-[0.08em] hover:bg-[#3A0C18] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Download Report
            </button>
            <button
              type="button"
              onClick={onVerifyAnother}
              className="inline-flex items-center gap-2 px-5 py-3 border border-[#4E1221] text-[#4E1221] text-xs font-semibold tracking-[0.08em] hover:bg-[#4E1221] hover:text-[#F2E4D6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Verify Another Image
            </button>
          </div>
        </div>

        {/* Verdict Banner */}
        <div className="bg-[#4E1221] text-[#F2E4D6] p-7 sm:p-10 border border-[#A1732C]/60 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8">
            <div className="flex items-center gap-2.5 text-xs tracking-[0.16em] text-[#FFD44D] mb-3">
              <VerdictIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>FINAL VERDICT</span>
            </div>
            <p className="font-serif text-3xl sm:text-5xl font-medium text-[#F2E4D6] tracking-wide">
              {record.verdict}
            </p>
            <p className="mt-3 text-sm sm:text-base text-[#E7D4C0] leading-relaxed max-w-2xl">
              {record.verdictRationale}
            </p>
          </div>

          {/* Dedicated AI Detector Box — NEVER fabricates a score */}
          <div className="lg:col-span-4 border border-[#A1732C]/60 bg-[#3A0C18]/70 p-6">
            <p className="text-xs tracking-[0.14em] text-[#E7D4C0]/80 mb-2">
              Dedicated AI-Image Detector
            </p>
            {detectionScore !== null ? (
              <>
                <p className="font-mono tabular-nums text-4xl font-medium text-[#FFD44D]">
                  {detectionScore}%
                </p>
                <p className="mt-1.5 text-xs text-[#E7D4C0]">
                  Provider: {record.detector.provider}
                </p>
                {record.detector.scoreInterpretation && (
                  <p className="mt-2 text-xs text-[#E7D4C0]/85 leading-relaxed">
                    {record.detector.scoreInterpretation}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="font-serif text-2xl text-[#FFD44D]">Unavailable</p>
                <p className="mt-2 text-xs text-[#E7D4C0]/85 leading-relaxed">
                  {record.detector.message}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Image Overview & Description */}
        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-10 pb-12 border-b border-[#A1732C]/30 items-start">
          <div className="lg:col-span-4">
            <div className="border border-[#A1732C]/45 bg-[#2A0811] overflow-hidden">
              {record.thumbnailDataUrl ? (
                <img
                  src={record.thumbnailDataUrl}
                  alt={`Analyzed image ${record.fileName}`}
                  className="w-full max-h-[300px] object-contain"
                />
              ) : (
                <div className="h-48 flex items-center justify-center text-xs text-[#E7D4C0]/70">
                  Preview unavailable
                </div>
              )}
            </div>
            <p className="mt-2.5 text-xs font-mono text-[#724F19] break-words">
              {record.fileName}
            </p>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-6">
            <div>
              <h3 className="font-serif text-2xl sm:text-3xl text-[#4E1221] mb-2">
                Image Description
              </h3>
              <p className="text-sm sm:text-base text-[#2A0811] leading-relaxed">
                {record.aiAssessment.imageDescription}
              </p>
            </div>

            <div className="pt-4 border-t border-[#A1732C]/25">
              <h3 className="font-serif text-2xl text-[#4E1221] mb-2">
                Caption Consistency Assessment
              </h3>
              <p className="text-xs font-mono text-[#724F19] mb-2">
                Status: {record.aiAssessment.captionConsistency.status.replace(/-/g, ' ')}
              </p>
              {record.originalCaption && (
                <p className="text-sm text-[#4E1221] italic mb-2">
                  “{record.originalCaption}”
                </p>
              )}
              <p className="text-sm text-[#2A0811] leading-relaxed">
                {record.aiAssessment.captionConsistency.explanation}
              </p>
            </div>
          </div>
        </div>

        {/* Visual Findings */}
        <div className="py-12 border-b border-[#A1732C]/30 grid grid-cols-1 lg:grid-cols-3 gap-10">
          <div>
            <h3 className="font-serif text-2xl text-[#4E1221] mb-3">Visual Observations</h3>
            {record.aiAssessment.visualObservations.length > 0 ? (
              <ul className="space-y-2.5 text-sm text-[#2A0811] leading-relaxed list-disc pl-5">
                {record.aiAssessment.visualObservations.map((obs, idx) => (
                  <li key={idx}>{obs}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#63454E] italic">No specific visual observations recorded.</p>
            )}
          </div>

          <div>
            <h3 className="font-serif text-2xl text-[#4E1221] mb-3">
              Potential AI-Generation Indicators
            </h3>
            {record.aiAssessment.aiGenerationIndicators.length > 0 ? (
              <ul className="space-y-2.5 text-sm text-[#2A0811] leading-relaxed list-disc pl-5">
                {record.aiAssessment.aiGenerationIndicators.map((ind, idx) => (
                  <li key={idx}>{ind}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#63454E] italic">
                No notable AI-generation indicators were identified during visual review.
              </p>
            )}
          </div>

          <div>
            <h3 className="font-serif text-2xl text-[#4E1221] mb-3">
              Potential Manipulation Indicators
            </h3>
            {record.aiAssessment.manipulationIndicators.length > 0 ? (
              <ul className="space-y-2.5 text-sm text-[#2A0811] leading-relaxed list-disc pl-5">
                {record.aiAssessment.manipulationIndicators.map((ind, idx) => (
                  <li key={idx}>{ind}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#63454E] italic">
                No notable editing or compositing indicators were identified during visual review.
              </p>
            )}
          </div>
        </div>

        {/* Metadata & External Evidence Split */}
        <div className="py-12 border-b border-[#A1732C]/30 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Metadata table */}
          <div className="lg:col-span-6">
            <h3 className="font-serif text-2xl sm:text-3xl text-[#4E1221] mb-4">
              Image Metadata &amp; File Details
            </h3>
            <dl className="divide-y divide-[#A1732C]/25 border-t border-b border-[#A1732C]/35">
              {metadataRows.map(([label, value]) => (
                <div key={label} className="py-2.5 grid grid-cols-12 gap-3 text-xs sm:text-sm">
                  <dt className="col-span-5 text-[#5A3A43] font-medium">{label}</dt>
                  <dd className="col-span-7 font-mono tabular-nums text-[#2A0811] break-words">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            {record.metadata.inconsistencies.length > 0 && (
              <div className="mt-5 p-4 bg-[#4E1221]/8 border border-[#4E1221]/40">
                <p className="text-xs font-semibold text-[#4E1221] mb-2">
                  Metadata Inconsistencies
                </p>
                <ul className="space-y-1.5 text-xs text-[#2A0811] list-disc pl-4">
                  {record.metadata.inconsistencies.map((inc, idx) => (
                    <li key={idx}>{inc}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-4 space-y-2">
              {record.metadata.notes.map((note, idx) => (
                <p key={idx} className="flex items-start gap-2 text-xs text-[#5A3A43] leading-relaxed">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#724F19]" aria-hidden="true" />
                  <span>{note}</span>
                </p>
              ))}
            </div>
          </div>

          {/* External Evidence & Online Sources */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div>
              <h3 className="font-serif text-2xl sm:text-3xl text-[#4E1221] mb-2">
                External Evidence &amp; Sources
              </h3>
              <p className="text-xs text-[#724F19] leading-relaxed">
                {record.evidence.statusMessage}
              </p>
            </div>

            {record.evidence.summary && (
              <div className="p-5 bg-[#F2E4D6] border border-[#A1732C]/35">
                <p className="text-xs font-semibold text-[#4E1221] mb-2">
                  Contextual Web Search Summary
                </p>
                <p className="text-sm text-[#2A0811] leading-relaxed whitespace-pre-line">
                  {record.evidence.summary}
                </p>
              </div>
            )}

            {record.evidence.bestGuessLabels.length > 0 && (
              <p className="text-xs text-[#5A3A43]">
                <span className="font-semibold text-[#4E1221]">Best-guess visual labels: </span>
                {record.evidence.bestGuessLabels.join(' · ')}
              </p>
            )}

            <div>
              <h4 className="text-sm font-semibold text-[#4E1221] mb-3">
                Matching Pages (Reverse Image Search)
              </h4>
              <SourceList
                items={record.evidence.matchingPages}
                emptyMessage={
                  record.evidence.visionWebDetectionStatus === 'available'
                    ? 'Reverse image search found no exact matching web pages.'
                    : 'Reverse image page matching was unavailable (GOOGLE_VISION_API_KEY not configured on server).'
                }
              />
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#4E1221] mb-3">
                Grounded Web Citations
              </h4>
              <SourceList
                items={record.evidence.webCitations}
                emptyMessage="No grounded web citations were returned for this image context."
              />
            </div>

            {record.evidence.similarImages.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-[#4E1221] mb-3">
                  Visually Similar Image Links
                </h4>
                <SourceList items={record.evidence.similarImages} emptyMessage="" />
              </div>
            )}
          </div>
        </div>

        {/* Limitations */}
        <div className="pt-10">
          <h3 className="font-serif text-2xl text-[#4E1221] mb-3">Limitations &amp; Interpretation</h3>
          <ul className="space-y-2 text-sm text-[#492932] leading-relaxed list-disc pl-5 max-w-4xl">
            {record.limitations.map((lim, idx) => (
              <li key={idx}>{lim}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
