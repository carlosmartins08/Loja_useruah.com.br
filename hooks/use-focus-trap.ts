'use client';

import React from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface UseFocusTrapParams {
  active: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
  onEscape?: () => void;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

export function useFocusTrap({ active, containerRef, onEscape, initialFocusRef, returnFocusRef }: UseFocusTrapParams) {
  const onEscapeRef = React.useRef(onEscape);
  React.useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  React.useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const activeBeforeOpen = document.activeElement as HTMLElement | null;
    const previousActive = returnFocusRef?.current ?? (container.contains(activeBeforeOpen) ? null : activeBeforeOpen);
    const getFocusable = () => Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    const focusable = getFocusable();
    const first = focusable[0] ?? container;

    (initialFocusRef?.current ?? first).focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onEscapeRef.current?.();
        return;
      }

      if (event.key !== 'Tab') return;
      const currentFocusable = getFocusable();
      const currentFirst = currentFocusable[0] ?? container;
      const currentLast = currentFocusable[currentFocusable.length - 1] ?? container;
      if (currentFocusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      const activeFocusable = activeEl ? currentFocusable.includes(activeEl) : false;
      if (event.shiftKey) {
        if (!activeFocusable || activeEl === currentFirst) {
          event.preventDefault();
          currentLast.focus();
        }
        return;
      }

      if (!activeFocusable || activeEl === currentLast) {
        event.preventDefault();
        currentFirst.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousActive?.focus();
    };
  }, [active, containerRef, initialFocusRef, returnFocusRef]);
}

