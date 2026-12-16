export const MAX_FIX_AGE_MS = 15_000;
export const CHECKIN_ACCURACY_METERS = 100;
export const PROVIDER_SWITCH_MS = 7_000;
const CHECKIN_TIMEOUT_MS = 25_000;

export type LocationIssue =
  'insecure' | 'denied' | 'deniedSettings' | 'approximate' | 'servicesOff' | 'noFix';

interface Position {
  timestamp: number;
  coords: { latitude: number; longitude: number; accuracy: number | null };
}

type Watch = (
  onPosition: (position: Position) => void,
  onIssue: (issue: LocationIssue) => void,
  onReady: () => void,
) => () => void;

type Result =
  | { location: { latitude: number; longitude: number; accuracy: number }; issue?: never }
  | { location?: never; issue: LocationIssue | 'cancelled' };

export function preciseFix({ timestamp, coords }: Position) {
  const age = Date.now() - timestamp;
  const { latitude, longitude, accuracy } = coords;
  if (
    !Number.isFinite(age) ||
    age < 0 ||
    age > MAX_FIX_AGE_MS ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    accuracy == null ||
    !Number.isFinite(accuracy) ||
    accuracy <= 0 ||
    accuracy > CHECKIN_ACCURACY_METERS
  )
    return null;
  return { latitude, longitude, accuracy };
}

export function waitForCheckinFix(watch: Watch, signal: AbortSignal): Promise<Result> {
  return new Promise((resolve) => {
    let stop: (() => void) | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let done = false;

    function finish(result: Result) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      stop?.();
      resolve(result);
    }

    function cancel() {
      finish({ issue: 'cancelled' });
    }

    // Time spent answering a permission prompt is not time spent waiting for GPS.
    function startDeadline() {
      if (done || timeout !== undefined) return;
      timeout = setTimeout(() => finish({ issue: 'noFix' }), CHECKIN_TIMEOUT_MS);
    }

    if (signal.aborted) return cancel();
    signal.addEventListener('abort', cancel);
    stop = watch(
      (position) => {
        const location = preciseFix(position);
        if (location) finish({ location });
      },
      (issue) => {
        // A temporary provider failure triggers a retry inside the location watcher.
        if (issue === 'noFix') startDeadline();
        else finish({ issue });
      },
      startDeadline,
    );
    if (done) stop();
  });
}
