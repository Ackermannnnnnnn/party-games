import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** QR code en SVG (sombre sur clair, avec la marge blanche dont les appareils photo ont besoin). */
export default function QrCode({ text, className = '', label }) {
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
    return { path: d, size: n + 6 };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} role="img" aria-label={label || `QR code : ${text}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" rx="1.5" />
      <path d={path} fill="#0e0d14" />
    </svg>
  );
}
