import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Megaphone,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { SiteBannerConfig, SiteBannerType, isSafeBannerUrl } from '../lib/types';

export const BANNER_STYLE_MAP: Record<
  SiteBannerType,
  {
    wrapper: string;
    button: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  info: {
    wrapper: 'bg-green-900 text-white border-yellow-400',
    button: 'bg-yellow-300 hover:bg-yellow-200 text-green-950 border-yellow-400 font-bold',
    label: 'লোগো থিম (সবুজ ও হলুদ)',
    icon: Megaphone,
  },
  success: {
    wrapper: 'bg-green-700 text-white border-green-800',
    button: 'bg-white/15 hover:bg-white/25 text-white border-white/30',
    label: 'নতুন আপডেট / অফার',
    icon: CheckCircle2,
  },
  warning: {
    wrapper: 'bg-amber-400 text-slate-950 border-amber-500',
    button: 'bg-slate-900/10 hover:bg-slate-900/20 text-slate-950 border-slate-900/25',
    label: 'সতর্কবার্তা (হলুদ)',
    icon: AlertTriangle,
  },
  urgent: {
    wrapper: 'bg-red-700 text-white border-red-800',
    button: 'bg-white/15 hover:bg-white/25 text-white border-white/30',
    label: 'জরুরি নোটিশ (লাল)',
    icon: AlertTriangle,
  },
};

export function NoticeBannerBar({
  banner,
  onDismiss,
  compact = false,
}: {
  banner: SiteBannerConfig;
  onDismiss?: () => void;
  compact?: boolean;
}) {
  const style = BANNER_STYLE_MAP[banner.type] ?? BANNER_STYLE_MAP.info;
  const Icon = style.icon;
  const safeUrl = isSafeBannerUrl(banner.linkUrl) ? banner.linkUrl.trim() : '';
  const hasLink = Boolean(safeUrl && banner.linkLabel.trim());
  const isExternal = safeUrl.startsWith('http://') || safeUrl.startsWith('https://');

  return (
    <div
      role="status"
      className={`border-b ${style.wrapper} ${compact ? 'rounded-lg border' : 'no-print'} px-3 sm:px-4 py-2`}
    >
      <div className="flex items-center justify-between gap-2 max-w-[1440px] mx-auto">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <Icon className="w-4 h-4 shrink-0" />
          {banner.marquee ? (
            <div className="overflow-hidden flex-1 min-w-0">
              <div className="iz-marquee-track text-xs sm:text-sm font-medium">
                <span>{banner.message}</span>
                <span aria-hidden="true">•</span>
                <span aria-hidden="true">{banner.message}</span>
                <span aria-hidden="true">•</span>
              </div>
            </div>
          ) : (
            <p className="text-xs sm:text-sm font-medium leading-snug break-words min-w-0">
              {banner.message}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasLink && (
            <a
              href={safeUrl}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${style.button}`}
            >
              <span>{banner.linkLabel.trim()}</span>
              {isExternal && <ExternalLink className="w-3 h-3 shrink-0" />}
            </a>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="নোটিশ বন্ধ করুন"
              className="p-1 rounded hover:bg-black/15 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function TopNoticeBanner() {
  const [banner, setBanner] = useState<SiteBannerConfig | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string>('');

  const loadBanner = useCallback(async () => {
    try {
      const data = await apiRequest<{ banner: SiteBannerConfig | null }>('/api/banner');
      setBanner(data.banner);
    } catch {
      // ignore transient network error
    }
  }, []);

  useEffect(() => {
    void loadBanner();
    const handler = () => void loadBanner();
    window.addEventListener('iz-banner-updated', handler);
    return () => window.removeEventListener('iz-banner-updated', handler);
  }, [loadBanner]);

  if (!banner || !banner.enabled || !banner.message.trim()) return null;

  const currentKey = `${banner.type}|${banner.message}|${banner.linkLabel}|${banner.linkUrl}|${banner.marquee}`;
  if (dismissedKey === currentKey) return null;

  return <NoticeBannerBar banner={banner} onDismiss={() => setDismissedKey(currentKey)} />;
}
