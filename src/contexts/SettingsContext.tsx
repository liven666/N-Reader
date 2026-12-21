import React, { createContext, useContext, useState, useEffect, useLayoutEffect } from 'react';
import { applyDisplay, readPreferences, resolveDisplay, savePreferences, watchSystem, type Theme, type Language, type SystemDisplay } from './display';
import { LocaleContext } from '../i18n';

type FontSize = 'small' | 'medium' | 'large';
type LineHeight = 'tight' | 'normal' | 'loose';

interface SettingsContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  language: Language;
  setLanguage: (language: Language) => void;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  titleFontSize: FontSize;
  setTitleFontSize: (size: FontSize) => void;
  lineHeight: LineHeight;
  setLineHeight: (height: LineHeight) => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children, initialSystem }: { children: React.ReactNode; initialSystem?: SystemDisplay }) {
  const [preferences] = useState(readPreferences);
  const [theme, setTheme] = useState(preferences.theme);
  const [language, setLanguage] = useState(preferences.language);
  const [system, setSystem] = useState(initialSystem ?? { dark: false, language: 'zh-CN' });
  const { dark, locale } = resolveDisplay(theme, language, system);

  useEffect(() => watchSystem(setSystem), []);
  useLayoutEffect(() => applyDisplay({ dark, locale }), [dark, locale]);
  useEffect(() => savePreferences(theme, language), [theme, language]);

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
    <SettingsContext.Provider value={{ theme, setTheme, language, setLanguage, fontSize, setFontSize, titleFontSize, setTitleFontSize, lineHeight, setLineHeight }}>
      <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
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
