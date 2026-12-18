import type { LatLng, PlaceHint, RaceMode } from './types';

export type GoogleMapsLoadState = 'idle' | 'loading' | 'ready' | 'error';

declare global {
  interface Window {
    __apexMapsCallback?: () => void;
    gm_authFailure?: () => void;
  }
}

let loadedKey = '';
let loadPromise: Promise<void> | null = null;

export function isGoogleMapsReady(): boolean {
  return typeof window !== 'undefined' && Boolean(window.google?.maps?.Map);
}

/**
 * Dynamically load Google Maps JavaScript API (libraries=geometry,places) with an explicit user-provided key.
 */
export function loadGoogleMapsScript(apiKey: string): Promise<void> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return Promise.reject(new Error('APIキーが入力されていません'));
  }

  if (isGoogleMapsReady() && loadedKey === cleanKey) {
    return Promise.resolve();
  }

  if (loadPromise && loadedKey === cleanKey) {
    return loadPromise;
  }

  loadedKey = cleanKey;
  loadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById('google-maps-sdk-script');
    if (existing) existing.remove();

    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Google Maps APIの読み込みがタイムアウトしました'));
      }
    }, 10000);

    window.gm_authFailure = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timeout);
        reject(new Error('Google Maps APIキーの認証に失敗しました（キーまたは請求設定をご確認ください）'));
      }
    };

    window.__apexMapsCallback = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timeout);
        resolve();
      }
    };

    const script = document.createElement('script');
    script.id = 'google-maps-sdk-script';
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      cleanKey
    )}&libraries=geometry,places&callback=__apexMapsCallback`;
    script.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timeout);
        reject(new Error('Google Maps スクリプトの読み込みに失敗しました'));
      }
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}

/**
 * Compute real road route via Google Maps DirectionsService (travelMode: DRIVING).
 */
export async function computeGoogleDirections(
  waypoints: LatLng[],
  mode: RaceMode
): Promise<LatLng[]> {
  if (!isGoogleMapsReady()) {
    throw new Error('Google Maps SDK が読み込まれていません');
  }
  if (waypoints.length < 2) {
    throw new Error('2点以上のポイントが必要です');
  }

  const g = window.google.maps;
  const service = new g.DirectionsService();
  const origin = waypoints[0];
  const destination = mode === 'circuit' ? waypoints[0] : waypoints[waypoints.length - 1];
  const middle =
    mode === 'circuit'
      ? waypoints.slice(1).map((p) => ({ location: p, stopover: true }))
      : waypoints.slice(1, -1).map((p) => ({ location: p, stopover: true }));

  return new Promise<LatLng[]>((resolve, reject) => {
    service.route(
      {
        origin,
        destination,
        waypoints: middle,
        travelMode: g.TravelMode.DRIVING,
        optimizeWaypoints: false,
      },
      (result: google.maps.DirectionsResult | null, status: google.maps.DirectionsStatus) => {
        if (status !== g.DirectionsStatus.OK || !result?.routes?.[0]) {
          reject(new Error(`Directions API エラー: ${status}`));
          return;
        }
        const route = result.routes[0];
        const coords: LatLng[] = [];
        for (const leg of route.legs) {
          for (const step of leg.steps) {
            for (const pt of step.path) {
              coords.push({ lat: pt.lat(), lng: pt.lng() });
            }
          }
        }
        if (coords.length < 2 && route.overview_path) {
          for (const pt of route.overview_path) {
            coords.push({ lat: pt.lat(), lng: pt.lng() });
          }
        }
        resolve(coords);
      }
    );
  });
}

/**
 * Query nearby buildings/places from Google Places Service (when map instance is available)
 * to enrich 3D roadside building generation.
 */
export async function fetchNearbyPlacesFor3D(
  map: google.maps.Map,
  center: LatLng
): Promise<Array<{ name: string; lat: number; lng: number; kind: PlaceHint['kind'] }>> {
  if (!isGoogleMapsReady() || !window.google.maps.places?.PlacesService) {
    return [];
  }
  return new Promise((resolve) => {
    try {
      const service = new window.google.maps.places.PlacesService(map);
      service.nearbySearch(
        {
          location: center,
          radius: 450,
          type: 'establishment',
        },
        (results, status) => {
          if (status !== window.google.maps.places.PlacesServiceStatus.OK || !results) {
            resolve([]);
            return;
          }
          const hints = results.slice(0, 18).flatMap((r) => {
            const loc = r.geometry?.location;
            if (!loc || !r.name) return [];
            const types = r.types ?? [];
            const kind: PlaceHint['kind'] = types.includes('park')
              ? 'park'
              : types.includes('store') || types.includes('shopping_mall')
                ? 'shop'
                : 'office';
            return [{ name: r.name, lat: loc.lat(), lng: loc.lng(), kind }];
          });
          resolve(hints);
        }
      );
    } catch {
      resolve([]);
    }
  });
}
