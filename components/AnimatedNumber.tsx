'use client';

import { useEffect, useRef, useState } from 'react';
import { formatFCFA } from '@/lib/shopLogic';

interface AnimatedNumberProps {
  value: number;
  suffix?: 'F' | 'FCFA';
  className?: string;
}

export function AnimatedNumber({
  value,
  suffix = 'F',
  className = '',
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = value;

    if (startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const id = requestAnimationFrame(() => setDisplay(endVal));
      return () => cancelAnimationFrame(id);
    }

    const duration = 620;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Ease out expo
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + (endVal - startVal) * eased));
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  return <span className={`bia-num ${className}`}>{formatFCFA(display, suffix)}</span>;
}
