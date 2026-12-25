import { useMemo, useState } from 'react';
import { Download, Eye, Info, Search, Trash2 } from 'lucide-react';
import type { VerdictCategory, VerificationRecord } from '../types/truthlens';
import {
  VERDICT_CATEGORIES,
  filterHistoryRecords,
  formatAnalysisDate,
  formatFileSize,
} from '../utils/verificationLogic';
import { triggerHtmlReportDownload } from '../utils/reportGenerator';

interface HistorySectionProps {
  records: VerificationRecord[];
  onSelectRecord: (record: VerificationRecord) => void;
  onDeleteRecord: (id: string) => void;
}

export function HistorySection({
  records,
  onSelectRecord,
  onDeleteRecord,
}: HistorySectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<VerdictCategory | 'ALL'>('ALL');

  const filtered = useMemo(
    () => filterHistoryRecords(records, searchQuery, verdictFilter),
    [records, searchQuery, verdictFilter]
  );

  return (
    <section
      id="history"
      aria-labelledby="history-heading"
      className="py-20 sm:py-28 bg-[#F2E4D6] border-t border-[#A1732C]/25"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs tracking-[0.18em] text-[#724F19] mb-3">
              Saved Dossiers
            </p>
            <h2
              id="history-heading"
              className="font-serif text-4xl sm:text-5xl font-medium text-[#4E1221]"
            >
              Verification History
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#3D1D26] leading-relaxed">
              Reopen previous image investigations, download formatted reports, or remove entries at any time.
            </p>
          </div>
          <p className="text-xs font-mono tabular-nums text-[#724F19]">
            {records.length} record{records.length === 1 ? '' : 's'} saved
          </p>
        </div>

        {/* Search and Verdict Filter Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 mb-6 border-b border-[#A1732C]/35">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[#724F19] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="history-search-input" className="sr-only">
              Search verification history
            </label>
            <input
              id="history-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by file name, caption, or finding..."
              className="w-full pl-10 pr-4 py-2.5 bg-[#FBF4ED] border border-[#A1732C]/55 text-sm text-[#2A0811] placeholder:text-[#8A6D60] focus:outline-none focus:border-[#4E1221]"
            />
          </div>

          <div
            role="group"
            aria-label="Filter history by verdict"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => setVerdictFilter('ALL')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                verdictFilter === 'ALL'
                  ? 'bg-[#4E1221] text-[#FFD44D]'
                  : 'bg-[#FBF4ED] text-[#4E1221] border border-[#A1732C]/40 hover:bg-[#E7D4C0]'
              }`}
            >
              All
            </button>
            {VERDICT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setVerdictFilter(cat)}
                className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  verdictFilter === cat
                    ? 'bg-[#4E1221] text-[#FFD44D]'
                    : 'bg-[#FBF4ED] text-[#4E1221] border border-[#A1732C]/40 hover:bg-[#E7D4C0]'
                }`}
              >
                {cat
                  .toLowerCase()
                  .replace(/\b\w/g, (c) => c.toUpperCase())
                  .replace('Ai-Generated', 'AI-Generated')}
              </button>
            ))}
          </div>
        </div>

        {/* History list */}
        {filtered.length === 0 ? (
          <div className="py-16 text-center bg-[#FBF4ED] border border-[#A1732C]/35 px-6">
            <p className="font-serif text-2xl text-[#4E1221]">
              {records.length === 0
                ? 'No verification records yet'
                : 'No records match your current filter'}
            </p>
            <p className="mt-2 text-sm text-[#5A3A43]">
              {records.length === 0
                ? 'Analyze an image above and your completed assessment will be stored here.'
                : 'Try adjusting your search query or selecting All verdicts.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#A1732C]/30 border-t border-b border-[#A1732C]/35">
            {filtered.map((rec) => (
              <article
                key={rec.id}
                className="py-5 flex flex-col sm:flex-row sm:items-center gap-5 justify-between"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-20 h-16 shrink-0 bg-[#2A0811] border border-[#A1732C]/40 overflow-hidden">
                    {rec.thumbnailDataUrl ? (
                      <img
                        src={rec.thumbnailDataUrl}
                        alt={`Thumbnail for ${rec.fileName}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-[#E7D4C0]/60">
                        No preview
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-medium text-[#4E1221] truncate">
                      {rec.fileName}
                    </p>
                    <p className="mt-0.5 text-xs font-mono tabular-nums text-[#724F19]">
                      {rec.verdict} · {formatAnalysisDate(rec.analyzedAt)} · {formatFileSize(rec.metadata.fileSizeBytes)}
                    </p>
                    {rec.originalCaption && (
                      <p className="mt-1 text-xs text-[#3D1D26] line-clamp-1 italic">
                        “{rec.originalCaption}”
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectRecord(rec)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4E1221] text-[#F2E4D6] text-xs font-medium hover:bg-[#3A0C18] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerHtmlReportDownload(rec)}
                    aria-label={`Download report for ${rec.fileName}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#A1732C]/60 text-[#4E1221] text-xs font-medium hover:bg-[#E7D4C0] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Report
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec.id)}
                    aria-label={`Delete ${rec.fileName}`}
                    className="inline-flex items-center justify-center w-9 h-9 border border-[#4E1221]/30 text-[#4E1221] hover:bg-[#4E1221] hover:text-[#F2E4D6] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Honest browser-local storage limitation note */}
        <p className="mt-6 flex items-start gap-2.5 text-xs text-[#5A3A43] max-w-3xl leading-relaxed">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#724F19]" aria-hidden="true" />
          <span>
            Storage notice: Verification history is saved locally in this browser’s storage so records remain available after refreshing the page. Because user accounts and cloud sync are not enabled, entries do not sync across devices and will be cleared if you erase browser site data.
          </span>
        </p>
      </div>
    </section>
  );
}
