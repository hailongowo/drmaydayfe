import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { AttachmentsError, MAX_BATCH_FILES } from './contracts';
import type { MediaPickerPort } from './contracts';

export const nativeMediaPicker: MediaPickerPort = {
  async pick(mode) {
    if (mode === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      throw new AttachmentsError('forbidden');
    }
    const result = mode === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX_BATCH_FILES, quality: 0.9,
      });
    if (result.canceled) return [];
    return result.assets.map(asset => {
      const file = new File(asset.uri);
      return {
        localId: randomUUID(), fileName: asset.fileName ?? file.name,
        mimeType: asset.mimeType ?? file.type, sizeBytes: asset.fileSize ?? file.size,
        readable: file.exists, uri: asset.uri,
      };
    });
  },
};
