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
    <div className="pointer-events-auto fixed top-[calc(env(safe-area-inset-top)+8rem)] left-1/2 -translate-x-1/2 z-20 w-max max-w-[calc(100vw-1rem)] pl-3.5 pr-0.5 py-0.5 rounded-full app-glass-chip flex items-center gap-1.5 text-[13px] text-[#172554]">
      <RotatePhoneIcon3D className="w-4 h-4 shrink-0" />
      <span className="font-extrabold truncate min-w-0">橫向握持視野更佳</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="app-icon-btn w-11 h-11 shrink-0 cursor-pointer"
        aria-label="關閉提示"
      >
        <CloseXIcon3D className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
