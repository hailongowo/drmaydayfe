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
  proceedToLogin?: boolean;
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
    const hadRemote = !!remote;
    remote = next;
    // Never change the wording under an open warning or an in-flight write.
    if (state.warning || state.write) {
      if (hadRemote !== !!remote) patch({});
      return;
    }
    const incoming = next ?? local;
    if (pack && incoming && samePack(pack, incoming)) {
      if (hadRemote !== !!remote) patch({});
      return;
    }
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
    const time = pressedAt;
    patch({ write: 'sending' });
    void recordPress(client, current, time).then(saved => {
      if (attempt !== current) return;
      attempt = saved;
      patch({ write: 'saved', ...(state.proceedToLogin && { overlay: false }) });
    }).catch(() => {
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
      patch({ write: 'saved', ...(state.proceedToLogin && { overlay: false }) });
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
      const wasWarning = state.warning;
      // Editing after a refusal starts a separate attempt. Late A56 results
      // belong to the previous UUID and cannot overwrite the new answers.
      if (reviewingRefusal()) {
        attempt = undefined;
        pressedAt = undefined;
        updated = false;
        state = { ...empty(), selected: state.selected };
      }
      // Drop the negative attempt before selecting symptoms. Its POST may still complete.
      if (state.write) {
        if (key && state.write !== 'saved' && !state.warning) {
          attempt = undefined;
          const selected = state.selected.includes(key)
            ? state.selected.filter(item => item !== key)
            : [...state.selected, key];
          patch({ write: 'unknown', warning: false, overlay: false, none: false, proceedToLogin: false, selected });
        }
        return;
      }
      const selected = key === undefined ? [] : state.selected.includes(key)
        ? state.selected.filter(item => item !== key) : [...state.selected, key];
      if (!selected.length && wasWarning && pack !== (remote ?? local) &&
        (!remote || !samePack(pack, remote))) {
        reset();
        return;
      }
      patch({
        started: state.started ?? Date.now(), selected, none: key === undefined && !state.none,
        consent: undefined, unavailable: false, warning: false, overlay: false, proceedToLogin: false,
      });
    },
    confirm() {
      if (!pack || !state.selected.length) return;
      if (state.warning) {
        patch({ overlay: true, proceedToLogin: false });
        return;
      }
      if (state.write === 'saved' || state.write === 'sending') return;
      patch({
        started: state.started ?? Date.now(),
        warning: true,
        overlay: true,
        none: false,
        unavailable: false,
        proceedToLogin: false,
      });
    },
    show(overlay: boolean) {
      if (!state.warning) return;
      if (!overlay && state.consent === undefined && !state.write) {
        if (pack && pack !== (remote ?? local) && (!remote || !samePack(pack, remote))) {
          reset();
          return;
        }
        patch({ overlay: false, warning: false });
        return;
      }
      patch({ overlay });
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
      pressedAt = !attempt ? time : (pressedAt ?? time);
      if (!attempt && online) void send(true, time);
      if (attempt) {
        updateCall();
      }
      const opened = await opening;
      if (epoch === lifecycle) patch({ dialing: false, unavailable: !opened });
    },
    proceedToLogin(online: boolean) {
      if (!state.warning) return;
      if (state.write === 'saved') {
        patch({ proceedToLogin: true, overlay: false });
        return;
      }
      if (state.write === 'sending') {
        patch({ proceedToLogin: true });
        return;
      }
      if (!attempt && !state.write && online && canSubmit()) {
        const confirmed = state.consent === true;
        patch({ consent: confirmed, proceedToLogin: true });
        void send(confirmed, confirmed ? pressedAt : undefined);
      }
    },
    async bind(personId: number) {
      const ready = state.none ? !state.warning : (state.warning && !!state.proceedToLogin);
      if (!attempt || !('screeningId' in attempt) || !ready || state.write !== 'saved' ||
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
