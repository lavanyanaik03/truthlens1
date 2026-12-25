const FORENSIC_LOUPE_SRC = '/src/assets/images/truthlens_forensic_loupe_1798206300551.jpg';

const STEPS = [
  {
    num: '01',
    title: 'Uploading or Capturing an Image',
    body: 'Submit a JPG, JPEG, PNG, or WEBP file from your device or capture a frame directly with your camera. Both file extension and binary header signatures are checked before analysis begins.',
  },
  {
    num: '02',
    title: 'AI Visual Examination',
    body: 'Gemini examines visible subjects, shadows, lighting continuity, perspective, typography, and anatomical or repeating-pattern cues that can suggest synthetic generation or editing.',
  },
  {
    num: '03',
    title: 'Metadata Inspection',
    body: 'Embedded EXIF, TIFF, XMP, and software tags are parsed alongside image dimensions and binary format. Missing EXIF is always noted neutrally because many platforms remove it automatically.',
  },
  {
    num: '04',
    title: 'Caption Assessment',
    body: 'When an original caption is supplied, it is compared carefully against what is visibly present in the frame to flag consistent context, partial alignment, or clear discrepancies.',
  },
  {
    num: '05',
    title: 'Evidence Retrieval',
    body: 'Configured external services search for matching web pages and grounded reporting. If reverse image search or a dedicated AI detector is not configured, TruthLens reports that status transparently.',
  },
  {
    num: '06',
    title: 'Final Assessment',
    body: 'All findings are combined into a cautious verdict category with reasoning, source links, and explicit limitations, ready to save in your local history or export as a formatted HTML report.',
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="py-20 sm:py-28 bg-[#FBF4ED] border-t border-[#A1732C]/25"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch mb-16">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs tracking-[0.18em] text-[#724F19] mb-3">
              Methodology
            </p>
            <h2
              id="how-heading"
              className="font-serif text-4xl sm:text-5xl font-medium text-[#4E1221] leading-tight"
            >
              How TruthLens Examines an Image
            </h2>
            <p className="mt-5 text-base text-[#3D1D26] leading-relaxed max-w-xl">
              Single scores rarely tell the whole story. TruthLens separates visual reasoning, embedded metadata, caption consistency, dedicated detection signals, and external reporting so you can weigh each piece of evidence clearly.
            </p>
          </div>
          <div className="lg:col-span-6">
            <figure className="h-full flex flex-col">
              <div className="flex-1 min-h-[260px] bg-[#E7D4C0] border border-[#A1732C]/40 overflow-hidden">
                <img
                  src={FORENSIC_LOUPE_SRC}
                  alt="Antique brass optical loupe beside monochrome photographic contact sheets"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="mt-2.5 text-xs font-serif italic text-[#724F19]">
                Fig. 1 — Visual authenticity relies on examining multiple independent clues rather than a single signal.
              </figcaption>
            </figure>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-12 border-t border-[#A1732C]/35 pt-12">
          {STEPS.map((step) => (
            <div key={step.num} className="flex flex-col">
              <span className="font-mono text-xs text-[#724F19] mb-2">{step.num}.</span>
              <h3 className="font-serif text-2xl font-medium text-[#4E1221] mb-3">
                {step.title}
              </h3>
              <p className="text-sm text-[#3D1D26] leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
