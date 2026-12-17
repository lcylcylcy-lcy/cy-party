import { useEffect, useState } from 'react';
import { CloseXIcon3D, RotatePhoneIcon3D } from './GameIcons';

export function OrientationHint() {
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerWidth < 768 && window.innerHeight > window.innerWidth * 1.15;
      setIsPortraitMobile(portrait);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  if (!isPortraitMobile || dismissed) return null;

  return (
    <div className="pointer-events-auto fixed top-[calc(env(safe-area-inset-top)+8rem)] sm:top-16 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-1rem)] pl-3 pr-1 py-1 rounded-full bg-amber-50/95 border-2 border-amber-300 shadow-md flex items-center gap-1.5 text-[13px] text-amber-950 whitespace-nowrap">
      <RotatePhoneIcon3D className="w-4 h-4 shrink-0" />
      <span className="font-extrabold truncate">橫向握持視野更佳</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="w-11 h-11 shrink-0 rounded-full bg-amber-200/80 flex items-center justify-center cursor-pointer"
        aria-label="關閉提示"
      >
        <CloseXIcon3D className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
