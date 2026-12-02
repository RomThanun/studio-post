'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type Locale = 'km' | 'en';

const STORAGE_KEY = 'cambopost-locale';

const DICTIONARY = {
  km: {
    brandSub: 'CREATE. AUTOMATE. GROW.',
    createPostCta: 'បង្កើត Post',
    mainMenu: 'ម៉ឺនុយមេ',
    toolsMenu: 'ឧបករណ៍',
    accountMenu: 'គណនីរបស់ខ្ញុំ',
    navHome: 'ទំព័រដើម',
    navComposer: 'បង្កើត Post',
    navScheduled: 'កំណត់ម៉ោងផុស',
    navAccounts: 'គណនី Facebook',
    navConnectFacebook: 'ភ្ជាប់ Facebook',
    navPeImage: 'រូប PE',
    navSharePost: 'ចែករំលែក Post',
    navLive: 'ផ្សាយផ្ទាល់',
    navAutoReply: 'Auto Reply Comments',
    navVideoEditor: 'កែ Video',
    navDeletePosts: 'លុប Post',
    navPricing: 'គម្រោង និងតម្លៃ',
    navReferrals: 'ណែនាំមិត្តភក្តិ',
    navMedia: 'បណ្ណាល័យ Media',
    navActivity: 'ប្រវត្តិសកម្មភាព',
    navSettings: 'ការកំណត់',
    navContact: 'ទំនាក់ទំនង',
    navTelegram: 'Telegram Mini App',
    navMore: 'បន្ថែម',
    searchPlaceholder: 'ស្វែងរក...',
    logout: 'ចាកចេញ',
    terms: 'លក្ខខណ្ឌ',
    privacy: 'ឯកជនភាព',
    contact: 'ទំនាក់ទំនង',
    dataDeletion: 'លុបទិន្នន័យ',
    activeWorkspace: 'គណនីសកម្ម',
    currentPlan: 'គម្រោងបច្ចុប្បន្ន',
  },
  en: {
    brandSub: 'CREATE. AUTOMATE. GROW.',
    createPostCta: 'Create Post',
    mainMenu: 'Main Menu',
    toolsMenu: 'Tools',
    accountMenu: 'My Account',
    navHome: 'Dashboard Home',
    navComposer: 'Create Post',
    navScheduled: 'Schedule Posts',
    navAccounts: 'Facebook Accounts',
    navConnectFacebook: 'Connect Facebook',
    navPeImage: 'PE Image',
    navSharePost: 'Share Post',
    navLive: 'Go Live',
    navAutoReply: 'Auto Reply Comments',
    navVideoEditor: 'Video Editor',
    navDeletePosts: 'Delete Posts',
    navPricing: 'Plans & Pricing',
    navReferrals: 'Referrals',
    navMedia: 'Media Library',
    navActivity: 'Activity Log',
    navSettings: 'Settings',
    navContact: 'Contact Us',
    navTelegram: 'Telegram Mini App',
    navMore: 'More',
    searchPlaceholder: 'Search tools, pages...',
    logout: 'Logout',
    terms: 'Terms',
    privacy: 'Privacy',
    contact: 'Contact',
    dataDeletion: 'Data Deletion',
    activeWorkspace: 'Active Account',
    currentPlan: 'Current Plan',
  },
} as const;

interface LanguageContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: (key: keyof (typeof DICTIONARY)['km']) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('km');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'km') {
        setLocaleState(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t: (key) => DICTIONARY[locale][key] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
