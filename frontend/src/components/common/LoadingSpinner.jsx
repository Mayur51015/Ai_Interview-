export default function LoadingSpinner({ size = 'md', text = '' }) {
  const sizes = {
    sm: 'w-5 h-5 border-2',
    md: 'w-8 h-8 border-2',
    lg: 'w-10 h-10 border-[3px]',
  };

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12">
      <div className={`${sizes[size] || sizes.md} border-[var(--accent-primary)] border-t-transparent rounded-full animate-spin`} />
      {text && <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{text}</p>}
    </div>
  );
}
