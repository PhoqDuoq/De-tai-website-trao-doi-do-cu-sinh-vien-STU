import React, { useRef, useState, useEffect, useCallback } from 'react';

/**
 * Wraps a wide horizontal table with a synchronized top scrollbar
 * so users can scroll horizontally right at the top of long tables
 * without scrolling down to the bottom first.
 */
export function SyncedHorizontalScroll({ children, className = '' }) {
  const topScrollRef = useRef(null);
  const contentRef = useRef(null);
  const syncingRef = useRef(false);
  const [contentWidth, setContentWidth] = useState(0);
  const [hasOverflow, setHasOverflow] = useState(false);

  const measure = useCallback(() => {
    const el = contentRef.current;
    if (!el) return;
    const sw = el.scrollWidth;
    const cw = el.clientWidth;
    setContentWidth(sw);
    setHasOverflow(sw > cw + 2);
  }, []);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    if (el.firstElementChild) {
      ro.observe(el.firstElementChild);
    }

    const mo = new MutationObserver(() => measure());
    mo.observe(el, { childList: true, subtree: true });

    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const handleTopScroll = () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    if (contentRef.current && topScrollRef.current) {
      contentRef.current.scrollLeft = topScrollRef.current.scrollLeft;
    }
    requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  };

  const handleContentScroll = () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    if (topScrollRef.current && contentRef.current) {
      topScrollRef.current.scrollLeft = contentRef.current.scrollLeft;
    }
    requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  };

  return (
    <div className={className}>
      {hasOverflow && (
        <div
          ref={topScrollRef}
          onScroll={handleTopScroll}
          className="overflow-x-auto overflow-y-hidden border-b border-slate-200/80 bg-slate-50/70"
          aria-label="Thanh cuộn ngang đầu bảng"
        >
          <div style={{ width: `${contentWidth}px`, height: '1px' }} />
        </div>
      )}
      <div
        ref={contentRef}
        onScroll={handleContentScroll}
        className="overflow-x-auto"
      >
        {children}
      </div>
    </div>
  );
}
