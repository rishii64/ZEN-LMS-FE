import { useAppStore } from '../stores/useAppStore.js';

export const TIMEZONE_OPTIONS = [
  { value: 'UTC', label: 'Coordinated Universal Time (UTC)' },
  { value: 'America/New_York', label: 'New York (Eastern Time)' },
  { value: 'America/Chicago', label: 'Chicago (Central Time)' },
  { value: 'America/Denver', label: 'Denver (Mountain Time)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (Pacific Time)' },
  { value: 'America/Toronto', label: 'Toronto (Canada Eastern)' },
  { value: 'America/Sao_Paulo', label: 'São Paulo (Brazil)' },
  { value: 'Europe/London', label: 'London (GMT / BST)' },
  { value: 'Europe/Paris', label: 'Paris (CET / CEST)' },
  { value: 'Europe/Berlin', label: 'Berlin (CET / CEST)' },
  { value: 'Europe/Madrid', label: 'Madrid (CET / CEST)' },
  { value: 'Europe/Zurich', label: 'Zurich (CET / CEST)' },
  { value: 'Africa/Johannesburg', label: 'Johannesburg (SAST)' },
  { value: 'Africa/Nairobi', label: 'Nairobi (EAT)' },
  { value: 'Asia/Dubai', label: 'Dubai (Gulf Standard Time)' },
  { value: 'Asia/Kolkata', label: 'Mumbai / New Delhi (IST)' },
  { value: 'Asia/Dhaka', label: 'Dhaka (Bangladesh Time)' },
  { value: 'Asia/Bangkok', label: 'Bangkok (Indochina Time)' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { value: 'Asia/Shanghai', label: 'Beijing / Shanghai (CST)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { value: 'Asia/Seoul', label: 'Seoul (KST)' },
  { value: 'Australia/Sydney', label: 'Sydney (AEST / AEDT)' },
  { value: 'Pacific/Auckland', label: 'Auckland (NZST / NZDT)' }
];

export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語' }
];

export const MODULE_CATALOG = [
  { key: 'courses', label: 'Courses & Authoring' },
  { key: 'learning_paths', label: 'Learning Paths' },
  { key: 'enrollments', label: 'Enrollments' },
  { key: 'live_sessions', label: 'Live Instructor Sessions' },
  { key: 'assessments', label: 'Assessments & Grading' },
  { key: 'certificates', label: 'Certificates & Credentials' },
  { key: 'compliance', label: 'Compliance & Policies' },
  { key: 'reports', label: 'Reports & Analytics' },
  { key: 'analytics_advanced', label: 'Advanced Analytics' },
  { key: 'custom_branding', label: 'Custom Branding' },
  { key: 'workflows', label: 'Automated Workflows' },
  { key: 'integrations', label: 'Integrations & Webhooks' },
  { key: 'sso', label: 'Enterprise SSO' },
  { key: 'gamification', label: 'Gamification & Engagement' }
];

const LOCALE_MAP = {
  en: 'en-US',
  hi: 'hi-IN',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  ar: 'ar-AE',
  ja: 'ja-JP'
};

export function getTimezoneOffsetLabel(timeZone = 'UTC', referenceDate = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset'
    }).formatToParts(referenceDate);
    return parts.find((p) => p.type === 'timeZoneName')?.value || timeZone;
  } catch {
    return 'UTC';
  }
}

export function formatInTimezone(dateInput, timeZone = 'UTC', lang = 'en', options = {}) {
  if (!dateInput) return '—';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  const locale = LOCALE_MAP[lang] || 'en-US';
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      ...options
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

export function formatDateOnlyInTimezone(dateInput, timeZone = 'UTC', lang = 'en') {
  return formatInTimezone(dateInput, timeZone, lang, {
    hour: undefined,
    minute: undefined
  });
}

export function getTimezoneOptionsWithOffsets(extraTimezone = null) {
  const list = [...TIMEZONE_OPTIONS];
  if (extraTimezone && !list.some((item) => item.value === extraTimezone)) {
    list.unshift({ value: extraTimezone, label: extraTimezone });
  }
  return list.map((tz) => ({
    ...tz,
    offset: getTimezoneOffsetLabel(tz.value),
    displayLabel: `${tz.label} [${getTimezoneOffsetLabel(tz.value)}]`
  }));
}

export const TRANSLATIONS = {
  en: {
    platformSuperAdmin: 'Platform Super Admin',
    learningDelivery: 'Learning & Delivery',
    orgGovernance: 'Organization Governance',
    platformOverview: 'Platform Overview',
    tenantsOnboarding: 'Tenants & Onboarding',
    plansEntitlements: 'Plans & Entitlements',
    platformBranding: 'Platform Branding',
    globalSettingsAudit: 'Global Settings & Audit',
    dashboard: 'Dashboard',
    learningPaths: 'Learning Paths',
    enrollmentsLive: 'Enrollments & Live',
    assessmentsGrading: 'Assessments & Grading',
    certificatesBadges: 'Certificates & Badges',
    forumsCommunity: 'Forums & Community',
    directorySuffix: 'Directory',
    hierarchySuffix: 'Hierarchy',
    rolesPermissions: 'Roles & Permissions',
    compliancePolicies: 'Compliance & Policies',
    reportsAnalytics: 'Reports & Analytics',
    subscriptionBilling: 'Subscription & Billing',
    brandingTheme: 'Branding & Theme',
    securityProfile: 'Security & Profile',
    signOut: 'Sign Out',
    notifications: 'Notifications',
    clearAll: 'Clear all',
    noNotifications: 'No new notifications.',
    save: 'Save Changes',
    cancel: 'Cancel',
    resetDefaults: 'Reset Defaults',
    searchPlaceholder: 'Search',
    switchOrg: 'Switch organization',
    languageLabel: 'Language',
    timezoneLabel: 'Timezone',
    orgBrandingTitle: 'Organization Branding & Localization',
    orgBrandingSubtitle: 'Configure logo, brand colors, custom domains, timezone conversion, and workspace language.',
    orgHierarchyTitle: 'Organizational Hierarchy & Groups',
    orgHierarchySubtitle: 'Manage subsidiaries, campuses, branches, locations, departments, teams, and learning groups.',
    customDomainsTitle: 'Custom Domains & Host Routing',
    timezonePreviewTitle: 'Live Timezone Conversion Preview',
    localBrowserTime: 'Your Browser Local Time',
    workspaceTime: 'Selected Timezone Time'
  },
  hi: {
    platformSuperAdmin: 'प्लेटफ़ॉर्म सुपर एडमिन',
    learningDelivery: 'शिक्षण एवं वितरण',
    orgGovernance: 'संगठन शासन',
    platformOverview: 'प्लेटफ़ॉर्म अवलोकन',
    tenantsOnboarding: 'किरायेदार और ऑनबोर्डिंग',
    plansEntitlements: 'योजनाएं और अधिकार',
    platformBranding: 'प्लेटफ़ॉर्म ब्रांडिंग',
    globalSettingsAudit: 'वैश्विक सेटिंग्स और ऑडिट',
    dashboard: 'डैशबोर्ड',
    learningPaths: 'लर्निंग पाथ्स',
    enrollmentsLive: 'नामांकन और लाइव सत्र',
    assessmentsGrading: 'मूल्यांकन और ग्रेडिंग',
    certificatesBadges: 'प्रमाणपत्र और बैज',
    forumsCommunity: 'मंच और समुदाय',
    directorySuffix: 'निर्देशिका',
    hierarchySuffix: 'पदानुक्रम',
    rolesPermissions: 'भूमिकाएँ और अनुमतियाँ',
    compliancePolicies: 'अनुपालन और नीतियाँ',
    reportsAnalytics: 'रिपोर्ट और विश्लेषण',
    subscriptionBilling: 'सदस्यता और बिलिंग',
    brandingTheme: 'ब्रांडिंग और थीम',
    securityProfile: 'सुरक्षा और प्रोफ़ाइल',
    signOut: 'साइन आउट',
    notifications: 'सूचनाएं',
    clearAll: 'सभी साफ़ करें',
    noNotifications: 'कोई नई सूचना नहीं है।',
    save: 'परिवर्तन सहेजें',
    cancel: 'रद्द करें',
    resetDefaults: 'डिफ़ॉल्ट रीसेट करें',
    searchPlaceholder: 'खोजें',
    switchOrg: 'संगठन बदलें',
    languageLabel: 'भाषा',
    timezoneLabel: 'समय क्षेत्र',
    orgBrandingTitle: 'संगठन ब्रांडिंग और स्थानीयकरण',
    orgBrandingSubtitle: 'लोगो, ब्रांड रंग, कस्टम डोमेन, समय क्षेत्र रूपांतरण और भाषा कॉन्फ़िगर करें।',
    orgHierarchyTitle: 'संगठनात्मक पदानुक्रम और समूह',
    orgHierarchySubtitle: 'सहायक कंपनियाँ, परिसर, शाखाएँ, स्थान, विभाग, टीमें और शिक्षण समूह प्रबंधित करें।',
    customDomainsTitle: 'कस्टम डोमेन और होस्ट रूटिंग',
    timezonePreviewTitle: 'लाइव समय क्षेत्र रूपांतरण पूर्वावलोकन',
    localBrowserTime: 'आपका स्थानीय ब्राउज़र समय',
    workspaceTime: 'चयनित समय क्षेत्र'
  },
  es: {
    platformSuperAdmin: 'Superadministrador de Plataforma',
    learningDelivery: 'Aprendizaje y Entrega',
    orgGovernance: 'Gobernanza Organizacional',
    platformOverview: 'Resumen de Plataforma',
    tenantsOnboarding: 'Inquilinos e Incorporación',
    plansEntitlements: 'Planes y Derechos',
    platformBranding: 'Marca de Plataforma',
    globalSettingsAudit: 'Ajustes Globales y Auditoría',
    dashboard: 'Panel Principal',
    learningPaths: 'Rutas de Aprendizaje',
    enrollmentsLive: 'Inscripciones y En Vivo',
    assessmentsGrading: 'Evaluaciones y Notas',
    certificatesBadges: 'Certificados e Insignias',
    forumsCommunity: 'Foros y Comunidad',
    directorySuffix: 'Directorio',
    hierarchySuffix: 'Jerarquía',
    rolesPermissions: 'Roles y Permisos',
    compliancePolicies: 'Cumplimiento y Políticas',
    reportsAnalytics: 'Informes y Analítica',
    subscriptionBilling: 'Suscripción y Facturación',
    brandingTheme: 'Marca y Tema',
    securityProfile: 'Seguridad y Perfil',
    signOut: 'Cerrar Sesión',
    notifications: 'Notificaciones',
    clearAll: 'Limpiar todo',
    noNotifications: 'No hay notificaciones nuevas.',
    save: 'Guardar Cambios',
    cancel: 'Cancelar',
    resetDefaults: 'Restablecer Valores',
    searchPlaceholder: 'Buscar',
    switchOrg: 'Cambiar organización',
    languageLabel: 'Idioma',
    timezoneLabel: 'Zona Horaria',
    orgBrandingTitle: 'Marca y Localización de la Organización',
    orgBrandingSubtitle: 'Configura logotipo, colores, dominios personalizados, conversión horaria e idioma.',
    orgHierarchyTitle: 'Jerarquía Organizacional y Grupos',
    orgHierarchySubtitle: 'Gestiona filiales, campus, sucursales, ubicaciones, departamentos, equipos y grupos.',
    customDomainsTitle: 'Dominios Personalizados y Enrutamiento',
    timezonePreviewTitle: 'Vista Previa de Conversión Horaria',
    localBrowserTime: 'Hora Local del Navegador',
    workspaceTime: 'Zona Horaria Seleccionada'
  },
  fr: {
    platformSuperAdmin: 'Super Admin Plateforme',
    learningDelivery: 'Apprentissage et Diffusion',
    orgGovernance: 'Gouvernance d’Organisation',
    platformOverview: 'Vue d’ensemble',
    tenantsOnboarding: 'Locataires et Intégration',
    plansEntitlements: 'Forfaits et Droits',
    platformBranding: 'Image de Marque',
    globalSettingsAudit: 'Paramètres Globaux et Audit',
    dashboard: 'Tableau de Bord',
    learningPaths: 'Parcours d’Apprentissage',
    enrollmentsLive: 'Inscriptions et Direct',
    assessmentsGrading: 'Évaluations et Notes',
    certificatesBadges: 'Certificats et Badges',
    forumsCommunity: 'Forums et Communauté',
    directorySuffix: 'Annuaire',
    hierarchySuffix: 'Hiérarchie',
    rolesPermissions: 'Rôles et Permissions',
    compliancePolicies: 'Conformité et Politiques',
    reportsAnalytics: 'Rapports et Analyses',
    subscriptionBilling: 'Abonnement et Facturation',
    brandingTheme: 'Marque et Thème',
    securityProfile: 'Sécurité et Profil',
    signOut: 'Déconnexion',
    notifications: 'Notifications',
    clearAll: 'Tout effacer',
    noNotifications: 'Aucune nouvelle notification.',
    save: 'Enregistrer',
    cancel: 'Annuler',
    resetDefaults: 'Réinitialiser',
    searchPlaceholder: 'Rechercher',
    switchOrg: 'Changer d’organisation',
    languageLabel: 'Langue',
    timezoneLabel: 'Fuseau Horaire',
    orgBrandingTitle: 'Marque et Localisation de l’Organisation',
    orgBrandingSubtitle: 'Configurez logo, couleurs, domaines personnalisés, fuseau horaire et langue.',
    orgHierarchyTitle: 'Hiérarchie Organisationnelle et Groupes',
    orgHierarchySubtitle: 'Gérez filiales, campus, succursales, sites, départements, équipes et groupes.',
    customDomainsTitle: 'Domaines Personnalisés et Routage',
    timezonePreviewTitle: 'Aperçu de Conversion Horaire',
    localBrowserTime: 'Heure Locale du Navigateur',
    workspaceTime: 'Fuseau Sélectionné'
  },
  de: {
    platformSuperAdmin: 'Plattform-Superadmin',
    learningDelivery: 'Lernen & Bereitstellung',
    orgGovernance: 'Organisationsführung',
    platformOverview: 'Plattform-Übersicht',
    tenantsOnboarding: 'Mandanten & Onboarding',
    plansEntitlements: 'Tarife & Berechtigungen',
    platformBranding: 'Plattform-Branding',
    globalSettingsAudit: 'Globale Einstellungen & Audit',
    dashboard: 'Dashboard',
    learningPaths: 'Lernpfade',
    enrollmentsLive: 'Einschreibungen & Live',
    assessmentsGrading: 'Prüfungen & Bewertung',
    certificatesBadges: 'Zertifikate & Abzeichen',
    forumsCommunity: 'Foren & Community',
    directorySuffix: 'Verzeichnis',
    hierarchySuffix: 'Hierarchie',
    rolesPermissions: 'Rollen & Rechte',
    compliancePolicies: 'Compliance & Richtlinien',
    reportsAnalytics: 'Berichte & Analysen',
    subscriptionBilling: 'Abonnement & Abrechnung',
    brandingTheme: 'Branding & Design',
    securityProfile: 'Sicherheit & Profil',
    signOut: 'Abmelden',
    notifications: 'Benachrichtigungen',
    clearAll: 'Alle löschen',
    noNotifications: 'Keine neuen Benachrichtigungen.',
    save: 'Änderungen speichern',
    cancel: 'Abbrechen',
    resetDefaults: 'Zurücksetzen',
    searchPlaceholder: 'Suchen',
    switchOrg: 'Organisation wechseln',
    languageLabel: 'Sprache',
    timezoneLabel: 'Zeitzone',
    orgBrandingTitle: 'Organisations-Branding & Lokalisierung',
    orgBrandingSubtitle: 'Logo, Markenfarben, benutzerdefinierte Domains, Zeitzonen und Sprache verwalten.',
    orgHierarchyTitle: 'Organisationsstruktur & Gruppen',
    orgHierarchySubtitle: 'Tochtergesellschaften, Standorte, Filialen, Abteilungen, Teams und Lerngruppen verwalten.',
    customDomainsTitle: 'Eigene Domains & Host-Routing',
    timezonePreviewTitle: 'Live-Zeitzonenumrechnung',
    localBrowserTime: 'Lokale Browserzeit',
    workspaceTime: 'Gewählte Zeitzone'
  },
  ar: {
    platformSuperAdmin: 'مشرف المنصة العام',
    learningDelivery: 'التعلم والتدريب',
    orgGovernance: 'حوكمة المؤسسة',
    platformOverview: 'نظرة عامة على المنصة',
    tenantsOnboarding: 'المستأجرون والانضمام',
    plansEntitlements: 'الخطط والصلاحيات',
    platformBranding: 'هوية المنصة',
    globalSettingsAudit: 'الإعدادات العامة والتدقيق',
    dashboard: 'لوحة التحكم',
    learningPaths: 'مسارات التعلم',
    enrollmentsLive: 'التسجيل والجلسات المباشرة',
    assessmentsGrading: 'التقييمات والدرجات',
    certificatesBadges: 'الشهادات والشارات',
    forumsCommunity: 'المنتديات والمجتمع',
    directorySuffix: 'الدليل',
    hierarchySuffix: 'الهيكل',
    rolesPermissions: 'الأدوار والصلاحيات',
    compliancePolicies: 'الامتثال والسياسات',
    reportsAnalytics: 'التقارير والتحليلات',
    subscriptionBilling: 'الاشتراكات والفوترة',
    brandingTheme: 'الهوية والمظهر',
    securityProfile: 'الأمان والملف الشخصي',
    signOut: 'تسجيل الخروج',
    notifications: 'الإشعارات',
    clearAll: 'مسح الكل',
    noNotifications: 'لا توجد إشعارات جديدة.',
    save: 'حفظ التغييرات',
    cancel: 'إلغاء',
    resetDefaults: 'استعادة الافتراضي',
    searchPlaceholder: 'بحث',
    switchOrg: 'تبديل المؤسسة',
    languageLabel: 'اللغة',
    timezoneLabel: 'المنطقة الزمنية',
    orgBrandingTitle: 'هوية المؤسسة والتوطين',
    orgBrandingSubtitle: 'إعداد الشعار والألوان والنطاقات المخصصة وتحويل المنطقة الزمنية واللغة.',
    orgHierarchyTitle: 'الهيكل التنظيمي والمجموعات',
    orgHierarchySubtitle: 'إدارة الشركات التابعة والفروع والمواقع والأقسام والفرق والمجموعات.',
    customDomainsTitle: 'النطاقات المخصصة',
    timezonePreviewTitle: 'معاينة تحويل المنطقة الزمنية',
    localBrowserTime: 'توقيت المتصفح المحلي',
    workspaceTime: 'التوقيت المختار'
  },
  ja: {
    platformSuperAdmin: 'プラットフォーム特権管理者',
    learningDelivery: '学習と配信',
    orgGovernance: '組織ガバナンス',
    platformOverview: 'プラットフォーム概要',
    tenantsOnboarding: 'テナント管理と導入',
    plansEntitlements: 'プランと機能権限',
    platformBranding: 'プラットフォームブランド',
    globalSettingsAudit: '全体設定と監査ログ',
    dashboard: 'ダッシュボード',
    learningPaths: 'ラーニングパス',
    enrollmentsLive: '受講登録とライブ',
    assessmentsGrading: '評価と採点',
    certificatesBadges: '証明書とバッジ',
    forumsCommunity: 'フォーラムとコミュニティ',
    directorySuffix: '名簿',
    hierarchySuffix: '階層',
    rolesPermissions: 'ロールと権限',
    compliancePolicies: 'コンプライアンスと方針',
    reportsAnalytics: 'レポートと分析',
    subscriptionBilling: '契約と請求',
    brandingTheme: 'ブランドとテーマ',
    securityProfile: 'セキュリティとプロフィール',
    signOut: 'サインアウト',
    notifications: '通知',
    clearAll: 'すべてクリア',
    noNotifications: '新しい通知はありません。',
    save: '変更を保存',
    cancel: 'キャンセル',
    resetDefaults: 'デフォルトに戻す',
    searchPlaceholder: '検索',
    switchOrg: '組織を切り替え',
    languageLabel: '言語',
    timezoneLabel: 'タイムゾーン',
    orgBrandingTitle: '組織ブランドとローカライズ',
    orgBrandingSubtitle: 'ロゴ、ブランドカラー、独自ドメイン、タイムゾーン変換、言語を設定します。',
    orgHierarchyTitle: '組織階層とグループ',
    orgHierarchySubtitle: '子会社、キャンパス、支社、拠点、部署、チーム、学習グループを管理します。',
    customDomainsTitle: '独自ドメインとホストルーティング',
    timezonePreviewTitle: 'タイムゾーン変換プレビュー',
    localBrowserTime: 'ブラウザの現地時刻',
    workspaceTime: '選択したタイムゾーン'
  }
};

export function translate(lang = 'en', key, fallback) {
  return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || fallback || key;
}

export function useI18n() {
  const language = useAppStore((s) => s.language);
  const timezone = useAppStore((s) => s.timezone);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const setTimezone = useAppStore((s) => s.setTimezone);

  const t = (key, fallback) => translate(language, key, fallback);
  const formatDateTime = (dateInput, tzOverride, options) =>
    formatInTimezone(dateInput, tzOverride || timezone, language, options);
  const formatDate = (dateInput, tzOverride) =>
    formatDateOnlyInTimezone(dateInput, tzOverride || timezone, language);

  return {
    lang: language,
    timezone,
    setLanguage,
    setTimezone,
    t,
    formatDateTime,
    formatDate
  };
}
