import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  AlertTriangle,
  ArrowRight,
  SwitchCamera,
  X,
} from 'lucide-react';
import type {
  AnalysisStageId,
  AnalysisStageState,
  StreamEvent,
  VerificationRecord,
} from '../types/truthlens';
import {
  formatFileSize,
  validateImageFileInput,
} from '../utils/verificationLogic';
import { prepareClientImage, type ClientImageBundle } from '../utils/clientImage';

const INITIAL_STAGES: AnalysisStageState[] = [
  {
    id: 'processing',
    label: '01. Image Processing',
    description: 'Verifies binary signature, format integrity, and image buffer.',
    status: 'pending',
  },
  {
    id: 'metadata',
    label: '02. Metadata Inspection',
    description: 'Extracts embedded EXIF, camera, software, and timestamp tags.',
    status: 'pending',
  },
  {
    id: 'visual',
    label: '03. Visual Analysis',
    description: 'Examines lighting, textures, shadows, edges, and possible synthetic cues.',
    status: 'pending',
  },
  {
    id: 'caption',
    label: '04. Caption Assessment',
    description: 'Compares the original caption against what is visibly depicted.',
    status: 'pending',
  },
  {
    id: 'evidence',
    label: '05. Evidence Retrieval',
    description: 'Checks configured web search, reverse matching, and AI-detection services.',
    status: 'pending',
  },
  {
    id: 'final',
    label: '06. Final Assessment',
    description: 'Compiles verdict, findings, citations, and transparent limitations.',
    status: 'pending',
  },
];

interface VerificationWorkspaceProps {
  onAnalysisComplete: (record: VerificationRecord) => void;
}

export function VerificationWorkspace({ onAnalysisComplete }: VerificationWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [bundle, setBundle] = useState<ClientImageBundle | null>(null);
  const [originalCaption, setOriginalCaption] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Camera states
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  // Analysis states
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [stages, setStages] = useState<AnalysisStageState[]>(INITIAL_STAGES);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setValidationError(null);
    setAnalysisError(null);

    const check = validateImageFileInput({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!check.valid) {
      setValidationError(check.error || 'Invalid image file.');
      return;
    }

    try {
      const prepared = await prepareClientImage(file);
      setBundle(prepared);
      setStages(INITIAL_STAGES);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to process image file.');
    }
  };

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    setValidationError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera capture is not supported in this browser context. Use HTTPS or localhost in a modern browser, or upload an image file instead.'
      );
      return;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    setCameraOpen(true);
    setCameraLoading(true);

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play().catch(() => {});
      }
      setFacingMode(mode);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          'Camera access was denied. Allow camera permission in your browser settings and try again, or upload an image from your device.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError('No camera device was detected on this machine.');
      } else {
        setCameraError(
          `Could not start camera: ${err instanceof Error ? err.message : 'Permission or hardware error'}.`
        );
      }
      setCameraOpen(false);
    } finally {
      setCameraLoading(false);
    }
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera stream is not ready yet. Please wait a moment and try again.');
      return;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      if (!blob) throw new Error('Failed to capture image from camera feed.');

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const capturedFile = new File([blob], `camera-capture-${timestamp}.jpg`, {
        type: 'image/jpeg',
      });
      stopCamera();
      await handleFileSelected(capturedFile);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Capture failed.');
    }
  };

  const handleSwitchCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    void startCamera(next);
  };

  const handleRemoveImage = () => {
    setBundle(null);
    setValidationError(null);
    setAnalysisError(null);
    setStages(INITIAL_STAGES);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const updateStage = (stageId: AnalysisStageId, status: AnalysisStageState['status'], detail?: string) => {
    setStages((prev) =>
      prev.map((s) => (s.id === stageId ? { ...s, status, detail: detail ?? s.detail } : s))
    );
  };

  const handleAnalyze = async () => {
    if (!bundle) {
      setValidationError('Please upload an image or capture one with your camera before analyzing.');
      return;
    }
    if (isAnalyzing) return;

    setValidationError(null);
    setAnalysisError(null);
    setIsAnalyzing(true);
    setStages(INITIAL_STAGES.map((s) => ({ ...s, status: 'pending', detail: undefined })));

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: bundle.dataUrl,
          thumbnailDataUrl: bundle.thumbnailDataUrl,
          fileName: bundle.fileName,
          fileType: bundle.fileType,
          width: bundle.width,
          height: bundle.height,
          originalCaption: originalCaption.trim(),
          clientExif: bundle.clientExif,
        }),
      });

      if (!response.ok) {
        let message = `Server responded with status ${response.status}.`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // ignore parse failure
        }
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error('Streaming response is not available in this browser.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedResult = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const evt = JSON.parse(trimmed) as StreamEvent;
            if (evt.type === 'stage') {
              updateStage(evt.stage, evt.status, evt.detail);
            } else if (evt.type === 'result') {
              receivedResult = true;
              onAnalysisComplete(evt.record);
            } else if (evt.type === 'error') {
              setAnalysisError(evt.message);
            }
          } catch {
            // Skip malformed partial chunk
          }
        }
      }

      // Process any trailing line
      if (buffer.trim()) {
        try {
          const evt = JSON.parse(buffer.trim()) as StreamEvent;
          if (evt.type === 'result') {
            receivedResult = true;
            onAnalysisComplete(evt.record);
          } else if (evt.type === 'error') {
            setAnalysisError(evt.message);
          }
        } catch {
          // ignore
        }
      }

      if (!receivedResult) {
        setAnalysisError((prev) =>
          prev || 'Analysis stream ended before a final verdict could be compiled. Please retry.'
        );
      }
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to reach the analysis server.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <section
      id="verify"
      aria-labelledby="verify-heading"
      className="py-20 sm:py-28 bg-[#F2E4D6] border-t border-[#A1732C]/25"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="max-w-2xl mb-12 sm:mb-16">
          <p className="text-xs tracking-[0.18em] text-[#724F19] mb-3">
            Image Investigation
          </p>
          <h2
            id="verify-heading"
            className="font-serif text-4xl sm:text-5xl font-medium text-[#4E1221] leading-tight"
          >
            Verify an Image
          </h2>
          <p className="mt-4 text-base text-[#3D1D26] leading-relaxed">
            Upload a photograph or capture one directly from your camera. Add its original caption if you have it, then examine visual findings, embedded metadata, and available web evidence.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left column: Upload / Camera / Preview / Single Original Caption field */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            <input
              ref={fileInputRef}
              id="truthlens-file-input"
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              className="sr-only"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
            />

            {/* Active Camera Stream */}
            {cameraOpen ? (
              <div className="bg-[#1A050A] border border-[#A1732C] overflow-hidden">
                <div className="relative aspect-[4/3] w-full bg-[#120307] flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {cameraLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#160409]/80 text-[#F2E4D6]">
                      <Loader2 className="w-6 h-6 animate-spin text-[#FFD44D]" />
                      <span className="text-sm">Requesting camera access...</span>
                    </div>
                  )}
                </div>
                <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 bg-[#2A0811] border-t border-[#A1732C]/40">
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#F2E4D6] border border-[#A1732C]/60 hover:border-[#FFD44D] hover:text-[#FFD44D] transition-colors cursor-pointer"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    Switch Camera
                  </button>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#E7D4C0] hover:text-[#FFD44D] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCaptureFrame()}
                      className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#FFD44D] text-[#2A0811] text-xs font-semibold tracking-[0.06em] hover:bg-[#F2E4D6] transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Capture Photo
                    </button>
                  </div>
                </div>
              </div>
            ) : !bundle ? (
              /* Dropzone / Upload + Camera Trigger */
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  void handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                className={`border border-dashed p-8 sm:p-10 text-center transition-colors duration-200 ${
                  dragActive
                    ? 'border-[#4E1221] bg-[#E7D4C0]'
                    : 'border-[#A1732C]/70 bg-[#FBF4ED]'
                }`}
              >
                <div className="flex flex-col items-center gap-4">
                  <div className="w-12 h-12 border border-[#A1732C]/60 flex items-center justify-center text-[#4E1221]">
                    <Upload className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-serif text-2xl sm:text-3xl text-[#4E1221] font-medium">
                      Select an image to examine
                    </p>
                    <p className="mt-2 text-sm text-[#5A3A43]">
                      Drag and drop here, browse your device, or capture directly with your camera.
                    </p>
                    <p className="mt-1 text-xs font-mono text-[#724F19]">
                      JPG · JPEG · PNG · WEBP · Max 10 MB
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-[#4E1221] text-[#F2E4D6] text-xs font-semibold tracking-[0.06em] hover:bg-[#3A0C18] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-4 h-4" />
                      Upload Image
                    </button>
                    <button
                      type="button"
                      onClick={() => void startCamera()}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-transparent border border-[#4E1221] text-[#4E1221] text-xs font-semibold tracking-[0.06em] hover:bg-[#4E1221] hover:text-[#F2E4D6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Camera className="w-4 h-4" />
                      Use Camera
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Image Preview */
              <div className="bg-[#FBF4ED] border border-[#A1732C]/50 overflow-hidden">
                <div className="relative bg-[#1E070D] flex items-center justify-center max-h-[420px] overflow-hidden">
                  <img
                    src={bundle.dataUrl}
                    alt={`Preview of ${bundle.fileName}`}
                    className="w-full max-h-[420px] object-contain"
                  />
                  {isAnalyzing && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-20 pointer-events-none animate-scan-sweep"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(255,212,77,0) 0%, rgba(255,212,77,0.38) 50%, rgba(255,212,77,0) 100%)',
                        borderBottom: '1px solid rgba(255,212,77,0.85)',
                      }}
                    />
                  )}
                </div>
                <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#A1732C]/35">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#4E1221] truncate max-w-xs sm:max-w-sm">
                      {bundle.fileName}
                    </p>
                    <p className="mt-0.5 text-xs font-mono tabular-nums text-[#724F19]">
                      {bundle.fileType.replace('image/', '').toUpperCase()} · {formatFileSize(bundle.fileSize)}
                      {bundle.width && bundle.height ? ` · ${bundle.width} × ${bundle.height} px` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#4E1221] border border-[#A1732C]/60 hover:bg-[#E7D4C0] transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Replace
                    </button>
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={handleRemoveImage}
                      aria-label={`Remove ${bundle.fileName}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#4E1221] border border-[#4E1221]/30 hover:bg-[#4E1221] hover:text-[#F2E4D6] transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Errors */}
            {validationError && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 bg-[#4E1221]/10 border border-[#4E1221] text-sm text-[#4E1221]"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{validationError}</span>
              </div>
            )}
            {cameraError && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 bg-[#4E1221]/10 border border-[#4E1221] text-sm text-[#4E1221]"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* Strictly ONE text field: Original Caption */}
            <div className="pt-2">
              <label
                htmlFor="original-caption-input"
                className="block text-sm font-medium text-[#4E1221] mb-2"
              >
                Original Caption
              </label>
              <textarea
                id="original-caption-input"
                rows={3}
                maxLength={600}
                value={originalCaption}
                onChange={(e) => setOriginalCaption(e.target.value)}
                disabled={isAnalyzing}
                placeholder="Paste the caption or description published alongside this image (optional)..."
                className="w-full px-4 py-3 bg-[#FBF4ED] border border-[#A1732C]/65 text-sm text-[#2A0811] placeholder:text-[#8A6D60] focus:outline-none focus:border-[#4E1221] focus:ring-1 focus:ring-[#4E1221] transition-colors disabled:opacity-60 resize-y"
              />
              <div className="mt-1.5 flex justify-between text-xs text-[#724F19]">
                <span>Leave blank to evaluate the image without a caption.</span>
                <span className="font-mono tabular-nums">{originalCaption.length}/600</span>
              </div>
            </div>

            {analysisError && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 bg-[#4E1221] text-[#F2E4D6] text-sm border border-[#A1732C]"
              >
                <AlertTriangle className="w-5 h-5 text-[#FFD44D] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex-1">
                  <p className="font-semibold text-[#FFD44D]">Analysis could not complete</p>
                  <p className="mt-1 leading-relaxed">{analysisError}</p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => void handleAnalyze()}
                disabled={isAnalyzing}
                className="group inline-flex items-center gap-3 px-8 py-4 bg-[#4E1221] text-[#FFD44D] text-sm font-semibold tracking-[0.1em] hover:bg-[#3A0C18] disabled:opacity-60 transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E1221]"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>ANALYZING IMAGE...</span>
                  </>
                ) : (
                  <>
                    <span>Analyze Image</span>
                    <ArrowRight
                      className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
              {bundle && !isAnalyzing && !cameraOpen && (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#4E1221] underline underline-offset-4 hover:text-[#724F19] cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Capture a new photo instead
                </button>
              )}
            </div>
          </div>

          {/* Right column: Real-time 6-stage Analysis Pipeline */}
          <div className="lg:col-span-5 bg-[#4E1221] text-[#F2E4D6] p-7 sm:p-9 border border-[#A1732C]/50">
            <div className="pb-5 mb-6 border-b border-[#A1732C]/35">
              <p className="text-xs tracking-[0.16em] text-[#FFD44D] mb-2">
                Live Verification Pipeline
              </p>
              <h3 className="font-serif text-2xl sm:text-3xl font-medium text-[#F2E4D6]">
                Six-Stage Inspection
              </h3>
              <p className="mt-2 text-xs text-[#E7D4C0]/85 leading-relaxed">
                Each stage updates directly as the server completes its operation. Unconfigured optional services are marked clearly rather than simulated.
              </p>
            </div>

            <ol className="flex flex-col divide-y divide-[#A1732C]/25">
              {stages.map((stage) => {
                const isActive = stage.status === 'active';
                const isDone = stage.status === 'completed';
                const isWarn = stage.status === 'warning';
                const isErr = stage.status === 'error';

                return (
                  <li
                    key={stage.id}
                    data-stage-id={stage.id}
                    data-stage-status={stage.status}
                    className="py-4 first:pt-0 last:pb-0 relative overflow-hidden"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            isActive
                              ? 'text-[#FFD44D]'
                              : isDone
                              ? 'text-[#F2E4D6]'
                              : isErr
                              ? 'text-[#FF9E9E]'
                              : isWarn
                              ? 'text-[#FFD44D]'
                              : 'text-[#E7D4C0]/65'
                          }`}
                        >
                          {stage.label}
                        </p>
                        <p className="mt-1 text-xs text-[#E7D4C0]/75 leading-relaxed">
                          {stage.detail || stage.description}
                        </p>
                      </div>
                      <div className="shrink-0 mt-0.5">
                        {isActive && (
                          <Loader2 className="w-4 h-4 animate-spin text-[#FFD44D]" aria-label="Running" />
                        )}
                        {isDone && (
                          <CheckCircle2 className="w-4 h-4 text-[#FFD44D]" aria-label="Completed" />
                        )}
                        {isWarn && (
                          <AlertTriangle className="w-4 h-4 text-[#FFD44D]" aria-label="Completed with notice" />
                        )}
                        {isErr && (
                          <AlertCircle className="w-4 h-4 text-[#FF9E9E]" aria-label="Error" />
                        )}
                        {stage.status === 'pending' && (
                          <span className="text-[11px] font-mono text-[#E7D4C0]/45">Waiting</span>
                        )}
                      </div>
                    </div>
                    {isActive && (
                      <div
                        aria-hidden="true"
                        className="mt-3 h-px w-full bg-[#A1732C]/25 overflow-hidden relative"
                      >
                        <div className="absolute inset-0 bg-[#FFD44D] animate-stage-shimmer" />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
