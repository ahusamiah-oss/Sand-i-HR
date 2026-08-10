import React, { createContext, useState, useContext, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

const LanguageContext = createContext();

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};

export const LanguageProvider = ({ children }) => {
  const { i18n } = useTranslation();
  const [language, setLanguage] = useState(
    (i18n.resolvedLanguage || i18n.language || localStorage.getItem('language') || 'en').startsWith('ar')
      ? 'ar'
      : 'en'
  );

  useEffect(() => {
    const normalized = (language || 'en').startsWith('ar') ? 'ar' : 'en';
    i18n.changeLanguage(normalized);
    localStorage.setItem('language', language);
    
    // Update HTML direction for RTL/LTR
    if (normalized === 'ar') {
      document.documentElement.dir = 'rtl';
      document.documentElement.lang = 'ar';
      document.body.style.direction = 'rtl';
    } else {
      document.documentElement.dir = 'ltr';
      document.documentElement.lang = 'en';
      document.body.style.direction = 'ltr';
    }
  }, [language, i18n]);

  useEffect(() => {
    const handler = (lang) => {
      const normalized = (lang || 'en').startsWith('ar') ? 'ar' : 'en';
      setLanguage(normalized);
    };
    i18n.on('languageChanged', handler);
    return () => i18n.off('languageChanged', handler);
  }, [i18n]);

  const changeLanguage = (newLang) => {
    const normalized = (newLang || 'en').startsWith('ar') ? 'ar' : 'en';
    setLanguage(normalized);
    i18n.changeLanguage(normalized);
    localStorage.setItem('language', normalized);
  };

  const toggleLanguage = () => {
    const newLang = language === 'en' ? 'ar' : 'en';
    changeLanguage(newLang);
  };

  return (
    <LanguageContext.Provider value={{ language, toggleLanguage, changeLanguage, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
};