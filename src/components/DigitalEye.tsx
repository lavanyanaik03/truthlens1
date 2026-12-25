import { useEffect, useRef, useState } from 'react';
import { computeEyeTrackingOffset } from '../utils/verificationLogic';

const IRIS_IMAGE_SRC = '/src/assets/images/truthlens_iris_macro_1798206299343.jpg';

interface DigitalEyeProps {
  variant?: 'welcome' | 'hero' | 'compact';
  entering?: boolean;
  className?: string;
}

// Single anatomical almond path in 520x260 viewBox coordinates (natural horizontal human proportions)
const EYE_PATH_SVG =
  'M 44 132 C 118 48, 200 32, 268 32 C 340 32, 416 58, 482 132 C 414 206, 338 228, 266 228 C 194 228, 114 202, 44 132 Z';

// Matching normalized clipPath (0..1) for HTML iris clipping
const EYE_CLIP_NORM =
  'M 0.0846,0.5077 C 0.2269,0.1846 0.3846,0.1231 0.5154,0.1231 C 0.6538,0.1231 0.8000,0.2231 0.9269,0.5077 C 0.7962,0.7923 0.6500,0.8769 0.5115,0.8769 C 0.3731,0.8769 0.2192,0.7769 0.0846,0.5077 Z';

export function DigitalEye({
  variant = 'hero',
  entering = false,
  className = '',
}: DigitalEyeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const irisGroupRef = useRef<HTMLDivElement>(null);
  const reflectionRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef({ x: 0, y: 0 });
  const currentRef = useRef({ x: 0, y: 0 });
  const [isBlinking, setIsBlinking] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [pupilOffsetAttr, setPupilOffsetAttr] = useState('0,0');

  const dimensions =
    variant === 'welcome'
      ? { width: 540, height: 270, maxX: 30, maxY: 12, irisSize: 222 }
      : variant === 'compact'
      ? { width: 320, height: 160, maxX: 16, maxY: 7, irisSize: 132 }
      : { width: 490, height: 245, maxX: 26, maxY: 11, irisSize: 202 };

  // Smooth cursor tracking driven directly on DOM transform via RAF
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastAttrUpdate = 0;

    const handlePointerMove = (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const offset = computeEyeTrackingOffset(
        clientX,
        clientY,
        cx,
        cy,
        dimensions.maxX,
        dimensions.maxY
      );
      targetRef.current = offset;
      if (prefersReduced && irisGroupRef.current) {
        currentRef.current = offset;
        irisGroupRef.current.style.transform = `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`;
      }
    };

    const onMouseMove = (e: MouseEvent) => handlePointerMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onPointerLeave = () => {
      targetRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);

    if (!prefersReduced) {
      const tick = (now: number) => {
        const cur = currentRef.current;
        const tgt = targetRef.current;
        cur.x += (tgt.x - cur.x) * 0.13;
        cur.y += (tgt.y - cur.y) * 0.13;

        if (irisGroupRef.current) {
          irisGroupRef.current.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0) scale(${entering ? 1.16 : 1})`;
        }
        if (reflectionRef.current) {
          reflectionRef.current.style.transform = `translate3d(${(cur.x * 0.3).toFixed(2)}px, ${(cur.y * 0.25).toFixed(2)}px, 0)`;
        }
        if (now - lastAttrUpdate > 240) {
          lastAttrUpdate = now;
          setPupilOffsetAttr(`${cur.x.toFixed(1)},${cur.y.toFixed(1)}`);
        }
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [dimensions.maxX, dimensions.maxY, entering]);

  // Natural blinking rhythm
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || entering) return;

    let timeoutId: number;
    const scheduleBlink = () => {
      const delay = 3800 + Math.random() * 4200;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 185);
      }, delay);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, [entering]);

  const clipId = `truthlens-eye-clip-${variant}`;
  const scleraGradId = `truthlens-sclera-${variant}`;
  const caruncleGradId = `truthlens-caruncle-${variant}`;
  const topEyelidY = entering ? -46 : 0;
  const bottomEyelidY = entering ? 46 : 0;

  return (
    <div
      ref={containerRef}
      data-testid={`digital-eye-${variant}`}
      data-pupil-offset={pupilOffsetAttr}
      data-blinking={isBlinking ? 'true' : 'false'}
      className={`relative select-none flex items-center justify-center ${className}`}
      style={{
        width: '100%',
        maxWidth: `${dimensions.width}px`,
        aspectRatio: `${dimensions.width} / ${dimensions.height}`,
      }}
      role="img"
      aria-label="Interactive digital human eye tracking cursor movement"
    >
      {/* Warm atmospheric optical glow behind eye */}
      <div
        aria-hidden="true"
        className={`absolute inset-[-12%] rounded-full pointer-events-none transition-transform duration-700 animate-pulse-halo ${
          entering ? 'scale-125 opacity-80' : ''
        }`}
        style={{
          background:
            'radial-gradient(ellipse at 50% 50%, rgba(255, 212, 77, 0.2) 0%, rgba(161, 115, 44, 0.11) 36%, rgba(78, 18, 33, 0) 68%)',
        }}
      />

      {/* Floating subtle golden dust motes */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-visible">
        {[
          { left: '6%', top: '28%', size: 2.5, delay: '0s', dur: '5.5s' },
          { left: '93%', top: '22%', size: 2.5, delay: '1.2s', dur: '6.4s' },
          { left: '14%', top: '80%', size: 2, delay: '2.1s', dur: '5.8s' },
          { left: '86%', top: '78%', size: 3, delay: '0.6s', dur: '7.1s' },
          { left: '50%', top: '2%', size: 2, delay: '1.7s', dur: '6.6s' },
          { left: '34%', top: '94%', size: 2.2, delay: '2.8s', dur: '5.3s' },
        ].map((p, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-[#FFD44D]"
            style={{
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              opacity: 0.55,
              boxShadow: '0 0 8px rgba(255, 212, 77, 0.75)',
              animation: `dust-drift ${p.dur} ease-in-out ${p.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Outer antique-gold & daffodil optical circuitry filigree */}
      <svg
        viewBox="0 0 560 280"
        className="absolute inset-[-7%] w-[114%] h-[114%] pointer-events-none"
        aria-hidden="true"
      >
        <g className="animate-spin-slow" style={{ transformOrigin: '280px 140px' }}>
          <circle
            cx="280"
            cy="140"
            r="128"
            fill="none"
            stroke="#C89643"
            strokeWidth="0.7"
            strokeDasharray="6 14 2 14"
            strokeOpacity="0.62"
          />
          <circle
            cx="280"
            cy="140"
            r="116"
            fill="none"
            stroke="#FFD44D"
            strokeWidth="0.55"
            strokeDasharray="1 16"
            strokeOpacity="0.68"
          />
        </g>
        <g className="animate-spin-reverse-slow" style={{ transformOrigin: '280px 140px' }}>
          <circle
            cx="280"
            cy="140"
            r="136"
            fill="none"
            stroke="#A1732C"
            strokeWidth="0.5"
            strokeDasharray="28 42"
            strokeOpacity="0.45"
          />
        </g>
        {/* Horizontal precision temple circuit lines */}
        <path d="M4 140 L34 140 L48 128" fill="none" stroke="#C89643" strokeWidth="0.85" strokeOpacity="0.62" />
        <path d="M16 154 L36 154 L50 144" fill="none" stroke="#A1732C" strokeWidth="0.65" strokeOpacity="0.45" />
        <circle cx="4" cy="140" r="2" fill="#FFD44D" fillOpacity="0.75" />
        <circle cx="16" cy="154" r="1.4" fill="#FFD44D" fillOpacity="0.5" />

        <path d="M556 140 L526 140 L512 128" fill="none" stroke="#C89643" strokeWidth="0.85" strokeOpacity="0.62" />
        <path d="M544 154 L524 154 L510 144" fill="none" stroke="#A1732C" strokeWidth="0.65" strokeOpacity="0.45" />
        <circle cx="556" cy="140" r="2" fill="#FFD44D" fillOpacity="0.75" />
        <circle cx="544" cy="154" r="1.4" fill="#FFD44D" fillOpacity="0.5" />

        {/* Subtle diagonal optical traces */}
        <path d="M108 54 L132 34 L172 34" fill="none" stroke="#C89643" strokeWidth="0.75" strokeOpacity="0.55" />
        <circle cx="174" cy="34" r="1.7" fill="#FFD44D" fillOpacity="0.75" />
        <path d="M452 226 L428 246 L388 246" fill="none" stroke="#C89643" strokeWidth="0.75" strokeOpacity="0.55" />
        <circle cx="386" cy="246" r="1.7" fill="#FFD44D" fillOpacity="0.75" />
      </svg>

      {/* Main anatomical eye chamber */}
      <div className="relative w-full h-full">
        {/* Soft recessed eyelid crease & socket silhouette behind eyeball */}
        <svg viewBox="0 0 520 260" className="w-full h-full block" aria-hidden="true">
          <defs>
            <clipPath id={clipId} clipPathUnits="objectBoundingBox">
              <path d={EYE_CLIP_NORM} />
            </clipPath>
            <radialGradient id={scleraGradId} cx="50%" cy="50%" r="54%">
              <stop offset="0%" stopColor="#FCF3EB" />
              <stop offset="52%" stopColor="#EBD7C5" />
              <stop offset="80%" stopColor="#B8907C" />
              <stop offset="100%" stopColor="#4A1721" />
            </radialGradient>
            <radialGradient id={caruncleGradId} cx="35%" cy="50%" r="65%">
              <stop offset="0%" stopColor="#B86B6B" stopOpacity="0.75" />
              <stop offset="55%" stopColor="#8F4349" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#632630" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle upper eyelid fold shadow above eye */}
          <path
            d="M 52 104 C 130 22, 210 10, 272 10 C 344 10, 412 34, 472 106"
            fill="none"
            stroke="#0F0306"
            strokeWidth="2.5"
            strokeOpacity="0.58"
            strokeLinecap="round"
          />
          <path
            d="M 60 101 C 136 26, 210 14, 270 14 C 340 14, 408 38, 466 104"
            fill="none"
            stroke="#C89643"
            strokeWidth="0.6"
            strokeOpacity="0.32"
          />

          {/* Natural almond sclera surface */}
          <path d={EYE_PATH_SVG} fill={`url(#${scleraGradId})`} />

          {/* Feathered inner tear duct caruncle */}
          <path
            d="M 44 132 C 58 112, 76 104, 96 118 C 102 128, 102 138, 96 146 C 76 158, 58 150, 44 132 Z"
            fill={`url(#${caruncleGradId})`}
          />
          <ellipse cx="64" cy="129" rx="5.5" ry="2.4" fill="#FBF2E9" fillOpacity="0.3" transform="rotate(-12 64 129)" />

          {/* Fine natural sclera capillary veins along inner & outer corners */}
          <g stroke="#7A2434" strokeOpacity="0.2" fill="none" strokeLinecap="round">
            <path d="M98 118 Q122 114 146 126" strokeWidth="0.6" />
            <path d="M94 144 Q118 142 142 152" strokeWidth="0.55" />
            <path d="M446 118 Q418 112 392 124" strokeWidth="0.65" />
            <path d="M440 148 Q414 152 388 144" strokeWidth="0.55" />
            <path d="M424 102 Q404 108 388 104" strokeWidth="0.45" />
          </g>
        </svg>

        {/* HTML clipped eyeball chamber holding the moving photorealistic iris, pupil, reflections & lids */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `url(#${clipId})` }}
        >
          {/* Spherical ambient shadow inside sclera corners */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 68% 72% at 50% 50%, rgba(255,255,255,0) 40%, rgba(42,8,17,0.44) 84%, rgba(18,4,8,0.82) 100%)',
            }}
          />

          {/* Tracking photorealistic iris + pupil */}
          <div
            ref={irisGroupRef}
            className="absolute inset-0 flex items-center justify-center will-change-transform transition-[filter] duration-500"
            style={{ transform: 'translate3d(0px, 0px, 0px)' }}
          >
            <div
              className="relative rounded-full overflow-hidden flex items-center justify-center"
              style={{
                width: `${(dimensions.irisSize / dimensions.width) * 100}%`,
                aspectRatio: '1 / 1',
                transform: 'translate3d(2%, -1%, 0)',
                boxShadow:
                  '0 0 0 2px rgba(78, 18, 33, 0.92), 0 0 0 3.5px rgba(200, 150, 67, 0.52), 0 8px 28px rgba(18, 4, 8, 0.78), inset 0 0 26px rgba(14, 3, 7, 0.8)',
                background:
                  'radial-gradient(circle, #060103 25%, #FFD44D 34%, #A1732C 62%, #4E1221 90%, #160409 100%)',
              }}
            >
              {!imageFailed ? (
                <img
                  src={IRIS_IMAGE_SRC}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  draggable={false}
                  className="w-[128%] h-[128%] max-w-none object-cover pointer-events-none select-none"
                  style={{ filter: entering ? 'brightness(1.2) contrast(1.06)' : 'contrast(1.06)' }}
                />
              ) : (
                <div
                  className="w-full h-full rounded-full"
                  style={{
                    background:
                      'repeating-conic-gradient(from 0deg, #A1732C 0deg 3deg, #4E1221 3deg 7deg, #FFD44D 7deg 9deg)',
                  }}
                />
              )}

              {/* Precision rotating antique-gold micro-circuitry overlay on outer iris */}
              <svg
                viewBox="0 0 120 120"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <circle
                  cx="60"
                  cy="60"
                  r="49"
                  fill="none"
                  stroke="#FFD44D"
                  strokeWidth="0.65"
                  strokeDasharray="3 10"
                  strokeOpacity="0.65"
                  className="animate-spin-slow"
                  style={{ transformOrigin: '60px 60px' }}
                />
                <circle
                  cx="60"
                  cy="60"
                  r="23"
                  fill="none"
                  stroke="#FFD44D"
                  strokeWidth="0.45"
                  strokeOpacity="0.42"
                />
                {/* Deep pupil core with realistic dilation on enter */}
                <circle
                  cx="60"
                  cy="60"
                  r={entering ? '22' : '16'}
                  fill="#060103"
                  className="transition-all duration-700"
                />
              </svg>
            </div>
          </div>

          {/* Glossy corneal specular reflections */}
          <div
            ref={reflectionRef}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none will-change-transform"
          >
            <div
              className="absolute rounded-full"
              style={{
                width: '9.5%',
                height: '16%',
                left: '41%',
                top: '22%',
                background:
                  'linear-gradient(145deg, rgba(255,250,242,0.92) 0%, rgba(255,235,198,0.38) 58%, rgba(255,255,255,0) 100%)',
                transform: 'rotate(-24deg)',
                filter: 'blur(0.9px)',
              }}
            />
            <div
              className="absolute rounded-full bg-[#FFF7E6]"
              style={{
                width: '2.8%',
                height: '5.2%',
                left: '57%',
                top: '63%',
                opacity: 0.62,
                filter: 'blur(0.6px)',
              }}
            />
            <div
              className="absolute left-[36%] right-[36%] bottom-[13%] h-[10%] rounded-full"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(255, 212, 77, 0.28) 0%, rgba(255,212,77,0) 75%)',
              }}
            />
          </div>

          {/* Realistic upper eyelid cast shadow across top of sclera & iris */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[42%] pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(20,4,9,0.72) 0%, rgba(62,14,26,0.28) 42%, rgba(78,18,33,0) 100%)',
            }}
          />
          {/* Subtle lower waterline shadow */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[18%] pointer-events-none"
            style={{
              background:
                'linear-gradient(0deg, rgba(20,4,9,0.45) 0%, rgba(20,4,9,0) 100%)',
            }}
          />

          {/* True natural blinking eyelid curtains */}
          <svg
            viewBox="0 0 520 260"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <rect
              x="0"
              y="0"
              width="520"
              height="136"
              fill="#24060E"
              style={{
                transformOrigin: 'top center',
                transform: isBlinking ? 'scaleY(1)' : `translate3d(0px, ${topEyelidY}px, 0px) scaleY(0)`,
                transition: isBlinking
                  ? 'transform 85ms cubic-bezier(0.5, 0, 1, 1)'
                  : 'transform 175ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
            <rect
              x="0"
              y="128"
              width="520"
              height="132"
              fill="#1E050C"
              style={{
                transformOrigin: 'bottom center',
                transform: isBlinking ? 'scaleY(1)' : `translate3d(0px, ${bottomEyelidY}px, 0px) scaleY(0)`,
                transition: isBlinking
                  ? 'transform 85ms cubic-bezier(0.5, 0, 1, 1)'
                  : 'transform 175ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          </svg>
        </div>

        {/* Lush curved tapered upper eyelashes + antique gold lid rim */}
        <svg viewBox="0 0 520 260" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          {/* Upper dark lid contour */}
          <path
            d="M 40 132 C 116 46, 198 30, 268 30 C 340 30, 418 56, 486 132"
            fill="none"
            stroke="#100206"
            strokeWidth="4.8"
            strokeLinecap="round"
          />
          {/* Fine golden inner catch rim along upper waterline */}
          <path
            d="M 46 132 C 119 49, 200 34, 268 34 C 339 34, 415 59, 481 132"
            fill="none"
            stroke="#FFD44D"
            strokeWidth="0.9"
            strokeOpacity="0.58"
          />

          {/* Gracefully swept tapered eyelashes (filled wedges rather than stick lines) */}
          <g fill="#0E0206" opacity="0.9">
            <path d="M 108 77 Q 96 63 82 54 Q 98 60 113 73 Z" />
            <path d="M 134 61 Q 124 44 109 34 Q 127 42 140 58 Z" />
            <path d="M 164 48 Q 155 29 142 18 Q 159 27 171 45 Z" />
            <path d="M 197 38 Q 192 19 182 8 Q 197 18 205 37 Z" />
            <path d="M 232 32 Q 231 13 226 3 Q 236 14 239 32 Z" />
            <path d="M 268 31 Q 272 12 272 2 Q 277 14 275 31 Z" />
            <path d="M 304 34 Q 312 15 316 5 Q 319 17 311 35 Z" />
            <path d="M 339 41 Q 352 22 360 12 Q 358 25 346 43 Z" />
            <path d="M 374 52 Q 391 34 402 24 Q 396 38 380 56 Z" />
            <path d="M 407 68 Q 427 52 442 44 Q 431 56 413 73 Z" />
            <path d="M 438 89 Q 460 76 476 70 Q 462 81 444 95 Z" />
          </g>

          {/* Subtle golden outer lash highlight micro-glints */}
          <path
            d="M 42 132 C 114 202, 194 228, 266 228 C 338 228, 414 206, 484 132"
            fill="none"
            stroke="#C89643"
            strokeWidth="1.25"
            strokeOpacity="0.65"
          />
          <circle cx="42" cy="132" r="2.2" fill="#FFD44D" fillOpacity="0.82" />
          <circle cx="484" cy="132" r="2.2" fill="#FFD44D" fillOpacity="0.82" />
        </svg>
      </div>
    </div>
  );
}
