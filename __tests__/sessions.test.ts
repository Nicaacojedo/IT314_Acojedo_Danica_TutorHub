import { describe, it, expect } from '@jest/globals';

import {
  distanceM,
  filterSessions,
  hasConflict,
} from '../src/utils/sessions';

import type { TutorSession } from '../src/types';

const makeSession = (
  overrides: Partial<TutorSession> = {},
): TutorSession => ({
  id: '1',
  title: 'Programming Lesson',
  subject: 'Programming',
  tutor: 'Alex',
  description: 'Intro lesson',
  start_at: '2026-12-29T09:00:00.000Z',
  duration_minutes: 60,
  location: 'Lab 1',
  tutor_id: 'tutor-1',
  ...overrides,
});

describe('filterSessions', () => {
  const data = [
    makeSession(),
    makeSession({
      id: '2',
      subject: 'Math',
      tutor: 'Jamie',
    }),
  ];

  it('searches subject and tutor without case sensitivity', () => {
    expect(filterSessions(data, 'ALEX', 'All')).toHaveLength(1);
    expect(filterSessions(data, 'math', 'All')).toHaveLength(1);
  });

  it('combines search and category filters', () => {
    expect(filterSessions(data, 'jam', 'Math')).toHaveLength(1);
    expect(filterSessions(data, 'alex', 'Math')).toHaveLength(0);
  });

  it('returns all sessions for an empty search', () => {
    expect(filterSessions(data, '', 'All')).toHaveLength(2);
  });
});

describe('hasConflict', () => {
  const booked = makeSession({
    id: '10',
    start_at: '2026-12-29T10:00:00.000Z',
    duration_minutes: 60,
  });

  it('detects overlapping sessions', () => {
    const candidate = makeSession({
      start_at: '2026-12-29T10:30:00.000Z',
      duration_minutes: 60,
    });

    expect(hasConflict(candidate, [booked])?.id).toBe('10');
  });

  it('allows touching time intervals', () => {
    const candidate = makeSession({
      start_at: '2026-12-29T11:00:00.000Z',
      duration_minutes: 60,
    });

    expect(hasConflict(candidate, [booked])).toBeNull();
  });

  it('ignores sessions on another day', () => {
    const candidate = makeSession({
      start_at: '2026-12-30T10:00:00.000Z',
    });

    expect(hasConflict(candidate, [booked])).toBeNull();
  });

  it('returns null for an empty booking list', () => {
    expect(hasConflict(makeSession(), [])).toBeNull();
  });
});

describe('distanceM', () => {
  it('returns zero for identical coordinates', () => {
    expect(distanceM(8.9, 125.5, 8.9, 125.5)).toBe(0);
  });

  it('returns positive distance for different coordinates', () => {
    expect(
      distanceM(8.9, 125.5, 8.91, 125.51),
    ).toBeGreaterThan(0);
  });
});