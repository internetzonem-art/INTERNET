import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { HomeAdBanner, HomeAdTheme, isSafeAdImageUrl, isSafeBannerUrl } from '../lib/types';

export const AD_THEME_STYLES: Record<
  HomeAdTheme,
  {
    label: string;
    container: string;
    title: string;
    subtitle: string;
    badge: string;
    button: string;
  }
> = {
  lime: {
    label: 'ইন্টারনেট জোন (সবুজ ও হলুদ)',
    container: 'bg-gradient-to-r from-green-800 to-green-700 text-white border-yellow-400',
    title: 'text-white',
    subtitle: 'text-green-50',
    badge: 'bg-yellow-300 text-green-950 border border-yellow-400/60',
    button: 'bg-yellow-300 text-green-950 hover:bg-yellow-200',
  },
  blue: {
    label: 'রয়্যাল ব্লু',
    container: 'bg-gradient-to-r from-sky-700 to-blue-800 text-white border-blue-800',
    title: 'text-white',
    subtitle: 'text-sky-100',
    badge: 'bg-white/20 text-white border border-white/25',
    button: 'bg-white text-blue-900 hover:bg-sky-50',
  },
  amber: {
    label: 'অ্যাম্বার গোল্ড',
    container: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-orange-600',
    title: 'text-white',
    subtitle: 'text-amber-50',
    badge: 'bg-white/20 text-white border border-white/25',
    button: 'bg-white text-orange-900 hover:bg-amber-50',
  },
  slate: {
    label: 'ডার্ক প্রিমিয়াম',
    container: 'bg-gradient-to-r from-slate-800 to-slate-900 text-white border-slate-900',
    title: 'text-white',
    subtitle: 'text-slate-200',
    badge: 'bg-green-400/20 text-green-200 border border-green-300/30',
    button: 'bg-green-600 text-white hover:bg-green-500',
  },
};

export function HomeAdBannerSlide({
  ad,
  compact = false,
}: {
  ad: HomeAdBanner;
  compact?: boolean;
}) {
  const style = AD_THEME_STYLES[ad.theme] || AD_THEME_STYLES.lime;
  const hasImage = Boolean(ad.imageUrl && isSafeAdImageUrl(ad.imageUrl));
  const safeHref = ad.ctaUrl && isSafeBannerUrl(ad.ctaUrl) ? ad.ctaUrl.trim() : '';
  const isExternal = /^https?:\/\//i.test(safeHref);
  const onlyImage = hasImage && !ad.title.trim() && !ad.subtitle.trim();

  if (onlyImage) {
    const imgEl = (
      <img
        src={ad.imageUrl}
        alt="Advertisement Banner"
        referrerPolicy="no-referrer"
        className={`w-full h-auto block mx-auto object-contain ${
          compact ? 'max-h-56' : 'max-h-[600px]'
        }`}
      />
    );
    return (
      <div className={`relative rounded-2xl overflow-hidden border shadow-sm bg-white ${style.container}`}>
        {safeHref ? (
          <a
            href={safeHref}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="block w-full"
          >
            {imgEl}
          </a>
        ) : (
          imgEl
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border overflow-hidden shadow-sm ${style.container} ${
        hasImage ? 'grid grid-cols-1 md:grid-cols-12 items-center' : ''
      }`}
    >
      <div
        className={`${
          hasImage ? 'md:col-span-6 lg:col-span-7' : ''
        } ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} flex flex-col justify-center gap-2.5`}
      >
        <span className={`w-fit text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded ${style.badge}`}>
          বিজ্ঞাপন / বিশেষ অফার
        </span>
        {ad.title && (
          <h3 className={`${compact ? 'text-base sm:text-lg' : 'text-lg sm:text-2xl'} font-bold leading-snug ${style.title}`}>
            {ad.title}
          </h3>
        )}
        {ad.subtitle && (
          <p className={`${compact ? 'text-xs' : 'text-xs sm:text-sm'} leading-relaxed max-w-2xl ${style.subtitle}`}>
            {ad.subtitle}
          </p>
        )}
        {safeHref && ad.ctaLabel && (
          <div className="pt-1">
            <a
              href={safeHref}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors ${style.button}`}
            >
              <span>{ad.ctaLabel}</span>
              {isExternal && <ExternalLink className="w-3.5 h-3.5" />}
            </a>
          </div>
        )}
      </div>

      {hasImage && (
        <div
          className={`md:col-span-6 lg:col-span-5 flex items-center justify-center bg-black/10 ${
            compact ? 'p-2' : 'p-3 sm:p-4'
          }`}
        >
          <img
            src={ad.imageUrl}
            alt={ad.title || 'Advertisement'}
            referrerPolicy="no-referrer"
            className={`w-full h-auto rounded-lg object-contain block ${
              compact ? 'max-h-44' : 'max-h-[380px]'
            }`}
          />
        </div>
      )}
    </div>
  );
}

export function HomeAdBannerCarousel() {
  const [ads, setAds] = useState<HomeAdBanner[]>([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{ ads: HomeAdBanner[] }>('/api/ads');
        if (!active) return;
        const enabledAds = Array.isArray(res.ads) ? res.ads.filter((a) => a.enabled) : [];
        setAds(enabledAds);
      } catch {
        // Ignore transient network errors
      }
    })();

    const onUpdated = (evt: Event) => {
      const custom = evt as CustomEvent<HomeAdBanner[]>;
      if (Array.isArray(custom.detail)) {
        setAds(custom.detail.filter((a) => a.enabled));
        setIndex(0);
      }
    };
    window.addEventListener('iz-ads-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('iz-ads-updated', onUpdated);
    };
  }, []);

  useEffect(() => {
    if (ads.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % ads.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [ads.length, paused]);

  if (ads.length === 0) return null;

  const safeIdx = index % ads.length;
  const current = ads[safeIdx];

  return (
    <div
      className="relative group"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <HomeAdBannerSlide ad={current} />

      {ads.length > 1 && (
        <>
          <button
            type="button"
            aria-label="আগের বিজ্ঞাপন"
            onClick={() => setIndex((safeIdx - 1 + ads.length) % ads.length)}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-opacity"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="পরের বিজ্ঞাপন"
            onClick={() => setIndex((safeIdx + 1) % ads.length)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-opacity"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="flex items-center justify-center gap-1.5 mt-2.5">
            {ads.map((a, i) => (
              <button
                key={a.id}
                type="button"
                aria-label={`বিজ্ঞাপন ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === safeIdx ? 'w-6 bg-green-600' : 'w-2 bg-slate-300 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
