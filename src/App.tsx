import { useCallback, useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { AppSection, VerificationRecord } from './types/truthlens';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Navbar } from './components/Navbar';
import { DigitalEye } from './components/DigitalEye';
import { VerificationWorkspace } from './components/VerificationWorkspace';
import { ResultsDashboard } from './components/ResultsDashboard';
import { HowItWorksSection } from './components/HowItWorksSection';
import { HistorySection } from './components/HistorySection';
import { AboutSection } from './components/AboutSection';
import { BrandMark } from './components/BrandMark';

const HISTORY_STORAGE_KEY = 'truthlens_history_v1';
const CHAMBER_BACKDROP_SRC = '/src/assets/images/truthlens_chamber_backdrop_1798206297570.jpg';

function loadSavedHistory(): VerificationRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is VerificationRecord =>
        item && typeof item === 'object' && typeof item.id === 'string' && typeof item.fileName === 'string'
    );
  } catch {
    return [];
  }
}

function saveHistory(records: VerificationRecord[]): void {
  try {
    // Keep up to 30 most recent entries to stay comfortably within localStorage limits
    const trimmed = records.slice(0, 30);
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // If storage quota is exceeded, attempt saving without thumbnails on older records
    try {
      const compact = records.slice(0, 15).map((r, idx) =>
        idx > 5 ? { ...r, thumbnailDataUrl: '' } : r
      );
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Storage unavailable
    }
  }
}

function getInitialShowWelcome(): boolean {
  if (typeof window === 'undefined') return true;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') return false;
  return true;
}

export default function App() {
  const [showWelcome, setShowWelcome] = useState<boolean>(getInitialShowWelcome);
  const [activeSection, setActiveSection] = useState<AppSection>('home');
  const [history, setHistory] = useState<VerificationRecord[]>(() =>
    typeof window !== 'undefined' ? loadSavedHistory() : []
  );
  const [activeRecord, setActiveRecord] = useState<VerificationRecord | null>(null);
  const [parallaxY, setParallaxY] = useState(0);

  // Save history automatically on change
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Subtle compositor-only hero backdrop parallax
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        setParallaxY(Math.min(120, window.scrollY * 0.16));
        rafId = 0;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Track visible section in nav bar
  useEffect(() => {
    if (showWelcome) return;
    const sectionIds: AppSection[] = ['home', 'verify', 'how-it-works', 'history', 'about'];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          const id = visible[0].target.id as AppSection;
          if (sectionIds.includes(id)) {
            setActiveSection(id);
          }
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.05, 0.2, 0.4] }
    );

    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [showWelcome]);

  const scrollToElement = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleNavigate = useCallback(
    (section: AppSection) => {
      setActiveSection(section);
      scrollToElement(section);
    },
    [scrollToElement]
  );

  const handleAnalysisComplete = useCallback(
    (record: VerificationRecord) => {
      setHistory((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
      setActiveRecord(record);
      window.setTimeout(() => scrollToElement('results'), 120);
    },
    [scrollToElement]
  );

  const handleSelectHistoryRecord = useCallback(
    (record: VerificationRecord) => {
      setActiveRecord(record);
      window.setTimeout(() => scrollToElement('results'), 80);
    },
    [scrollToElement]
  );

  const handleDeleteRecord = useCallback((id: string) => {
    setHistory((prev) => prev.filter((r) => r.id !== id));
    setActiveRecord((prev) => (prev?.id === id ? null : prev));
  }, []);

  const handleVerifyAnother = useCallback(() => {
    scrollToElement('verify');
  }, [scrollToElement]);

  return (
    <div
      data-app-state={showWelcome ? 'welcome' : 'ready'}
      className="min-h-screen bg-[#F2E4D6] text-[#2A0811] flex flex-col"
    >
      {showWelcome && <WelcomeScreen onEnter={() => setShowWelcome(false)} />}

      <Navbar activeSection={activeSection} onNavigate={handleNavigate} />

      <main className="flex-1">
        {/* Hero Section — Signature Deep Syrah Luxury Chamber */}
        <section
          id="home"
          className="relative overflow-hidden bg-[#26070F] text-[#F2E4D6] border-b border-[#A1732C]/40"
        >
          <img
            src={CHAMBER_BACKDROP_SRC}
            alt=""
            referrerPolicy="no-referrer"
            aria-hidden="true"
            className="absolute inset-0 w-full h-[120%] -top-[10%] object-cover opacity-75 pointer-events-none will-change-transform"
            style={{ transform: `translate3d(0, ${parallaxY.toFixed(1)}px, 0)` }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(110deg, rgba(22,4,9,0.92) 0%, rgba(78,18,33,0.72) 52%, rgba(22,4,9,0.88) 100%)',
            }}
          />

          <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-10 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
              {/* Editorial headline column */}
              <div className="lg:col-span-6 flex flex-col items-start">
                <p className="text-sm sm:text-base tracking-[0.16em] text-[#FFD44D] mb-4">
                  See Beyond the Image.
                </p>
                <h1
                  className="font-serif font-medium text-[#F2E4D6] leading-[1.06] tracking-tight"
                  style={{ fontSize: 'clamp(2.65rem, 5vw, 4.35rem)' }}
                >
                  Not Everything You See Is True.
                </h1>
                <p className="mt-6 text-base sm:text-lg text-[#E7D4C0]/90 leading-relaxed max-w-xl">
                  TruthLens brings together visual AI examination, embedded EXIF inspection, caption verification, and available web evidence so you can assess whether an image warrants your trust.
                </p>

                <div className="mt-9 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => handleNavigate('verify')}
                    className="group inline-flex items-center gap-3 px-7 py-3.5 bg-[#FFD44D] text-[#2A0811] text-sm font-semibold tracking-[0.06em] hover:bg-[#F2E4D6] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFD44D]"
                  >
                    <span>Verify an Image</span>
                    <ArrowRight
                      className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('how-it-works')}
                    className="inline-flex items-center px-6 py-3.5 border border-[#A1732C]/80 text-[#F2E4D6] text-sm font-medium hover:border-[#FFD44D] hover:text-[#FFD44D] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFD44D]"
                  >
                    Discover How It Works
                  </button>
                </div>

                {/* Quiet editorial metadata strip below buttons */}
                <div className="mt-10 pt-6 border-t border-[#A1732C]/35 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#E7D4C0]/80">
                  <span>Visual inspection</span>
                  <span aria-hidden="true" className="text-[#FFD44D]">·</span>
                  <span>EXIF metadata analysis</span>
                  <span aria-hidden="true" className="text-[#FFD44D]">·</span>
                  <span>Caption consistency</span>
                  <span aria-hidden="true" className="text-[#FFD44D]">·</span>
                  <span>Downloadable reports</span>
                </div>
              </div>

              {/* Signature Interactive Digital Eye focal anchor */}
              <div className="lg:col-span-6 flex flex-col items-center justify-center">
                <div className="animate-float-slow w-full flex justify-center">
                  <DigitalEye variant="hero" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Image Verification Workspace & Real-time Pipeline */}
        <VerificationWorkspace onAnalysisComplete={handleAnalysisComplete} />

        {/* Dynamic Results Dashboard */}
        {activeRecord && (
          <ResultsDashboard
            record={activeRecord}
            onVerifyAnother={handleVerifyAnother}
          />
        )}

        {/* How It Works */}
        <HowItWorksSection />

        {/* Persistent Verification History */}
        <HistorySection
          records={history}
          onSelectRecord={handleSelectHistoryRecord}
          onDeleteRecord={handleDeleteRecord}
        />

        {/* About TruthLens & Connected Service Status */}
        <AboutSection />
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-[#2A0811] text-[#E7D4C0] border-t border-[#A1732C]/40">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="flex items-center gap-3">
            <BrandMark className="w-7 h-7 shrink-0" />
            <div>
              <p className="font-serif text-lg tracking-[0.16em] text-[#F2E4D6]">
                TRUTHLENS
              </p>
              <p className="text-xs text-[#E7D4C0]/75">See Beyond the Image.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#E7D4C0]/85">
            <button
              type="button"
              onClick={() => handleNavigate('verify')}
              className="hover:text-[#FFD44D] transition-colors cursor-pointer"
            >
              Verify Image
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('how-it-works')}
              className="hover:text-[#FFD44D] transition-colors cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('history')}
              className="hover:text-[#FFD44D] transition-colors cursor-pointer"
            >
              History
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('about')}
              className="hover:text-[#FFD44D] transition-colors cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => setShowWelcome(true)}
              className="hover:text-[#FFD44D] transition-colors cursor-pointer"
            >
              Welcome Intro
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
