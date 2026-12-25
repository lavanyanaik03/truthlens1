import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppSection } from '../types/truthlens';
import { BrandMark } from './BrandMark';

interface NavbarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
}

const NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'verify', label: 'Verify Image' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'history', label: 'History' },
  { id: 'about', label: 'About' },
];

export function Navbar({ activeSection, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (section: AppSection) => {
    setMobileOpen(false);
    onNavigate(section);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#4E1221]/95 backdrop-blur-md border-b border-[#A1732C]/40">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-8">
        {/* Zone 1: Clean single-line brand wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleSelect('home');
          }}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFD44D]"
        >
          <BrandMark className="w-7 h-7 shrink-0" />
          <span className="font-serif text-xl sm:text-2xl font-semibold tracking-[0.16em] text-[#F2E4D6]">
            TRUTHLENS
          </span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-7 text-sm text-[#E7D4C0]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(item.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFD44D] ${
                  isActive
                    ? 'text-[#FFD44D]'
                    : 'text-[#E7D4C0] hover:text-[#FFD44D]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-0.5 h-px bg-[#FFD44D] transition-transform duration-200 origin-left ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action + mobile drawer trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('verify')}
            className="hidden sm:inline-flex items-center px-5 py-2.5 bg-[#FFD44D] text-[#2A0811] text-xs font-semibold tracking-[0.06em] hover:bg-[#F2E4D6] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD44D]"
          >
            Start Verification
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 text-[#F2E4D6] border border-[#A1732C]/50 hover:border-[#FFD44D] hover:text-[#FFD44D] transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#A1732C]/35 bg-[#3A0C18] px-5 py-4">
          <nav aria-label="Mobile navigation" className="flex flex-col divide-y divide-[#A1732C]/20">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(item.id);
                }}
                className={`py-3.5 text-base font-medium transition-colors ${
                  activeSection === item.id ? 'text-[#FFD44D]' : 'text-[#F2E4D6]'
                }`}
              >
                {item.label}
              </a>
            ))}
            <div className="pt-4">
              <button
                type="button"
                onClick={() => handleSelect('verify')}
                className="w-full py-3 bg-[#FFD44D] text-[#2A0811] text-sm font-semibold tracking-[0.06em] hover:bg-[#F2E4D6] transition-colors cursor-pointer"
              >
                Start Verification
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
