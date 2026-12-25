export type VerdictCategory =
  | 'LIKELY AUTHENTIC'
  | 'POSSIBLY AI-GENERATED'
  | 'POSSIBLY MANIPULATED'
  | 'INSUFFICIENT EVIDENCE';

export type AnalysisStageId =
  | 'processing'
  | 'visual'
  | 'metadata'
  | 'caption'
  | 'evidence'
  | 'final';

export type StageStatus = 'pending' | 'active' | 'completed' | 'warning' | 'error';

export interface AnalysisStageState {
  id: AnalysisStageId;
  label: string;
  description: string;
  status: StageStatus;
  detail?: string;
}

export interface ImageMetadataReport {
  fileName: string;
  fileType: string;
  declaredMime: string;
  detectedFormat: string;
  fileSizeBytes: number;
  width: number | null;
  height: number | null;
  exifPresent: boolean;
  cameraMake: string | null;
  cameraModel: string | null;
  lensModel: string | null;
  captureDate: string | null;
  software: string | null;
  orientation: string | null;
  colorSpace: string | null;
  exposureTime: string | null;
  fNumber: string | null;
  iso: string | null;
  hasGpsData: boolean;
  inconsistencies: string[];
  notes: string[];
}

export interface AiDetectorResult {
  status: 'available' | 'unavailable' | 'error';
  provider: string | null;
  aiGeneratedScore: number | null; // 0-100 ONLY when an actual detector service returns a score
  scoreInterpretation: string | null;
  message: string;
}

export interface EvidenceSourceItem {
  title: string;
  url: string;
  domain: string;
  publishedDate?: string | null;
  snippet?: string | null;
  sourceType: 'matching-page' | 'similar-image' | 'web-citation';
}

export interface ExternalEvidenceResult {
  visionWebDetectionStatus: 'available' | 'unavailable' | 'error';
  searchGroundingStatus: 'available' | 'unavailable' | 'error';
  summary: string;
  bestGuessLabels: string[];
  matchingPages: EvidenceSourceItem[];
  similarImages: EvidenceSourceItem[];
  webCitations: EvidenceSourceItem[];
  statusMessage: string;
}

export interface AiVisualAssessment {
  imageDescription: string;
  authenticityAssessment: string;
  captionConsistency: {
    status: 'consistent' | 'partially-consistent' | 'inconsistent' | 'no-caption' | 'unverifiable';
    explanation: string;
  };
  visualObservations: string[];
  aiGenerationIndicators: string[];
  manipulationIndicators: string[];
  preliminaryVerdict: VerdictCategory;
  verdictRationale: string;
  limitations: string[];
}

export interface VerificationRecord {
  id: string;
  analyzedAt: string;
  fileName: string;
  thumbnailDataUrl: string;
  originalCaption: string;
  verdict: VerdictCategory;
  verdictRationale: string;
  aiAssessment: AiVisualAssessment;
  metadata: ImageMetadataReport;
  detector: AiDetectorResult;
  evidence: ExternalEvidenceResult;
  limitations: string[];
  serviceSummary: {
    geminiAnalysis: boolean;
    dedicatedAiDetector: boolean;
    visionWebDetection: boolean;
    searchGrounding: boolean;
  };
}

export interface ServiceHealthStatus {
  geminiAnalysis: {
    configured: boolean;
    model: string;
    note: string;
  };
  searchGrounding: {
    configured: boolean;
    provider: string;
    note: string;
  };
  visionWebDetection: {
    configured: boolean;
    provider: string;
    note: string;
  };
  dedicatedAiDetector: {
    configured: boolean;
    provider: string | null;
    note: string;
  };
  serverTimestamp: string;
}

export type StreamEvent =
  | { type: 'stage'; stage: AnalysisStageId; status: StageStatus; detail?: string }
  | { type: 'result'; record: VerificationRecord }
  | { type: 'error'; message: string; code?: string };

export type AppSection = 'home' | 'verify' | 'how-it-works' | 'history' | 'about';
