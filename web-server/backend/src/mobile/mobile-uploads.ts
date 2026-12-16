import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_COUNT = 6;
const privateDirectory = () => join(process.cwd(), 'private-credentials');
const PRIVATE_REF = /^private:([a-f0-9-]{36}\.(jpeg|png|webp))$/;

function image(value: string) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_BYTES / 3) * 4 + 32) {
    throw new BadRequestException('Image must be at most 5 MB.');
  }
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new BadRequestException('Upload a JPEG, PNG or WebP image.');
  const format = match[1] === 'jpg' ? 'jpeg' : match[1];
  const bytes = Buffer.from(match[2], 'base64');
  const valid = format === 'png' ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    : format === 'jpeg' ? bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
    : bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';
  if (!valid || bytes.length > MAX_BYTES || bytes.toString('base64') !== match[2]) {
    throw new BadRequestException('Invalid image data.');
  }
  return { bytes, name: randomUUID() + '.' + format };
}

export async function storeImageDataUrl(value: string, folder: string): Promise<string> {
  return (await storeImages([value], folder))[0];
}

export async function storeImages(values: string[], folder: string): Promise<string[]> {
  if (values.length > MAX_COUNT) throw new BadRequestException('Upload at most six photos at once.');
  const directory = folder.split('/').filter(part => /^[a-zA-Z0-9_-]+$/.test(part)).join('/');
  return writeImages(values, join(process.cwd(), 'uploads', directory), '/uploads/' + directory + '/');
}

async function writeImages(values: string[], target: string, prefix: string) {
  if (!values.length) return [];
  const images = values.map(image);
  await mkdir(target, { recursive: true, mode: 0o700 });
  const saved: string[] = [];
  try {
    for (const { bytes, name } of images) {
      await writeFile(join(target, name), bytes, { flag: 'wx', mode: 0o600 });
      saved.push(name);
    }
    return saved.map(name => prefix + name);
  } catch (error) {
    await Promise.allSettled(saved.map(name => unlink(join(target, name))));
    throw error;
  }
}

// Never expose credential images via the static uploads mount.
export async function withPrivateImages<T>(values: string[], save: (refs: string[]) => Promise<T>) {
  if (!values.length || values.length > MAX_COUNT) throw new BadRequestException('Upload one to six images.');
  const refs = await writeImages(values, privateDirectory(), 'private:');
  try {
    return await save(refs);
  } catch (error) {
    await Promise.allSettled(refs.map(ref => unlink(join(privateDirectory(), ref.slice(8)))));
    throw error;
  }
}

export async function readPrivateImage(ref: string) {
  const match = PRIVATE_REF.exec(ref);
  if (!match) throw new NotFoundException();
  const bytes = await readFile(join(privateDirectory(), match[1])).catch(() => { throw new NotFoundException(); });
  return { bytes, type: 'image/' + match[2] };
}

/** Only image fields are uploads. Free text, actions and catalog IDs stay unchanged. */
export async function storeImagesDeep<T>(value: T, folder: string, existing: string[] = []): Promise<T> {
  const fields: { parent: Record<string, unknown>; key: string; count: number }[] = [];
  const images: string[] = [];
  function collect(item: unknown) {
    if (!item || typeof item !== 'object') return;
    for (const [key, entry] of Object.entries(item)) {
      if (['photos', 'files', 'oldPartPhotos', 'afterPhotos'].includes(key)) {
        if (!Array.isArray(entry) || entry.length > MAX_COUNT || entry.some(v => typeof v !== 'string')) {
          throw new BadRequestException('Invalid photo list.');
        }
        fields.push({ parent: item as Record<string, unknown>, key, count: entry.length });
        images.push(...entry);
      } else collect(entry);
    }
  }
  const copy = structuredClone(value);
  collect(copy);
  if (images.length > MAX_COUNT) throw new BadRequestException('Upload at most six photos at once.');
  const reusable = new Set(existing.filter(path => path.startsWith('/uploads/' + folder + '/')));
  const uploaded = await storeImages(images.filter(path => !reusable.has(path)), folder);
  const paths = images.map(path => reusable.has(path) ? path : uploaded.shift()!);
  for (const { parent, key, count } of fields) parent[key] = paths.splice(0, count);
  return copy;
}
