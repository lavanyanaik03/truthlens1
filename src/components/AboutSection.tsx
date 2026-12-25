import { useEffect, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import type { ServiceHealthStatus } from '../types/truthlens';

const ARCHIVE_TABLE_SRC = '/src/assets/images/truthlens_archive_table_1798206302233.jpg';

export function AboutSection() {
  const [health, setHealth] = useState<ServiceHealthStatus | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ServiceHealthStatus | null) => {
        if (mounted && data) setHealth(data);
      })
      .catch(() => {
        // leave null cleanly
      });
    return () => {
      mounted = false;
    };
  }, []);

  const services = health
    ? [
        {
          name: 'Gemini Visual Analysis',
          tier: 'Free tier available via Google AI Studio',
          envVar: 'GEMINI_API_KEY',
          ready: health.geminiAnalysis.configured,
          note: health.geminiAnalysis.note,
        },
        {
          name: 'Contextual Web Search Grounding',
          tier: 'Included with Gemini key (free tier limits apply)',
          envVar: 'GEMINI_API_KEY',
          ready: health.searchGrounding.configured,
          note: health.searchGrounding.note,
        },
        {
          name: 'Reverse Image Page Matching',
          tier: 'Optional · First 1,000 units/month free, billing account may be required',
          envVar: 'GOOGLE_VISION_API_KEY',
          ready: health.visionWebDetection.configured,
          note: health.visionWebDetection.note,
        },
        {
          name: 'Dedicated AI-Image Detector',
          tier: 'Optional · Sightengine or Hive (limited free monthly tier)',
          envVar: 'SIGHTENGINE_API_USER + SIGHTENGINE_API_SECRET or HIVE_API_KEY',
          ready: health.dedicatedAiDetector.configured,
          note: health.dedicatedAiDetector.note,
        },
      ]
    : [];

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="py-20 sm:py-28 bg-[#4E1221] text-[#F2E4D6] border-t border-[#A1732C]/40"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <figure className="h-full flex flex-col">
              <div className="flex-1 min-h-[280px] bg-[#2A0811] border border-[#A1732C]/45 overflow-hidden">
                <img
                  src={ARCHIVE_TABLE_SRC}
                  alt="Editorial archive inspection table with illuminated film negatives and brass calipers"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="mt-2.5 text-xs font-serif italic text-[#E7D4C0]/80">
                Fig. 2 — Careful provenance review treats every image as evidence awaiting corroboration.
              </figcaption>
            </figure>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col justify-center">
            <p className="text-xs tracking-[0.18em] text-[#FFD44D] mb-3">
              About TruthLens
            </p>
            <h2
              id="about-heading"
              className="font-serif text-4xl sm:text-5xl font-medium text-[#F2E4D6] leading-tight"
            >
              Clarity in an Era of Synthetic Media
            </h2>
            <p className="mt-6 font-serif text-2xl sm:text-3xl italic text-[#FFD44D] leading-snug">
              “Look closer. Question deeper. See beyond the image.”
            </p>
            <p className="mt-6 text-sm sm:text-base text-[#E7D4C0] leading-relaxed">
              Modern image generators and accessible editing tools make convincing visuals easy to fabricate and old photographs easy to mislabel. TruthLens was built to give journalists, researchers, students, and everyday readers a calm, transparent workspace for examining visual claims before sharing them.
            </p>
            <p className="mt-4 text-sm text-[#E7D4C0]/85 leading-relaxed">
              No automated tool can detect every altered or synthetic image with perfection. That is why TruthLens never fabricates detector scores, never invents matching web pages, and always separates direct observation from uncertainty.
            </p>
          </div>
        </div>

        {/* Service Availability & Server Environment Reference (read-only, zero key inputs) */}
        {services.length > 0 && (
          <div className="mt-16 pt-12 border-t border-[#A1732C]/35">
            <div className="max-w-2xl mb-8">
              <p className="text-xs tracking-[0.16em] text-[#FFD44D] mb-2">
                Connected Services
              </p>
              <h3 className="font-serif text-3xl text-[#F2E4D6]">
                Backend Capability Status
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-[#E7D4C0]/80 leading-relaxed">
                All credentials are kept strictly on the server via environment secrets (Settings &gt; Secrets in AI Studio or your server .env file). No API keys are entered or exposed in the browser.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {services.map((svc) => (
                <div
                  key={svc.name}
                  className="p-6 bg-[#3A0C18]/75 border border-[#A1732C]/40 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-4">
                    <h4 className="font-serif text-xl text-[#F2E4D6]">{svc.name}</h4>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono shrink-0 text-[#FFD44D]">
                      {svc.ready ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Ready
                        </>
                      ) : (
                        <>
                          <Info className="w-3.5 h-3.5 text-[#E7D4C0]/75" aria-hidden="true" />
                          <span className="text-[#E7D4C0]/80">Not configured</span>
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-[#E7D4C0]/85 leading-relaxed">{svc.note}</p>
                  <p className="mt-1 text-[11px] font-mono text-[#E7D4C0]/65 break-words">
                    {svc.tier} · Secret: {svc.envVar}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
