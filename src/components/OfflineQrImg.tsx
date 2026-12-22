import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';

interface OfflineQrImgProps {
  value: string;
  size?: number;
  darkColor?: string;
  lightColor?: string;
  alt?: string;
  title?: string;
  className?: string;
  margin?: number;
  onClick?: React.MouseEventHandler<HTMLImageElement>;
}

const QR_DATA_URL_CACHE = new Map<string, string>();
const QR_CACHE_MAX_ENTRIES = 250;

export const OfflineQrImg: React.FC<OfflineQrImgProps> = ({
  value,
  size = 140,
  darkColor = '#0f172a',
  lightColor = '#ffffff',
  alt = 'QR Code',
  title,
  className = '',
  margin = 1,
  onClick,
}) => {
  const safeValue = String(value || 'SUPER-100-LIBRARY');
  const cacheKey = useMemo(
    () => `${safeValue}|${size}|${darkColor}|${lightColor}|${margin}`,
    [safeValue, size, darkColor, lightColor, margin]
  );

  const [dataUrl, setDataUrl] = useState<string>(() => QR_DATA_URL_CACHE.get(cacheKey) || '');

  useEffect(() => {
    const cached = QR_DATA_URL_CACHE.get(cacheKey);
    if (cached) {
      setDataUrl(cached);
      return;
    }

    let cancelled = false;
    QRCode.toDataURL(safeValue, {
      width: Math.max(80, size),
      margin,
      errorCorrectionLevel: 'M',
      color: {
        dark: darkColor,
        light: lightColor,
      },
    })
      .then((url) => {
        if (cancelled) return;
        if (QR_DATA_URL_CACHE.size >= QR_CACHE_MAX_ENTRIES) {
          const oldestKey = QR_DATA_URL_CACHE.keys().next().value;
          if (oldestKey) QR_DATA_URL_CACHE.delete(oldestKey);
        }
        QR_DATA_URL_CACHE.set(cacheKey, url);
        setDataUrl(url);
      })
      .catch(() => {
        // Fallback blank crisp SVG if encoding exceeds max length
        if (!cancelled) setDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, safeValue, size, darkColor, lightColor, margin]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-white text-slate-800 border border-slate-200 font-mono text-[9px] font-bold select-none ${className}`}
        title={title || alt}
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      title={title}
      className={className}
      onClick={onClick}
      draggable={false}
    />
  );
};

export default OfflineQrImg;
