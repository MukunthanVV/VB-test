import React from 'react';

interface FormattedDescriptionProps {
  text?: string;
  className?: string;
  compact?: boolean;
  maxItems?: number;
}

type ParsedLine =
  | { type: 'spacer' }
  | { type: 'bullet'; marker: string; content: string; isNumbered?: boolean }
  | { type: 'paragraph'; content: string };

const SYMBOL_BULLET_REGEX = /^\s*([•◦▪▫–—✓✔☑✅➤➔→▸★☆]|[-*])\s+(.+)$/;
const NUMBERED_BULLET_REGEX = /^\s*(\d+[.)])\s+(.+)$/;
const EMOJI_BULLET_REGEX =
  /^\s*((?:\p{Extended_Pictographic}(?:\uFE0F|\u20E3|\p{Emoji_Modifier})*(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\u20E3|\p{Emoji_Modifier})*)*)|(?:[0-9#*]\uFE0F?\u20E3)|(?:[\u{1F1E6}-\u{1F1FF}]{2}))\s*(.+)$/u;

const parseDescriptionLines = (raw: string): ParsedLine[] => {
  const normalized = raw.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  return lines.map((line): ParsedLine => {
    if (line.trim() === '') {
      return { type: 'spacer' };
    }

    const symMatch = line.match(SYMBOL_BULLET_REGEX);
    if (symMatch) {
      const rawMarker = symMatch[1];
      const marker = ['-', '*', '–', '—'].includes(rawMarker) ? '•' : rawMarker;
      return {
        type: 'bullet',
        marker,
        content: symMatch[2].trimEnd(),
      };
    }

    const numMatch = line.match(NUMBERED_BULLET_REGEX);
    if (numMatch) {
      return {
        type: 'bullet',
        marker: numMatch[1],
        content: numMatch[2].trimEnd(),
        isNumbered: true,
      };
    }

    const emojiMatch = line.match(EMOJI_BULLET_REGEX);
    if (emojiMatch && emojiMatch[2].trim().length > 0) {
      return {
        type: 'bullet',
        marker: emojiMatch[1],
        content: emojiMatch[2].trimEnd(),
      };
    }

    return {
      type: 'paragraph',
      content: line,
    };
  });
};

export const FormattedDescription: React.FC<FormattedDescriptionProps> = ({
  text,
  className = '',
  compact = false,
  maxItems,
}) => {
  if (!text || text.trim() === '') return null;

  const parsed = parseDescriptionLines(text);

  // Trim leading/trailing empty spacers
  while (parsed.length > 0 && parsed[0].type === 'spacer') parsed.shift();
  while (parsed.length > 0 && parsed[parsed.length - 1].type === 'spacer') parsed.pop();

  const nonSpacerLimit = maxItems ?? parsed.length;
  let renderedCount = 0;

  return (
    <div
      className={`text-left ${compact ? 'space-y-1.5' : 'space-y-2 sm:space-y-2.5'} ${className}`}
    >
      {parsed.map((item, idx) => {
        if (item.type === 'spacer') {
          if (renderedCount >= nonSpacerLimit) return null;
          // Collapse consecutive blank lines cleanly
          if (idx > 0 && parsed[idx - 1].type === 'spacer') return null;
          return <div key={`sp-${idx}`} className={compact ? 'h-1' : 'h-2'} aria-hidden="true" />;
        }

        if (renderedCount >= nonSpacerLimit) {
          return null;
        }
        renderedCount += 1;

        if (item.type === 'bullet') {
          return (
            <div
              key={`bl-${idx}`}
              className={`flex items-start ${compact ? 'gap-2' : 'gap-2.5 sm:gap-3'}`}
            >
              <span
                className={`flex-shrink-0 select-none ${
                  item.isNumbered
                    ? 'min-w-[1.5rem] font-semibold'
                    : compact
                    ? 'w-5 text-center'
                    : 'w-6 sm:w-7 text-center'
                }`}
                aria-hidden="true"
              >
                {item.marker}
              </span>
              <span className="flex-1 min-w-0 break-words whitespace-pre-wrap">
                {item.content}
              </span>
            </div>
          );
        }

        return (
          <p key={`pr-${idx}`} className="break-words whitespace-pre-wrap">
            {item.content}
          </p>
        );
      })}
    </div>
  );
};

export default FormattedDescription;
