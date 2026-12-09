/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  AppSettings,
  BranchPinCheckIn,
  CAMBODIA_PROVINCES,
  CambodiaProvince,
  MissionOrder,
  MissionStatus,
} from '../types';
import {
  CAMBODIA_CENTER,
  GMP_ATTRIBUTION_IDS,
  GOOGLE_MAPS_API_KEY,
  PHNOM_PENH_HUB,
  findProvinceByName,
  formatDurationCompact,
} from '../utils/mapsConfig';
import {
  formatDestinationsList,
  formatDistrictName,
  formatOrgPresetName,
  formatProvinceName,
  getMissionStatusLabel,
  tr,
} from '../utils/i18n';
import { getDistrictsForProvince } from '../data/cambodiaDistricts';
import MissionStatusBadge from './MissionStatusBadge';
import MissionRouteOverlay, {
  ComputedRouteSummary,
  RouteStopPoint,
} from './MissionRouteOverlay';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Crosshair,
  Edit3,
  FileText,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Pin as PinIcon,
  Receipt,
  Route as RouteIcon,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';

interface MissionMapViewProps {
  missions: MissionOrder[];
  languageMode: AppSettings['languageMode'];
  theme?: 'dark' | 'light';
  onViewMission: (missionId: string) => void;
  onViewExpenseSummary: (missionId: string) => void;
  onCreateMission: () => void;
  onUpdateBranchCheckIns?: (missionId: string, checkIns: BranchPinCheckIn[]) => void;
}

interface ViewportPanTarget {
  lat: number;
  lng: number;
  zoom?: number;
  nonce: number;
}

function MapViewportController({ target }: { target: ViewportPanTarget | null }) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo({ lat: target.lat, lng: target.lng });
    if (typeof target.zoom === 'number') {
      map.setZoom(target.zoom);
    }
  }, [map, target]);

  return null;
}

function findNearestProvince(lat: number, lng: number): CambodiaProvince | undefined {
  let closest: CambodiaProvince | undefined;
  let bestDist = Infinity;
  for (const prov of CAMBODIA_PROVINCES) {
    const dLat = prov.lat - lat;
    const dLng = prov.lng - lng;
    const dist = dLat * dLat + dLng * dLng;
    if (dist < bestDist) {
      bestDist = dist;
      closest = prov;
    }
  }
  return closest;
}

interface MissionProvincePinProps {
  key?: string;
  province: CambodiaProvince;
  missionsAtProvince: MissionOrder[];
  isFocusedStop: boolean;
  isHub: boolean;
  isInfoOpen: boolean;
  lang: AppSettings['languageMode'];
  onOpenInfo: () => void;
  onCloseInfo: () => void;
  onSelectMission: (missionId: string) => void;
  onViewMission: (missionId: string) => void;
  onViewExpenseSummary: (missionId: string) => void;
}

function MissionProvincePin({
  province,
  missionsAtProvince,
  isFocusedStop,
  isHub,
  isInfoOpen,
  lang,
  onOpenInfo,
  onCloseInfo,
  onSelectMission,
  onViewMission,
  onViewExpenseSummary,
}: MissionProvincePinProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const t = (km: string, en: string) => tr(lang, km, en);

  const count = missionsAtProvince.length;
  const provPrimaryName = formatProvinceName(province.nameKh, lang);
  const pinStyle = isFocusedStop
    ? {
        background: '#F59E0B',
        borderColor: '#78350F',
        glyphColor: '#000000',
        glyphText: count > 0 ? String(count) : '★',
        scale: 1.2,
      }
    : isHub
      ? {
          background: '#10B981',
          borderColor: '#064E3B',
          glyphColor: '#FFFFFF',
          glyphText: lang === 'km' ? '★' : 'HQ',
          scale: 1.05,
        }
      : {
          background: '#3B82F6',
          borderColor: '#1E3A8A',
          glyphColor: '#FFFFFF',
          glyphText: String(count),
          scale: 1.0,
        };

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: province.lat, lng: province.lng }}
        title={`${formatProvinceName(province.nameKh, lang, true)} - ${count} ${t('បេសកកម្ម', 'missions')}`}
        zIndex={isFocusedStop ? 50 : isHub ? 30 : 20}
        onClick={onOpenInfo}
      >
        <Pin
          background={pinStyle.background}
          borderColor={pinStyle.borderColor}
          glyphColor={pinStyle.glyphColor}
          glyphText={pinStyle.glyphText}
          scale={pinStyle.scale}
        />
      </AdvancedMarker>

      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={310} onCloseClick={onCloseInfo}>
          <div className="p-1 text-slate-900 min-w-[230px] max-w-[290px]">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <div className="font-bold text-sm text-slate-900">
                  {provPrimaryName}
                </div>
                {lang === 'bilingual' && (
                  <div className="text-xs text-slate-500">{province.nameEn}</div>
                )}
              </div>
              <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                {count} {t('បេសកកម្ម', 'missions')}
              </span>
            </div>

            {missionsAtProvince.length === 0 ? (
              <div className="py-2 text-xs text-slate-500">
                {t(
                  'ទីតាំងចេញដំណើរស្នូល (រាជធានីភ្នំពេញ)',
                  'Primary Departure Hub (Phnom Penh)'
                )}
              </div>
            ) : (
              <div className="mt-2 space-y-2 max-h-[210px] overflow-y-auto pr-0.5">
                {missionsAtProvince.map((m) => (
                  <div
                    key={m.id}
                    className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-[11px] font-bold text-slate-900 line-clamp-2">
                        {m.title}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-mono">{m.code}</span>
                      <span>
                        {m.startDate} → {m.endDate}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMission(m.id);
                          onCloseInfo();
                        }}
                        className="px-2 py-1 text-[10px] font-bold rounded bg-amber-500 hover:bg-amber-400 text-black cursor-pointer"
                      >
                        {t('បង្ហាញផ្លូវ', 'Route')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewMission(m.id)}
                        className="px-2 py-1 text-[10px] font-semibold rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                      >
                        {t('លិខិត', 'Letter')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewExpenseSummary(m.id)}
                        className="px-2 py-1 text-[10px] font-semibold rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                      >
                        {t('ចំណាយ', 'Budget')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface BranchArrivalPinMarkerProps {
  key?: string;
  checkIn: BranchPinCheckIn;
  lang: AppSettings['languageMode'];
  isInfoOpen: boolean;
  onOpenInfo: () => void;
  onCloseInfo: () => void;
  onQuickUpdateGps: (checkIn: BranchPinCheckIn) => void;
  onEditPin: (checkIn: BranchPinCheckIn) => void;
  onRemovePin: (pinId: string) => void;
}

function BranchArrivalPinMarker({
  checkIn,
  lang,
  isInfoOpen,
  onOpenInfo,
  onCloseInfo,
  onQuickUpdateGps,
  onEditPin,
  onRemovePin,
}: BranchArrivalPinMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const t = (km: string, en: string) => tr(lang, km, en);

  const arrivedText = (() => {
    try {
      return new Date(checkIn.arrivedAt).toLocaleString(lang === 'en' ? 'en-US' : 'km-KH', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return checkIn.arrivedAt;
    }
  })();

  const locationSubtitle = [
    checkIn.province ? formatProvinceName(checkIn.province, lang) : '',
    checkIn.province && checkIn.district
      ? formatDistrictName(checkIn.province, checkIn.district, lang)
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: checkIn.lat, lng: checkIn.lng }}
        title={checkIn.branchName}
        zIndex={75}
        onClick={onOpenInfo}
      >
        <Pin
          background="#0D9488"
          borderColor="#115E59"
          glyphColor="#FFFFFF"
          glyphText="✓"
          scale={1.15}
        />
      </AdvancedMarker>

      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={300} onCloseClick={onCloseInfo}>
          <div className="p-1 text-slate-900 min-w-[220px] max-w-[280px] space-y-2">
            <div className="border-b border-slate-200 pb-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wide text-teal-700">
                {t('ទីតាំងសាខាបានទៅដល់', 'Branch Arrival PIN')}
              </div>
              <div className="font-bold text-sm text-slate-900 mt-0.5">
                {checkIn.branchName}
              </div>
              {locationSubtitle && (
                <div className="text-[11px] text-slate-600">{locationSubtitle}</div>
              )}
            </div>

            <div className="text-[11px] text-slate-600 space-y-1">
              <div className="font-mono text-[10.5px] text-slate-700">
                {checkIn.lat.toFixed(6)}, {checkIn.lng.toFixed(6)}
                {typeof checkIn.accuracyMeters === 'number' && (
                  <span className="ml-1.5 text-teal-700">
                    (±{Math.round(checkIn.accuracyMeters)}m)
                  </span>
                )}
              </div>
              <div>
                {t('ម៉ោងទៅដល់៖', 'Arrived:')} {arrivedText}
              </div>
              {checkIn.note && (
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700">
                  {checkIn.note}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1 pt-1">
              <button
                type="button"
                onClick={() => onQuickUpdateGps(checkIn)}
                className="px-2 py-1 text-[10px] font-bold rounded bg-teal-600 hover:bg-teal-500 text-white cursor-pointer"
              >
                {t('អាប់ដេត GPS ទីនេះ', 'Update GPS')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onEditPin(checkIn);
                  onCloseInfo();
                }}
                className="px-2 py-1 text-[10px] font-semibold rounded bg-amber-500 hover:bg-amber-400 text-black cursor-pointer"
              >
                {t('កែ PIN', 'Edit')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemovePin(checkIn.id);
                  onCloseInfo();
                }}
                className="px-2 py-1 text-[10px] font-semibold rounded bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                {t('លុប', 'Remove')}
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface DraftArrivalPinMarkerProps {
  lat: number;
  lng: number;
  lang: AppSettings['languageMode'];
  onDragEnd: (lat: number, lng: number) => void;
}

function DraftArrivalPinMarker({ lat, lng, lang, onDragEnd }: DraftArrivalPinMarkerProps) {
  const t = (km: string, en: string) => tr(lang, km, en);
  return (
    <AdvancedMarker
      position={{ lat, lng }}
      draggable={true}
      zIndex={90}
      title={t('ទីតាំង PIN កំពុងកំណត់ (អាចទាញផ្លាស់ទីបាន)', 'Draft Branch PIN (drag to adjust)')}
      onDragEnd={(ev) => {
        if (ev.latLng) {
          onDragEnd(ev.latLng.lat(), ev.latLng.lng());
        }
      }}
    >
      <Pin
        background="#F43F5E"
        borderColor="#881337"
        glyphColor="#FFFFFF"
        glyphText="●"
        scale={1.25}
      />
    </AdvancedMarker>
  );
}

export default function MissionMapView({
  missions,
  languageMode,
  theme = 'dark',
  onViewMission,
  onViewExpenseSummary,
  onCreateMission,
  onUpdateBranchCheckIns,
}: MissionMapViewProps) {
  void theme;
  const t = (km: string, en: string) => tr(languageMode, km, en);

  const [statusFilter, setStatusFilter] = useState<'all' | MissionStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedMissionId, setFocusedMissionId] = useState<string | null>(
    () => missions.find((m) => m.destinations.length > 0)?.id || missions[0]?.id || null
  );
  const [openInfoProvinceEn, setOpenInfoProvinceEn] = useState<string | null>(null);
  const [openCheckInId, setOpenCheckInId] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Branch Arrival PIN state
  const [isPinPanelOpen, setIsPinPanelOpen] = useState(false);
  const [isMapPickMode, setIsMapPickMode] = useState(false);
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [pinBranchName, setPinBranchName] = useState('');
  const [pinProvince, setPinProvince] = useState('');
  const [pinDistrict, setPinDistrict] = useState('');
  const [pinNote, setPinNote] = useState('');
  const [pinLat, setPinLat] = useState<string>('');
  const [pinLng, setPinLng] = useState<string>('');
  const [pinAccuracy, setPinAccuracy] = useState<number | undefined>(undefined);
  const [pinSource, setPinSource] = useState<'gps' | 'map' | 'manual'>('gps');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [pinFeedback, setPinFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [panTarget, setPanTarget] = useState<ViewportPanTarget | null>(null);

  const filteredMissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return missions.filter((m) => {
      const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.destinations.some((d) => {
          const enName = formatProvinceName(d, 'en').toLowerCase();
          return d.toLowerCase().includes(q) || enName.includes(q);
        }) ||
        m.members.some((mem) => mem.name.toLowerCase().includes(q)) ||
        (m.branchCheckIns || []).some((pin) =>
          pin.branchName.toLowerCase().includes(q)
        )
      );
    });
  }, [missions, statusFilter, searchQuery]);

  const focusedMission = useMemo(() => {
    return (
      filteredMissions.find((m) => m.id === focusedMissionId) ||
      filteredMissions.find((m) => m.destinations.length > 0) ||
      filteredMissions[0] ||
      null
    );
  }, [filteredMissions, focusedMissionId]);

  const panToCoordinates = (lat: number, lng: number, zoom = 15) => {
    setPanTarget({ lat, lng, zoom, nonce: Date.now() });
  };

  // Reset PIN form defaults when switching focused mission
  useEffect(() => {
    setEditingPinId(null);
    setPinFeedback(null);
    setOpenCheckInId(null);
    setIsMapPickMode(false);
    if (focusedMission) {
      const defaultProv = focusedMission.destinations?.[0] || '';
      const defaultDist = defaultProv
        ? focusedMission.destinationDistricts?.[defaultProv]?.[0] || ''
        : '';
      setPinProvince(defaultProv);
      setPinDistrict(defaultDist);
      setPinBranchName('');
      setPinNote('');
      setPinLat('');
      setPinLng('');
      setPinAccuracy(undefined);
    }
  }, [focusedMission?.id]);

  // Build plain dictionary of provinceNameEn -> { province, missions }
  // (Avoiding JS Map constructor per framework guidelines)
  const provinceBuckets = useMemo(() => {
    const buckets: Record<
      string,
      { province: CambodiaProvince; missions: MissionOrder[] }
    > = {};

    filteredMissions.forEach((mission) => {
      const seenInMission: Record<string, boolean> = {};
      mission.destinations.forEach((dest) => {
        const prov = findProvinceByName(dest);
        if (!prov) return;
        if (seenInMission[prov.nameEn]) return;
        seenInMission[prov.nameEn] = true;

        if (!buckets[prov.nameEn]) {
          buckets[prov.nameEn] = { province: prov, missions: [] };
        }
        buckets[prov.nameEn].missions.push(mission);
      });
    });

    if (
      focusedMission &&
      focusedMission.destinations.length > 0 &&
      !buckets[PHNOM_PENH_HUB.nameEn]
    ) {
      buckets[PHNOM_PENH_HUB.nameEn] = {
        province: PHNOM_PENH_HUB,
        missions: [],
      };
    }

    return Object.values(buckets);
  }, [filteredMissions, focusedMission]);

  const focusedProvinceNamesEn = useMemo(() => {
    const setObj: Record<string, boolean> = {};
    if (!focusedMission) return setObj;
    focusedMission.destinations.forEach((d) => {
      const p = findProvinceByName(d);
      if (p) setObj[p.nameEn] = true;
    });
    return setObj;
  }, [focusedMission]);

  const focusedRouteStops: RouteStopPoint[] = useMemo(() => {
    if (!focusedMission || focusedMission.destinations.length === 0) return [];
    const destProvs = focusedMission.destinations
      .map((d) => findProvinceByName(d))
      .filter((p): p is CambodiaProvince => Boolean(p));

    if (destProvs.length === 0) return [];
    const startsInPhnomPenh = destProvs[0].nameEn === PHNOM_PENH_HUB.nameEn;
    const stops = startsInPhnomPenh ? destProvs : [PHNOM_PENH_HUB, ...destProvs];
    if (stops.length < 2) return [];

    return stops.map((p) => ({
      nameKh: p.nameKh,
      nameEn: p.nameEn,
      lat: p.lat,
      lng: p.lng,
    }));
  }, [focusedMission]);

  const coveredProvinceCount = provinceBuckets.filter((b) => b.missions.length > 0).length;
  const totalBranchPinsCount = useMemo(
    () => missions.reduce((sum, m) => sum + (m.branchCheckIns?.length || 0), 0),
    [missions]
  );

  const focusedCheckIns = focusedMission?.branchCheckIns || [];
  const parsedDraftLat = Number(pinLat);
  const parsedDraftLng = Number(pinLng);
  const hasValidDraftCoords =
    pinLat.trim() !== '' &&
    pinLng.trim() !== '' &&
    !Number.isNaN(parsedDraftLat) &&
    !Number.isNaN(parsedDraftLng) &&
    parsedDraftLat >= -90 &&
    parsedDraftLat <= 90 &&
    parsedDraftLng >= -180 &&
    parsedDraftLng <= 180;

  const handleCaptureCurrentGps = (existingPinToUpdate?: BranchPinCheckIn) => {
    if (!focusedMission) return;
    if (!navigator.geolocation) {
      setPinFeedback({
        type: 'error',
        message: t(
          'កម្មវិធីរុករកមិនគាំទ្រ GPS ទេ។ សូមចុចលើផែនទី ឬវាយកូអរដោនេដោយផ្ទាល់។',
          'Geolocation is not supported in this browser. Click on the map or enter coordinates manually.'
        ),
      });
      return;
    }

    setGpsLoading(true);
    setPinFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setGpsLoading(false);
        const nearest = findNearestProvince(latitude, longitude);

        if (existingPinToUpdate && onUpdateBranchCheckIns) {
          const updatedList = (focusedMission.branchCheckIns || []).map((item) =>
            item.id === existingPinToUpdate.id
              ? {
                  ...item,
                  lat: Number(latitude.toFixed(6)),
                  lng: Number(longitude.toFixed(6)),
                  accuracyMeters: accuracy ? Math.round(accuracy) : undefined,
                  source: 'gps' as const,
                  arrivedAt: new Date().toISOString(),
                }
              : item
          );
          onUpdateBranchCheckIns(focusedMission.id, updatedList);
          panToCoordinates(latitude, longitude, 16);
          setOpenCheckInId(existingPinToUpdate.id);
          setPinFeedback({
            type: 'success',
            message: t(
              `បានអាប់ដេតទីតាំង GPS សម្រាប់ "${existingPinToUpdate.branchName}" រួចរាល់។`,
              `Updated GPS location PIN for "${existingPinToUpdate.branchName}".`
            ),
          });
          return;
        }

        setIsPinPanelOpen(true);
        setPinLat(latitude.toFixed(6));
        setPinLng(longitude.toFixed(6));
        setPinAccuracy(accuracy ? Math.round(accuracy) : undefined);
        setPinSource('gps');
        if (!pinProvince && nearest) {
          setPinProvince(nearest.nameKh);
        }
        if (!pinBranchName.trim()) {
          const provName = pinProvince || nearest?.nameKh || '';
          const orgName = formatOrgPresetName(focusedMission.organization, languageMode);
          const suggestedProv = provName ? formatProvinceName(provName, languageMode) : '';
          setPinBranchName(
            suggestedProv
              ? `${t('សាខា', 'Branch')} ${suggestedProv}`
              : orgName
          );
        }
        panToCoordinates(latitude, longitude, 16);
        setPinFeedback({
          type: 'success',
          message: t(
            `ចាប់បានទីតាំង GPS បច្ចុប្បន្ន (${latitude.toFixed(5)}, ${longitude.toFixed(5)})។ សូមពិនិត្យឈ្មោះសាខា រួចចុចរក្សាទុក PIN។`,
            `Captured GPS location (${latitude.toFixed(5)}, ${longitude.toFixed(5)}). Confirm the branch name and save PIN.`
          ),
        });
      },
      (err) => {
        setGpsLoading(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? t(
                'សូមអនុញ្ញាតការចូលប្រើទីតាំង (Location Permission) ឬចុចលើផែនទីដើម្បីដាក់ PIN។',
                'Location permission was denied. Allow GPS access or click on the map to place a PIN.'
              )
            : t(
                'មិនអាចចាប់សញ្ញា GPS បានទេ។ សូមសាកល្បងម្តងទៀត ឬចុចលើផែនទី។',
                'Could not capture GPS signal. Try again or click on the map to drop a PIN.'
              );
        setPinFeedback({ type: 'error', message: msg });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleLoadPinForEdit = (checkIn: BranchPinCheckIn) => {
    setIsPinPanelOpen(true);
    setEditingPinId(checkIn.id);
    setPinBranchName(checkIn.branchName);
    setPinProvince(checkIn.province || '');
    setPinDistrict(checkIn.district || '');
    setPinNote(checkIn.note || '');
    setPinLat(checkIn.lat.toFixed(6));
    setPinLng(checkIn.lng.toFixed(6));
    setPinAccuracy(checkIn.accuracyMeters);
    setPinSource(checkIn.source);
    setPinFeedback(null);
    panToCoordinates(checkIn.lat, checkIn.lng, 15);
  };

  const handleRemoveCheckIn = (pinId: string) => {
    if (!focusedMission || !onUpdateBranchCheckIns) return;
    const nextList = (focusedMission.branchCheckIns || []).filter((p) => p.id !== pinId);
    onUpdateBranchCheckIns(focusedMission.id, nextList);
    if (editingPinId === pinId) {
      setEditingPinId(null);
    }
    setPinFeedback({
      type: 'info',
      message: t('បានលុបទីតាំង PIN សាខារួចរាល់។', 'Branch arrival PIN removed.'),
    });
  };

  const handleSaveBranchPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusedMission || !onUpdateBranchCheckIns) return;

    if (!pinBranchName.trim()) {
      setPinFeedback({
        type: 'error',
        message: t('សូមបញ្ចូលឈ្មោះសាខា ឬទីតាំងគោលដៅជាមុនសិន។', 'Please enter the branch or site name first.'),
      });
      return;
    }

    if (!hasValidDraftCoords) {
      setPinFeedback({
        type: 'error',
        message: t(
          'សូមចុច "ប្រើទីតាំង GPS បច្ចុប្បន្ន" ឬចុចលើផែនទីដើម្បីកំណត់កូអរដោនេ PIN។',
          'Capture current GPS or click on the map to set valid PIN coordinates.'
        ),
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const existingList = focusedMission.branchCheckIns || [];
    let nextList: BranchPinCheckIn[];
    let savedId: string;

    if (editingPinId) {
      savedId = editingPinId;
      nextList = existingList.map((item) =>
        item.id === editingPinId
          ? {
              ...item,
              branchName: pinBranchName.trim(),
              province: pinProvince || undefined,
              district: pinDistrict || undefined,
              lat: Number(parsedDraftLat.toFixed(6)),
              lng: Number(parsedDraftLng.toFixed(6)),
              accuracyMeters: pinAccuracy,
              note: pinNote.trim() || undefined,
              source: pinSource,
              arrivedAt: nowIso,
            }
          : item
      );
    } else {
      savedId = crypto.randomUUID();
      const newPin: BranchPinCheckIn = {
        id: savedId,
        branchName: pinBranchName.trim(),
        province: pinProvince || undefined,
        district: pinDistrict || undefined,
        lat: Number(parsedDraftLat.toFixed(6)),
        lng: Number(parsedDraftLng.toFixed(6)),
        accuracyMeters: pinAccuracy,
        note: pinNote.trim() || undefined,
        source: pinSource,
        arrivedAt: nowIso,
      };
      nextList = [newPin, ...existingList];
    }

    onUpdateBranchCheckIns(focusedMission.id, nextList);
    setEditingPinId(null);
    setIsMapPickMode(false);
    setPinBranchName('');
    setPinNote('');
    setPinLat('');
    setPinLng('');
    setPinAccuracy(undefined);
    setOpenCheckInId(savedId);
    panToCoordinates(parsedDraftLat, parsedDraftLng, 15);
    setPinFeedback({
      type: 'success',
      message: t(
        'បានរក្សាទុក និង Update Location PIN ពេលទៅដល់ទីតាំងសាខារួចរាល់!',
        'Branch arrival location PIN updated and saved!'
      ),
    });
  };

  const quickBranchChips = useMemo(() => {
    if (!focusedMission) return [] as string[];
    const chips: string[] = [];
    focusedMission.destinations.forEach((prov) => {
      const pLabel = formatProvinceName(prov, languageMode);
      chips.push(`${t('សាខា', 'Branch')} ${pLabel}`);
      const dists = focusedMission.destinationDistricts?.[prov] || [];
      dists.forEach((d) => {
        chips.push(`${t('សាខា', 'Branch')} ${formatDistrictName(prov, d, languageMode)}`);
      });
    });
    return chips.slice(0, 6);
  }, [focusedMission, languageMode]);

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel rounded-2xl p-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-amber-500 shrink-0" />
            <span>
              {t('ផែនទីប្រតិបត្តិការបេសកកម្ម', 'Mission Operations Map')}
            </span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'តាមដានទីតាំងគោលដៅបេសកកម្ម គណនាផ្លូវ និង Update Location PIN ពេលទៅដល់ទីតាំងសាខា។',
              'Track mission destinations, driving routes, and update branch arrival PINs on site.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="glass-subpanel rounded-xl px-3 py-2 font-mono tabular-nums">
            <span className="text-slate-600 dark:text-slate-400 font-sans mr-1.5">
              {t('បេសកកម្មសរុប:', 'Missions:')}
            </span>
            <span className="text-slate-900 dark:text-white font-bold">{filteredMissions.length}</span>
          </div>
          <div className="glass-subpanel rounded-xl px-3 py-2 font-mono tabular-nums">
            <span className="text-slate-600 dark:text-slate-400 font-sans mr-1.5">
              {t('ខេត្តគ្របដណ្តប់:', 'Provinces:')}
            </span>
            <span className="text-amber-600 dark:text-amber-400 font-bold">
              {coveredProvinceCount} / {CAMBODIA_PROVINCES.length}
            </span>
          </div>
          <div className="glass-subpanel rounded-xl px-3 py-2 font-mono tabular-nums">
            <span className="text-slate-600 dark:text-slate-400 font-sans mr-1.5">
              {t('PIN សាខា:', 'Branch PINs:')}
            </span>
            <span className="text-teal-600 dark:text-teal-400 font-bold">
              {totalBranchPinsCount}
            </span>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between glass-panel rounded-2xl p-3.5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              'ស្វែងរកតាមលេខលិខិត ឈ្មោះបេសកកម្ម ខេត្ត ឬសាខា...',
              'Search by code, title, province, branch, or member...'
            )}
            className="w-full pl-9 pr-3 py-2 text-xs glass-subpanel rounded-xl text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            ['all', 'draft', 'pending', 'approved', 'ongoing', 'completed'] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-bold shadow-[0_4px_12px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'glass-subpanel text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st === 'all'
                ? t('ទាំងអស់', 'All')
                : getMissionStatusLabel(st, languageMode, true)}
            </button>
          ))}
        </div>
      </div>

      {/* Main Map + Mission Selector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Google Map Canvas + Branch PIN Check-In + Route Summary */}
        <div className="xl:col-span-8 space-y-4">
          {GOOGLE_MAPS_API_KEY ? (
            <div className="relative w-full h-[420px] sm:h-[480px] lg:h-[520px] rounded-2xl overflow-hidden glass-panel p-1">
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
                onClick={(ev) => {
                  if (!isMapPickMode || !ev.detail.latLng) return;
                  const { lat, lng } = ev.detail.latLng;
                  setIsPinPanelOpen(true);
                  setPinLat(lat.toFixed(6));
                  setPinLng(lng.toFixed(6));
                  setPinAccuracy(undefined);
                  setPinSource('map');
                  const nearest = findNearestProvince(lat, lng);
                  if (!pinProvince && nearest) {
                    setPinProvince(nearest.nameKh);
                  }
                  setPinFeedback({
                    type: 'info',
                    message: t(
                      `បានជ្រើសទីតាំងលើផែនទី (${lat.toFixed(5)}, ${lng.toFixed(5)})។ អាចទាញ PIN ឬចុចរក្សាទុក។`,
                      `Selected map coordinate (${lat.toFixed(5)}, ${lng.toFixed(5)}). Drag the pin to fine-tune or save.`
                    ),
                  });
                }}
              >
                <MapViewportController target={panTarget} />

                {provinceBuckets.map((bucket) => {
                  const isFocused = Boolean(
                    focusedProvinceNamesEn[bucket.province.nameEn]
                  );
                  const isHub =
                    bucket.province.nameEn === PHNOM_PENH_HUB.nameEn &&
                    focusedRouteStops.length > 0 &&
                    !isFocused;

                  return (
                    <MissionProvincePin
                      key={bucket.province.nameEn}
                      province={bucket.province}
                      missionsAtProvince={bucket.missions}
                      isFocusedStop={isFocused}
                      isHub={isHub}
                      isInfoOpen={openInfoProvinceEn === bucket.province.nameEn}
                      lang={languageMode}
                      onOpenInfo={() => {
                        setOpenCheckInId(null);
                        setOpenInfoProvinceEn(bucket.province.nameEn);
                      }}
                      onCloseInfo={() => setOpenInfoProvinceEn(null)}
                      onSelectMission={(id) => setFocusedMissionId(id)}
                      onViewMission={onViewMission}
                      onViewExpenseSummary={onViewExpenseSummary}
                    />
                  );
                })}

                {focusedCheckIns.map((checkIn) => (
                  <BranchArrivalPinMarker
                    key={checkIn.id}
                    checkIn={checkIn}
                    lang={languageMode}
                    isInfoOpen={openCheckInId === checkIn.id}
                    onOpenInfo={() => {
                      setOpenInfoProvinceEn(null);
                      setOpenCheckInId(checkIn.id);
                    }}
                    onCloseInfo={() => setOpenCheckInId(null)}
                    onQuickUpdateGps={(pin) => handleCaptureCurrentGps(pin)}
                    onEditPin={handleLoadPinForEdit}
                    onRemovePin={handleRemoveCheckIn}
                  />
                ))}

                {hasValidDraftCoords && (
                  <DraftArrivalPinMarker
                    lat={parsedDraftLat}
                    lng={parsedDraftLng}
                    lang={languageMode}
                    onDragEnd={(lat, lng) => {
                      setPinLat(lat.toFixed(6));
                      setPinLng(lng.toFixed(6));
                      setPinSource('map');
                    }}
                  />
                )}

                {focusedRouteStops.length >= 2 && (
                  <MissionRouteOverlay
                    stops={focusedRouteStops}
                    languageMode={languageMode}
                    strokeColor="#F59E0B"
                    fitViewport={true}
                    onRouteResult={(summary, err) => {
                      setRouteSummary(summary);
                      setRouteError(err);
                    }}
                    onLoadingChange={setRouteLoading}
                  />
                )}
              </GoogleMap>

              {/* Floating Pick-on-Map Instruction Banner */}
              {isMapPickMode && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 bg-rose-600 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-lg">
                  <Crosshair className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                  <span>
                    {t(
                      'ចុចលើផែនទីដើម្បីបោះ PIN ទីតាំងសាខា',
                      'Tap anywhere on the map to place the branch PIN'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsMapPickMode(false)}
                    className="ml-1 p-0.5 rounded hover:bg-white/20 cursor-pointer"
                    aria-label={t('បិទ', 'Close')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Legend */}
              <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 glass-tooltip rounded-xl px-3 py-1.5 text-[11px] text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                  {t('គោលដៅបេសកកម្មដែលបានជ្រើស', 'Focused Route')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-600 inline-block" />
                  {t('PIN ទៅដល់សាខា', 'Branch Arrival PIN')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" />
                  {t('គោលដៅបេសកកម្មផ្សេងទៀត', 'Other Destinations')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                  {t('ភ្នំពេញ (ទីស្នាក់ការ)', 'Origin Hub')}
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl glass-panel border-amber-400/40 dark:border-amber-500/25 p-8 text-center space-y-2">
              <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {t(
                  'មិនទាន់មាន Google Maps API Key',
                  'Google Maps API key is not configured'
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t(
                  'សូមបន្ថែម VITE_GOOGLE_MAPS_API_KEY ដើម្បីបង្ហាញផែនទីអន្តរកម្ម។',
                  'Configure VITE_GOOGLE_MAPS_API_KEY to enable the interactive map view.'
                )}
              </p>
            </div>
          )}

          {/* Branch Arrival Location PIN Card */}
          {focusedMission && onUpdateBranchCheckIns && (
            <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <PinIcon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>
                      {t(
                        'បច្ចុប្បន្នភាពទីតាំង PIN ពេលទៅដល់សាខា',
                        'Update Branch Arrival Location PIN'
                      )}
                    </span>
                    {focusedCheckIns.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                        {focusedCheckIns.length}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {t(
                      'កត់ត្រា ឬអាប់ដេតកូអរដោនេ GPS ឬបោះ PIN លើផែនទី ពេលក្រុមការងារទៅដល់ទីតាំងសាខា។',
                      'Capture GPS coordinates or drop a map PIN when arriving at a branch site.'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={gpsLoading}
                    onClick={() => handleCaptureCurrentGps()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-b from-teal-500 to-teal-600 hover:from-teal-400 hover:to-teal-500 text-white shadow-[0_6px_16px_rgba(13,148,136,0.28)] transition cursor-pointer disabled:opacity-60"
                  >
                    {gpsLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {t('ប្រើទីតាំង GPS បច្ចុប្បន្ន', 'Use Current GPS')}
                    </span>
                  </button>

                  {GOOGLE_MAPS_API_KEY && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPinPanelOpen(true);
                        setIsMapPickMode((prev) => !prev);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        isMapPickMode
                          ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40'
                          : 'glass-subpanel text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>
                        {isMapPickMode
                          ? t('បិទការជ្រើសលើផែនទី', 'Cancel Map Pick')
                          : t('បោះ PIN លើផែនទី', 'Drop PIN on Map')}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsPinPanelOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold glass-subpanel text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 transition cursor-pointer"
                  >
                    <span>
                      {isPinPanelOpen
                        ? t('លាក់ទម្រង់', 'Hide Form')
                        : t('បញ្ចូលដោយផ្ទាល់', 'Manual PIN')}
                    </span>
                  </button>
                </div>
              </div>

              {pinFeedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 border ${
                    pinFeedback.type === 'success'
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                      : pinFeedback.type === 'error'
                        ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
                        : 'bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  <span>{pinFeedback.message}</span>
                  <button
                    type="button"
                    onClick={() => setPinFeedback(null)}
                    className="p-0.5 hover:opacity-80 cursor-pointer"
                    aria-label={t('បិទ', 'Close')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Branch Check-In Form */}
              {isPinPanelOpen && (
                <form
                  onSubmit={handleSaveBranchPin}
                  className="glass-subpanel rounded-xl p-4 space-y-3 border-teal-500/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {editingPinId
                        ? t('កែសម្រួលទីតាំង PIN សាខា', 'Edit Branch Location PIN')
                        : t('ព័ត៌មានទីតាំងសាខាថ្មី', 'New Branch Arrival PIN')}
                    </span>
                    {editingPinId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPinId(null);
                          setPinBranchName('');
                          setPinNote('');
                          setPinLat('');
                          setPinLng('');
                        }}
                        className="text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                      >
                        {t('បោះបង់ការកែ', 'Cancel Edit')}
                      </button>
                    )}
                  </div>

                  {quickBranchChips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('ជ្រើសរហ័ស៖', 'Quick fill:')}
                      </span>
                      {quickBranchChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setPinBranchName(chip)}
                          className="px-2 py-0.5 rounded-lg text-[11px] glass-subpanel hover:border-teal-400 text-slate-700 dark:text-slate-200 cursor-pointer transition"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                        {t('ឈ្មោះសាខា / ទីតាំង *', 'Branch / Site Name *')}
                      </label>
                      <input
                        type="text"
                        value={pinBranchName}
                        onChange={(e) => setPinBranchName(e.target.value)}
                        placeholder={t('ឧ. សាខាខេត្តសៀមរាប', 'e.g. Siem Reap Branch')}
                        className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                        {t('ខេត្ត / រាជធានី', 'Province / City')}
                      </label>
                      <select
                        value={pinProvince}
                        onChange={(e) => {
                          setPinProvince(e.target.value);
                          setPinDistrict('');
                        }}
                        className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                      >
                        <option value="" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                          {t('-- ជ្រើសរើសខេត្ត --', '-- Select Province --')}
                        </option>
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
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                        {t('ក្រុង / ស្រុក / ខណ្ឌ', 'District / Khan')}
                      </label>
                      <select
                        value={pinDistrict}
                        onChange={(e) => setPinDistrict(e.target.value)}
                        disabled={!pinProvince}
                        className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 disabled:opacity-50"
                      >
                        <option value="" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                          {pinProvince
                            ? t('-- ជ្រើសរើសស្រុក --', '-- Select District --')
                            : t('ជ្រើសរើសខេត្តមុន', 'Select province first')}
                        </option>
                        {getDistrictsForProvince(pinProvince).map((d) => (
                          <option
                            key={d.nameKh}
                            value={d.nameKh}
                            className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200"
                          >
                            {formatDistrictName(pinProvince, d.nameKh, languageMode, true)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                        {t('រយៈទទឹង (Latitude) *', 'Latitude *')}
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={pinLat}
                        onChange={(e) => {
                          setPinLat(e.target.value);
                          setPinSource('manual');
                        }}
                        placeholder="11.556400"
                        className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                        {t('រយៈបណ្តោយ (Longitude) *', 'Longitude *')}
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={pinLng}
                        onChange={(e) => {
                          setPinLng(e.target.value);
                          setPinSource('manual');
                        }}
                        placeholder="104.928200"
                        className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                        {t('កំណត់សម្គាល់ពេលទៅដល់', 'Arrival Note')}
                      </label>
                      <input
                        type="text"
                        value={pinNote}
                        onChange={(e) => setPinNote(e.target.value)}
                        placeholder={t('ឧ. បានទៅដល់សាខា និងចាប់ផ្តើមការងារ', 'e.g. Arrived on site & checked in')}
                        className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-b from-teal-500 to-teal-600 hover:from-teal-400 hover:to-teal-500 text-white shadow-[0_6px_16px_rgba(13,148,136,0.28)] cursor-pointer transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {editingPinId
                          ? t('រក្សាទុកការកែប្រែ PIN', 'Save PIN Update')
                          : t('រក្សាទុកទីតាំង PIN សាខា', 'Save Branch Arrival PIN')}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {/* Saved Branch Check-Ins List */}
              {focusedCheckIns.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {focusedCheckIns.map((pin) => {
                    const locText = [
                      pin.province ? formatProvinceName(pin.province, languageMode) : '',
                      pin.province && pin.district
                        ? formatDistrictName(pin.province, pin.district, languageMode)
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    const arrivedLabel = (() => {
                      try {
                        return new Date(pin.arrivedAt).toLocaleString(
                          languageMode === 'en' ? 'en-US' : 'km-KH',
                          { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
                        );
                      } catch {
                        return pin.arrivedAt;
                      }
                    })();

                    return (
                      <div
                        key={pin.id}
                        className={`glass-subpanel rounded-xl p-3 space-y-2 border transition ${
                          openCheckInId === pin.id
                            ? 'border-teal-500/60 ring-1 ring-teal-400/40'
                            : 'border-slate-200/70 dark:border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenInfoProvinceEn(null);
                              setOpenCheckInId(pin.id);
                              panToCoordinates(pin.lat, pin.lng, 16);
                            }}
                            className="text-left min-w-0 flex-1 cursor-pointer group"
                          >
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-300 truncate">
                                {pin.branchName}
                              </span>
                            </div>
                            {locText && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                                {locText}
                              </div>
                            )}
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCaptureCurrentGps(pin)}
                              title={t('អាប់ដេតដោយ GPS បច្ចុប្បន្ន', 'Update with current GPS')}
                              className="p-1.5 rounded-lg text-teal-600 dark:text-teal-400 hover:bg-teal-500/15 transition cursor-pointer"
                            >
                              <LocateFixed className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLoadPinForEdit(pin)}
                              title={t('កែប្រែ PIN', 'Edit PIN')}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 hover:bg-amber-500/10 transition cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveCheckIn(pin.id)}
                              title={t('លុប PIN', 'Remove PIN')}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-1 border-t border-slate-200/60 dark:border-white/[0.08]">
                          <span>
                            {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
                            {typeof pin.accuracyMeters === 'number'
                              ? ` (±${pin.accuracyMeters}m)`
                              : ''}
                          </span>
                          <span className="font-sans">{arrivedLabel}</span>
                        </div>
                        {pin.note && (
                          <div className="text-[11px] text-slate-700 dark:text-slate-300 bg-white/50 dark:bg-white/[0.04] rounded-lg px-2.5 py-1.5">
                            {pin.note}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  {t(
                    'មិនទាន់មានទីតាំង PIN សាខាសម្រាប់បេសកកម្មនេះនៅឡើយទេ។ ចុច "ប្រើទីតាំង GPS បច្ចុប្បន្ន" ឬ "បោះ PIN លើផែនទី" ពេលទៅដល់សាខា។',
                    'No branch arrival PINs recorded for this mission yet. Click "Use Current GPS" or "Drop PIN on Map" upon arrival.'
                  )}
                </div>
              )}
            </div>
          )}

          {/* Focused Mission Route Breakdown Card */}
          {focusedMission && (
            <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-amber-600 dark:text-amber-400 font-semibold">
                      {focusedMission.code}
                    </span>
                    <MissionStatusBadge
                      status={focusedMission.status}
                      languageMode={languageMode}
                    />
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1">
                    {focusedMission.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onViewMission(focusedMission.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-800 dark:text-slate-200 transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    {t('លិខិតផ្លូវការ', 'Official Letter')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewExpenseSummary(focusedMission.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 backdrop-blur-md transition cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    {t('សង្ខេបចំណាយ', 'Expense Summary')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="glass-subpanel rounded-xl p-3">
                  <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-amber-500" />
                    {t('ផ្លូវធ្វើដំណើរ', 'Route Path')}
                  </div>
                  <div className="text-slate-900 dark:text-white font-semibold mt-1">
                    {focusedRouteStops.length >= 2
                      ? focusedRouteStops
                          .map((s) => (languageMode === 'en' ? s.nameEn : s.nameKh))
                          .join(' → ')
                      : formatDestinationsList(focusedMission.destinations, languageMode) ||
                        t('គ្មានគោលដៅ', 'No destinations')}
                  </div>
                </div>

                <div className="glass-subpanel rounded-xl p-3">
                  <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <RouteIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    {t('ចម្ងាយផ្លូវសរុប', 'Driving Distance')}
                  </div>
                  <div className="text-slate-900 dark:text-white font-bold font-mono tabular-nums text-sm mt-1">
                    {routeLoading ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 text-xs font-sans">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {t('កំពុងគណនា...', 'Computing...')}
                      </span>
                    ) : routeSummary ? (
                      `${routeSummary.distanceKm.toLocaleString()} ${t('គ.ម', 'km')}`
                    ) : (
                      '—'
                    )}
                  </div>
                </div>

                <div className="glass-subpanel rounded-xl p-3">
                  <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    {t('រយៈពេលបើកបរប្រហែល', 'Est. Driving Time')}
                  </div>
                  <div className="text-slate-900 dark:text-white font-bold font-mono tabular-nums text-sm mt-1">
                    {routeLoading
                      ? '...'
                      : routeSummary
                        ? formatDurationCompact(routeSummary.durationMinutes, languageMode)
                        : '—'}
                  </div>
                </div>
              </div>

              {routeError && (
                <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/15 backdrop-blur-md border border-rose-400/35 rounded-xl px-3 py-2">
                  {routeError}
                </div>
              )}

              {routeSummary && routeSummary.legs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('កំណាត់ផ្លូវតាមដំណាក់កាល៖', 'Route Legs Breakdown:')}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {routeSummary.legs.map((leg, i) => (
                      <div
                        key={`${leg.fromEn}-${leg.toEn}-${i}`}
                        className="flex items-center justify-between gap-2 glass-subpanel rounded-xl px-3 py-2 text-xs"
                      >
                        <span className="text-slate-800 dark:text-slate-200 truncate">
                          {i + 1}.{' '}
                          {languageMode === 'en'
                            ? `${leg.fromEn} → ${leg.toEn}`
                            : `${leg.fromKh} → ${leg.toKh}`}
                        </span>
                        <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400 shrink-0 font-semibold">
                          {leg.distanceKm} {t('គ.ម', 'km')} ·{' '}
                          {formatDurationCompact(leg.durationMinutes, languageMode)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Mission Selector List */}
        <div className="xl:col-span-4 glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('ជ្រើសរើសបេសកកម្មដើម្បីមើលផ្លូវ', 'Select Mission Route')}
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {filteredMissions.length}
            </span>
          </div>

          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {filteredMissions.map((mission) => {
              const isSelected = focusedMission?.id === mission.id;
              const pinCount = mission.branchCheckIns?.length || 0;
              return (
                <button
                  key={mission.id}
                  type="button"
                  onClick={() => setFocusedMissionId(mission.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-amber-500/15 backdrop-blur-md border-amber-500/70 ring-1 ring-amber-400/50 shadow-[0_6px_18px_rgba(245,158,11,0.16)]'
                      : 'glass-subpanel hover:bg-white/80 dark:hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-semibold text-amber-600 dark:text-amber-400 truncate">
                      {mission.code}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {pinCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          {pinCount}
                        </span>
                      )}
                      <MissionStatusBadge
                        status={mission.status}
                        languageMode={languageMode}
                        compact
                      />
                    </div>
                  </div>

                  <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                    {mission.title}
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {mission.destinations.length > 0 ? (
                      mission.destinations.map((dest) => (
                        <span
                          key={dest}
                          className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-lg glass-subpanel text-slate-700 dark:text-slate-300"
                        >
                          <MapPin className="w-2.5 h-2.5 text-amber-500 dark:text-amber-400" />
                          {formatProvinceName(dest, languageMode)}
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] text-slate-500 italic">
                        {t('មិនទាន់មានគោលដៅ', 'No destinations')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-white/10">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="w-3 h-3" />
                      {mission.startDate}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Users className="w-3 h-3" />
                      {mission.members.length}
                    </span>
                  </div>
                </button>
              );
            })}

            {filteredMissions.length === 0 && (
              <div className="py-10 text-center space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'មិនមានបេសកកម្មត្រូវនឹងលក្ខខណ្ឌស្វែងរកទេ។',
                    'No missions match your filter.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={onCreateMission}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black shadow-[0_6px_18px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
                >
                  {t('បង្កើតបេសកកម្មថ្មី', 'Create New Mission')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
