/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  AppSettings,
  CAMBODIA_PROVINCES,
  CambodiaProvince,
} from '../types';
import {
  CAMBODIA_DISTRICTS,
  TOTAL_CAMBODIA_DISTRICTS,
  getDistrictsForProvince,
} from '../data/cambodiaDistricts';
import {
  CAMBODIA_CENTER,
  GMP_ATTRIBUTION_IDS,
  GOOGLE_MAPS_API_KEY,
  PHNOM_PENH_HUB,
  formatDurationCompact,
} from '../utils/mapsConfig';
import { formatDistrictName, formatProvinceName, tr } from '../utils/i18n';
import MissionRouteOverlay, {
  ComputedRouteSummary,
  RouteStopPoint,
} from './MissionRouteOverlay';
import {
  AlertCircle,
  Compass,
  Loader2,
  MapPin,
  Milestone,
  Navigation,
  Route as RouteIcon,
  Search,
  Trees,
  Waves,
} from 'lucide-react';

interface CambodiaMapProps {
  selectedProvinces: string[];
  onChange: (provinces: string[]) => void;
  selectedDistricts?: Record<string, string[]>;
  onDistrictsChange?: (districts: Record<string, string[]>) => void;
  languageMode?: AppSettings['languageMode'];
}

interface ProvinceMarkerItemProps {
  key?: string;
  province: CambodiaProvince;
  isSelected: boolean;
  selectionOrder: number;
  isHub: boolean;
  isInfoOpen: boolean;
  quickToggle: boolean;
  lang: AppSettings['languageMode'];
  onMarkerClick: (province: CambodiaProvince) => void;
  onCloseInfo: () => void;
  onToggleProvince: (nameKh: string) => void;
}

function ProvinceMarkerItem({
  province,
  isSelected,
  selectionOrder,
  isHub,
  isInfoOpen,
  quickToggle,
  lang,
  onMarkerClick,
  onCloseInfo,
  onToggleProvince,
}: ProvinceMarkerItemProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const t = (km: string, en: string) => tr(lang, km, en);

  const pinColors = isSelected
    ? {
        background: '#F59E0B',
        borderColor: '#78350F',
        glyphColor: '#000000',
        glyphText: String(selectionOrder),
        scale: 1.15,
      }
    : isHub
      ? {
          background: '#10B981',
          borderColor: '#064E3B',
          glyphColor: '#FFFFFF',
          glyphText: 'HQ',
          scale: 1.05,
        }
      : {
          background: '#1E293B',
          borderColor: '#64748B',
          glyphColor: '#CBD5E1',
          glyphText: undefined,
          scale: 0.9,
        };

  const regionLabel = (() => {
    switch (province.region) {
      case 'Plains':
        return t('វាលទំនាប', 'Plains');
      case 'Tonle Sap':
        return t('បឹងទន្លេសាប', 'Tonle Sap');
      case 'Coastal':
        return t('ឆ្នេរសមុទ្រ', 'Coastal');
      case 'Plateau':
        return t('ខ្ពង់រាប/ភ្នំ', 'Plateau');
      default:
        return province.region;
    }
  })();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: province.lat, lng: province.lng }}
        title={formatProvinceName(province.nameKh, lang, true)}
        zIndex={isSelected ? 40 : isHub ? 25 : 10}
        onClick={() => onMarkerClick(province)}
      >
        <Pin
          background={pinColors.background}
          borderColor={pinColors.borderColor}
          glyphColor={pinColors.glyphColor}
          glyphText={pinColors.glyphText}
          scale={pinColors.scale}
        />
      </AdvancedMarker>

      {isInfoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={250}
          onCloseClick={onCloseInfo}
        >
          <div className="p-1 text-slate-900 min-w-[190px]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-sm text-slate-900 leading-tight">
                  {lang === 'en' ? province.nameEn : province.nameKh}
                </div>
                {lang === 'bilingual' && (
                  <div className="text-xs text-slate-600 font-medium">
                    {province.nameEn}
                  </div>
                )}
              </div>
              {isSelected && (
                <span className="text-[10px] font-bold bg-amber-500 text-black px-1.5 py-0.5 rounded">
                  #{selectionOrder}
                </span>
              )}
            </div>

            <div className="text-[11px] text-slate-500 mt-1.5 font-mono">
              {province.lat.toFixed(3)}, {province.lng.toFixed(3)} · {regionLabel}
            </div>

            {!quickToggle && (
              <button
                type="button"
                onClick={() => {
                  onToggleProvince(province.nameKh);
                  onCloseInfo();
                }}
                className={`mt-2.5 w-full py-1.5 px-2.5 rounded-md text-xs font-bold transition cursor-pointer ${
                  isSelected
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-black'
                }`}
              >
                {isSelected
                  ? t('ដកចេញពីគោលដៅ', 'Remove Destination')
                  : t('ជ្រើសរើសជាគោលដៅ', 'Select Destination')}
              </button>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export default function CambodiaMap({
  selectedProvinces,
  onChange,
  selectedDistricts = {},
  onDistrictsChange,
  languageMode = 'bilingual',
}: CambodiaMapProps) {
  const t = (km: string, en: string) => tr(languageMode, km, en);

  const [searchQuery, setSearchQuery] = useState('');
  const [districtSearchQuery, setDistrictSearchQuery] = useState('');
  const [activeDistrictProvince, setActiveDistrictProvince] = useState<string>(
    selectedProvinces[0] || 'ភ្នំពេញ'
  );
  const [activeRegionFilter, setActiveRegionFilter] = useState<
    'All' | 'Plains' | 'Tonle Sap' | 'Coastal' | 'Plateau'
  >('All');
  const [activeInfoProvince, setActiveInfoProvince] = useState<string | null>(null);
  const [quickToggleMode, setQuickToggleMode] = useState(true);
  const [showRoutePreview, setShowRoutePreview] = useState(true);
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const toggleProvince = (provinceKh: string) => {
    if (selectedProvinces.includes(provinceKh)) {
      const remaining = selectedProvinces.filter((p) => p !== provinceKh);
      onChange(remaining);
      if (onDistrictsChange && selectedDistricts[provinceKh]) {
        const nextDistricts = { ...selectedDistricts };
        delete nextDistricts[provinceKh];
        onDistrictsChange(nextDistricts);
      }
      if (activeDistrictProvince === provinceKh && remaining.length > 0) {
        setActiveDistrictProvince(remaining[0]);
      }
    } else {
      onChange([...selectedProvinces, provinceKh]);
      setActiveDistrictProvince(provinceKh);
    }
  };

  const toggleDistrict = (provinceKh: string, districtKh: string) => {
    if (!onDistrictsChange) return;
    if (!selectedProvinces.includes(provinceKh)) {
      onChange([...selectedProvinces, provinceKh]);
    }
    const existing = selectedDistricts[provinceKh] || [];
    const nextList = existing.includes(districtKh)
      ? existing.filter((d) => d !== districtKh)
      : [...existing, districtKh];
    const nextMap = { ...selectedDistricts };
    if (nextList.length > 0) {
      nextMap[provinceKh] = nextList;
    } else {
      delete nextMap[provinceKh];
    }
    onDistrictsChange(nextMap);
  };

  const selectAllDistrictsInProvince = (provinceKh: string) => {
    if (!onDistrictsChange) return;
    if (!selectedProvinces.includes(provinceKh)) {
      onChange([...selectedProvinces, provinceKh]);
    }
    const allNames = getDistrictsForProvince(provinceKh).map((d) => d.nameKh);
    onDistrictsChange({
      ...selectedDistricts,
      [provinceKh]: allNames,
    });
  };

  const clearDistrictsInProvince = (provinceKh: string) => {
    if (!onDistrictsChange) return;
    const nextMap = { ...selectedDistricts };
    delete nextMap[provinceKh];
    onDistrictsChange(nextMap);
  };

  const handleMarkerClick = (province: CambodiaProvince) => {
    if (quickToggleMode) {
      toggleProvince(province.nameKh);
    }
    setActiveInfoProvince(province.nameKh);
  };

  const filteredProvinces = CAMBODIA_PROVINCES.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.nameKh.toLowerCase().includes(q) ||
      p.nameEn.toLowerCase().includes(q) ||
      getDistrictsForProvince(p.nameKh).some(
        (d) => d.nameKh.toLowerCase().includes(q) || d.nameEn.toLowerCase().includes(q)
      );
    const matchesRegion =
      activeRegionFilter === 'All' || p.region === activeRegionFilter;
    return matchesSearch && matchesRegion;
  });

  const totalSelectedDistrictCount = Object.values(selectedDistricts).reduce(
    (sum, list) => sum + list.length,
    0
  );

  const resolvedDistrictProvince =
    selectedProvinces.includes(activeDistrictProvince)
      ? activeDistrictProvince
      : selectedProvinces[0] || activeDistrictProvince || 'ភ្នំពេញ';

  const currentProvinceDistricts = useMemo(() => {
    const dq = districtSearchQuery.trim().toLowerCase();
    if (dq) {
      // Cross-province district search across all 25 provinces
      const hits: { provinceKh: string; nameKh: string; nameEn: string; type: 'krong' | 'srok' | 'khan' }[] = [];
      for (const prov of CAMBODIA_PROVINCES) {
        for (const d of CAMBODIA_DISTRICTS[prov.nameKh] || []) {
          if (
            d.nameKh.toLowerCase().includes(dq) ||
            d.nameEn.toLowerCase().includes(dq) ||
            prov.nameKh.toLowerCase().includes(dq)
          ) {
            hits.push({ provinceKh: prov.nameKh, ...d });
          }
        }
      }
      return hits;
    }
    return getDistrictsForProvince(resolvedDistrictProvince).map((d) => ({
      provinceKh: resolvedDistrictProvince,
      ...d,
    }));
  }, [districtSearchQuery, resolvedDistrictProvince]);

  // Build driving route stops starting from Phnom Penh hub through selected provinces
  const routeStops: RouteStopPoint[] = useMemo(() => {
    if (!showRoutePreview || selectedProvinces.length === 0) return [];

    const selectedObjs = selectedProvinces
      .map((nameKh) => CAMBODIA_PROVINCES.find((p) => p.nameKh === nameKh))
      .filter((p): p is CambodiaProvince => Boolean(p));

    if (selectedObjs.length === 0) return [];

    const firstIsPhnomPenh = selectedObjs[0].nameEn === 'Phnom Penh';
    const orderedStops = firstIsPhnomPenh
      ? selectedObjs
      : [PHNOM_PENH_HUB, ...selectedObjs];

    if (orderedStops.length < 2) return [];

    return orderedStops.map((p) => ({
      nameKh: p.nameKh,
      nameEn: p.nameEn,
      lat: p.lat,
      lng: p.lng,
    }));
  }, [selectedProvinces, showRoutePreview]);

  const getRegionIcon = (region: string) => {
    switch (region) {
      case 'Plains':
        return <Milestone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'Tonle Sap':
        return <Compass className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
      case 'Coastal':
        return <Waves className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />;
      case 'Plateau':
        return <Trees className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      default:
        return <MapPin className="w-4 h-4 text-slate-500 dark:text-slate-400" />;
    }
  };

  const getRegionNameKh = (region: string) => {
    switch (region) {
      case 'Plains':
        return t('តំបន់វាលទំនាប', 'Plains');
      case 'Tonle Sap':
        return t('តំបន់បឹងទន្លេសាប', 'Tonle Sap');
      case 'Coastal':
        return t('តំបន់ឆ្នេរសមុទ្រ', 'Coastal');
      case 'Plateau':
        return t('តំបន់ខ្ពង់រាប/ភ្នំ', 'Plateau');
      default:
        return region;
    }
  };

  const getRegionColor = (region: string) => {
    switch (region) {
      case 'Plains':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/20';
      case 'Tonle Sap':
        return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/20';
      case 'Coastal':
        return 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-400 dark:border-cyan-500/20';
      case 'Plateau':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/20';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#1C212C] dark:text-slate-400 dark:border-white/10';
    }
  };

  return (
    <div
      className="glass-panel rounded-2xl p-4 sm:p-6 space-y-5"
      id="cambodia-province-selector"
    >
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white font-sans flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-500 shrink-0" />
            <span>
              {t(
                'ជ្រើសរើសទីកន្លែងចុះបេសកកម្ម (ផែនទី Google Maps)',
                'Select Mission Destinations (Google Maps)'
              )}
            </span>
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'ចុចលើទីតាំងនៅលើផែនទី ឬជ្រើសរើសពីបញ្ជីខេត្តខាងក្រោមដើម្បីបង្កើតផ្លូវធ្វើដំណើរ។',
              'Click province pins directly on Google Maps or choose from the cards below to plot the mission route.'
            )}
          </p>
        </div>

        {/* Selected count badge */}
        {selectedProvinces.length > 0 && (
          <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-500/20 self-start md:self-auto">
            <span className="font-semibold font-mono tabular-nums">
              {selectedProvinces.length}
            </span>
            <span>
              {t('ខេត្ត', 'provinces')}
              {totalSelectedDistrictCount > 0
                ? ` · ${totalSelectedDistrictCount} ${t('ស្រុក/ក្រុង/ខណ្ឌ', 'districts')}`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                onChange([]);
                onDistrictsChange?.({});
              }}
              className="hover:text-red-600 dark:hover:text-red-400 font-semibold ml-1 transition cursor-pointer"
            >
              {t('សម្អាត', 'Clear')}
            </button>
          </div>
        )}
      </div>

      {/* Interactive Google Map Controls & Canvas */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 glass-subpanel rounded-xl px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickToggleMode(true)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                quickToggleMode
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_4px_12px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.08]'
              }`}
            >
              {t('ចុចលើ Pin ដើម្បីរើសផ្ទាល់', 'Click Pin to Select')}
            </button>
            <button
              type="button"
              onClick={() => setQuickToggleMode(false)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                !quickToggleMode
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_4px_12px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.08]'
              }`}
            >
              {t('មើលព័ត៌មានលម្អិត', 'Inspect Details')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowRoutePreview((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              showRoutePreview
                ? 'bg-emerald-500/15 text-emerald-700 border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30 backdrop-blur-md'
                : 'glass-subpanel text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <RouteIcon className="w-3.5 h-3.5" />
            <span>
              {showRoutePreview
                ? t('បង្ហាញផ្លូវពីភ្នំពេញ (បើក)', 'Route Preview (ON)')
                : t('បង្ហាញផ្លូវធ្វើដំណើរ (បិទ)', 'Route Preview (OFF)')}
            </span>
          </button>
        </div>

        {/* Google Map Viewport (Explicit height prevents CF2 collapse) */}
        {GOOGLE_MAPS_API_KEY ? (
          <div className="relative w-full h-[360px] sm:h-[420px] rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0B0D12]">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={CAMBODIA_CENTER}
              defaultZoom={7}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={true}
              fullscreenControl={true}
              internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
              className="w-full h-full"
            >
              {CAMBODIA_PROVINCES.filter(
                (p) =>
                  selectedProvinces.includes(p.nameKh) ||
                  filteredProvinces.some((fp) => fp.nameEn === p.nameEn)
              ).map((province) => {
                const selectedIndex = selectedProvinces.indexOf(province.nameKh);
                const isSelected = selectedIndex !== -1;
                const isHub =
                  showRoutePreview &&
                  province.nameEn === 'Phnom Penh' &&
                  selectedProvinces.length > 0 &&
                  !isSelected;

                return (
                  <ProvinceMarkerItem
                    key={province.nameEn}
                    province={province}
                    isSelected={isSelected}
                    selectionOrder={selectedIndex + 1}
                    isHub={isHub}
                    isInfoOpen={activeInfoProvince === province.nameKh}
                    quickToggle={quickToggleMode}
                    lang={languageMode}
                    onMarkerClick={handleMarkerClick}
                    onCloseInfo={() => setActiveInfoProvince(null)}
                    onToggleProvince={toggleProvince}
                  />
                );
              })}

              {routeStops.length >= 2 && (
                <MissionRouteOverlay
                  stops={routeStops}
                  strokeColor="#F59E0B"
                  fitViewport={true}
                  languageMode={languageMode}
                  onRouteResult={(summary, err) => {
                    setRouteSummary(summary);
                    setRouteError(err);
                  }}
                  onLoadingChange={setRouteLoading}
                />
              )}
            </GoogleMap>

            {/* Floating Legend */}
            <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2 glass-tooltip rounded-xl px-3 py-1.5 text-[11px] text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                {t('គោលដៅបេសកកម្ម', 'Selected')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                {t('ចំណុចចេញដំណើរ (ភ្នំពេញ)', 'Origin Hub')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600 inline-block" />
                {t('ខេត្តផ្សេងៗ', 'Provinces')}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-400/35 dark:border-amber-400/25 bg-amber-500/10 backdrop-blur-md p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                {t(
                  'មិនទាន់មាន Google Maps API Key (VITE_GOOGLE_MAPS_API_KEY)',
                  'Google Maps API key (VITE_GOOGLE_MAPS_API_KEY) is not configured yet.'
                )}
              </div>
              <p className="text-slate-600 dark:text-slate-400 mt-1">
                {t(
                  'អ្នកនៅតែអាចជ្រើសរើសខេត្តគោលដៅពីបញ្ជីខាងក្រោមបានធម្មតា។',
                  'You can still select destination provinces using the directory below.'
                )}
              </p>
            </div>
          </div>
        )}

        {/* Computed Route Summary Bar */}
        {showRoutePreview && selectedProvinces.length > 0 && (
          <div className="glass-subpanel rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 min-w-0">
              <Navigation className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-white shrink-0">
                {t('ផ្លូវបេសកកម្ម៖', 'Mission Route:')}
              </span>
              <span className="truncate text-slate-600 dark:text-slate-400">
                {routeStops.length >= 2
                  ? routeStops
                      .map((s) => (languageMode === 'en' ? s.nameEn : s.nameKh))
                      .join(' → ')
                  : formatProvinceName(selectedProvinces[0], languageMode)}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
              {routeLoading && (
                <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {t('កំពុងគណនា...', 'Calculating...')}
                </span>
              )}
              {!routeLoading && routeSummary && (
                <>
                  <span className="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 border dark:border-amber-500/20 px-2.5 py-1 rounded-md font-bold">
                    {routeSummary.distanceKm.toLocaleString()} {t('គ.ម', 'km')}
                  </span>
                  <span className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 border dark:border-emerald-500/20 px-2.5 py-1 rounded-md font-bold">
                    {formatDurationCompact(routeSummary.durationMinutes, languageMode)}
                  </span>
                </>
              )}
              {!routeLoading && routeError && (
                <span className="text-rose-600 dark:text-rose-400 font-sans text-[11px]">{routeError}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Search and Filter Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
        <div className="lg:col-span-4 relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder={t('ស្វែងរកខេត្ត ឬស្រុក/ក្រុង/ខណ្ឌ...', 'Search province or district...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
          />
        </div>

        <div className="lg:col-span-8 flex flex-wrap gap-1.5 glass-subpanel p-1 rounded-xl">
          {(['All', 'Plains', 'Tonle Sap', 'Coastal', 'Plateau'] as const).map((region) => (
            <button
              key={region}
              type="button"
              onClick={() => setActiveRegionFilter(region)}
              className={`flex-1 text-center py-1.5 px-3 text-xs font-medium rounded-lg transition whitespace-nowrap cursor-pointer ${
                activeRegionFilter === region
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_4px_12px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)] font-bold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.08]'
              }`}
            >
              {region === 'All' ? t('ទាំងអស់', 'All') : getRegionNameKh(region)}
            </button>
          ))}
        </div>
      </div>

      {/* Grid of Province Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 max-h-[280px] overflow-y-auto pr-1">
        {filteredProvinces.map((province) => {
          const isSelected = selectedProvinces.includes(province.nameKh);
          return (
            <button
              key={province.nameEn}
              type="button"
              onClick={() => toggleProvince(province.nameKh)}
              className={`group flex flex-col justify-between text-left p-3.5 rounded-xl border transition-all duration-200 cursor-pointer ${
                isSelected
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 border-amber-400 text-black shadow-[0_6px_18px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.5)]'
                  : 'glass-subpanel hover:bg-white/75 dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-200'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-1 mb-1">
                  <span className="text-sm font-semibold font-sans tracking-wide">
                    {languageMode === 'en' ? province.nameEn : province.nameKh}
                  </span>
                  <div
                    className={`p-1 rounded-md shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-amber-600 text-white'
                        : 'bg-white/70 dark:bg-white/[0.08] text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-white/10'
                    }`}
                  >
                    {getRegionIcon(province.region)}
                  </div>
                </div>
                {languageMode === 'bilingual' && (
                  <span
                    className={`text-[10px] block font-mono ${
                      isSelected ? 'text-amber-950/80 font-semibold' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {province.nameEn}
                  </span>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between">
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded-md border font-sans ${
                    isSelected
                      ? 'bg-amber-600 border-amber-500 text-white font-medium'
                      : getRegionColor(province.region)
                  }`}
                >
                  {languageMode === 'km'
                    ? getRegionNameKh(province.region).replace('តំបន់', '')
                    : getRegionNameKh(province.region)}
                </span>

                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all ${
                    isSelected
                      ? 'bg-black border-black text-amber-400'
                      : 'border-slate-300 dark:border-white/25 bg-white/70 dark:bg-white/[0.06] group-hover:border-slate-400 dark:group-hover:border-white/40'
                  }`}
                >
                  {isSelected && (
                    <svg
                      className="w-2.5 h-2.5 stroke-[3]"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  )}
                </div>
              </div>
            </button>
          );
        })}

        {filteredProvinces.length === 0 && (
          <div className="col-span-full py-8 text-center text-slate-500 text-xs">
            {t(
              'មិនរកឃើញខេត្តដែលត្រូវនឹងការស្វែងរករបស់អ្នកទេ។',
              'No provinces match your search.'
            )}
          </div>
        )}
      </div>

      {/* District / Municipality / Khan Selector across all 25 provinces */}
      {onDistrictsChange && (
        <div className="glass-subpanel rounded-2xl p-4 space-y-3 border border-amber-500/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  {t(
                    'ជ្រើសរើសក្រុង / ស្រុក / ខណ្ឌ ទាំងអស់នៅកម្ពុជា',
                    'Select Districts / Municipalities / Khans in Cambodia'
                  )}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  {TOTAL_CAMBODIA_DISTRICTS} {t('ស្រុក/ក្រុង/ខណ្ឌ', 'districts')}
                </span>
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t(
                  'ជ្រើសរើសខេត្ត ឬវាយឈ្មោះស្រុក/ក្រុង/ខណ្ឌខាងក្រោមដើម្បីបញ្ជាក់ទីតាំងលម្អិត (ចុចរើសស្រុកនឹងរើសខេត្តស្វ័យប្រវត្តិ)',
                  'Browse by province or search any district across all 25 provinces'
                )}
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={districtSearchQuery}
                onChange={(e) => setDistrictSearchQuery(e.target.value)}
                placeholder={t('ស្វែងរកស្រុក/ក្រុង/ខណ្ឌ...', 'Search any district...')}
                className="w-full pl-8 pr-3 py-1.5 text-xs glass-subpanel rounded-xl text-slate-900 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
            </div>
          </div>

          {/* Province selector pills / dropdown for district browsing */}
          {!districtSearchQuery.trim() && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                {selectedProvinces.length > 0 ? (
                  selectedProvinces.map((provKh) => {
                    const count = selectedDistricts[provKh]?.length || 0;
                    const isActiveTab = resolvedDistrictProvince === provKh;
                    return (
                      <button
                        key={provKh}
                        type="button"
                        onClick={() => setActiveDistrictProvince(provKh)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                          isActiveTab
                            ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black border-white/40 font-bold shadow-xs'
                            : 'glass-subpanel text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                        }`}
                      >
                        <span>{formatProvinceName(provKh, languageMode)}</span>
                        {count > 0 && (
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                              isActiveTab
                                ? 'bg-black/20 text-black'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })
                ) : (
                  <select
                    value={resolvedDistrictProvince}
                    onChange={(e) => setActiveDistrictProvince(e.target.value)}
                    className="px-3 py-1.5 text-xs glass-subpanel rounded-xl text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  >
                    {CAMBODIA_PROVINCES.map((p) => (
                      <option
                        key={p.nameKh}
                        value={p.nameKh}
                        className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200"
                      >
                        {formatProvinceName(p.nameKh, languageMode, true)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => selectAllDistrictsInProvince(resolvedDistrictProvince)}
                  className="text-amber-600 dark:text-amber-400 hover:underline font-semibold cursor-pointer"
                >
                  {t('រើសទាំងអស់', 'Select All')}
                </button>
                {(selectedDistricts[resolvedDistrictProvince]?.length || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => clearDistrictsInProvince(resolvedDistrictProvince)}
                    className="text-red-600 dark:text-red-400 hover:underline font-semibold cursor-pointer"
                  >
                    {t('សម្អាត', 'Clear')}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* District toggle chips */}
          <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
            {currentProvinceDistricts.map((dist) => {
              const isSelected = (selectedDistricts[dist.provinceKh] || []).includes(dist.nameKh);
              return (
                <button
                  key={`${dist.provinceKh}-${dist.nameKh}`}
                  type="button"
                  onClick={() => toggleDistrict(dist.provinceKh, dist.nameKh)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition cursor-pointer inline-flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-500 text-black border-emerald-400 font-bold shadow-xs'
                      : 'glass-subpanel text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                  }`}
                >
                  <span>
                    {languageMode === 'en' ? dist.nameEn : dist.nameKh}
                  </span>
                  {districtSearchQuery.trim() && (
                    <span
                      className={`text-[10px] ${
                        isSelected ? 'text-black/75' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      · {formatProvinceName(dist.provinceKh, languageMode)}
                    </span>
                  )}
                </button>
              );
            })}
            {currentProvinceDistricts.length === 0 && (
              <span className="text-xs text-slate-500 italic py-2">
                {t('មិនមានស្រុក/ក្រុង/ខណ្ឌត្រូវនឹងការស្វែងរកទេ។', 'No matching districts found.')}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Selected tags list */}
      {selectedProvinces.length > 0 && (
        <div className="pt-4 border-t border-slate-200/70 dark:border-white/10">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-2 font-sans">
            {t('លំដាប់ខេត្ត និងស្រុកគោលដៅដែលបានជ្រើសរើស៖', 'Selected Destination Sequence:')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {selectedProvinces.map((p, idx) => {
              const dists = selectedDistricts[p] || [];
              return (
                <span
                  key={p}
                  className="inline-flex items-center gap-1.5 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-800 dark:text-slate-200 text-xs px-2.5 py-1 rounded-lg transition"
                >
                  <span className="text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400">
                    #{idx + 1}
                  </span>
                  <span>
                    {formatProvinceName(p, languageMode)}
                    {dists.length > 0
                      ? ` (${dists.map((d) => formatDistrictName(p, d, languageMode)).join(', ')})`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleProvince(p)}
                    className="text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 font-bold ml-1 text-xs cursor-pointer"
                  >
                    &times;
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
