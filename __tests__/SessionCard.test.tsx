
import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import { render, fireEvent } from '@testing-library/react-native';

import SessionCard from '../src/components/SessionCard';
import type { TutorSession } from '../src/types';

const mockSession: TutorSession = {
  id: 'session-1',
  title: 'Introduction to Programming',
  subject: 'Programming',
  description: 'Learn the fundamentals of programming and problem solving.',
  start_at: '2026-12-29T09:00:00.000Z',
  duration_minutes: 60,
  location: 'Computer Laboratory',
  tutor_id: 'tutor-1',
  tutor: 'Alex Santos',
};

describe('SessionCard', () => {
  it('renders session information correctly', () => {
    const onPress = jest.fn<(sessionId: string) => void>();

    const { getByText } = render(
      <SessionCard
        session={mockSession}
        isBooked={false}
        onPress={onPress}
      />,
    );

    expect(getByText('Programming')).toBeTruthy();
    expect(getByText('Introduction to Programming')).toBeTruthy();
    expect(getByText('Tutor: Alex Santos')).toBeTruthy();
    expect(getByText(/60\s*minutes/)).toBeTruthy();
    expect(getByText('📍 Computer Laboratory')).toBeTruthy();
    expect(getByText('View Session Details  ›')).toBeTruthy();
  });

  it('shows Booked badge and handles card press', () => {
    const onPress = jest.fn<(sessionId: string) => void>();

    const { getByText, getByTestId } = render(
      <SessionCard
        session={mockSession}
        isBooked={true}
        onPress={onPress}
      />,
    );

    expect(getByText('Booked')).toBeTruthy();
    expect(getByText('Already Booked')).toBeTruthy();

    fireEvent.press(getByTestId('session-card'));

    expect(onPress).toHaveBeenCalledWith('session-1');
  });
});
