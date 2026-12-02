import { useEffect, useRef, useState } from 'react';
import type { Order } from '@/api/modules';

type Coordinates = [number, number];
type Marker = { on(event: 'click', listener: () => void): void };
type Map = {
  add(markers: Marker[]): void;
  remove(markers: Marker[]): void;
  on(event: 'complete' | 'error', listener: () => void): void;
  setZoomAndCenter(zoom: number, center: Coordinates): void;
  zoomIn(): void;
  zoomOut(): void;
  destroy(): void;
};
type Amap = {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => Map;
  Marker: new (options: { position: Coordinates; content: HTMLElement; anchor: string }) => Marker;
};

const browser = window as Window & { AMap?: Amap; _AMapSecurityConfig?: { serviceHost: string } };
const key = import.meta.env.VITE_AMAP_WORLD_MAP_ENABLED !== 'false'
  ? import.meta.env.VITE_AMAP_KEY
  : undefined;
const loadTimeout = 12_000;
const initialCenter: Coordinates = [101.6869, 3.139];
const initialZoom = 10;
let scriptLoad: Promise<Amap> | undefined;

function loadAmap(): Promise<Amap> {
  if (scriptLoad) return scriptLoad;
  scriptLoad = new Promise<Amap>((resolve, reject) => {
    browser._AMapSecurityConfig = { serviceHost: `${location.origin}/_AMapService` };
    const script = document.createElement('script');
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('AMap JS API could not be loaded'));
    };
    const timeout = window.setTimeout(fail, loadTimeout);
    script.onerror = fail;
    script.onload = () => {
      if (!browser.AMap) return fail();
      window.clearTimeout(timeout);
      resolve(browser.AMap);
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    scriptLoad = undefined;
    throw error;
  });
  return scriptLoad;
}

type Controls = { zoomIn(): void; zoomOut(): void; reset(): void };
type Props = {
  markers: { value: Coordinates; order: Order; itemStyle: { color: string } }[];
  onSelect(order: Order): void;
  onControls(controls: Controls | null): void;
};

export default function AmapOrderMap({ markers, onSelect, onControls }: Props): JSX.Element | null {
  const container = useRef<HTMLDivElement>(null);
  const liveMap = useRef<Map | null>(null);
  const [active, setActive] = useState<{ map: Map; api: Amap } | null>(null);

  useEffect(() => {
    if (!key || !container.current) return;
    const element = container.current;
    let disposed = false;
    let timeout: number | undefined;
    const stop = () => {
      window.clearTimeout(timeout);
      onControls(null);
      const instance = liveMap.current;
      liveMap.current = null;
      instance?.destroy();
    };
    const fail = () => {
      if (disposed) return;
      setActive(null);
      stop();
    };

    void loadAmap().then((api) => {
      if (disposed) return;
      const instance = new api.Map(element, {
        viewMode: '2D',
        center: initialCenter,
        zoom: initialZoom,
        showOversea: true,
        languageCode: 'en',
      });
      liveMap.current = instance;
      const reset = () => instance.setZoomAndCenter(initialZoom, initialCenter);
      timeout = window.setTimeout(fail, loadTimeout);
      instance.on('error', fail);
      instance.on('complete', () => {
        if (disposed || liveMap.current !== instance) return;
        window.clearTimeout(timeout);
        reset();
        setActive({ map: instance, api });
        onControls({ zoomIn: () => instance.zoomIn(), zoomOut: () => instance.zoomOut(), reset });
      });
    }).catch(fail);

    return () => {
      disposed = true;
      stop();
    };
  }, [onControls]);

  useEffect(() => {
    if (!active || liveMap.current !== active.map || !markers.length) return;
    const { map, api } = active;
    const overlays = markers.map(({ value, order, itemStyle }) => {
      const dot = document.createElement('div');
      dot.title = order.orderNo;
      Object.assign(dot.style, {
        width: '12px', height: '12px', borderRadius: '50%', background: itemStyle.color,
        border: '2px solid white', boxShadow: '0 0 6px #0005', cursor: 'pointer',
      });
      const marker = new api.Marker({ position: value, content: dot, anchor: 'center' });
      marker.on('click', () => onSelect(order));
      return marker;
    });
    map.add(overlays);
    return () => {
      if (liveMap.current === map) map.remove(overlays);
    };
  }, [active, markers, onSelect]);

  if (!key) return null;
  return (
    <div ref={container} style={{
      position: 'absolute', inset: 0, borderRadius: 8, overflow: 'hidden',
      visibility: active ? 'visible' : 'hidden',
    }} />
  );
}
