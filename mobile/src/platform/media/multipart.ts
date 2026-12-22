import { File } from 'expo-file-system';

export type MultipartFileInput = {
  uri: string;
  name: string;
  type: string;
};

/**
 * Builds a FormData file part compatible with both Expo SDK 58's default `expo/fetch`
 * (which requires `bytes()` alongside `name` and `type`) and React Native's legacy
 * XHR/fetch FormData (which reads `uri`, `name`, and `type`).
 */
export function createMultipartFile({ uri, name, type }: MultipartFileInput): Blob {
  return {
    uri,
    name,
    type,
    bytes: () => new File(uri).bytes(),
  } as unknown as Blob;
}
