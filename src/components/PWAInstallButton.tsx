import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          التطبيق مثبّت ويعمل حالياً بوضع التطبيق المستقل.
        </div>
      );
    }
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex w-full items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          isInstallable || variant === 'settings'
            ? 'bg-[#0f766e] text-white hover:bg-[#115e59]'
            : 'border border-[#0f766e]/30 bg-[#0f766e]/10 text-[#0f766e] hover:bg-[#0f766e] hover:text-white'
        } ${variant === 'settings' ? 'py-2.5 text-sm' : ''}`}
      >
        {isInstallable ? (
          <Download className="h-4 w-4 shrink-0" />
        ) : (
          <Smartphone className="h-4 w-4 shrink-0" />
        )}
        <span>{isIOS ? 'تثبيت على آيفون / آيباد' : 'تثبيت التطبيق على الجهاز'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px] no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">
                {isIOS ? 'تثبيت التطبيق على iPhone / iPad' : 'تثبيت تطبيق إدارة الأقساط'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {inIframe && !isIOS && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                أنت تشاهد التطبيق حالياً داخل إطار المعاينة. لتثبيته على جهازك، افتحه أولاً في
                علامة تبويب مستقلة عبر زر <strong>فتح في نافذة جديدة</strong> أو بعد نشره عبر{' '}
                <strong>Share / Deploy</strong>.
              </div>
            )}

            {isIOS ? (
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600 list-decimal pr-4">
                <li>
                  افتح رابط التطبيق في متصفح <strong>Safari</strong> واضغط على زر{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    مشاركة <Share className="h-3.5 w-3.5" />
                  </span>{' '}
                  في شريط المتصفح.
                </li>
                <li>
                  مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                </li>
                <li>
                  اضغط <strong>إضافة</strong> ليظهر التطبيق بأيقونته المستقلة على شاشتك الرئيسية
                  ويعمل بدون إنترنت.
                </li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600 list-decimal pr-4">
                <li>
                  افتح التطبيق في نافذة متصفح مستقلة (<strong>Chrome</strong> أو{' '}
                  <strong>Edge</strong> على الكمبيوتر أو الأندرويد).
                </li>
                <li>
                  على <strong>الأندرويد</strong>: افتح قائمة المتصفح (⋮) واختر{' '}
                  <strong>تثبيت التطبيق (Install app)</strong> أو{' '}
                  <strong>إضافة إلى الشاشة الرئيسية</strong>.
                </li>
                <li>
                  على <strong>الكمبيوتر</strong>: اضغط على أيقونة التثبيت في شريط العنوان أعلى
                  المتصفح لتثبيته كبرنامج مستقل يعمل حتى بدون إنترنت.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#0f766e] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#115e59]"
            >
              فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-16 lg:bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-lg no-print"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
      <span>وضع عدم الاتصال — يعمل التطبيق على البيانات المحفوظة محلياً</span>
    </div>
  );
};
