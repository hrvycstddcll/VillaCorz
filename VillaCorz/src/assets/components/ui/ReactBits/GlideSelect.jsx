'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, Tick02Icon } from '@hugeicons/core-free-icons';

import './GlideSelect.css';

const SIZES = {
  sm: { chip: 28, row: 26, font: 12 },
  md: { chip: 32, row: 30, font: 13 },
  lg: { chip: 44, row: 40, font: 14 }
};
const PAD = 4;
const GAP = 1;
const MENU_GAP = 6;
const VIEWPORT_GUTTER = 8;
const MAX_MENU_HEIGHT = 360;
const DEFAULT_OPTIONS = ['One', 'Two', 'Three'];

const norm = o => (typeof o === 'string' ? { value: o, label: o } : o);
const textOf = it => (typeof it.label === 'string' ? it.label : it.value);
const typeaheadIndex = (items, from, ch) => {
  const c = ch.toLowerCase();
  const n = items.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!items[i].disabled && textOf(items[i]).toLowerCase().startsWith(c)) return i;
  }
  return from;
};
const clampIndex = (i, n) => Math.min(n - 1, Math.max(0, i));
const firstEnabled = items => items.findIndex(it => !it.disabled);
const lastEnabled = items => {
  for (let i = items.length - 1; i >= 0; i--) if (!items[i].disabled) return i;
  return -1;
};
const stepEnabled = (items, from, delta) => {
  const n = items.length;
  if (!n) return null;
  let i = clampIndex(from + delta, n);
  for (let guard = 0; guard < n; guard++) {
    if (!items[i].disabled) return i;
    i = clampIndex(i + delta, n);
  }
  return null;
};

export default function GlideSelect({
  options = DEFAULT_OPTIONS,
  value,
  defaultValue,
  onChange,
  placeholder = 'Select…',
  showTags = true,
  accentColor = '#006dfc',
  surfaceColor = '#ffffff',
  highlightColor = 'rgba(0, 109, 252, 0.1)',
  textColor = '#0f172a',
  size = 'md',
  radius = 10,
  menuWidth = 176,
  placement = 'bottom',
  align = 'left',
  popDuration = 180,
  glideDuration = 220,
  rememberPosition = true,
  disabled = false,
  ariaLabel = 'Select',
  className = ''
}) {
  const items = options.map(norm);
  const [inner, setInner] = useState(defaultValue ?? '');
  const current = value ?? inner;
  const selected = items.findIndex(it => it.value === current);
  const [phase, setPhase] = useState('closed');
  const [active, setActive] = useState(null);
  const [menuPosition, setMenuPosition] = useState({
    top: VIEWPORT_GUTTER,
    left: VIEWPORT_GUTTER,
    width: menuWidth,
    maxHeight: MAX_MENU_HEIGHT,
    side: placement
  });
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const pillRef = useRef(null);
  const instant = useRef(false);
  const closeTimer = useRef(undefined);
  const scrub = useRef(null);
  const id = useId();
  const S = SIZES[size] ?? SIZES.md;
  const step = S.row + GAP;
  const popOut = Math.round((popDuration * 2) / 3);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 0;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    const width = Math.max(
      1,
      Math.min(Math.max(menuWidth, rect.width), vw - VIEWPORT_GUTTER * 2)
    );
    const menuHeight = menu.scrollHeight;
    const below = vh - rect.bottom - MENU_GAP - VIEWPORT_GUTTER;
    const above = rect.top - MENU_GAP - VIEWPORT_GUTTER;
    let side = placement;
    if (placement === 'bottom' && menuHeight > below && above > below) side = 'top';
    else if (placement === 'top' && menuHeight > above && below > above) side = 'bottom';
    const room = Math.max(1, side === 'bottom' ? below : above);
    const maxHeight = Math.min(MAX_MENU_HEIGHT, room);
    const maxLeft = Math.max(VIEWPORT_GUTTER, vw - width - VIEWPORT_GUTTER);
    const leftBase = align === 'right' ? rect.right - width : rect.left;
    const desiredTop =
      side === 'bottom' ? rect.bottom + MENU_GAP : rect.top - MENU_GAP - maxHeight;
    const maxTop = Math.max(VIEWPORT_GUTTER, vh - maxHeight - VIEWPORT_GUTTER);
    const next = {
      top: Math.min(Math.max(desiredTop, VIEWPORT_GUTTER), maxTop),
      left: Math.min(Math.max(leftBase, VIEWPORT_GUTTER), maxLeft),
      width,
      maxHeight,
      side
    };
    setMenuPosition((previous) =>
      previous.top === next.top &&
      previous.left === next.left &&
      previous.width === next.width &&
      previous.maxHeight === next.maxHeight &&
      previous.side === next.side
        ? previous
        : next
    );
  }, [align, menuWidth, placement]);

  useLayoutEffect(() => {
    if (phase !== 'open') return;
    const el = menuRef.current;
    if (!el) return;
    updatePosition();
    el.style.transitionDuration = instant.current ? '0ms' : '';
    el.dataset.state = 'closed';
    void el.offsetHeight;
    el.dataset.state = 'open';
    const p = pillRef.current;
    if (p) {
      p.style.transition = 'none';
      p.style.transform = `translateY(${Math.max(0, selected) * step}px)`;
      p.style.opacity = '0';
      void p.offsetHeight;
      p.style.transition = '';
    }
  }, [phase, selected, step, updatePosition]);

  useLayoutEffect(() => {
    if (phase !== 'open') return undefined;
    const onViewportChange = () => updatePosition();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [phase, updatePosition]);

  useLayoutEffect(() => {
    const p = pillRef.current;
    if (!p || phase !== 'open') return;
    if (active === null) {
      p.style.opacity = '0';
      return;
    }
    const jump = instant.current || p.style.opacity !== '1';
    p.style.transitionDuration = jump ? '0ms, 150ms' : '';
    p.style.transform = `translateY(${active * step}px)`;
    p.style.opacity = '1';
    instant.current = false;
  }, [active, phase, step]);

  const open = viaKey => {
    if (disabled) return;
    clearTimeout(closeTimer.current);
    instant.current = true;
    const initial = selected >= 0 && !items[selected]?.disabled ? selected : -1;
    setActive(initial >= 0 ? initial : viaKey && items.length ? firstEnabled(items) === -1 ? null : firstEnabled(items) : null);
    setPhase('open');
  };
  const close = mode => {
    setActive(null);
    clearTimeout(closeTimer.current);
    const el = menuRef.current;
    if (mode === 'instant' || !el) {
      setPhase('closed');
      return;
    }
    el.style.transitionDuration = '';
    el.dataset.state = 'closed';
    setPhase('closing');
    closeTimer.current = setTimeout(() => setPhase('closed'), popOut + 20);
  };
  const pick = (i, viaKey) => {
    const it = items[i];
    if (!it || it.disabled) return;
    if (it.value !== current) {
      if (value === undefined) setInner(it.value);
      onChange?.(it.value, it);
      if (!viaKey && rootRef.current) rootRef.current.dataset.swap = '';
    }
    close('instant');
    triggerRef.current?.focus({ preventScroll: true });
  };

  const onTriggerKey = e => {
    const k = e.key;
    const n = items.length;
    const cur = active ?? Math.max(0, selected);
    if (phase !== 'open') {
      if (k === 'Enter' || k === ' ' || k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        open(true);
      }
      return;
    }
    const go = i => {
      if (i === null || i < 0) {
        setActive(null);
        return;
      }
      e.preventDefault();
      instant.current = true;
      setActive(i);
    };
    if (k === 'ArrowDown' || k === 'ArrowUp') go(stepEnabled(items, cur, k === 'ArrowDown' ? 1 : -1));
    else if (k === 'Home') go(firstEnabled(items));
    else if (k === 'End') go(lastEnabled(items));
    else if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      pick(cur, true);
    } else if (k === 'Escape' || k === 'Tab') {
      if (k === 'Escape') e.preventDefault();
      close('instant');
    } else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) go(typeaheadIndex(items, cur, k));
  };

  useEffect(() => {
    if (phase === 'closed') return undefined;
    const onDown = e => {
      if (
        rootRef.current &&
        !rootRef.current.contains(e.target) &&
        !menuRef.current?.contains(e.target)
      )
        close('pop');
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [phase, popDuration]);

  useEffect(() => {
    if (disabled && phase !== 'closed') close('instant');
  }, [disabled, phase]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const rowAt = y => {
    const s = scrub.current;
    if (!s) return null;
    const i = Math.floor((y - s.top - PAD) / step);
    return i >= 0 && i < items.length ? i : null;
  };
  const onListDown = e => {
    if (scrub.current) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    scrub.current = { id: e.pointerId, top: e.currentTarget.getBoundingClientRect().top };
    instant.current = true;
    setActive(rowAt(e.clientY));
  };
  const onListMove = e => {
    if (!scrub.current || scrub.current.id !== e.pointerId) return;
    const i = rowAt(e.clientY);
    if (i !== active) setActive(i);
  };
  const onListUp = e => {
    if (!scrub.current || scrub.current.id !== e.pointerId) return;
    const i = e.type === 'pointerup' ? rowAt(e.clientY) : null;
    scrub.current = null;
    if (i !== null && items[i]?.disabled) {
      setActive(null);
      return;
    }
    if (i !== null) pick(i, false);
    else if (!rememberPosition) setActive(null);
  };
  const onListOver = e => {
    if (e.pointerType === 'touch' || scrub.current) return;
    const row = e.target.closest('[data-index]');
    if (!row) return;
    const i = Number(row.dataset.index);
    if (i !== active) setActive(items[i]?.disabled ? null : i);
  };

  const origin = `${menuPosition.side === 'bottom' ? 'top' : 'bottom'} ${align}`;
  const styleVars = {
    '--gs-accent': accentColor,
    '--gs-surface': surfaceColor,
    '--gs-highlight': highlightColor,
    '--gs-text': textColor,
    '--gs-radius': `${radius}px`,
    '--gs-inner-radius': `${Math.max(3, radius - 4)}px`,
    '--gs-chip': `${S.chip}px`,
    '--gs-row': `${S.row}px`,
    '--gs-font': `${S.font}px`,
    '--gs-menu-w': `${menuWidth}px`,
    '--gs-pop': `${popDuration}ms`,
    '--gs-pop-out': `${popOut}ms`,
    '--gs-glide': `${glideDuration}ms`
  };
  return (
    <div
      ref={rootRef}
      className={`glide-select${className ? ` ${className}` : ''}`}
      data-size={size}
      data-disabled={disabled ? '' : undefined}
      style={{ ...styleVars, '--gs-origin': origin }}
      onAnimationEnd={e => {
        if (e.animationName === 'gs-swap' && rootRef.current) delete rootRef.current.dataset.swap;
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={phase === 'open'}
        aria-controls={`${id}-list`}
        aria-activedescendant={active !== null ? `${id}-${active}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        className="glide-select__trigger"
        onPointerDown={e => {
          if (e.button !== 0 || disabled) return;
          e.currentTarget.focus({ preventScroll: true });
          if (phase === 'open') close('pop');
          else open(false);
        }}
        onKeyDown={onTriggerKey}
      >
        <span className="glide-select__label" key={current} data-empty={selected < 0 ? '' : undefined}>
          {selected >= 0 ? items[selected].label : placeholder}
        </span>
        <span className="glide-select__chevron" aria-hidden="true">
          <HugeiconsIcon icon={ArrowDown01Icon} size={12} strokeWidth={2.5} />
        </span>
      </button>
      {phase !== 'closed' && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              className="glide-select__menu"
              data-state="open"
              data-side={menuPosition.side}
              data-align={align}
              style={{
                ...styleVars,
                '--gs-origin': origin,
                position: 'fixed',
                top: menuPosition.top,
                left: menuPosition.left,
                width: menuPosition.width,
                maxHeight: menuPosition.maxHeight,
                zIndex: 2147483000
              }}
            >
              <div
                id={`${id}-list`}
                role="listbox"
                aria-label={ariaLabel}
                className="glide-select__list"
                data-live={active !== null ? '' : undefined}
                onPointerOver={onListOver}
                onPointerLeave={() => {
                  if (!scrub.current && !rememberPosition) setActive(null);
                }}
                onPointerDown={onListDown}
                onPointerMove={onListMove}
                onPointerUp={onListUp}
                onPointerCancel={onListUp}
                onLostPointerCapture={onListUp}
              >
                <span ref={pillRef} className="glide-select__pill" aria-hidden="true" />
                {items.map((it, i) => (
                  <div
                    key={it.value}
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={i === selected}
                    aria-disabled={it.disabled || undefined}
                    data-index={i}
                    data-disabled={it.disabled ? '' : undefined}
                    className="glide-select__option"
                  >
                    <span className="glide-select__name">{it.label}</span>
                    {showTags && it.tag ? <span className="glide-select__tag">{it.tag}</span> : null}
                    <span className="glide-select__check" data-on={i === selected ? '' : undefined} aria-hidden="true">
                      <HugeiconsIcon icon={Tick02Icon} size={13} strokeWidth={2.5} />
                    </span>
                  </div>
                ))}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
