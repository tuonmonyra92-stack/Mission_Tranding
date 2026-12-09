/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  GMP_ATTRIBUTION_IDS,
  dispatchGmpQuotaExceeded,
  isQuotaExceededError,
} from '../utils/mapsConfig';
import { LanguageMode, tr } from '../utils/i18n';

export interface RouteStopPoint {
  nameKh: string;
  nameEn: string;
  lat: number;
  lng: number;
}

export interface ComputedRouteLegSummary {
  fromKh: string;
  fromEn: string;
  toKh: string;
  toEn: string;
  distanceKm: number;
  durationMinutes: number;
}

export interface ComputedRouteSummary {
  distanceKm: number;
  durationMinutes: number;
  legs: ComputedRouteLegSummary[];
}

interface MissionRouteOverlayProps {
  stops: RouteStopPoint[];
  languageMode?: LanguageMode;
  strokeColor?: string;
  fitViewport?: boolean;
  onRouteResult?: (summary: ComputedRouteSummary | null, errorMsg: string | null) => void;
  onLoadingChange?: (loading: boolean) => void;
}

export default function MissionRouteOverlay({
  stops,
  languageMode = 'bilingual',
  strokeColor = '#F59E0B',
  fitViewport = true,
  onRouteResult,
  onLoadingChange,
}: MissionRouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  const stopsSignature = stops.map((s) => `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join('|');

  useEffect(() => {
    // Cleanup previous polylines before computing a new route
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!map || !routesLib || stops.length < 2) {
      onLoadingChange?.(false);
      onRouteResult?.(null, null);
      return;
    }

    let cancelled = false;
    onLoadingChange?.(true);

    const originStop = stops[0];
    const destinationStop = stops[stops.length - 1];
    const intermediateStops = stops.slice(1, -1);

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin: { lat: originStop.lat, lng: originStop.lng },
      destination: { lat: destinationStop.lat, lng: destinationStop.lng },
      ...(intermediateStops.length > 0
        ? {
            intermediates: intermediateStops.map((s) => ({
              location: { lat: s.lat, lng: s.lng },
            })),
          }
        : {}),
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
    };

    routesLib.Route.computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        onLoadingChange?.(false);

        if (!routes || routes.length === 0) {
          onRouteResult?.(
            null,
            tr(
              languageMode,
              'រកមិនឃើញផ្លូវបើកបររវាងខេត្តដែលបានជ្រើសរើសទេ។',
              'No driving route found between selected provinces.'
            )
          );
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (fitViewport && primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        const rawLegs = primaryRoute.legs || [];
        const legSummaries: ComputedRouteLegSummary[] = rawLegs.map((leg, idx) => {
          const fromStop = stops[idx] || originStop;
          const toStop = stops[idx + 1] || destinationStop;
          return {
            fromKh: fromStop.nameKh,
            fromEn: fromStop.nameEn,
            toKh: toStop.nameKh,
            toEn: toStop.nameEn,
            distanceKm: Math.round(((leg.distanceMeters ?? 0) / 1000) * 10) / 10,
            durationMinutes: Math.round((leg.durationMillis ?? 0) / 60000),
          };
        });

        const totalDistanceKm =
          Math.round(((primaryRoute.distanceMeters ?? 0) / 1000) * 10) / 10;
        const totalDurationMinutes = Math.round((primaryRoute.durationMillis ?? 0) / 60000);

        onRouteResult?.(
          {
            distanceKm: totalDistanceKm,
            durationMinutes: totalDurationMinutes,
            legs: legSummaries,
          },
          null
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onLoadingChange?.(false);
        if (isQuotaExceededError(err)) {
          dispatchGmpQuotaExceeded();
        }
        const fallbackMsg = tr(
          languageMode,
          'មិនអាចគណនាផ្លូវធ្វើដំណើរបានទេនៅពេលនេះ។',
          'Unable to compute route at this time.'
        );
        const message =
          languageMode === 'en' && err instanceof Error ? err.message : fallbackMsg;
        onRouteResult?.(null, message);
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, routesLib, stopsSignature, strokeColor, fitViewport, languageMode]);

  return null;
}
