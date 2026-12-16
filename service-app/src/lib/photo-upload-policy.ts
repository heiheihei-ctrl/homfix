export type PhotoPurpose = 'checkin' | 'standard';

export function photoPlan(width: number, height: number, purpose: PhotoPurpose = 'standard') {
  const checkin = purpose === 'checkin';
  const maxEdge = checkin ? 1280 : 1920;
  const resize = Math.max(width, height) <= maxEdge
    ? undefined
    : width >= height ? { width: maxEdge } : { height: maxEdge };
  // Only on-site photos use the smaller preset. Documents need legible fine print.
  return checkin
    ? { resize, quality: 0.72, targetBytes: 180 * 1024, retryQuality: 0.58 }
    : { resize, quality: 0.8, targetBytes: 480 * 1024, retryQuality: 0.66 };
}

export function checkinProgress(preparing: boolean, saving: boolean, fraction?: number) {
  if (preparing) return { busy: true, key: 'checkin.preparing' };
  if (!saving) return { busy: false, key: 'actions.checkin' };
  if (fraction === undefined || !Number.isFinite(fraction) || fraction <= 0) {
    return { busy: true, key: 'checkin.uploading' };
  }
  if (fraction >= 1) return { busy: true, key: 'checkin.saving' };
  return { busy: true, key: 'checkin.uploadPercent', percent: Math.floor(fraction * 100) };
}
