import React from 'react';

interface CarStatusStampProps {
  status: 'Live' | 'Booked' | 'Sold' | string;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
}

export const CarStatusStamp: React.FC<CarStatusStampProps> = ({
  status,
  className = '',
  onClick,
  title
}) => {
  const normalized = status ? status.trim().toLowerCase() : '';

  if (!normalized || normalized === 'none') {
    return null;
  }

  // Pure negative-space editorial status presentation:
  // Fine horizontal line + terminal micro-dot + wide-tracked bold text + terminal micro-dot + fine horizontal line
  const config = {
    live: {
      label: 'LIVE',
      title: 'Status: Live (Available for Acquisition)',
      colorClass: 'text-[#1B4A32] dark:text-[#4ADE80]',
    },
    booked: {
      label: 'BOOKED',
      title: 'Status: Privately Reserved',
      colorClass: 'text-[#8A451C] dark:text-[#FB923C]',
    },
    sold: {
      label: 'SOLD',
      title: 'Status: Curated Specimen Officially Sold',
      colorClass: 'text-[#7A1B29] dark:text-[#F87171]',
    },
  }[normalized];

  if (!config) return null;

  return (
    <div
      onClick={onClick}
      title={title || config.title}
      className={`inline-flex items-center gap-1 sm:gap-2 md:gap-2.5 select-none transition-opacity duration-300 hover:opacity-80 ${config.colorClass} ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {/* Leading horizontal line with terminal dot */}
      <div className="flex items-center flex-shrink-0">
        <span className="w-2.5 sm:w-4 md:w-6 h-[1.5px] bg-current opacity-70 block" />
        <span className="w-1.5 h-1.5 rounded-full bg-current block flex-shrink-0 shadow-sm" />
      </div>

      {/* Bold wide-tracked status text */}
      <span className="font-sans font-black text-[11px] sm:text-xs md:text-sm tracking-[0.16em] sm:tracking-[0.22em] md:tracking-[0.28em] uppercase select-none px-0.5 flex-shrink-0 whitespace-nowrap">
        {config.label}
      </span>

      {/* Trailing terminal dot with horizontal line */}
      <div className="flex items-center flex-shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-current block flex-shrink-0 shadow-sm" />
        <span className="w-2.5 sm:w-4 md:w-6 h-[1.5px] bg-current opacity-70 block" />
      </div>
    </div>
  );
};

export default CarStatusStamp;
