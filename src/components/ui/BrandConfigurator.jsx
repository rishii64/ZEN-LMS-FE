import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { getInitials } from './Primitives.jsx';

export const BRAND_COLOR_PRESETS = [
  { name: 'Zen Blue', primaryColor: '#2563eb', secondaryColor: '#0f172a' },
  { name: 'Royal Indigo', primaryColor: '#4f46e5', secondaryColor: '#7c3aed' },
  { name: 'Emerald Teal', primaryColor: '#059669', secondaryColor: '#0f766e' },
  { name: 'Crimson Slate', primaryColor: '#dc2626', secondaryColor: '#334155' }
];

export function BrandColorField({ label, value, onChange }) {
  return (
    <div>
      <label className="block text-xs font-semibold mb-1">{label}</label>
      <div className="flex gap-2">
        <input
          type="color"
          className="h-9 w-12 rounded border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          className="input-field font-mono text-xs"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}

export function BrandPresetPicker({ onSelect }) {
  return (
    <div>
      <label className="block text-xs font-semibold mb-2">Quick Color Presets</label>
      <div className="flex flex-wrap gap-2">
        {BRAND_COLOR_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => onSelect(preset)}
            className="btn-secondary text-xs py-1.5 px-3 gap-2"
          >
            <span className="flex items-center -space-x-1">
              <span className="w-3.5 h-3.5 rounded-full border border-white dark:border-slate-900" style={{ backgroundColor: preset.primaryColor }} />
              <span className="w-3.5 h-3.5 rounded-full border border-white dark:border-slate-900" style={{ backgroundColor: preset.secondaryColor }} />
            </span>
            {preset.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ThemeModeSelector({ label = 'Theme Mode', value, onChange }) {
  const activeStyle = {
    borderColor: 'var(--brand-primary, #2563eb)',
    color: 'var(--brand-primary, #2563eb)',
    backgroundColor: 'color-mix(in srgb, var(--brand-primary, #2563eb) 10%, transparent)'
  };

  return (
    <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
      <label className="block text-xs font-semibold mb-2">{label}</label>
      <div className="grid grid-cols-2 gap-3 max-w-sm">
        <button
          type="button"
          onClick={() => onChange('light')}
          style={value === 'light' ? activeStyle : undefined}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition ${
            value === 'light'
              ? 'font-semibold shadow-sm'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
          }`}
        >
          <Sun className="w-4 h-4" /> Light Mode
        </button>
        <button
          type="button"
          onClick={() => onChange('dark')}
          style={value === 'dark' ? activeStyle : undefined}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition ${
            value === 'dark'
              ? 'font-semibold shadow-sm'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
          }`}
        >
          <Moon className="w-4 h-4" /> Dark Mode
        </button>
      </div>
    </div>
  );
}

export function BrandLivePreview({ name, subtitle, logoUrl, primaryColor, secondaryColor, fallbackInitials = 'ZL', description }) {
  return (
    <div className="card p-6 space-y-5 h-fit">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Live Brand Preview</p>

      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-4">
        <div className="flex items-center gap-3">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={name}
              className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0 shadow-sm"
            />
          ) : (
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              {getInitials(name, fallbackInitials)}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{name}</p>
            <p className="text-xs font-medium truncate" style={{ color: secondaryColor }}>
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
          <span
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm"
            style={{ backgroundColor: primaryColor }}
          >
            Primary Action
          </span>
          <span
            className="px-2.5 py-1 rounded-full text-xs font-medium border"
            style={{
              color: secondaryColor,
              borderColor: `color-mix(in srgb, ${secondaryColor} 28%, transparent)`,
              backgroundColor: `color-mix(in srgb, ${secondaryColor} 12%, transparent)`
            }}
          >
            Secondary Accent
          </span>
        </div>
      </div>

      {description && <p className="text-xs text-slate-500 leading-relaxed">{description}</p>}
    </div>
  );
}
