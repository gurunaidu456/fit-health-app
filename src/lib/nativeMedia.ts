import { Capacitor } from '@capacitor/core';
import {
  Camera,
  CameraErrorCode,
  EncodingType,
  MediaTypeSelection,
} from '@capacitor/camera';

export interface CapturedPhotoData {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function getErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return '';
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return '';
}

/**
 * Loads a photo URI / webPath returned by Capacitor Camera into a canvas,
 * resizes it to fit within maxDimension, and outputs compressed JPEG base64
 * so food & body uploads stay safely below the server's 6 MB limit.
 */
async function compressWebPathToJpeg(
  webPath: string,
  maxDimension = 1024,
  quality = 0.82
): Promise<CapturedPhotoData> {
  const response = await fetch(webPath);
  if (!response.ok) {
    throw new Error('Could not read the selected photo from your device.');
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);

  try {
    return await new Promise<CapturedPhotoData>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () =>
        reject(new Error('Selected photo could not be decoded as an image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing is unavailable on this device.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const base64 = dataUrl.split(',')[1] || '';
        if (!base64) {
          reject(new Error('Processed image data was empty.'));
          return;
        }
        resolve({ dataUrl, base64, mimeType });
      };
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Captures a photo using the native Android camera or picks one from the gallery
 * using @capacitor/camera v8+. Returns `null` when the user cancels cleanly.
 */
export async function pickNativePhoto(
  source: 'camera' | 'gallery',
  maxDimension = 1024,
  quality = 82
): Promise<CapturedPhotoData | null> {
  try {
    if (source === 'camera') {
      const status = await Camera.checkPermissions();
      if (status.camera === 'denied') {
        const requested = await Camera.requestPermissions({ permissions: ['camera'] });
        if (requested.camera === 'denied') {
          throw new Error(
            'Camera permission is denied. Please allow Camera access for FIT in Android Settings > Apps > FIT > Permissions.'
          );
        }
      }

      const photo = await Camera.takePhoto({
        quality: Math.round(quality * 100),
        targetWidth: maxDimension,
        targetHeight: maxDimension,
        correctOrientation: true,
        encodingType: EncodingType.JPEG,
        saveToGallery: false,
      });

      if (!photo.webPath) {
        if (photo.thumbnail) {
          const dataUrl = photo.thumbnail.startsWith('data:')
            ? photo.thumbnail
            : `data:image/jpeg;base64,${photo.thumbnail}`;
          return {
            dataUrl,
            base64: dataUrl.split(',')[1] || '',
            mimeType: 'image/jpeg',
          };
        }
        throw new Error('No image was returned from the camera.');
      }

      return await compressWebPathToJpeg(photo.webPath, maxDimension, quality);
    }

    // Gallery selection (uses Android system Photo Picker on Android 13+ or storage permission on older devices)
    const status = await Camera.checkPermissions();
    if (status.photos === 'denied') {
      const requested = await Camera.requestPermissions({ permissions: ['photos'] });
      if (requested.photos === 'denied') {
        throw new Error(
          'Photo gallery permission is denied. Please allow Photos access for FIT in Android Settings > Apps > FIT > Permissions.'
        );
      }
    }

    const picked = await Camera.chooseFromGallery({
      mediaType: MediaTypeSelection.Photo,
      allowMultipleSelection: false,
      quality: Math.round(quality * 100),
      targetWidth: maxDimension,
      targetHeight: maxDimension,
      correctOrientation: true,
    });

    const first = picked.results?.[0];
    if (!first) return null;

    if (!first.webPath) {
      if (first.thumbnail) {
        const dataUrl = first.thumbnail.startsWith('data:')
          ? first.thumbnail
          : `data:image/jpeg;base64,${first.thumbnail}`;
        return {
          dataUrl,
          base64: dataUrl.split(',')[1] || '',
          mimeType: 'image/jpeg',
        };
      }
      throw new Error('Selected photo could not be opened.');
    }

    return await compressWebPathToJpeg(first.webPath, maxDimension, quality);
  } catch (err) {
    const code = getErrorCode(err);
    const msg = getErrorMessage(err).toLowerCase();

    if (
      code === CameraErrorCode.TakePhotoCancelled ||
      code === CameraErrorCode.ChooseMediaCancelled ||
      msg.includes('cancel')
    ) {
      return null;
    }

    if (code === CameraErrorCode.CameraPermissionDenied) {
      throw new Error(
        'Camera permission is required. Enable Camera access in Android Settings > Apps > FIT > Permissions.'
      );
    }

    if (code === CameraErrorCode.GalleryPermissionDenied) {
      throw new Error(
        'Photo gallery permission is required. Enable Photos access in Android Settings > Apps > FIT > Permissions.'
      );
    }

    if (code === CameraErrorCode.NoCameraAvailable) {
      throw new Error(
        'No camera was found on this device. Please use Upload / Gallery instead.'
      );
    }

    throw err instanceof Error ? err : new Error('Unable to access camera or gallery.');
  }
}
