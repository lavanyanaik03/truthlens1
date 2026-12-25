import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { DigitalEye } from './DigitalEye';

const CHAMBER_BACKDROP_SRC = '/src/assets/images/truthlens_chamber_backdrop_1798206297570.jpg';

interface WelcomeScreenProps {
  onEnter: () => void;
}

export function WelcomeScreen({ onEnter }: WelcomeScreenProps) {
  const [exiting, setExiting] = useState(false);

  const handleEnter = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => {
      onEnter();
    }, 680);
  };

  return (
    <div
      data-testid="welcome-screen"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-6 py-10 overflow-hidden bg-[#160409] text-[#F2E4D6] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        exiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Moody deep syrah velvet studio backdrop */}
      <img
        src={CHAMBER_BACKDROP_SRC}
        alt=""
        referrerPolicy="no-referrer"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-80 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(78,18,33,0.28) 0%, rgba(22,4,9,0.72) 66%, rgba(14,3,6,0.96) 100%)',
        }}
      />

      {/* Subtle golden hairline frame */}
      <div
        aria-hidden="true"
        className="absolute inset-4 sm:inset-7 border border-[#A1732C]/25 pointer-events-none"
      />

      <div className="relative z-10 w-full max-w-3xl flex flex-col items-center text-center gap-6 sm:gap-8">
        {/* Animated floating logo entrance */}
        <div className="flex flex-col items-center gap-3 animate-logo-reveal">
          <div className="animate-float-slow">
            <BrandMark className="w-11 h-11 sm:w-14 sm:h-14" />
          </div>
          <div className="flex flex-col items-center">
            <span
              className="font-serif text-3xl sm:text-4xl font-semibold tracking-[0.22em] text-[#F2E4D6]"
              style={{ fontVariantLigatures: 'common-ligatures' }}
            >
              TRUTHLENS
            </span>
            <span className="mt-1 text-xs sm:text-sm tracking-[0.2em] text-[#FFD44D]/90">
              See Beyond the Image.
            </span>
          </div>
        </div>

        {/* Signature realistic interactive digital eye */}
        <div
          className={`w-full flex justify-center animate-float-slow transition-transform duration-700 ${
            exiting ? 'scale-125 opacity-0' : 'scale-100'
          }`}
          style={{ animationDelay: '0.4s' }}
        >
          <DigitalEye variant="welcome" entering={exiting} />
        </div>

        {/* Concise invitation & primary action */}
        <div
          className="flex flex-col items-center gap-5 animate-logo-reveal"
          style={{ animationDelay: '0.2s' }}
        >
          <p className="max-w-md text-sm sm:text-base text-[#E7D4C0]/90 leading-relaxed">
            Examine visual integrity, embedded metadata, and caption evidence before you trust what you see.
          </p>
          <button
            type="button"
            onClick={handleEnter}
            className="group inline-flex items-center gap-3 px-8 py-3.5 bg-[#FFD44D] text-[#2A0811] text-sm font-semibold tracking-[0.12em] hover:bg-[#F2E4D6] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFD44D] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>ENTER TRUTHLENS</span>
            <ArrowRight
              className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </div>
  );
}
