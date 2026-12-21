import * as Location from 'expo-location';
import { Linking, Platform, Share } from 'react-native';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export type LocationResult =
  | { status: 'ok'; coords: Coordinates }
  | { status: 'denied' }
  | { status: 'unavailable' };

export async function getCurrentCoordinates(timeoutMs = 5000): Promise<LocationResult> {
  try {
    const existing = await Location.getForegroundPermissionsAsync();
    let granted = existing.granted;
    if (!granted) {
      const requested = await Location.requestForegroundPermissionsAsync();
      granted = requested.granted;
    }
    if (!granted) return { status: 'denied' };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>(resolve => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    try {
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        timeout,
      ]);
      if (!position) return { status: 'unavailable' };
      const { latitude, longitude } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return { status: 'unavailable' };
      }
      return { status: 'ok', coords: { latitude, longitude } };
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return { status: 'unavailable' };
  }
}

export function buildNearestHospitalMapUrl(
  coords?: Coordinates,
  os: string = Platform.OS,
): string {
  const query = encodeURIComponent('bệnh viện gần nhất');
  if (os === 'ios') {
    return coords
      ? `http://maps.apple.com/?q=${query}&ll=${coords.latitude},${coords.longitude}`
      : `http://maps.apple.com/?q=${query}`;
  }
  return coords
    ? `geo:${coords.latitude},${coords.longitude}?q=${query}`
    : `geo:0,0?q=${query}`;
}

export function buildEmergencyLocationShareText(coords: Coordinates): string {
  const lat = coords.latitude.toFixed(6);
  const lng = coords.longitude.toFixed(6);
  return `Cần hỗ trợ y tế khẩn cấp. Vị trí hiện tại của tôi: https://maps.google.com/?q=${lat},${lng} (${lat}, ${lng})`;
}

export async function openNearestHospital(): Promise<{ opened: boolean; usedFallback: boolean }> {
  const loc = await getCurrentCoordinates(5000);
  const coords = loc.status === 'ok' ? loc.coords : undefined;
  const url = buildNearestHospitalMapUrl(coords);
  try {
    await Linking.openURL(url);
    return { opened: true, usedFallback: !coords };
  } catch {
    const webUrl = coords
      ? `https://maps.google.com/?q=${encodeURIComponent('bệnh viện gần nhất')}&ll=${coords.latitude},${coords.longitude}`
      : `https://maps.google.com/?q=${encodeURIComponent('bệnh viện gần nhất')}`;
    try {
      await Linking.openURL(webUrl);
      return { opened: true, usedFallback: true };
    } catch {
      return { opened: false, usedFallback: true };
    }
  }
}

export async function shareEmergencyLocation(): Promise<{
  shared: boolean;
  reason?: 'denied' | 'unavailable';
}> {
  const loc = await getCurrentCoordinates(5000);
  if (loc.status !== 'ok') {
    return { shared: false, reason: loc.status };
  }
  try {
    await Share.share({
      title: 'Vị trí khẩn cấp',
      message: buildEmergencyLocationShareText(loc.coords),
    });
    return { shared: true };
  } catch {
    return { shared: false, reason: 'unavailable' };
  }
}
