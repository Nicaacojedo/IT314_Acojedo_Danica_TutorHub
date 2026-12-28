
import React, { memo } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';

import type { TutorSession } from '../types';

type SessionCardProps = {
  session: TutorSession;
  isBooked: boolean;
  onPress: (sessionId: string) => void;
};

function formatSchedule(startAt: string): string {
  const date = new Date(startAt);

  if (Number.isNaN(date.getTime())) {
    return 'Schedule unavailable';
  }

  return date.toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function SessionCard({
  session,
  isBooked,
  onPress,
}: SessionCardProps) {
  const initial = session.tutor.trim().charAt(0).toUpperCase() || 'T';

  return (
    <Pressable
      testID="session-card"
      onPress={() => onPress(session.id)}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${session.subject} session by ${session.tutor}`}
    >
      <View style={styles.header}>
        <View style={styles.initialCircle}>
          <Text style={styles.initial}>{initial}</Text>
        </View>

        <View style={styles.heading}>
          <Text style={styles.subject}>{session.subject}</Text>
          <Text style={styles.title}>{session.title}</Text>
        </View>

        {isBooked && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Booked</Text>
          </View>
        )}
      </View>

      <Text style={styles.tutor}>
        Tutor: {session.tutor}
      </Text>

      <View style={styles.divider} />

      <Text style={styles.schedule}>
        📅 {formatSchedule(session.start_at)}
      </Text>

      <Text style={styles.schedule}>
        ⏱ {session.duration_minutes} minutes
      </Text>

      <Text style={styles.location}>
        📍 {session.location}
      </Text>

      <Text
        style={styles.description}
        numberOfLines={2}
        ellipsizeMode="tail"
      >
        {session.description || 'No description available.'}
      </Text>

      <Text style={[
        styles.action,
        isBooked && styles.bookedAction,
      ]}>
        {isBooked ? 'Already Booked' : 'View Session Details  ›'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#ECECF3',
    ...Platform.select({
      ios: {
        shadowColor: '#171B3A',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
      default: {},
    }),
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.99 }],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  initialCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EFEDFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  initial: {
    color: '#6558D3',
    fontSize: 18,
    fontWeight: '700',
  },
  heading: {
    flex: 1,
  },
  subject: {
    color: '#6558D3',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 3,
  },
  title: {
    color: '#202440',
    fontSize: 16,
    fontWeight: '700',
  },
  badge: {
    backgroundColor: '#E3F7EF',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },
  badgeText: {
    color: '#159B70',
    fontSize: 11,
    fontWeight: '700',
  },
  tutor: {
    color: '#202440',
    fontSize: 13,
    marginBottom: 10,
  },
  divider: {
    height: 1,
    backgroundColor: '#ECECF3',
    marginBottom: 10,
  },
  schedule: {
    color: '#85899F',
    fontSize: 12,
    marginBottom: 7,
  },
  location: {
    color: '#85899F',
    fontSize: 12,
    marginBottom: 9,
  },
  description: {
    color: '#85899F',
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },
  action: {
    color: '#6558D3',
    fontSize: 13,
    fontWeight: '700',
  },
  bookedAction: {
    color: '#159B70',
  },
});

export default memo(SessionCard);
