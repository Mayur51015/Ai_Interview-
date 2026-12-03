import { motion, useReducedMotion } from 'framer-motion';

/**
 * Restrained scroll reveal wrapper tailored for clean enterprise SaaS pacing.
 * Automatically disables transform motion when the user prefers reduced motion.
 */
export default function Reveal({
  children,
  className = '',
  delay = 0,
  yOffset = 14,
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{
        duration: 0.42,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
