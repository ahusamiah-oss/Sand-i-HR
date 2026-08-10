import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Users, Shield, Clock, Globe, ArrowRight } from 'lucide-react';
import LanguageSwitcher from '../../components/LanguageSwitcher/LanguageSwitcher';

const Landing = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const features = [
    { icon: Users, title: t('landing.features.team.title'), description: t('landing.features.team.description') },
    { icon: Shield, title: t('landing.features.security.title'), description: t('landing.features.security.description') },
    { icon: Clock, title: t('landing.features.attendance.title'), description: t('landing.features.attendance.description') },
    { icon: Globe, title: t('landing.features.bilingual.title'), description: t('landing.features.bilingual.description') }
  ];
  const growthFeatures = [
    t('landing.growth.branding'),
    t('landing.growth.subdomain'),
    t('landing.growth.geofence'),
    t('landing.growth.hr_actions'),
    t('landing.growth.multitenant'),
    t('landing.growth.bilingual')
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-sand-light to-white">
      {/* Navbar */}
      <nav className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <div className="text-2xl font-bold text-sand">SAND-i</div>
              <div className="ml-2 text-sm text-gray-600">{t('landing.hr_system')}</div>
            </div>
            <div className="flex items-center space-x-4">
              <LanguageSwitcher />
              <button
                onClick={() => navigate('/login')}
                className="px-4 py-2 text-navy hover:text-sand transition-colors"
              >
                {t('landing.login')}
              </button>
              <button
                onClick={() => navigate('/register')}
                className="px-6 py-2 bg-sand text-white rounded-lg hover:bg-sunset transition-all transform hover:scale-105"
              >
                {t('landing.register')}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="text-center">
            <h1 className="text-5xl md:text-6xl font-bold mb-6 text-navy">
              {t('landing.hero.title_prefix')}{' '}
              <span className="text-sand">{t('landing.hero.title_highlight')}</span>
            </h1>
            <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
              {t('landing.hero.subtitle')}
            </p>
            <div className="flex justify-center space-x-4">
              <button
                onClick={() => navigate('/register')}
                className="px-8 py-3 bg-sand text-white rounded-lg hover:bg-sunset transition-all transform hover:scale-105 flex items-center"
              >
                {t('landing.hero.cta')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4 text-navy">
              {t('landing.features_section.title')}
            </h2>
            <p className="text-gray-600">{t('landing.features_section.subtitle')}</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {features.map((feature, index) => (
              <div key={index} className="text-center p-6 rounded-xl hover:shadow-lg transition-shadow">
                <div className="inline-block p-3 rounded-full bg-sand-light mb-4">
                  <feature.icon className="w-8 h-8 text-sand" />
                </div>
                <h3 className="text-xl font-semibold mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Product Value Section */}
      <div className="py-16 bg-gray-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-bold text-navy mb-3">{t('landing.growth.title')}</h2>
            <p className="text-gray-600">{t('landing.growth.subtitle')}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {growthFeatures.map((item, idx) => (
              <div key={idx} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="font-semibold" style={{ color: 'var(--brand-primary)' }}>{item}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="py-20 bg-gradient-to-r from-sand to-sunset">
        <div className="max-w-4xl mx-auto text-center px-4">
          <h2 className="text-3xl font-bold text-white mb-4">
            {t('landing.cta.title')}
          </h2>
          <p className="text-white text-lg mb-8 opacity-90">
            {t('landing.cta.subtitle')}
          </p>
          <button
            onClick={() => navigate('/register')}
            className="px-8 py-3 bg-white text-sand rounded-lg hover:shadow-lg transition-all transform hover:scale-105 font-semibold"
          >
            {t('landing.cta.button')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Landing;