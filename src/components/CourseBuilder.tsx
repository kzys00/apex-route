import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import LPkg from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Layers,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { build3DTrackData } from '../game/geo3d';
import {
  COURSE_PRESET_CITIES,
  fetchOsrmRoute,
  searchPlaceOrCode,
  type PlaceSearchResult,
} from '../game/mapRouting';
import { fetchOverpassCityData } from '../game/overpassCity';
import type { LatLng, RaceMode, TrackData3D } from '../game/types';
import { AudioControls } from './AudioControls';

type TileStyleId = 'dark' | 'osm';

interface CourseBuilderProps {
  initialMode: RaceMode;
  initialLaps: number;
  onBack: () => void;
  onCourseConfirmed: (track: TrackData3D) => void;
}

const TILE_CONFIGS: Record<
  TileStyleId,
  { url: string; attribution: string; label: string; className?: string }
> = {
  dark: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    label: 'ダーク地図',
    className: 'apex-dark-tiles',
  },
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    label: '標準マップ',
  },
};

function getLeaflet(): typeof LPkg {
  if (typeof window !== 'undefined') {
    const winL = (window as unknown as { L?: typeof LPkg }).L;
    if (winL && typeof winL.map === 'function') return winL;
  }
  return LPkg;
}

export function CourseBuilder({
  initialMode,
  initialLaps,
  onBack,
  onCourseConfirmed,
}: CourseBuilderProps) {
  // Always starts completely clear (0 markers, 0 routes)
  const [mode, setMode] = useState<RaceMode>(initialMode);
  const [laps, setLaps] = useState<number>(Math.max(1, Math.min(5, initialLaps || 3)));
  const [tileStyle, setTileStyle] = useState<TileStyleId>('dark');
  const [waypoints, setWaypoints] = useState<LatLng[]>([]);
  const [rawCoords, setRawCoords] = useState<LatLng[]>([]);
  const [cityId, setCityId] = useState<string>(COURSE_PRESET_CITIES[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [buildingCityBusy, setBuildingCityBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    '地図上をクリックしてスタート地点とゴール/チェックポイントを配置してください'
  );

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LPkg.Map | null>(null);
  const tileLayerRef = useRef<LPkg.TileLayer | null>(null);
  const routeLayerGroupRef = useRef<LPkg.LayerGroup | null>(null);
  const markerLayerGroupRef = useRef<LPkg.LayerGroup | null>(null);
  const routeRequestSeqRef = useRef(0);
  const modeRef = useRef<RaceMode>(mode);
  modeRef.current = mode;

  // Compute road-following route via OSRM public API (or straight-line fallback)
  const recomputeRoute = useCallback(async (pts: LatLng[], nextMode: RaceMode) => {
    const seq = ++routeRequestSeqRef.current;
    if (pts.length < 2) {
      setRawCoords([]);
      setRoutingBusy(false);
      return;
    }
    setRoutingBusy(true);
    setStatusMessage('道路ルートを検索中 (OSRM)...');

    const res = await fetchOsrmRoute(pts, nextMode);
    if (seq !== routeRequestSeqRef.current) return;

    setRawCoords(res.coords);
    setRoutingBusy(false);
    if (res.source === 'osrm') {
      setStatusMessage(
        nextMode === 'circuit'
          ? '実際の道路に沿った周回コースを生成しました (OSRM)'
          : '実際の道路に沿った区間コースを生成しました (OSRM)'
      );
    } else {
      setStatusMessage('OSRM接続混雑のため、クリック地点を結ぶ直線補間コースを生成しました');
    }
  }, []);

  const addWaypoint = useCallback(
    (pt: LatLng) => {
      setSearchResults([]);
      setWaypoints((prev) => {
        const next = [...prev, pt];
        void recomputeRoute(next, modeRef.current);
        return next;
      });
    },
    [recomputeRoute]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const L = getLeaflet();
    const startCenter = COURSE_PRESET_CITIES[0];
    const map = L.map(container, {
      center: [startCenter.lat, startCenter.lng],
      zoom: 16,
      zoomControl: false,
    });
    L.control.zoom({ position: 'topright' }).addTo(map);

    const cfg = TILE_CONFIGS.dark;
    const tileLayer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
      className: cfg.className ?? '',
    }).addTo(map);

    const routeGroup = L.layerGroup().addTo(map);
    const markerGroup = L.layerGroup().addTo(map);

    map.on('click', (ev: LPkg.LeafletMouseEvent) => {
      addWaypoint({ lat: ev.latlng.lat, lng: ev.latlng.lng });
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    routeLayerGroupRef.current = routeGroup;
    markerLayerGroupRef.current = markerGroup;

    // Ensure crisp sizing after flex layout settles
    const rafId = window.requestAnimationFrame(() => map.invalidateSize());

    return () => {
      window.cancelAnimationFrame(rafId);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routeLayerGroupRef.current = null;
      markerLayerGroupRef.current = null;
    };
  }, [addWaypoint]);

  // Switch Leaflet Tile Layer cleanly between CartoDB Dark Matter and OpenStreetMap
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const L = getLeaflet();
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = TILE_CONFIGS[tileStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
      className: cfg.className ?? '',
    }).addTo(map);
  }, [tileStyle]);

  // Render two-layer course polyline (semi-transparent outer road + dashed centerline) & markers
  useEffect(() => {
    const routeGroup = routeLayerGroupRef.current;
    const markerGroup = markerLayerGroupRef.current;
    if (!routeGroup || !markerGroup) return;

    const L = getLeaflet();
    routeGroup.clearLayers();
    markerGroup.clearLayers();

    if (rawCoords.length >= 2) {
      const latLngs: Array<[number, number]> = rawCoords.map((p) => [p.lat, p.lng]);

      // Layer 1: Wide semi-transparent road width
      L.polyline(latLngs, {
        color: '#38bdf8',
        weight: 14,
        opacity: 0.52,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(routeGroup);

      // Layer 2: Crisp dashed yellow centerline
      L.polyline(latLngs, {
        color: '#fef08a',
        weight: 3,
        opacity: 0.95,
        dashArray: '10 10',
        lineCap: 'round',
      }).addTo(routeGroup);
    }

    waypoints.forEach((wp, idx) => {
      const isStart = idx === 0;
      const isGoal = mode === 'sprint' && idx === waypoints.length - 1 && waypoints.length > 1;
      const label = isStart ? 'S' : isGoal ? 'G' : String(idx);
      const bg = isStart ? '#22c55e' : isGoal ? '#f43f5e' : '#f59e0b';

      const icon = L.divIcon({
        className: 'apex-wp-icon',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};border:2.5px solid #070b12;color:#070b12;font-weight:900;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.55);">${label}</div>`,
      });

      L.marker([wp.lat, wp.lng], { icon }).addTo(markerGroup);
    });
  }, [mode, rawCoords, waypoints]);

  const handleUndo = () => {
    setWaypoints((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.slice(0, -1);
      if (next.length < 2) {
        routeRequestSeqRef.current += 1;
        setRawCoords([]);
        setRoutingBusy(false);
        setStatusMessage('地図上をクリックして2点以上配置してください');
      } else {
        void recomputeRoute(next, mode);
      }
      return next;
    });
  };

  const handleClear = () => {
    routeRequestSeqRef.current += 1;
    setWaypoints([]);
    setRawCoords([]);
    setRoutingBusy(false);
    setStatusMessage('クリアしました。スタート地点からクリックして配置してください');
  };

  const handleModeSwitch = (nextMode: RaceMode) => {
    setMode(nextMode);
    if (waypoints.length >= 2) {
      void recomputeRoute(waypoints, nextMode);
    }
  };

  const jumpMapTo = (lat: number, lng: number, label: string) => {
    if (mapRef.current) {
      mapRef.current.setView([lat, lng], 16, { animate: true });
    }
    setStatusMessage(`「${label}」に移動しました`);
  };

  const handleCityJump = (id: string) => {
    setCityId(id);
    setSearchResults([]);
    const spot = COURSE_PRESET_CITIES.find((c) => c.id === id);
    if (!spot) return;
    jumpMapTo(spot.lat, spot.lng, spot.name);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setSearching(true);
    setStatusMessage(`「${q}」を検索中...`);
    const results = await searchPlaceOrCode(q);
    setSearching(false);

    if (results.length === 0) {
      setSearchResults([]);
      setStatusMessage(
        `「${q}」が見つかりませんでした。都市名・住所・Plusコード（例: 8Q7XMQJ8+FX）をお試しください`
      );
      return;
    }

    setSearchResults(results.length > 1 ? results : []);
    const top = results[0];
    jumpMapTo(top.lat, top.lng, top.name);
  };

  // Build 3D Track preview from OSRM / fallback route
  const previewTrack = useMemo(() => {
    if (waypoints.length < 2 || rawCoords.length < 2) return null;
    const built = build3DTrackData({
      waypoints,
      rawCoords,
      mode,
      totalLaps: mode === 'circuit' ? laps : 1,
    });
    return built.totalLengthM >= 20 ? built : null;
  }, [laps, mode, rawCoords, waypoints]);

  const canProceed = Boolean(previewTrack) && !routingBusy && !buildingCityBusy;

  const handleConfirm = async () => {
    if (!previewTrack || routingBusy || buildingCityBusy) return;
    setBuildingCityBusy(true);
    setStatusMessage('周辺の実際の3D建物データを取得中 (Overpass API)...');
    const cityData = await fetchOverpassCityData(previewTrack, 5000);
    setBuildingCityBusy(false);
    onCourseConfirmed({ ...previewTrack, cityData });
  };

  return (
    <div className="relative w-full h-full flex flex-col bg-[#070b12] text-slate-100 overflow-hidden">
      {/* Top Bar */}
      <header className="z-[500] relative flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 px-4 sm:px-5 py-2.5 border-b border-white/10 bg-[#0a101d]">
        <div className="flex items-center gap-2.5 min-w-0 shrink">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 bg-[#060a13] hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer whitespace-nowrap shrink-0 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>タイトルへ</span>
          </button>
          <div className="min-w-0">
            <h2 className="font-racing text-base sm:text-lg font-black text-white leading-tight whitespace-nowrap">
              コース作成
            </h2>
            <p className="text-[11px] text-slate-400 truncate max-w-[260px] 2xl:max-w-[340px]">
              {statusMessage}
            </p>
          </div>
          <div className="hidden md:block shrink-0 ml-1">
            <AudioControls compact />
          </div>
        </div>

        {/* Mode Switcher + Circuit Lap Count (1-5) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-xl bg-[#050811] p-1 border border-white/10">
            <button
              type="button"
              onClick={() => handleModeSwitch('sprint')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'sprint'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              区間レース
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('circuit')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'circuit'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              周回レース
            </button>
          </div>

          {mode === 'circuit' && (
            <div className="flex items-center gap-0.5 rounded-xl bg-[#050811] p-1 border border-white/10 shrink-0">
              <span className="px-1.5 text-[11px] font-bold text-slate-400 whitespace-nowrap">
                周回
              </span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLaps(n)}
                  className={`px-2 py-1 rounded-md font-mono-num text-xs font-black transition cursor-pointer ${
                    laps === n
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* City Preset + Place / PlusCode Search */}
        <div className="relative flex items-center gap-1.5 shrink-0">
          <select
            aria-label="エリア選択"
            value={cityId}
            onChange={(e) => handleCityJump(e.target.value)}
            className="rounded-lg border border-white/12 bg-[#050811] px-2 py-2 text-xs font-bold text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            {COURSE_PRESET_CITIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <form onSubmit={handleSearch} className="flex items-center gap-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="都市・駅名・住所・Plusコード"
              aria-label="場所を検索"
              className="w-44 rounded-lg border border-white/12 bg-[#050811] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching}
              aria-label="検索"
              className="p-2 rounded-lg border border-white/12 bg-[#0c1320] hover:bg-white/10 text-slate-200 cursor-pointer disabled:opacity-50"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          {/* Multi-candidate search dropdown */}
          {searchResults.length > 0 && (
            <div className="absolute right-0 top-full mt-2 w-80 max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-[#0a101d] shadow-2xl z-[600] p-1.5">
              {searchResults.map((item, idx) => (
                <button
                  key={`${item.lat}-${item.lng}-${idx}`}
                  type="button"
                  onClick={() => {
                    jumpMapTo(item.lat, item.lng, item.name);
                    setSearchResults([]);
                  }}
                  className="w-full text-left flex items-start gap-2 px-3 py-2 rounded-lg hover:bg-white/10 text-xs text-slate-200 transition cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{item.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Main Leaflet Interactive Map Container */}
      <div className="relative flex-1 w-full overflow-hidden">
        <div
          ref={mapContainerRef}
          data-testid="course-leaflet-map"
          className="w-full h-full z-10"
        />

        {/* Map Tile Layer Switcher (CartoDB Dark Matter / OpenStreetMap) */}
        <div className="absolute top-4 left-4 z-[450] flex items-center gap-1 rounded-xl border border-white/14 bg-[#0a101d]/95 p-1 shadow-xl">
          <Layers className="w-3.5 h-3.5 text-sky-400 ml-2 mr-1 shrink-0" />
          <button
            type="button"
            onClick={() => setTileStyle('dark')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
              tileStyle === 'dark'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            ダーク地図
          </button>
          <button
            type="button"
            onClick={() => setTileStyle('osm')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
              tileStyle === 'osm'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            標準マップ
          </button>
        </div>

        {/* Instruction Overlay (bottom-left) */}
        <div className="absolute bottom-4 left-4 z-[450] rounded-xl border border-white/12 bg-[#0a101d]/95 px-4 py-2.5 text-xs text-slate-200 flex items-center gap-3 shadow-xl pointer-events-none">
          <Compass className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="flex items-center gap-2">
            <span>
              <strong className="text-white">クリック</strong>で地点追加（{waypoints.length}点）
            </span>
            {previewTrack && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400 font-mono-num font-bold">
                  全長 {Math.round(previewTrack.totalLengthM)}m
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Action Footer */}
      <footer className="z-30 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-white/10 bg-[#0a101d]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={waypoints.length === 0 || routingBusy}
            onClick={handleUndo}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/12 bg-[#050811] hover:bg-white/10 disabled:opacity-40 text-xs font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-4 h-4" />
            <span>1つ戻す</span>
          </button>
          <button
            type="button"
            disabled={waypoints.length === 0 || routingBusy}
            onClick={handleClear}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/12 bg-[#050811] hover:bg-rose-950/60 disabled:opacity-40 text-xs font-bold text-rose-300 cursor-pointer disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" />
            <span>全クリア</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!canProceed}
          onClick={handleConfirm}
          className={`flex items-center gap-2 px-6 py-3 rounded-xl font-black text-sm transition whitespace-nowrap ${
            canProceed
              ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 shadow-lg cursor-pointer'
              : 'bg-slate-700 text-slate-400 border border-white/10 shadow-none cursor-not-allowed'
          }`}
        >
          <Navigation className="w-4 h-4" />
          <span>
            {buildingCityBusy
              ? '3D街並み構築中...'
              : routingBusy
                ? 'ルート計算中...'
                : '次へ：レース設定'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </footer>
    </div>
  );
}
