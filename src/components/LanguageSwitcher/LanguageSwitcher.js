import React from 'react';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const LanguageSwitcher = () => {
  const { i18n } = useTranslation();
  const { language, toggleLanguage } = useLanguage();
  const currentLanguage = (language || i18n.resolvedLanguage || i18n.language || 'en').startsWith('ar') ? 'ar' : 'en';


  return (
    <button
      onClick={toggleLanguage}
      className="flex items-center space-x-2 px-3 py-2 rounded-lg hover:bg-sand-light transition-colors"
      aria-label="Switch language"
    >
      <Globe className="w-5 h-5" style={{ color: 'var(--brand-primary)' }} />
      <span className="font-medium text-sm" style={{ color: 'var(--brand-primary)' }}>
        {currentLanguage === 'en' ? 'العربية' : 'English'}
      </span>
    </button>
  );
};

export default LanguageSwitcher;