import React, { createContext, useContext } from 'react';
import type { LanguageCode } from '../types';
import { DEFAULT_LANGUAGE } from '../config';
import { en, type TranslationDict } from './en';
import { es } from './es';

const DICTS: Record<LanguageCode, TranslationDict> = {
  en,
  es: es as unknown as TranslationDict,
};

interface I18nContextValue {
  language: LanguageCode;
  t: TranslationDict;
  format: (template: string, vars: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  language: DEFAULT_LANGUAGE,
  t: DICTS[DEFAULT_LANGUAGE],
  format: (template, vars) =>
    Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), template),
});

export const I18nProvider: React.FC<{ language: LanguageCode; children: React.ReactNode }> = ({
  language,
  children,
}) => {
  const dict = DICTS[language] || en;
  const format = (template: string, vars: Record<string, string | number>) =>
    Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), template);

  return (
    <I18nContext.Provider value={{ language, t: dict, format }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n() {
  return useContext(I18nContext);
}
