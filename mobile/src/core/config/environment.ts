export function readEnvironment(name?: string, value?: string) {
  if (name !== 'development' && name !== 'staging' && name !== 'production') {
    return { name: null, origin: null };
  }

  // Native URL implementations may accept invalid ports or normalize away paths.
  const match = value?.match(/^https?:\/\/([a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\])(?::(\d{1,5}))?\/?$/);
  const port = Number(match?.[2] ?? 443);
  if (value && match && port > 0 && port <= 65535) {
    try {
      const url = new URL(value);
      if (url.hostname && (url.protocol === 'https:' || name === 'development')) {
        return { name, origin: url.origin };
      }
    } catch {
      // A malformed host or port must not prevent local startup.
    }
  }
  return { name, origin: null };
}
