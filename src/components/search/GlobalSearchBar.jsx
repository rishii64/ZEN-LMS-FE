import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  Building2,
  Calendar,
  ClipboardCheck,
  Compass,
  ExternalLink,
  File,
  FileText,
  FolderOpen,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  MessageSquare,
  Network,
  Search,
  Shield,
  ShieldCheck,
  Tag,
  Users,
  X
} from 'lucide-react';
import { api } from '../../api/client.js';
import { Modal, StatusBadge } from '../ui/Primitives.jsx';

const TYPE_ICON = {
  page: Compass,
  course: BookOpen,
  module: Layers,
  lesson: FileText,
  image: ImageIcon,
  file: File,
  category: Tag,
  learning_path: GraduationCap,
  assessment: ClipboardCheck,
  rubric: ClipboardCheck,
  question: ClipboardCheck,
  certificate: Award,
  certificate_template: Award,
  cohort: Users,
  session: Calendar,
  user: Users,
  department: Network,
  location: MapPin,
  team: Users,
  group: Users,
  org_unit: Building2,
  role: Shield,
  policy: ShieldCheck,
  evidence: ShieldCheck,
  forum: MessageSquare,
  survey: MessageSquare,
  tenant: Building2,
  plan: FolderOpen,
  announcement: Compass
};

export function GlobalSearchBar({ navGroups = [], user, activeOrg }) {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [open, setOpen] = useState(false);
  const [fullModalOpen, setFullModalOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState('all');
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(query.trim());
      setActiveIndex(-1);
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  // Ctrl+K / Cmd+K shortcut to focus global search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const onClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const isPlatformOnly = Boolean(user?.isPlatformAdmin && !activeOrg);
  const endpointBase = isPlatformOnly ? '/search/platform' : '/search';

  const searchQ = useQuery({
    queryKey: ['global-search', activeOrg?.id || 'platform', debouncedQ, fullModalOpen ? 20 : 6],
    queryFn: () =>
      api.get(`${endpointBase}?q=${encodeURIComponent(debouncedQ)}&limit=${fullModalOpen ? 20 : 6}`),
    enabled: Boolean(debouncedQ.length >= 1 && (activeOrg || user?.isPlatformAdmin)),
    staleTime: 10000
  });

  // Match navigation pages accessible to the current user
  const pageMatches = useMemo(() => {
    const q = debouncedQ.toLowerCase();
    if (!q) return [];
    const items = [];
    const seen = new Set();
    for (const grp of navGroups) {
      for (const item of grp.items || []) {
        if (!item?.to || seen.has(item.to)) continue;
        const label = String(item.label || '');
        if (label.toLowerCase().includes(q) || item.to.toLowerCase().includes(q)) {
          seen.add(item.to);
          items.push({
            id: `page-${item.to}`,
            type: 'page',
            title: label,
            subtitle: `${grp.label} · ${item.to}`,
            url: item.to
          });
        }
      }
    }
    if ('security profile password mfa'.includes(q) && !seen.has('/profile')) {
      items.push({
        id: 'page-/profile',
        type: 'page',
        title: 'Security & Profile',
        subtitle: 'Account settings · /profile',
        url: '/profile'
      });
    }
    return items.slice(0, 5);
  }, [debouncedQ, navGroups]);

  const allGroups = useMemo(() => {
    const apiGroups = searchQ.data?.groups || [];
    const combined = pageMatches.length
      ? [{ key: 'pages', label: 'Pages & Navigation', items: pageMatches }, ...apiGroups]
      : apiGroups;
    return combined;
  }, [searchQ.data, pageMatches]);

  const visibleGroups = useMemo(() => {
    if (activeFilter === 'all') return allGroups;
    return allGroups.filter((g) => g.key === activeFilter);
  }, [allGroups, activeFilter]);

  const flatVisibleItems = useMemo(
    () => visibleGroups.flatMap((g) => g.items.map((item) => ({ ...item, _groupKey: g.key }))),
    [visibleGroups]
  );

  const openItem = (item) => {
    if (!item) return;
    setOpen(false);
    setFullModalOpen(false);
    if (item.external && (item.openUrl || item.url)) {
      window.open(item.openUrl || item.url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (item.url) {
      navigate(item.url);
    } else if (item.openUrl) {
      window.open(item.openUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
    }
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatVisibleItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatVisibleItems.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatVisibleItems.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? flatVisibleItems.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatVisibleItems[activeIndex >= 0 ? activeIndex : 0];
      if (target) openItem(target);
    }
  };

  const renderItemRow = (item, globalIdx, inModal = false) => {
    const Icon = TYPE_ICON[item.type] || Search;
    const isSelected = !inModal && globalIdx === activeIndex;
    return (
      <div
        key={`${item._groupKey || item.type}-${item.id}`}
        role="button"
        tabIndex={0}
        onClick={() => openItem(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openItem(item);
          }
        }}
        onMouseEnter={() => {
          if (!inModal) setActiveIndex(globalIdx);
        }}
        className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer transition text-left ${
          isSelected
            ? 'bg-brand-soft text-slate-900 dark:text-white'
            : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {item.previewUrl ? (
            <img
              src={item.previewUrl}
              alt={item.title}
              className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-brand flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold truncate">{item.title}</p>
              {item.badge && <StatusBadge status={item.badge} />}
            </div>
            {item.subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.subtitle}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {item.openUrl && (
            <a
              href={item.openUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="btn-secondary px-2 py-1 text-[10px]"
              title="Open file / preview in new tab"
            >
              <ExternalLink className="w-3 h-3" /> Open
            </a>
          )}
          {item.verifyUrl && (
            <a
              href={item.verifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="btn-secondary px-2 py-1 text-[10px]"
              title="Verify certificate in new tab"
            >
              <ExternalLink className="w-3 h-3" /> Verify
            </a>
          )}
        </div>
      </div>
    );
  };

  let runningIdx = 0;

  return (
    <>
      <div ref={containerRef} className="relative w-44 sm:w-64 md:w-72 lg:w-80">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveFilter('all');
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search courses, files, users, certs..."
          aria-label="Global search"
          className="input-field pl-9 pr-14 py-1.5 text-xs"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {searchQ.isFetching && debouncedQ && (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" />
          )}
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDebouncedQ('');
                setActiveFilter('all');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded border border-slate-200 dark:border-slate-700 text-slate-400">
              Ctrl K
            </span>
          )}
        </div>

        {open && debouncedQ.length >= 1 && (
          <div className="absolute right-0 sm:left-0 sm:right-auto mt-2 w-[calc(100vw-2rem)] sm:w-[28rem] md:w-[32rem] card shadow-2xl border border-slate-200 dark:border-slate-700 p-3 z-50">
            {/* Category filter chips */}
            {allGroups.length > 1 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveFilter('all')}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 transition ${
                    activeFilter === 'all'
                      ? 'bg-brand text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  All ({allGroups.reduce((s, g) => s + g.items.length, 0)})
                </button>
                {allGroups.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => setActiveFilter(g.key)}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 transition ${
                      activeFilter === g.key
                        ? 'bg-brand text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {g.label} ({g.items.length})
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-80 overflow-y-auto space-y-3 pr-0.5">
              {searchQ.isLoading && pageMatches.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-brand" /> Searching workspace...
                </div>
              ) : visibleGroups.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No matches found for &ldquo;{debouncedQ}&rdquo;.
                </div>
              ) : (
                visibleGroups.map((group) => (
                  <div key={group.key} className="space-y-1">
                    <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {group.label}
                    </p>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const idx = runningIdx++;
                        return renderItemRow(item, idx, false);
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {flatVisibleItems.length > 0 && (
              <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>↑↓ navigate · Enter open · Esc close</span>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setFullModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                >
                  <Maximize2 className="w-3 h-3" /> Expand results
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <Modal
        open={fullModalOpen}
        onClose={() => setFullModalOpen(false)}
        title={`Search Results for "${debouncedQ}"`}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {allGroups.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No results found.</p>
          ) : (
            allGroups.map((group) => (
              <div key={group.key} className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {group.label} ({group.items.length})
                </p>
                <div className="space-y-1">
                  {group.items.map((item, i) => renderItemRow(item, i, true))}
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </>
  );
}
