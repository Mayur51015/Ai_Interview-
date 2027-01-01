const DEDUPLICATION_WINDOW_MS = 4000;
const seenErrors = new Map();

export function shouldNotifyError(key, now = Date.now()) {
  const last = seenErrors.get(key);

  if (last !== undefined && now - last < DEDUPLICATION_WINDOW_MS) {
    return false;
  }

  seenErrors.set(key, now);

  for (const [seenKey, timestamp] of seenErrors) {
    if (now - timestamp > DEDUPLICATION_WINDOW_MS) {
      seenErrors.delete(seenKey);
    }
  }

  return true;
}

export function resetErrorDedupe() {
  seenErrors.clear();
}