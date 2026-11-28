'use client';

import React from 'react';
import { StyleGuideAssistant } from '@/components/guided-discovery/StyleGuideAssistant';

interface StyleGuideContextValue {
  openStyleGuide: () => void;
  isStyleGuideOpen: boolean;
}

const StyleGuideContext = React.createContext<StyleGuideContextValue | null>(null);

export function StyleGuideProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const value = React.useMemo(
    () => ({ openStyleGuide: () => setIsOpen(true), isStyleGuideOpen: isOpen }),
    [isOpen],
  );

  return (
    <StyleGuideContext.Provider value={value}>
      {children}
      <StyleGuideAssistant isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </StyleGuideContext.Provider>
  );
}

export function useStyleGuide() {
  const context = React.useContext(StyleGuideContext);
  if (!context) throw new Error('useStyleGuide must be used inside StyleGuideProvider');
  return context;
}
