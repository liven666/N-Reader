import React, { createContext, useContext, useState, useEffect } from 'react';

type FontSize = 'small' | 'medium' | 'large';
type LineHeight = 'tight' | 'normal' | 'loose';

interface SettingsContextType {
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  titleFontSize: FontSize;
  setTitleFontSize: (size: FontSize) => void;
  lineHeight: LineHeight;
  setLineHeight: (height: LineHeight) => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [titleFontSize, setTitleFontSize] = useState<FontSize>(() => {
    const saved = localStorage.getItem('nreader_titleFontSize');
    return saved === 'small' || saved === 'large' ? saved : 'medium';
  });
  const [fontSize, setFontSize] = useState<FontSize>(() => {
    const saved = localStorage.getItem('nreader_fontSize');
    return saved === 'small' || saved === 'large' ? saved : 'medium';
  });
  
  const [lineHeight, setLineHeight] = useState<LineHeight>(() => {
    const saved = localStorage.getItem('nreader_lineHeight');
    return saved === 'tight' || saved === 'loose' ? saved : 'normal';
  });

  useEffect(() => {
    localStorage.setItem('nreader_fontSize', fontSize);
  }, [fontSize]);

  useEffect(() => {
    localStorage.setItem('nreader_titleFontSize', titleFontSize);
  }, [titleFontSize]);

  useEffect(() => {
    localStorage.setItem('nreader_lineHeight', lineHeight);
  }, [lineHeight]);

  return (
    <SettingsContext.Provider value={{ fontSize, setFontSize, titleFontSize, setTitleFontSize, lineHeight, setLineHeight }}>
      {children}
    </SettingsContext.Provider>
  );
}

export const titleFontClasses: Record<FontSize, string> = {
  small: 'text-sm',
  medium: 'text-base',
  large: 'text-lg',
};

export function useSettings() {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
