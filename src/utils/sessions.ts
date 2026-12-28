import type { TutorSession } from '../types';

// FILTER SESSIONS
export function filterSessions(
  sessions: TutorSession[],
  search: string,
  category: string,
): TutorSession[] {
  const query = search.trim().toLowerCase();

  return sessions.filter((session) => {
    const categoryMatches =
      category === 'All' ||
      session.subject.toLowerCase() === category.toLowerCase();

    const searchMatches =
      !query ||
      session.subject.toLowerCase().includes(query) ||
      session.tutor.toLowerCase().includes(query);

    return categoryMatches && searchMatches;
  });
}

// GET SESSION END TIME
function getEndTime(session: TutorSession): number {
  return (
    new Date(session.start_at).getTime() +
    session.duration_minutes * 60 * 1000
  );
}

// CHECK BOOKING CONFLICT
export function hasConflict(
  candidate: TutorSession,
  bookedSessions: TutorSession[],
): TutorSession | null {
  const candidateStart = new Date(candidate.start_at).getTime();
  const candidateEnd = getEndTime(candidate);

  return (
    bookedSessions.find((booked) => {
      if (booked.id === candidate.id) {
        return false;
      }

      const bookedStart = new Date(booked.start_at).getTime();
      const bookedEnd = getEndTime(booked);

      const candidateDay = new Date(candidate.start_at).toDateString();
      const bookedDay = new Date(booked.start_at).toDateString();

      if (candidateDay !== bookedDay) {
        return false;
      }

      // Touching intervals are not conflicts.
      return (
        candidateStart < bookedEnd &&
        candidateEnd > bookedStart
      );
    }) ?? null
  );
}

// HAVERSINE DISTANCE
export function distanceM(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const earthRadiusM = 6371000;

  const toRadians = (degrees: number) =>
    (degrees * Math.PI) / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;

  return (
    2 *
    earthRadiusM *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  );
}