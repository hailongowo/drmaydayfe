import { href } from '@/navigation/routes';

// No external destination has been approved, even for a warm authenticated app.
export function redirectSystemPath(_event: { path: string; initial: boolean }) {
  return href('T');
}
