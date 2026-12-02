import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** App 上传的图片是 data URI，落盘后只保留 /uploads/... 相对路径 */
const IMAGE_DATA_URL = /^data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/;

const EXTENSIONS: Record<string, string> = {
  png: 'png',
  jpeg: 'jpg',
  jpg: 'jpg',
  webp: 'webp',
  gif: 'gif',
  heic: 'heic',
  heif: 'heif',
};

function safeFolder(folder: string): string {
  return folder
    .split('/')
    .map((part) => part.replace(/[^a-zA-Z0-9._-]/g, ''))
    .filter(Boolean)
    .join('/');
}

/** 把单张 data URI 写入 uploads 目录，返回相对访问路径；普通地址原样返回 */
export async function storeImageDataUrl(value: string, folder: string): Promise<string> {
  const match = IMAGE_DATA_URL.exec(value.trim());
  if (!match) return value;

  const extension = EXTENSIONS[match[1].toLowerCase()] ?? 'jpg';
  const directory = safeFolder(folder);
  const name = `${Date.now()}-${randomUUID().slice(0, 8)}.${extension}`;
  const target = join(process.cwd(), 'uploads', directory);
  await mkdir(target, { recursive: true });
  await writeFile(join(target, name), Buffer.from(match[2], 'base64'));
  return `/uploads/${directory}/${name}`;
}

export async function storeImages(values: string[], folder: string): Promise<string[]> {
  return Promise.all(values.map((value) => storeImageDataUrl(value, folder)));
}

/**
 * 递归处理接口入参中的图片 data URI（师傅上传的照片会分散在
 * photos / oldPartPhotos / files 等字段），统一换成相对路径。
 */
export async function storeImagesDeep<T>(value: T, folder: string): Promise<T> {
  if (typeof value === 'string') {
    return (await storeImageDataUrl(value, folder)) as T;
  }
  if (Array.isArray(value)) {
    return (await Promise.all(value.map((item) => storeImagesDeep(item, folder)))) as T;
  }
  if (value && typeof value === 'object') {
    const entries = await Promise.all(
      Object.entries(value as Record<string, unknown>).map(
        async ([key, item]) => [key, await storeImagesDeep(item, folder)] as const,
      ),
    );
    return Object.fromEntries(entries) as T;
  }
  return value;
}
