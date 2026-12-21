import * as Location from 'expo-location';
import { Linking, Share } from 'react-native';

import {
  buildEmergencyLocationShareText,
  buildNearestHospitalMapUrl,
  getCurrentCoordinates,
  openNearestHospital,
  shareEmergencyLocation,
} from './location';

beforeEach(() => {
  jest.clearAllMocks();
});

test('buildNearestHospitalMapUrl builds Android geo and iOS Apple Maps URLs with and without coords', () => {
  expect(buildNearestHospitalMapUrl({ latitude: 21.0285, longitude: 105.8542 }, 'android')).toContain(
    'geo:21.0285,105.8542?q=',
  );
  expect(buildNearestHospitalMapUrl(undefined, 'android')).toContain('geo:0,0?q=');
  expect(buildNearestHospitalMapUrl({ latitude: 21.0285, longitude: 105.8542 }, 'ios')).toContain(
    'http://maps.apple.com/?q=',
  );
  expect(buildNearestHospitalMapUrl(undefined, 'ios')).toContain('http://maps.apple.com/?q=');
});

test('getCurrentCoordinates returns denied when permission is refused', async () => {
  (Location.getForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
  expect(await getCurrentCoordinates()).toEqual({ status: 'denied' });
});

test('openNearestHospital uses coordinates when available and falls back when denied', async () => {
  const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);
  expect(await openNearestHospital()).toEqual({ opened: true, usedFallback: false });
  expect(openSpy).toHaveBeenCalled();

  (Location.getForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
  openSpy.mockResolvedValueOnce(undefined);
  expect(await openNearestHospital()).toEqual({ opened: true, usedFallback: true });
});

test('shareEmergencyLocation formats Google Maps link and shares via native sheet', async () => {
  const shareSpy = jest.spyOn(Share, 'share').mockResolvedValueOnce({ action: 'sharedAction', activityType: undefined });
  const res = await shareEmergencyLocation();
  expect(res).toEqual({ shared: true });
  expect(shareSpy).toHaveBeenCalledWith(
    expect.objectContaining({
      message: buildEmergencyLocationShareText({ latitude: 21.0285, longitude: 105.8542 }),
    }),
  );
});
