import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Check, Search, X } from 'lucide-react';

/**
 * Qualified Enterprise SaaS Select Dropdown
 * - Theme-aware (Light & Dark)
 * - Supports semantic color dots, metadata sublabels, right-side badges, and built-in search
 * - Keyboard navigable & accessible (aria-haspopup="listbox")
 */
export function SelectDropdown({
  id,
  value,
  onChange,
  options = [],
  placeholder = 'Select an option',
  disabled = false,
  error = false,
  searchable = 'auto',
  searchPlaceholder = 'Search...',
  clearable = false,
  clearLabel = 'None',
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)) || null,
    [options, value]
  );

  const showSearch = searchable === true || (searchable === 'auto' && options.length > 6);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const hay = `${opt.label || ''} ${opt.sublabel || ''} ${opt.badge || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setHighlightedIndex(-1);
      return;
    }
    if (showSearch) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen, showSearch]);

  const handleSelect = (optValue) => {
    onChange(optValue);
    setIsOpen(false);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (!isOpen && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown')) {
      e.preventDefault();
      setIsOpen(true);
      setHighlightedIndex(0);
      return;
    }
    if (isOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          filteredOptions.length > 0 ? (prev + 1) % filteredOptions.length : -1
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          filteredOptions.length > 0 ? (prev - 1 + filteredOptions.length) % filteredOptions.length : -1
        );
      } else if (e.key === 'Enter' && highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
        e.preventDefault();
        handleSelect(filteredOptions[highlightedIndex].value);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className={`saas-select-container ${className}`}
      style={{ position: 'relative', width: '100%' }}
      onKeyDown={handleKeyDown}
    >
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`saas-select-trigger ${isOpen ? 'is-open' : ''} ${error ? 'has-error' : ''}`}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
          {selectedOption?.dotColor && (
            <span
              style={{
                width: '9px',
                height: '9px',
                borderRadius: '50%',
                backgroundColor: selectedOption.dotColor,
                flexShrink: 0
              }}
            />
          )}
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: selectedOption ? 'var(--color-text)' : 'var(--color-text-muted)',
              fontWeight: selectedOption ? 600 : 500
            }}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {selectedOption?.badge && (
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px',
                background: selectedOption.badgeBg || 'var(--color-primary-subtle)',
                color: selectedOption.badgeColor || 'var(--color-primary)',
                border: `1px solid ${selectedOption.badgeBorder || 'var(--color-primary-border)'}`
              }}
            >
              {selectedOption.badge}
            </span>
          )}
          {clearable && selectedOption && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear selection"
              onClick={(e) => {
                e.stopPropagation();
                handleSelect('');
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '2px',
                borderRadius: '6px',
                color: 'var(--color-text-muted)'
              }}
            >
              <X size={14} />
            </span>
          )}
          <ChevronDown
            size={16}
            style={{
              color: 'var(--color-text-muted)',
              transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.18s ease'
            }}
          />
        </span>
      </button>

      {isOpen && (
        <div role="listbox" className="saas-select-menu">
          {showSearch && (
            <div style={{ padding: '8px', borderBottom: '1px solid var(--color-border-subtle)' }}>
              <div style={{ position: 'relative' }}>
                <Search
                  size={14}
                  style={{
                    position: 'absolute',
                    left: '11px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--color-text-muted)',
                    pointerEvents: 'none'
                  }}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="enterprise-input"
                  style={{ padding: '7px 12px 7px 32px', fontSize: '0.875rem' }}
                />
              </div>
            </div>
          )}

          <div style={{ maxHeight: '250px', overflowY: 'auto', padding: '6px' }}>
            {clearable && !query.trim() && (
              <button
                type="button"
                role="option"
                aria-selected={!selectedOption}
                onClick={() => handleSelect('')}
                className={`saas-select-option ${!selectedOption ? 'is-selected' : ''}`}
              >
                <span style={{ color: 'var(--color-text-muted)', fontWeight: 500 }}>
                  {clearLabel}
                </span>
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div style={{ padding: '14px 12px', textAlign: 'center', fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
                No matching options
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSel = String(opt.value) === String(value);
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSel}
                    disabled={opt.disabled}
                    onClick={() => !opt.disabled && handleSelect(opt.value)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`saas-select-option ${isSel ? 'is-selected' : ''} ${isHighlighted ? 'is-highlighted' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
                      {opt.dotColor && (
                        <span
                          style={{
                            width: '9px',
                            height: '9px',
                            borderRadius: '50%',
                            backgroundColor: opt.dotColor,
                            flexShrink: 0
                          }}
                        />
                      )}
                      <div style={{ minWidth: 0, textAlign: 'left' }}>
                        <div style={{
                          fontSize: '0.9rem',
                          fontWeight: isSel ? 700 : 600,
                          color: isSel ? 'var(--color-primary)' : 'var(--color-text)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}>
                          {opt.label}
                        </div>
                        {opt.sublabel && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '1px' }}>
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      {opt.badge && (
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: opt.badgeBg || 'var(--color-elevated)',
                            color: opt.badgeColor || 'var(--color-text-secondary)',
                            border: `1px solid ${opt.badgeBorder || 'var(--color-border)'}`
                          }}
                        >
                          {opt.badge}
                        </span>
                      )}
                      {isSel && <Check size={15} color="var(--color-primary)" strokeWidth={2.5} />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SelectDropdown;
