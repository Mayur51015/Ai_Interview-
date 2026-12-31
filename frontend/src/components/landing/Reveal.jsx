/**
 * Section wrapper preserving clean layout pacing without unnecessary scroll animations.
 */
export default function Reveal({ children, className = '' }) {
  return <div className={className}>{children}</div>;
}
