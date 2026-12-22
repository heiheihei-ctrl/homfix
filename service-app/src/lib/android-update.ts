import { Platform } from 'react-native';

export interface DownloadProgress {
  written: number;
  total: number;
}

export async function downloadAndroidUpdate(
  url: string,
  onProgress: (progress: DownloadProgress) => void,
): Promise<string> {
  if (Platform.OS !== 'android' || new URL(url).protocol !== 'https:') {
    throw new Error('An HTTPS Android update is required.');
  }

  const fs = await import('expo-file-system/legacy');
  if (!fs.cacheDirectory) throw new Error('Update cache is unavailable.');
  const uri = fs.cacheDirectory + 'homfix-update.apk';
  await fs.deleteAsync(uri, { idempotent: true });

  try {
    const job = fs.createDownloadResumable(url, uri, {}, (progress) => {
      onProgress({
        written: progress.totalBytesWritten,
        total: progress.totalBytesExpectedToWrite,
      });
    });
    const result = await job.downloadAsync();
    if (!result || result.status < 200 || result.status >= 300) {
      throw new Error('APK download failed.');
    }
    const signature = await fs.readAsStringAsync(result.uri, {
      encoding: fs.EncodingType.Base64,
      position: 0,
      length: 4,
    });
    if (signature !== 'UEsDBA==') throw new Error('Update link did not return an APK.');
    return result.uri;
  } catch (error) {
    await fs.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
    throw error;
  }
}

export class ApkIntegrityError extends Error {}

async function matchesDigest(uri: string, sha256: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/i.test(sha256)) return false;
  const { File } = await import('expo-file-system');
  const file = new File(uri);
  const digest = await file.digest('SHA-256').catch(() => null);
  return digest === sha256.toLowerCase();
}

export async function installAndroidUpdate(uri: string, sha256?: string): Promise<void> {
  // When supplied, recheck the digest on every install, including installer retries.
  if (Platform.OS !== 'android' || (sha256 !== undefined && !(await matchesDigest(uri, sha256)))) {
    const fs = await import('expo-file-system/legacy');
    await fs.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
    throw new ApkIntegrityError('APK integrity check failed.');
  }
  const [fs, intent] = await Promise.all([
    import('expo-file-system/legacy'),
    import('expo-intent-launcher'),
  ]);
  const data = await fs.getContentUriAsync(uri);
  await intent.startActivityAsync('android.intent.action.VIEW', {
    data,
    type: 'application/vnd.android.package-archive',
    flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
  });
}
