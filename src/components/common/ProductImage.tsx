import { useState } from 'react';
import { Package } from 'lucide-react';
import { isValidImageUrl } from '../../lib/validation';

interface ProductImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export function ProductImage({ src, alt, className = 'h-12 w-12' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = src && src.trim() && isValidImageUrl(src) ? src.trim() : '';

  if (!validSrc || failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400 shrink-0 ${className}`}
        aria-label={alt}
      >
        <Package className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-lg border border-slate-200 bg-slate-100 object-cover shrink-0 ${className}`}
    />
  );
}
