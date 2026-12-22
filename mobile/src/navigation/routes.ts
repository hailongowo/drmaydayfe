import type { Href } from 'expo-router';

export type RouteParams = { T: undefined; L: undefined; R: undefined; F: undefined; HOME: undefined; J: undefined; H: undefined; N: undefined; A: undefined };
const routes = {
  T: '/', L: '/login', R: '/register', F: '/recovery', HOME: '/(home)/home', J: '/(home)/diary', H: '/(home)/history', N: '/(home)/notifications', A: '/(home)/account'
} as const satisfies Record<keyof RouteParams, Href>;

export function href(id: keyof RouteParams) { return routes[id]; }
