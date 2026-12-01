import { create } from 'zustand';
import { showToast } from '../components/ui/Primitives.jsx';

const initialTheme = typeof window !== 'undefined' ? localStorage.getItem('lms_theme') || 'light' : 'light';
const initialLang = typeof window !== 'undefined' ? localStorage.getItem('lms_language') || 'en' : 'en';
const initialTimezone =
  typeof window !== 'undefined'
    ? localStorage.getItem('lms_timezone') || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    : 'UTC';

if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialTheme === 'dark');
  document.documentElement.lang = initialLang;
  document.documentElement.dir = initialLang === 'ar' ? 'rtl' : 'ltr';
}

export const useAppStore = create((set) => ({
  theme: initialTheme,
  language: initialLang,
  timezone: initialTimezone,
  sidebarCollapsed: false,
  accessToken: typeof window !== 'undefined' ? localStorage.getItem('lms_access_token') : null,
  refreshToken: typeof window !== 'undefined' ? localStorage.getItem('lms_refresh_token') : null,
  activeOrganizationId: typeof window !== 'undefined' ? localStorage.getItem('lms_org_id') : null,
  toasts: [],

  toggleTheme: () =>
    set((state) => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('lms_theme', next);
      localStorage.setItem('lms_theme_manual', '1');
      document.documentElement.classList.toggle('dark', next === 'dark');
      return { theme: next };
    }),

  setTheme: (nextTheme, options = {}) => {
    const valid = nextTheme === 'dark' ? 'dark' : 'light';
    localStorage.setItem('lms_theme', valid);
    if (options.manual === true) {
      localStorage.setItem('lms_theme_manual', '1');
    } else if (options.manual === false) {
      localStorage.removeItem('lms_theme_manual');
    }
    document.documentElement.classList.toggle('dark', valid === 'dark');
    set({ theme: valid });
  },

  setLanguage: (nextLang, options = {}) => {
    const valid = nextLang || 'en';
    localStorage.setItem('lms_language', valid);
    if (options.manual === true) {
      localStorage.setItem('lms_lang_manual', '1');
    } else if (options.manual === false) {
      localStorage.removeItem('lms_lang_manual');
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = valid;
      document.documentElement.dir = valid === 'ar' ? 'rtl' : 'ltr';
    }
    set({ language: valid });
  },

  setTimezone: (nextTz, options = {}) => {
    const valid = nextTz || 'UTC';
    localStorage.setItem('lms_timezone', valid);
    if (options.manual === true) {
      localStorage.setItem('lms_tz_manual', '1');
    } else if (options.manual === false) {
      localStorage.removeItem('lms_tz_manual');
    }
    set({ timezone: valid });
  },

  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  setTokens: (accessToken, refreshToken, activeOrganizationId = null) => {
    if (accessToken) localStorage.setItem('lms_access_token', accessToken);
    else localStorage.removeItem('lms_access_token');
    if (refreshToken) localStorage.setItem('lms_refresh_token', refreshToken);
    else localStorage.removeItem('lms_refresh_token');
    if (activeOrganizationId) localStorage.setItem('lms_org_id', activeOrganizationId);
    else if (activeOrganizationId === '') localStorage.removeItem('lms_org_id');

    set((state) => ({
      accessToken,
      refreshToken,
      activeOrganizationId: activeOrganizationId !== null ? activeOrganizationId : state.activeOrganizationId
    }));
  },

  setActiveOrganizationId: (orgId) => {
    if (orgId) localStorage.setItem('lms_org_id', orgId);
    else localStorage.removeItem('lms_org_id');
    set({ activeOrganizationId: orgId });
  },

  clearAuth: () => {
    localStorage.removeItem('lms_access_token');
    localStorage.removeItem('lms_refresh_token');
    localStorage.removeItem('lms_org_id');
    set({ accessToken: null, refreshToken: null, activeOrganizationId: null });
  },

  addToast: (payload) => showToast(payload),

  removeToast: () => {}
}));
