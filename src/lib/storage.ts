import type { TrainingSession } from '../types';

const STORAGE_KEY = 'acwr_srpe_sessions_v1';

export function loadSessions(): TrainingSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TrainingSession =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.date === 'string' &&
        typeof item.rpe === 'number' &&
        typeof item.durationMin === 'number',
    );
  } catch {
    return [];
  }
}

export function saveSessions(sessions: TrainingSession[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
