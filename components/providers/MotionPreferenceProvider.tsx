'use client';

import type { ReactNode } from 'react';
import { MotionConfig, useReducedMotion } from 'motion/react';

export function MotionPreferenceProvider({ children }: { children: ReactNode }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <MotionConfig reducedMotion="user" skipAnimations={shouldReduceMotion === true}>
      {children}
    </MotionConfig>
  );
}
