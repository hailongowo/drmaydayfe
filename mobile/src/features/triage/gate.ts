import { randomUUID } from 'expo-crypto';

import { RequestError } from '@/core/http/contracts/decode';
import { openDialer } from '@/platform/dialer/open';
import { approvedPack, keys, Pack, samePack, validatedPack } from './api/config';
import { attach, Attempt, Client, Saved, recordPress, submit } from './api/screening';

type State = {
  generation?: number;
  selected: string[];
  none: boolean;
  started?: number;
  warning: boolean;
  overlay: boolean;
  consent?: boolean;
  dialing?: boolean;
  unavailable?: boolean;
  write?: 'sending' | 'saved' | 'unknown';
  binding?: 'pending' | 'retry' | 'blocked' | 'attached';
};
const empty = (): State => ({ selected: [], none: false, warning: false, overlay: false });

// One controller per provider. Route remounts and foreground events cannot replay a write.
export function createGate(client: Client) {
  const local = validatedPack(approvedPack());
  let remote: Pack | undefined;
  let pack = local;
  let state = empty();
  let attempt: Attempt | Saved | undefined;
  let owner: number | undefined;
  let pressedAt: string | undefined;
  let updated = false;
  let lifecycle = 0;
  const listeners = new Set<() => void>();
  function patch(next: Partial<State>) {
    state = { ...state, ...next };
    listeners.forEach(fn => fn());
  }
  function reset() {
    lifecycle++;
    pack = remote ?? local;
    attempt = undefined;
    owner = undefined;
    pressedAt = undefined;
    updated = false;
    state = empty();
    patch({});
  }
  function configure(next?: Pack) {
    remote = next;
    // Never change the wording under an open warning or an in-flight write.
    if (state.warning || state.write) return;
    const incoming = next ?? local;
    if (pack && incoming && samePack(pack, incoming)) return;
    if (state.started !== undefined) {
      reset();
      return;
    }
    pack = incoming;
    patch({});
  }
  function canSubmit() {
    return !!pack && !!remote && samePack(pack, remote);
  }
  function updateCall() {
    if (!attempt || !('screeningId' in attempt) || !pressedAt || updated ||
      state.write !== 'saved' || !attempt.selected.length) return;
    updated = true;
    const current = attempt;
    void recordPress(client, current, pressedAt).catch(() => {
      if (attempt === current) patch({ write: 'unknown' });
    });
  }
  async function send(consent?: boolean, press?: string) {
    if (!pack || !canSubmit() || attempt || state.write || state.started === undefined ||
      (consent === undefined ? !state.none : !state.selected.length)) return;
    let id: string;
    try { id = randomUUID(); }
    catch {
      patch({ write: 'unknown', consent });
      return;
    }
    const current = { id, started: state.started, selected: state.selected, pack };
    attempt = current;
    updated = !!press;
    patch({ write: 'sending', consent });
    try {
      const created = await submit(client, current, consent === undefined ? undefined : { confirmed: consent, pressedAt: press });
      if (attempt !== current) return;
      attempt = created;
      patch({ write: 'saved' });
      updateCall();
    } catch (error) {
      if (attempt !== current) return;
      const conflict = error instanceof RequestError &&
        (error.kind === 'malformed' || error.status === 200 || error.status === 201 || error.status === 409);
      patch({ write: 'unknown', ...(conflict && !state.warning && { warning: true, overlay: true }) });
    }
  }
  function reviewingRefusal() {
    return state.warning && state.consent === false && !!attempt?.selected.length;
  }
  return {
    get pack() { return pack; },
    configure, canSubmit, reset, send, reviewingRefusal,
    claim(generation: number) {
      if (state.generation === undefined) patch({ generation });
    },
    snapshot: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    select(key?: string) {
      if (!pack || (key !== undefined && !keys.includes(key))) return;
      // Editing after a refusal starts a separate attempt. Late A56 results
      // belong to the previous UUID and cannot overwrite the new answers.
      if (reviewingRefusal()) {
        attempt = undefined;
        pressedAt = undefined;
        updated = false;
        state = { ...empty(), selected: state.selected, warning: true };
      }
      // Drop the negative attempt before opening local help. Its POST may still complete.
      if (state.write) {
        if (key && state.write !== 'saved' && !state.warning) {
          attempt = undefined;
          patch({ write: 'unknown', warning: true, overlay: true, none: false, selected: [key] });
        }
        return;
      }
      const selected = key === undefined ? [] : state.selected.includes(key)
        ? state.selected.filter(item => item !== key) : [...state.selected, key];
      const warning = selected.length > 0;
      if (!warning && state.warning && pack !== (remote ?? local) &&
        (!remote || !samePack(pack, remote))) {
        reset();
        return;
      }
      patch({
        started: state.started ?? Date.now(), selected, none: key === undefined && !state.none,
        consent: undefined, unavailable: false, warning, overlay: warning && !!key && selected.includes(key)
      });
    },
    show(overlay: boolean) { if (state.warning) patch({ overlay }); },
    canEnterLogin() {
      return !state.overlay && !state.dialing && (!state.write || state.warning);
    },
    decide(confirmed: boolean, online: boolean) {
      if (!state.warning || state.consent === true) return;
      if (!state.write && online && canSubmit()) void send(confirmed);
      else patch({ consent: confirmed });
    },
    async dial(online: boolean) {
      if (!pack || !state.warning || state.dialing) return;
      const epoch = lifecycle;
      patch({ consent: true, dialing: true, unavailable: false });
      const opening = openDialer(pack.default_emergency_phone);
      const time = new Date().toISOString();
      if (!attempt && online) void send(true, time);
      if (attempt) {
        pressedAt ??= time;
        updateCall();
      }
      const opened = await opening;
      if (epoch === lifecycle) patch({ dialing: false, unavailable: !opened });
    },
    async bind(personId: number) {
      if (!attempt || !('screeningId' in attempt) || state.warning || state.write !== 'saved' || !state.none ||
        (state.binding && state.binding !== 'retry') || (owner !== undefined && owner !== personId)) return;
      const current = attempt;
      owner = personId;
      patch({ binding: 'pending' });
      try {
        await attach(client, current, personId);
        if (attempt === current) patch({ binding: 'attached' });
      } catch (e) {
        if (attempt !== current) return;
        const retry = e instanceof RequestError && (e.kind === 'network' || e.kind === 'timeout' ||
          e.kind === 'session' || (e.status === 401 && e.code === '1002') || (e.status ?? 0) >= 500);
        patch({ binding: retry ? 'retry' : 'blocked' });
      }
    },
  };
}
export type Gate = ReturnType<typeof createGate>;
