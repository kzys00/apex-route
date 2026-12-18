declare namespace google {
  namespace maps {
    enum TravelMode {
      DRIVING = 'DRIVING',
    }
    enum DirectionsStatus {
      OK = 'OK',
    }
    interface LatLngLiteral {
      lat: number;
      lng: number;
    }
    class LatLng {
      constructor(lat: number, lng: number);
      lat(): number;
      lng(): number;
    }
    class Map {
      constructor(mapDiv: HTMLElement, opts?: Record<string, unknown>);
      setCenter(latLng: LatLngLiteral | LatLng): void;
      setZoom(zoom: number): void;
      panTo(latLng: LatLngLiteral): void;
      addListener(eventName: string, handler: (e: { latLng?: LatLng }) => void): { remove(): void };
    }
    class Polyline {
      constructor(opts?: Record<string, unknown>);
      setMap(map: Map | null): void;
      setPath(path: LatLngLiteral[]): void;
    }
    class Marker {
      constructor(opts?: Record<string, unknown>);
      setMap(map: Map | null): void;
    }
    interface MapTypeStyle {
      featureType?: string;
      elementType?: string;
      stylers: Array<Record<string, unknown>>;
    }
    interface MapMouseEvent {
      latLng?: LatLng;
    }
    namespace event {
      function removeListener(listener: { remove(): void }): void;
    }
    class Geocoder {
      geocode(
        request: { address: string },
        callback: (
          results: Array<{ geometry?: { location?: LatLng } }> | null,
          status: string
        ) => void
      ): void;
    }
    interface DirectionsResult {
      routes: Array<{
        overview_path?: LatLng[];
        legs: Array<{
          steps: Array<{
            path: LatLng[];
          }>;
        }>;
      }>;
    }
    class DirectionsService {
      route(
        request: Record<string, unknown>,
        callback: (result: DirectionsResult | null, status: DirectionsStatus) => void
      ): void;
    }
    namespace places {
      enum PlacesServiceStatus {
        OK = 'OK',
      }
      class PlacesService {
        constructor(attrContainer: Map | HTMLElement);
        nearbySearch(
          request: Record<string, unknown>,
          callback: (
            results: Array<{
              name?: string;
              types?: string[];
              geometry?: { location?: LatLng };
            }> | null,
            status: PlacesServiceStatus
          ) => void
        ): void;
      }
      class Autocomplete {
        constructor(input: HTMLInputElement, opts?: Record<string, unknown>);
        addListener(eventName: string, handler: () => void): { remove(): void };
        getPlace(): { geometry?: { location?: LatLng }; name?: string };
      }
    }
  }
}

interface Window {
  google: typeof google;
}
