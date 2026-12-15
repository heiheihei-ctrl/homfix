import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';

// Keep fine print on identity cards and policies legible without uploading camera originals.
const MAX_EDGE = 1920;
const TARGET_BYTES = 480 * 1024;

export async function prepareUploadPhoto({ uri, width, height }: ImagePickerAsset): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  try {
    if (Math.max(width, height) > MAX_EDGE) {
      context.resize(width >= height ? { width: MAX_EDGE } : { height: MAX_EDGE });
    }
    const image = await context.renderAsync();
    try {
      const encode = async (compress: number) => {
        const result = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
        if (result.uri.startsWith('blob:')) URL.revokeObjectURL(result.uri);
        const { base64 } = result;
        if (!base64) throw new Error('Unable to encode photo');
        return base64;
      };
      const first = await encode(0.8);
      const encoded = first.length * 0.75 > TARGET_BYTES ? await encode(0.66) : first;
      return 'data:image/jpeg;base64,' + encoded;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}
