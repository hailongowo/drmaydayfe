import { Linking } from 'react-native';
import { dialTarget } from './index';

export async function openDialer(phone: string) {
  const target = dialTarget(phone);
  if (!target) return false;
  try {
    await Linking.openURL(target);
    return true;
  } catch { return false; }
}
