import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';

import { photoPlan, type PhotoPurpose } from './photo-upload-policy';

export async function prepareUploadPhoto(
  { uri, width, height }: ImagePickerAsset,
  purpose?: PhotoPurpose,
): Promise<string> {
  const plan = photoPlan(width, height, purpose);
  const context = ImageManipulator.manipulate(uri);
  try {
    if (plan.resize) context.resize(plan.resize);
    const image = await context.renderAsync();
    try {
      const encode = async (compress: number) => {
        const result = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
        if (result.uri.startsWith('blob:')) URL.revokeObjectURL(result.uri);
        const { base64 } = result;
        if (!base64) throw new Error('Unable to encode photo');
        return base64;
      };
      const first = await encode(plan.quality);
      const encoded = first.length * 0.75 > plan.targetBytes ? await encode(plan.retryQuality) : first;
      return 'data:image/jpeg;base64,' + encoded;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}
