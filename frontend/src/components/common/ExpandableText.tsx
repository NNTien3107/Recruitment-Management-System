import { useEffect, useRef, useState } from 'react';

interface ExpandableTextProps {
  text: string;
  maxLines?: number;
  className?: string;
  resetKey?: string;
}

/**
 * Ước lượng số dòng hiển thị dùng làm giá trị khởi tạo & fallback trong môi trường không có layout engine (vd jsdom).
 */
function estimateVisualLines(text: string, charsPerLine = 85): number {
  return text
    .split('\n')
    .reduce((total, line) => total + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
}

/**
 * Hiển thị văn bản nhiều dòng với nút "Xem thêm" / "Thu gọn".
 * Mặc định giới hạn 8 dòng kèm hiệu ứng mờ nhẹ ở cuối khi nội dung vượt ngưỡng.
 */
export function ExpandableText({
  text,
  maxLines = 8,
  className = '',
  resetKey,
}: ExpandableTextProps) {
  const currentKey = `${resetKey ?? ''}::${maxLines}::${text}`;
  const [expandedForKey, setExpandedForKey] = useState<string | null>(null);
  const [measuredOverflow, setMeasuredOverflow] = useState<{
    key: string;
    value: boolean;
  } | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const expanded = expandedForKey === currentKey;
  const isOverflowing =
    measuredOverflow?.key === currentKey
      ? measuredOverflow.value
      : estimateVisualLines(text) > maxLines;

  useEffect(() => {
    if (expanded) return;

    const measure = () => {
      const el = contentRef.current;
      if (!el) return;
      if (el.scrollHeight === 0 && el.clientHeight === 0) return;
      setMeasuredOverflow({
        key: currentKey,
        value: el.scrollHeight > el.clientHeight + 2,
      });
    };

    const frameId = requestAnimationFrame(measure);

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined' && contentRef.current) {
      observer = new ResizeObserver(measure);
      observer.observe(contentRef.current);
    }

    return () => {
      cancelAnimationFrame(frameId);
      observer?.disconnect();
    };
  }, [currentKey, expanded]);

  const shouldClamp = !expanded;

  return (
    <div>
      <div className="relative">
        <div
          ref={contentRef}
          className={className}
          style={
            shouldClamp
              ? {
                  display: '-webkit-box',
                  WebkitBoxOrient: 'vertical',
                  WebkitLineClamp: maxLines,
                  overflow: 'hidden',
                }
              : undefined
          }
        >
          {text}
        </div>
        {shouldClamp && isOverflowing && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white via-white/80 to-transparent"
          />
        )}
      </div>

      {isOverflowing && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpandedForKey((prev) => (prev === currentKey ? null : currentKey))}
          className="mt-2 inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-sm font-semibold text-blue-600 transition-colors hover:text-blue-800"
        >
          {expanded ? 'Thu gọn ▲' : 'Xem thêm ▼'}
        </button>
      )}
    </div>
  );
}
