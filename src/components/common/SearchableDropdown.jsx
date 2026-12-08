import React, { useState, useEffect, useRef } from 'react';
import { Search, ChevronDown, Check, X, Plus } from 'lucide-react';

/**
 * Enterprise Searchable Combobox Dropdown
 * Supports:
 * - Live display of full sample collection on click/focus or toggle
 * - Live filtering across label, buildingId, code, propertyCode, sublabel, name, and client
 * - "Create New & Set" prompt across ALL dropdown sections when searched item is not found
 * - Keyboard navigation (ArrowDown, ArrowUp, Enter to select/create, Escape to close)
 * - Enter key selection advances smoothly to next input field
 * - Custom values support across all form fields
 */
export default function SearchableDropdown({
  label,
  sublabel,
  placeholder = 'Type to search or select...',
  options = [],
  value = '',
  onChange,
  onEnterNext,
  onCreateNew,
  allowCustom = true,
  required = false,
  inputRef,
  isActive = false,
  badge,
  className = '',
  disabled = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef(null);
  const listRef = useRef(null);

  // Normalize options to objects: { id, label, name, sublabel, code, badge, raw }
  const normalizedOptions = (options || []).map((opt) => {
    if (typeof opt === 'string') {
      return { id: opt, label: opt, value: opt, code: '', sublabel: '' };
    }
    return {
      id: opt.id || opt.value || opt.name || opt.code || String(Math.random()),
      label: opt.label || opt.name || opt.title || opt.id || '',
      name: opt.name || opt.raw?.name || '',
      sublabel: opt.sublabel || opt.location || opt.client || opt.role || opt.category || '',
      code: opt.code || opt.propertyCode || opt.unit || opt.buildingId || '',
      badge: opt.badge || opt.status || opt.priority || null,
      raw: opt.raw || opt
    };
  });

  // Find currently selected match from value
  const selectedMatch = normalizedOptions.find((o) =>
    o.id === value ||
    o.label === value ||
    o.code === value ||
    (o.name && o.name === value) ||
    (o.raw?.name && o.raw.name === value) ||
    (o.raw?.id && o.raw.id === value) ||
    (o.raw?.buildingId && o.raw.buildingId === value) ||
    (o.raw?.code && o.raw.code === value)
  );

  // Keep query in sync with selected value when closed
  useEffect(() => {
    if (!isOpen) {
      setIsTyping(false);
      if (selectedMatch) {
        setQuery(selectedMatch.label);
      } else {
        setQuery(value || '');
      }
    }
  }, [value, isOpen, selectedMatch]);

  // When dropdown opens, find index of selected item to highlight and scroll
  useEffect(() => {
    if (isOpen) {
      if (selectedMatch) {
        const idx = normalizedOptions.findIndex((o) => o.id === selectedMatch.id);
        if (idx >= 0) setHighlightedIndex(idx);
      }
    }
  }, [isOpen]);

  // Filter options based on typed query
  const cleanQuery = (query || '').toLowerCase().trim();
  const filteredOptions = normalizedOptions.filter((opt) => {
    if (!isTyping || !cleanQuery) return true;
    return (
      opt.label.toLowerCase().includes(cleanQuery) ||
      (opt.name && opt.name.toLowerCase().includes(cleanQuery)) ||
      (opt.code && opt.code.toLowerCase().includes(cleanQuery)) ||
      (opt.sublabel && opt.sublabel.toLowerCase().includes(cleanQuery)) ||
      (opt.id && opt.id.toLowerCase().includes(cleanQuery)) ||
      (opt.raw?.client && opt.raw.client.toLowerCase().includes(cleanQuery)) ||
      (opt.raw?.location && opt.raw.location.toLowerCase().includes(cleanQuery)) ||
      (opt.raw?.buildingId && opt.raw.buildingId.toLowerCase().includes(cleanQuery)) ||
      (opt.raw?.propertyCode && opt.raw.propertyCode.toLowerCase().includes(cleanQuery))
    );
  });

  // Check if current query exactly matches any existing option
  const exactMatchExists = normalizedOptions.some(
    (o) =>
      o.label.toLowerCase().trim() === cleanQuery ||
      (o.code && o.code.toLowerCase().trim() === cleanQuery) ||
      (o.name && o.name.toLowerCase().trim() === cleanQuery)
  );

  // Handle clicking outside to close
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setIsTyping(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Scroll highlighted item into view in dropdown list
  useEffect(() => {
    if (isOpen && listRef.current && filteredOptions.length > 0) {
      const activeEl = listRef.current.children[highlightedIndex];
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  const selectOption = (opt) => {
    const selectedVal = typeof opt === 'string' ? opt : (opt.id || opt.label);
    setIsTyping(false);
    onChange(selectedVal, opt);
    setQuery(typeof opt === 'string' ? opt : opt.label);
    setIsOpen(false);
    if (onEnterNext) {
      onEnterNext();
    }
  };

  const handleCreateNew = (customVal) => {
    const trimmed = (customVal || query || '').trim();
    if (!trimmed) return;

    setIsTyping(false);
    const newOpt = {
      id: trimmed,
      label: trimmed,
      code: trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '-').substring(0, 10),
      sublabel: `Newly Created Custom ${label || 'Entry'}`,
      badge: 'New',
      raw: {
        id: trimmed,
        name: trimmed,
        code: trimmed,
        buildingId: trimmed,
        client: 'Direct Enterprise Client',
        location: 'Abu Dhabi / UAE'
      }
    };

    if (onCreateNew) {
      onCreateNew(trimmed, newOpt);
    }
    onChange(trimmed, newOpt);
    setQuery(trimmed);
    setIsOpen(false);
    if (onEnterNext) {
      onEnterNext();
    }
  };

  const handleKeyDown = (e) => {
    if (disabled) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setIsTyping(false);
        setHighlightedIndex(0);
      } else {
        setHighlightedIndex((prev) =>
          prev < filteredOptions.length - 1 ? prev + 1 : 0
        );
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setIsTyping(false);
        setHighlightedIndex(filteredOptions.length - 1);
      } else {
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : filteredOptions.length - 1
        );
      }
    } else if (e.key === 'Enter') {
      if (e.shiftKey) return;
      e.preventDefault();

      if (isOpen && filteredOptions.length > 0 && highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        selectOption(filteredOptions[highlightedIndex]);
      } else if (query.trim()) {
        // No match or custom typed: create new & set it immediately!
        handleCreateNew(query.trim());
      } else if (filteredOptions.length > 0) {
        selectOption(filteredOptions[0]);
      } else if (onEnterNext) {
        setIsOpen(false);
        onEnterNext();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      setIsTyping(false);
    } else if (e.key === 'Tab') {
      if (isOpen && filteredOptions.length > 0 && highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        selectOption(filteredOptions[highlightedIndex]);
      } else {
        setIsOpen(false);
        setIsTyping(false);
      }
    }
  };

  return (
    <div ref={containerRef} className={`relative space-y-1 ${className}`}>
      {label && (
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
            <span>{label}</span>
            {required && <span className="text-rose-500 font-bold">*</span>}
            {badge && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 font-mono">
                {badge}
              </span>
            )}
          </label>
          {isActive && (
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold animate-pulse">
              ● Type to Search / Enter
            </span>
          )}
        </div>
      )}

      {sublabel && (
        <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
          {sublabel}
        </p>
      )}

      {/* Input Field with Search Icon and Clear/Caret */}
      <div className="relative">
        <div className="absolute left-3 top-2.5 text-neutral-400 pointer-events-none">
          <Search className="w-3.5 h-3.5" />
        </div>

        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsTyping(true);
            setHighlightedIndex(0);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={(e) => {
            setIsOpen(true);
            setIsTyping(false);
            if (e.target && typeof e.target.select === 'function') {
              try {
                e.target.select();
              } catch { }
            }
          }}
          onClick={(e) => {
            setIsOpen(true);
            setIsTyping(false);
            if (e.target && typeof e.target.select === 'function') {
              try {
                e.target.select();
              } catch { }
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full text-xs py-2.5 pl-9 pr-8 rounded-lg border transition-all duration-200 outline-none ${isActive || isOpen
              ? 'border-emerald-500 ring-2 ring-emerald-500/40 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs font-medium'
              : 'border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-white'
            } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
        />

        <div className="absolute right-2.5 top-2.5 flex items-center gap-1">
          {query && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                setQuery('');
                setIsTyping(false);
                onChange('', null);
                setIsOpen(true);
                setHighlightedIndex(0);
                inputRef?.current?.focus();
              }}
              className="p-0.5 rounded-full hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
              title="Clear selection"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              if (!disabled) {
                const nextOpen = !isOpen;
                setIsOpen(nextOpen);
                setIsTyping(false);
                if (nextOpen) {
                  inputRef?.current?.focus();
                }
              }
            }}
            className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-0.5 cursor-pointer"
            title="Toggle collection"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180 text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Floating Dropdown Results Menu */}
      {isOpen && !disabled && (
        <div className="absolute z-50 left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-2xl py-1 text-xs text-neutral-800 dark:text-neutral-200 divide-y divide-neutral-100 dark:divide-neutral-900">
          <div className="px-3 py-1.5 flex items-center justify-between text-[11px] text-neutral-500 font-mono bg-neutral-50 dark:bg-neutral-900/60">
            <span>
              {isTyping && cleanQuery ? `Search: "${query}"` : 'Available Collection'}
            </span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {filteredOptions.length} {filteredOptions.length === 1 ? 'item' : 'items'} available
            </span>
          </div>

          {filteredOptions.length > 0 ? (
            <div ref={listRef} className="space-y-0.5 p-1">
              {filteredOptions.map((opt, idx) => {
                const isSelected = selectedMatch && (selectedMatch.id === opt.id || selectedMatch.label === opt.label);
                const isHighlighted = idx === highlightedIndex;

                return (
                  <div
                    key={opt.id || idx}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={`px-3 py-2 rounded-md flex items-center justify-between cursor-pointer transition-colors ${isHighlighted
                        ? 'bg-emerald-600 text-white font-medium shadow-xs'
                        : isSelected
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-semibold'
                          : 'hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                      }`}
                  >
                    <div className="flex flex-col min-w-0 pr-2">
                      <div className="flex items-center gap-2 truncate">
                        <span className="truncate font-medium">{opt.label}</span>
                        {opt.code && (
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono shrink-0 ${isHighlighted
                              ? 'bg-emerald-700 text-emerald-100'
                              : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                            }`}>
                            {opt.code}
                          </span>
                        )}
                      </div>
                      {opt.sublabel && (
                        <span className={`text-[10px] truncate ${isHighlighted ? 'text-emerald-100' : 'text-neutral-500 dark:text-neutral-400'}`}>
                          {opt.sublabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.badge && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${isHighlighted
                            ? 'bg-emerald-800 text-white'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                          }`}>
                          {opt.badge}
                        </span>
                      )}
                      {isSelected && (
                        <Check className={`w-3.5 h-3.5 ${isHighlighted ? 'text-white' : 'text-emerald-600'}`} />
                      )}
                    </div>
                  </div>
                );
              })}

              {/* If user typed a query that isn't an exact match, offer Create New option at bottom of list */}
              {query.trim() && !exactMatchExists && (
                <div
                  onClick={() => handleCreateNew(query.trim())}
                  className="mt-1 px-3 py-2 rounded-md border border-dashed border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 flex items-center justify-between cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    <Plus className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs truncate">
                      Create new & set: <span className="font-bold underline">"{query.trim()}"</span>
                    </span>
                  </div>
                  <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded font-mono shrink-0">
                    Click / Enter
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* IF NO MATCHES FOUND: Show prominent Create New card */
            <div className="p-4 text-center space-y-2.5 bg-neutral-50/60 dark:bg-neutral-900/40">
              <div className="flex items-center justify-center w-8 h-8 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400">
                <Plus className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  No records matching <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">"{query}"</span>
                </p>
                <p className="text-[11px] text-neutral-500">
                  Press Enter or click below to create and set this as a new {label || 'entry'}.
                </p>
              </div>

              {query.trim() && (
                <button
                  type="button"
                  onClick={() => handleCreateNew(query.trim())}
                  className="w-full px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer ring-2 ring-emerald-500/30"
                >
                  <Plus className="w-4 h-4" />
                  <span className="truncate">Create New & Set: <span className="underline font-semibold">"{query.trim()}"</span></span>
                  <span className="text-[10px] bg-emerald-700/80 px-1.5 py-0.5 rounded font-mono font-normal shrink-0">↵ Enter</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
