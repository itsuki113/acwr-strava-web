import type { HeartRateProfile, StravaSyncSettings, TrainingSession } from '../types';
import { DEFAULT_HR_PROFILE } from './heartRate';
import { DEFAULT_STRAVA_SETTINGS } from './strava';

const STORAGE_KEY = 'acwr_srpe_sessions_v1';
const HR_PROFILE_KEY = 'acwr_hr_profile_v1';
const STRAVA_SETTINGS_KEY = 'acwr_strava_settings_v1';
const DISMISSED_STRAVA_KEY = 'acwr_strava_dismissed_v1';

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

export function loadHrProfile(): HeartRateProfile {
  try {
    const raw = localStorage.getItem(HR_PROFILE_KEY);
    if (!raw) return DEFAULT_HR_PROFILE;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.maxHr === 'number' &&
      typeof parsed.restingHr === 'number' &&
      (parsed.sex === 'male' || parsed.sex === 'female')
    ) {
      return parsed as HeartRateProfile;
    }
    return DEFAULT_HR_PROFILE;
  } catch {
    return DEFAULT_HR_PROFILE;
  }
}

export function saveHrProfile(profile: HeartRateProfile): void {
  try {
    localStorage.setItem(HR_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadStravaSettings(): StravaSyncSettings {
  try {
    const raw = localStorage.getItem(STRAVA_SETTINGS_KEY);
    if (!raw) return DEFAULT_STRAVA_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StravaSyncSettings>;
    return {
      ...DEFAULT_STRAVA_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_STRAVA_SETTINGS;
  }
}

export function saveStravaSettings(settings: StravaSyncSettings): void {
  try {
    localStorage.setItem(STRAVA_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadDismissedStravaIds(): number[] {
  try {
    const raw = localStorage.getItem(DISMISSED_STRAVA_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is number => typeof id === 'number');
  } catch {
    return [];
  }
}

export function saveDismissedStravaIds(ids: number[]): void {
  try {
    localStorage.setItem(DISMISSED_STRAVA_KEY, JSON.stringify(ids));
  } catch {
    // Ignore
  }
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
