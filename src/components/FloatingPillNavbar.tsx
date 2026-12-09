/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList, Home, PlusCircle, Settings, Wallet } from 'lucide-react';
import { AppView } from '../App';
import { LanguageMode } from '../utils/i18n';

interface FloatingPillNavbarProps {
  currentView: AppView;
  languageMode: LanguageMode;
  theme?: 'dark' | 'light';
  onNavigate: (view: AppView) => void;
}

interface DockNavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  activeMatch?: AppView[];
}

const DOCK_HEIGHT = 56;
const CORNER_RADIUS = 16;
const HORIZONTAL_INSET = 12;
const NOTCH_HALF_WIDTH = 27;
const NOTCH_DEPTH = 21;

function buildDockPath(width: number, height: number, r: number, cx: number | null): string {
  const safeR = Math.min(r, height / 2 - 1, width / 4);
  if (cx === null) {
    return [
      `M 0 ${safeR}`,
      `A ${safeR} ${safeR} 0 0 1 ${safeR} 0`,
      `L ${width - safeR} 0`,
      `A ${safeR} ${safeR} 0 0 1 ${width} ${safeR}`,
      `L ${width} ${height - safeR}`,
      `A ${safeR} ${safeR} 0 0 1 ${width - safeR} ${height}`,
      `L ${safeR} ${height}`,
      `A ${safeR} ${safeR} 0 0 1 0 ${height - safeR}`,
      'Z',
    ].join(' ');
  }

  // Enforce equal left & right shoulders so the notch stays perfectly symmetrical even on edge tabs
  const maxHalf = Math.max(14, Math.min(NOTCH_HALF_WIDTH, cx - safeR, width - safeR - cx));
  const leftJoin = cx - maxHalf;
  const rightJoin = cx + maxHalf;

  return [
    `M 0 ${safeR}`,
    `A ${safeR} ${safeR} 0 0 1 ${safeR} 0`,
    leftJoin > safeR ? `L ${leftJoin} 0` : '',
    `C ${leftJoin + maxHalf * 0.28} 0, ${cx - maxHalf * 0.68} ${NOTCH_DEPTH}, ${cx} ${NOTCH_DEPTH}`,
    `C ${cx + maxHalf * 0.68} ${NOTCH_DEPTH}, ${rightJoin - maxHalf * 0.28} 0, ${rightJoin} 0`,
    rightJoin < width - safeR ? `L ${width - safeR} 0` : '',
    `A ${safeR} ${safeR} 0 0 1 ${width} ${safeR}`,
    `L ${width} ${height - safeR}`,
    `A ${safeR} ${safeR} 0 0 1 ${width - safeR} ${height}`,
    `L ${safeR} ${height}`,
    `A ${safeR} ${safeR} 0 0 1 0 ${height - safeR}`,
    'Z',
  ]
    .filter(Boolean)
    .join(' ');
}

export default function FloatingPillNavbar({
  currentView,
  languageMode,
  theme = 'dark',
  onNavigate,
}: FloatingPillNavbarProps) {
  const isLight = theme === 'light';
  const isEn = languageMode === 'en';
  const uid = useId().replace(/:/g, '');
  const clipId = `dock-clip-${uid}`;
  const borderGradId = `dock-border-${uid}`;
  const fillGradId = `dock-fill-${uid}`;

  const dockRef = useRef<HTMLDivElement>(null);
  const [dockWidth, setDockWidth] = useState<number>(360);

  const items: DockNavItem[] = useMemo(
    () => [
      {
        id: 'dashboard',
        label: isEn ? 'Home' : 'ទំព័រដើម',
        icon: Home,
        activeMatch: ['dashboard', 'analytics', 'reports', 'dashboard-expenses'],
      },
      {
        id: 'list',
        label: isEn ? 'Missions' : 'លិខិតបញ្ជា',
        icon: ClipboardList,
        activeMatch: ['list', 'preview', 'expense-summary', 'printable-summary'],
      },
      {
        id: 'create',
        label: isEn ? 'New' : 'បង្កើតថ្មី',
        icon: PlusCircle,
        activeMatch: ['create', 'edit'],
      },
      {
        id: 'expenses',
        label: isEn ? 'Record' : 'កត់ត្រា',
        icon: Wallet,
      },
      {
        id: 'settings',
        label: isEn ? 'Settings' : 'កំណត់',
        icon: Settings,
      },
    ],
    [isEn]
  );

  const activeIndex = useMemo(() => {
    const idx = items.findIndex((item) =>
      item.activeMatch ? item.activeMatch.includes(currentView) : currentView === item.id
    );
    return idx;
  }, [items, currentView]);

  useLayoutEffect(() => {
    const el = dockRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = el.clientWidth;
      if (next > 0) setDockWidth(next);
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const getCenterX = (index: number, width: number) => {
    const trackW = Math.max(100, width - HORIZONTAL_INSET * 2);
    return HORIZONTAL_INSET + (trackW * (index + 0.5)) / items.length;
  };

  const targetCenterX = activeIndex >= 0 ? getCenterX(activeIndex, dockWidth) : null;
  const [animatedX, setAnimatedX] = useState<number | null>(targetCenterX);
  const animatedXRef = useRef<number | null>(targetCenterX);

  useEffect(() => {
    if (targetCenterX === null) {
      animatedXRef.current = null;
      setAnimatedX(null);
      return;
    }

    const startX = animatedXRef.current ?? targetCenterX;
    if (Math.abs(startX - targetCenterX) < 0.5) {
      animatedXRef.current = targetCenterX;
      setAnimatedX(targetCenterX);
      return;
    }

    let rafId = 0;
    const duration = 320;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Smooth ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const nextX = startX + (targetCenterX - startX) * eased;
      animatedXRef.current = nextX;
      setAnimatedX(nextX);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetCenterX]);

  const dockPath = useMemo(
    () => buildDockPath(dockWidth, DOCK_HEIGHT, CORNER_RADIUS, animatedX),
    [dockWidth, animatedX]
  );

  const ActiveIcon = activeIndex >= 0 ? items[activeIndex].icon : null;
  const activeItem = activeIndex >= 0 ? items[activeIndex] : null;

  return (
    <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex justify-center px-3 sm:px-6 pb-[calc(env(safe-area-inset-bottom)+0.55rem)] pt-5 pointer-events-none print:hidden">
      <nav
        ref={dockRef}
        aria-label={isEn ? 'Mobile Navigation' : 'ម៉ឺនុយរុករកចល័ត'}
        style={{ height: `${DOCK_HEIGHT}px` }}
        className={`pointer-events-auto relative w-full max-w-[460px] select-none ${
          isLight
            ? 'drop-shadow-[0_10px_24px_rgba(15,23,42,0.10)]'
            : 'drop-shadow-[0_14px_30px_rgba(0,0,0,0.55)]'
        }`}
      >
        {/* Hidden SVG ClipPath definition */}
        <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
          <defs>
            <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
              <path d={dockPath} />
            </clipPath>
          </defs>
        </svg>

        {/* Frosted Liquid Glass Background Layer clipped to curved-notch dock shape */}
        <div
          style={{
            clipPath: `url(#${clipId})`,
            WebkitBackdropFilter: 'blur(22px) saturate(160%)',
            backdropFilter: 'blur(22px) saturate(160%)',
          }}
          className={`absolute inset-0 ${
            isLight
              ? 'bg-gradient-to-b from-white/85 via-white/75 to-slate-100/85'
              : 'bg-gradient-to-b from-white/[0.14] via-[#1B222C]/78 to-[#10141D]/90'
          }`}
        />

        {/* Specular Glass Border & Inner Glow SVG Overlay */}
        <svg
          width={dockWidth}
          height={DOCK_HEIGHT}
          viewBox={`0 0 ${dockWidth} ${DOCK_HEIGHT}`}
          className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={borderGradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.48)'}
              />
              <stop
                offset="45%"
                stopColor={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.18)'}
              />
              <stop
                offset="100%"
                stopColor={isLight ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.28)'}
              />
            </linearGradient>
            <linearGradient id={fillGradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isLight ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.08)'}
              />
              <stop
                offset="100%"
                stopColor={isLight ? 'rgba(241,245,249,0.18)' : 'rgba(255,255,255,0.0)'}
              />
            </linearGradient>
          </defs>
          <path d={dockPath} fill={`url(#${fillGradId})`} />
          <path
            d={dockPath}
            fill="none"
            stroke={`url(#${borderGradId})`}
            strokeWidth="1.15"
          />
        </svg>

        {/* Popped-up Circular Active Glass Bubble centered concentrically in the curved notch */}
        {animatedX !== null && ActiveIcon && activeItem && (
          <button
            type="button"
            onClick={() => onNavigate(activeItem.id)}
            aria-label={activeItem.label}
            title={activeItem.label}
            style={{
              left: `${animatedX}px`,
              top: '-17px',
              transform: 'translateX(-50%)',
              WebkitBackdropFilter: 'blur(16px)',
              backdropFilter: 'blur(16px)',
            }}
            className={`absolute z-20 w-[34px] h-[34px] rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform duration-150 ${
              isLight
                ? 'bg-gradient-to-b from-amber-400 via-amber-500 to-amber-600 border border-white/85 shadow-[0_6px_16px_rgba(245,158,11,0.34),0_3px_10px_rgba(15,23,42,0.14)]'
                : 'bg-gradient-to-b from-[#1E564D]/95 via-[#133A34]/95 to-[#0B2320]/95 border border-white/50 shadow-[0_6px_18px_rgba(0,0,0,0.55),0_0_14px_rgba(20,184,166,0.24),inset_0_1.5px_1px_rgba(255,255,255,0.45)]'
            }`}
          >
            <ActiveIcon
              className={`w-[15.5px] h-[15.5px] stroke-[2.1] ${isLight ? 'text-slate-950' : 'text-white'}`}
            />
          </button>
        )}

        {/* 5 Navigation Slots */}
        <div
          style={{ paddingLeft: `${HORIZONTAL_INSET}px`, paddingRight: `${HORIZONTAL_INSET}px` }}
          className="relative z-10 h-full grid grid-cols-5 items-stretch"
        >
          {items.map((item, idx) => {
            const Icon = item.icon;
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                title={item.label}
                className="h-full flex flex-col items-center justify-end pb-1.5 gap-0.5 px-0.5 cursor-pointer group focus:outline-none min-w-0"
              >
                <span className="h-[17px] flex items-center justify-center">
                  <Icon
                    className={`w-[16.5px] h-[16.5px] transition-all duration-200 ${
                      isActive
                        ? 'opacity-0 scale-50 pointer-events-none'
                        : isLight
                        ? 'text-slate-600 group-hover:text-slate-950 group-active:scale-90 stroke-[1.85]'
                        : 'text-white/85 group-hover:text-white group-active:scale-90 stroke-[1.85]'
                    }`}
                  />
                </span>
                <span
                  className={`text-[9px] sm:text-[9.5px] leading-[1.35] whitespace-nowrap max-w-full overflow-hidden text-ellipsis transition-colors duration-200 ${
                    isActive
                      ? isLight
                        ? 'font-bold text-amber-700'
                        : 'font-bold text-teal-300'
                      : isLight
                      ? 'font-medium text-slate-600 group-hover:text-slate-950'
                      : 'font-medium text-white/75 group-hover:text-white'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
