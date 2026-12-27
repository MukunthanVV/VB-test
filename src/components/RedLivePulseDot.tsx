import React from 'react';
import { motion } from 'framer-motion';

interface RedLivePulseDotProps {
  title?: string;
  size?: 'sm' | 'md';
}

export const RedLivePulseDot: React.FC<RedLivePulseDotProps> = ({
  title = 'Live Now',
  size = 'md',
}) => {
  const containerClass = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6 sm:w-7 sm:h-7';
  const coreClass = size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5';

  return (
    <span
      title={title}
      aria-label={title}
      className={`relative inline-flex items-center justify-center flex-shrink-0 ${containerClass}`}
    >
      {/* Outer concentric ring */}
      <motion.span
        animate={{ scale: [0.45, 1.45], opacity: [0.75, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
        className="absolute inset-0 rounded-full border-[1.5px] border-red-600 dark:border-red-400 pointer-events-none"
      />
      {/* Inner staggered concentric ring */}
      <motion.span
        animate={{ scale: [0.45, 1.45], opacity: [0.85, 0] }}
        transition={{ duration: 1.8, delay: 0.9, repeat: Infinity, ease: 'easeOut' }}
        className="absolute inset-0 rounded-full bg-red-500/30 border border-red-600 dark:border-red-400 pointer-events-none"
      />
      {/* Solid red center dot */}
      <span
        className={`relative z-10 rounded-full bg-red-600 dark:bg-red-500 shadow-[0_0_8px_rgba(220,38,38,0.65)] ${coreClass}`}
      />
    </span>
  );
};

export default RedLivePulseDot;
