import { Link } from 'react-router-dom';

/**
 * MaVi Official Brand Logo Component
 *
 * Renders the official MaVi gradient graduation/arrow mark with optional wordmark.
 * Preserves the official logo aspect ratio and transparent background.
 *
 * Props:
 * - to: string | false (Destination route if clickable, e.g. '/' or '/dashboard')
 * - showWordmark: boolean (Whether to display "MaVi AI" text next to the icon)
 * - subtitle: string | false (Optional subtext beneath the title, e.g. 'AI Interview')
 * - size: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
 * - collapsed: boolean (Icon-only mode, ideal for collapsed navigation sidebars)
 * - className: string (Container CSS)
 * - imgClassName: string (Additional <img> styling, preserves aspect ratio)
 * - alt: string (Accessible alt text for the brand image)
 */
export default function MaViLogo({
  to = false,
  showWordmark = true,
  subtitle = 'AI Interview',
  size = 'md',
  collapsed = false,
  className = '',
  imgClassName = '',
  alt = 'MaVi AI Interview Official Logo',
  onClick,
}) {
  const sizeMap = {
    xs: {
      img: 'w-6 h-6',
      title: 'text-sm font-bold',
      sub: 'text-[9px] font-semibold tracking-wider',
      gap: 'gap-1.5',
    },
    sm: {
      img: 'w-8 h-8',
      title: 'text-base font-bold',
      sub: 'text-[10px] font-semibold tracking-wider',
      gap: 'gap-2',
    },
    md: {
      img: 'w-10 h-10',
      title: 'text-lg font-bold',
      sub: 'text-[11px] font-semibold tracking-wider',
      gap: 'gap-2.5',
    },
    lg: {
      img: 'w-14 h-14',
      title: 'text-2xl font-bold',
      sub: 'text-xs font-semibold tracking-wider',
      gap: 'gap-3',
    },
    xl: {
      img: 'w-20 h-20',
      title: 'text-3xl font-extrabold',
      sub: 'text-sm font-semibold tracking-wider',
      gap: 'gap-4',
    },
  };

  const currentSize = sizeMap[size] || sizeMap.md;
  const isIconOnly = collapsed || !showWordmark;

  const content = (
    <div
      className={`inline-flex items-center ${
        isIconOnly ? 'justify-center' : currentSize.gap
      } ${className}`}
    >
      <img
        src="/brand/mavi-logo.png"
        alt={alt}
        className={`${currentSize.img} object-contain shrink-0 transition-transform duration-200 select-none ${imgClassName}`}
        loading="eager"
      />

      {!isIconOnly && (
        <div className="flex flex-col min-w-0 leading-tight">
          <div className="flex items-baseline gap-1">
            <span
              className={`font-display tracking-tight text-surface-900 dark:text-white ${currentSize.title}`}
            >
              MaVi
            </span>
            <span className="font-display font-extrabold text-primary-600 dark:text-primary-400">
              AI
            </span>
          </div>
          {subtitle && (
            <span
              className={`uppercase text-surface-500 dark:text-surface-400 truncate ${currentSize.sub}`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (to) {
    return (
      <Link
        to={to}
        onClick={onClick}
        className="inline-flex items-center group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50 rounded-xl"
        aria-label="MaVi AI Home"
      >
        {content}
      </Link>
    );
  }

  return content;
}
