type Point = [number, number];
type Marker = { setPosition(point: Point): void };
type MapView = {
  add(marker: Marker): void;
  remove(marker: Marker): void;
  setFitView(markers: Marker[]): void;
};
type AMapApi = {
  Map: new (element: string, options: object) => MapView;
  Marker: new (options: { position: Point; content: HTMLElement; anchor: string }) => Marker;
};

const page = window as Window & {
  AMap?: AMapApi;
  _AMapSecurityConfig?: { serviceHost: string };
};
let points: { technician: Point; destination: Point | null } | undefined;
let map: MapView | undefined;
let technician: Marker | undefined;
let destination: Marker | undefined;

function validPoint(value: unknown): value is Point {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    Math.abs(value[0]) <= 180 &&
    typeof value[1] === 'number' &&
    Math.abs(value[1]) <= 90
  );
}

function createPin(
  api: AMapApi,
  view: MapView,
  position: Point,
  kind: 'technician' | 'destination',
) {
  const content = document.createElement('div');
  content.className = 'pin ' + kind;
  const marker = new api.Marker({ position, content, anchor: 'center' });
  view.add(marker);
  return marker;
}

function renderPositions() {
  const api = page.AMap;
  if (!api || !points) return;
  let fit = !map;
  map ??= new api.Map('map', {
    viewMode: '2D',
    zoom: 16,
    center: points.technician,
    dragEnable: true,
    touchZoom: true,
  });

  technician ??= createPin(api, map, points.technician, 'technician');
  technician.setPosition(points.technician);
  if (points.destination) {
    fit ||= !destination;
    destination ??= createPin(api, map, points.destination, 'destination');
    destination.setPosition(points.destination);
  } else if (destination) {
    map.remove(destination);
    destination = undefined;
  }
  if (fit && destination) map.setFitView([technician, destination]);
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent && event.source !== window) return;
  const data = event.data;
  if (data?.type !== 'homfix-arrival-points' || !validPoint(data.technician)) return;
  points = {
    technician: data.technician,
    destination: validPoint(data.destination) ? data.destination : null,
  };
  renderPositions();
});

const key = import.meta.env.VITE_AMAP_KEY;
if (key) {
  page._AMapSecurityConfig = { serviceHost: location.origin + '/_AMapService' };
  const script = document.createElement('script');
  script.src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(key);
  script.onload = renderPositions;
  document.head.append(script);
}
