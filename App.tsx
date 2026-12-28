
import React, { useEffect, useMemo, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  ScrollView,
  Image,
  Pressable,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  FlatList,
} from 'react-native';

import type { Session } from '@supabase/supabase-js';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { supabase } from './lib/supabase';
import SessionCard from './src/components/SessionCard';

// =====================================================
// COLORS
// =====================================================

const C = {
  navy: '#20264A',
  purple: '#6257D9',
  light: '#F0EEFF',
  bg: '#F5F6FB',
  white: '#FFFFFF',
  text: '#252A45',
  muted: '#858BA3',
  green: '#159B83',
  border: '#E8EAF2',
  red: '#D65367',
};

type TutorSession = {
  id: string;
  title: string;
  subject: string;
  description: string;
  start_at: string;
  duration_minutes: number;
  location: string;
  tutor_id: string;
  tutor: string;
  latitude?: number | null;
  longitude?: number | null;
};

type Booking = {
  id: string;
  session_id: string;
  status: string;
  checked_in?: boolean;
};

const CATEGORIES = ['All', 'Math', 'Programming', 'Science', 'English'];

// =====================================================
// APP
// =====================================================

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [dateFilter, setDateFilter] = useState('');
  const [timeFilter, setTimeFilter] = useState('');

  const user = session?.user;

  // PROFILE
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileCourse, setProfileCourse] = useState('');
  const [profileYear, setProfileYear] = useState('');
  const [profileAvatar, setProfileAvatar] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [locationDistance, setLocationDistance] = useState<number | null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);
  const [notificationGranted, setNotificationGranted] = useState<boolean | null>(null);
  const [reminders, setReminders] = useState<Record<string, string>>({});
  useEffect(() => { AsyncStorage.getItem('tutorhub-reminders-v1').then(raw => { if (raw) setReminders(JSON.parse(raw) as Record<string, string>); }).catch(error => console.warn('Reminder restore:', error)); }, []);
  const [checkInBusy, setCheckInBusy] = useState<string | null>(null);

  const displayName =
    profileName ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Student';

  // NAVIGATION
  const [tab, setTab] = useState('Home');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [selected, setSelected] = useState<string | null>(null);

  // DATA
  const [sessions, setSessions] = useState<TutorSession[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingHistory, setBookingHistory] = useState<Booking[]>([]);
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewComment, setReviewComment] = useState('');
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('tutorhub-theme-v1').then(value => {
      if (value === 'dark') setDarkMode(true);
    }).catch(error => console.warn('Theme restore:', error));
  }, []);

  const toggleTheme = async () => {
    const next = !darkMode;
    setDarkMode(next);
    try { await AsyncStorage.setItem('tutorhub-theme-v1', next ? 'dark' : 'light'); }
    catch (error) { console.warn('Theme save:', error); }
  };

  // Villanueva municipal-center reference point (approximate coordinates).
  const VILLANUEVA_CENTER = { latitude: 8.5859, longitude: 124.7704 };

  useEffect(() => {
    let active = true;
    Promise.all([Location.getForegroundPermissionsAsync(), Notifications.getPermissionsAsync()])
      .then(([locationPermission, notificationPermission]) => {
        if (!active) return;
        setLocationGranted(locationPermission.granted);
        setNotificationGranted(notificationPermission.granted);
      })
      .catch(error => console.warn('Permission status:', error));
    return () => { active = false; };
  }, []);

  const getDistanceToVillanueva = async () => {
    setLocationBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      setLocationGranted(permission.granted);
      if (!permission.granted) {
        Alert.alert('Location Permission Needed', 'Allow location access while using TutorHub to calculate your distance from Villanueva, Misamis Oriental.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const rad = (value: number) => value * Math.PI / 180;
      const dLat = rad(VILLANUEVA_CENTER.latitude - position.coords.latitude);
      const dLng = rad(VILLANUEVA_CENTER.longitude - position.coords.longitude);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(position.coords.latitude)) * Math.cos(rad(VILLANUEVA_CENTER.latitude)) * Math.sin(dLng / 2) ** 2;
      const meters = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      setLocationDistance(meters);
    } catch (error) {
      Alert.alert('Location Error', error instanceof Error ? error.message : 'Unable to get your current location.');
    } finally {
      setLocationBusy(false);
    }
  };

  const enableNotifications = async () => {
    try {
      const permission = await Notifications.requestPermissionsAsync();
      setNotificationGranted(permission.granted);
      if (permission.granted) {
        Alert.alert('Notifications Enabled', 'TutorHub can now send your session reminders.');
      } else {
        Alert.alert('Notifications Not Allowed', 'Enable notifications for TutorHub in your phone settings to receive session reminders.');
      }
    } catch (error) {
      Alert.alert('Notification Error', error instanceof Error ? error.message : 'Unable to request notification permission.');
    }
  };

  // =====================================================
  // AUTH RESTORE
  // =====================================================

  useEffect(() => {
    let mounted = true;

    const restore = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (mounted) setSession(data.session);
      } catch (error: any) {
        console.error('Auth restore:', error);
        Alert.alert('Connection Error', error.message);
      } finally {
        if (mounted) setAuthLoading(false);
      }
    };

    restore();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // =====================================================
  // LOGIN / REGISTER
  // =====================================================

  const handleAuth = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      Alert.alert('Required', 'Enter your email and password.');
      return;
    }

    if (authMode === 'register' && !fullName.trim()) {
      Alert.alert('Required', 'Enter your full name.');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Invalid Password', 'Password must be at least 6 characters.');
      return;
    }

    if (authMode === 'register' && password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'The passwords do not match.');
      return;
    }

    setAuthBusy(true);

    try {
      if (authMode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: '',
              course: '',
              year_level: '',
            },
          },
        });

        if (error) throw error;

        if (data.session) {
          Alert.alert('Success', 'Your account has been created.');
        } else {
          Alert.alert(
            'Verify Email',
            'Check your email to verify your account before logging in.'
          );
          setAuthMode('login');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) throw error;
      }

      setPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      Alert.alert('Authentication Failed', error.message);
    } finally {
      setAuthBusy(false);
    }
  };

  // =====================================================
  // FORGOT PASSWORD
  // =====================================================

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      Alert.alert('Email Required', 'Enter your email address first.');
      return;
    }

    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
      if (error) throw error;
      Alert.alert(
        'Password Reset Email Sent',
        'Check your inbox for the password reset instructions.'
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      Alert.alert('Unable to Send Reset Email', message);
    } finally {
      setAuthBusy(false);
    }
  };

  // =====================================================
  // LOGOUT
  // =====================================================

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.auth.signOut();

          if (error) {
            Alert.alert('Logout Failed', error.message);
            return;
          }

          setTab('Home');
          setSelected(null);
          setSessions([]);
          setBookings([]);
          setBookingHistory([]);
        },
      },
    ]);
  };

  // =====================================================
  // LOAD PROFILE
  // =====================================================

  useEffect(() => {
    if (!user) {
      setProfileName('');
      setProfilePhone('');
      setProfileCourse('');
      setProfileYear('');
      setProfileAvatar('');
      setAvatarFailed(false);
      return;
    }

    let active = true;

    const loadProfile = async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('full_name, avatar_url')
          .eq('id', user.id)
          .maybeSingle();

        if (error) throw error;
        if (!active) return;

        const metadata = user.user_metadata || {};

        setProfileName(data?.full_name || metadata.full_name || '');
        setProfilePhone(metadata.phone || '');
        setProfileCourse(metadata.course || '');
        setProfileYear(metadata.year_level || '');
        setProfileAvatar(data?.avatar_url || metadata.avatar_url || '');
        setAvatarFailed(false);
      } catch (error: any) {
        console.error('Profile loading:', error);
      }
    };

    loadProfile();

    return () => {
      active = false;
    };
  }, [user?.id]);

  // =====================================================
  // SAVE PROFILE
  // =====================================================

  const saveProfile = async () => {
    if (!user) return;

    if (!profileName.trim()) {
      Alert.alert('Required', 'Enter your full name.');
      return;
    }

    setProfileBusy(true);

    try {
      const { error: profileError } = await supabase
        .from('profiles')
        .upsert({
          id: user.id,
          full_name: profileName.trim(),
          avatar_url: profileAvatar || null,
        }, { onConflict: 'id' });

      if (profileError) throw profileError;

      const { error: authError } = await supabase.auth.updateUser({
        data: {
          full_name: profileName.trim(),
          phone: profilePhone.trim(),
          course: profileCourse.trim(),
          year_level: profileYear.trim(),
          avatar_url: profileAvatar,
        },
      });

      if (authError) throw authError;

      Alert.alert('Success', 'Your profile has been saved.');
    } catch (error: any) {
      Alert.alert('Save Failed', error.message);
    } finally {
      setProfileBusy(false);
    }
  };

  // =====================================================
  // UPLOAD PROFILE PHOTO
  // =====================================================

  
const openProfilePhotoOptions = () => Alert.alert('Profile Photo', 'Choose how to update your photo.', [
  { text: 'Take Photo', onPress: () => { void chooseProfilePhoto('camera'); } },
  { text: 'Choose from Gallery', onPress: () => { void chooseProfilePhoto('library'); } },
  { text: 'Cancel', style: 'cancel' },
]);

const chooseProfilePhoto = async (source: 'camera' | 'library' = 'library') => {
  if (!user || profileBusy) return;

  try {
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera Permission Required', 'Allow camera access in Settings to take a profile photo.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    } else {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Required', 'Allow photo library access to upload your profile picture.');
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    }

    if (result.canceled || !result.assets?.length) return;

    setProfileBusy(true);
    setAvatarFailed(false);

    const asset = result.assets[0];

    // Convert selected image to JPEG
    const converted = await ImageManipulator.manipulateAsync(
      asset.uri,
      [{ resize: { width: 800, height: 800 } }],
      {
        compress: 0.85,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      }
    );

    if (!converted.base64) {
      throw new Error('Unable to convert selected image to JPEG.');
    }

    // Convert Base64 to binary data
    const imageBytes = decode(converted.base64);

    if (!imageBytes.byteLength) {
      throw new Error('The selected image is empty.');
    }

    // Unique JPEG file path
    const filePath = `${user.id}/avatar-${Date.now()}.jpg`;

    // Upload JPEG to Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, imageBytes, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadError) throw uploadError;

    // Get public image URL
    const { data: urlData } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

    const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

    // Save image URL to profiles table
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          full_name: profileName.trim() || displayName,
          avatar_url: publicUrl,
        },
        { onConflict: 'id' }
      );

    if (profileError) throw profileError;

    // Save image URL to auth metadata
    const { error: authError } = await supabase.auth.updateUser({
      data: {
        ...user.user_metadata,
        avatar_url: publicUrl,
      },
    });

    if (authError) throw authError;

    // Immediately display new profile picture
    setProfileAvatar(publicUrl);
    setAvatarFailed(false);

    Alert.alert(
      'Success',
      'Your profile picture has been uploaded successfully!'
    );
  } catch (error: any) {
    console.error('Avatar upload error:', error);

    Alert.alert(
      'Upload Failed',
      error.message || 'Unable to upload profile picture.'
    );
  } finally {
    setProfileBusy(false);
  }
};


  // =====================================================
  // LOAD SESSIONS
  // =====================================================

  const loadSessions = async () => {
    if (!user) return;

    setSessionsLoading(true);

    try {
      const { data, error } = await supabase
        .from('sessions')
        .select(`
          id,
          title,
          subject,
          description,
          start_at,
          duration_minutes,
          location,
          tutor_id,
          latitude,
          longitude
        `)
        .eq('status', 'published')
        .gte('start_at', new Date().toISOString())
        .order('start_at', { ascending: true });

      if (error) throw error;

      const tutorIds = [...new Set((data || []).map(item => item.tutor_id))];
      const tutorNames: Record<string, string> = {};

      if (tutorIds.length > 0) {
        const { data: tutors, error: tutorError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', tutorIds);

        if (tutorError) {
          console.warn('Tutor name query:', tutorError.message);
        } else {
          (tutors || []).forEach(tutor => {
            tutorNames[tutor.id] = tutor.full_name || 'Peer Tutor';
          });
        }
      }

      const formatted: TutorSession[] = (data || []).map(item => ({
        id: item.id,
        title: item.title,
        subject: item.subject,
        description: item.description || '',
        start_at: item.start_at,
        duration_minutes: item.duration_minutes,
        location: item.location || 'To be announced',
        tutor_id: item.tutor_id,
        tutor: tutorNames[item.tutor_id] || 'Peer Tutor',
        latitude: item.latitude ?? null,
        longitude: item.longitude ?? null,
      }));

      setSessions(formatted);
    } catch (error: any) {
      console.error('Sessions error:', error);
      Alert.alert('Sessions Error', error.message);
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setSessions([]);
      return;
    }

    loadSessions();
  }, [user?.id]);

  // =====================================================
  // LOAD BOOKINGS
  // =====================================================

  const loadBookings = async () => {
    if (!user) return;

    setBookingLoading(true);

    try {
      const { data, error } = await supabase
        .from('bookings')
        .select('id, session_id, status, checked_in')
        .eq('student_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const all = data || [];
      setBookingHistory(all);
      setBookings(all.filter(item => ['pending', 'confirmed'].includes(item.status)));
    } catch (error: any) {
      console.error('Bookings error:', error);
      Alert.alert('Bookings Error', error.message);
    } finally {
      setBookingLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setBookings([]);
      return;
    }

    loadBookings();
  }, [user?.id]);

  // =====================================================
  // REFRESH
  // =====================================================

  const refreshData = async () => {
    setRefreshing(true);

    try {
      await Promise.all([loadSessions(), loadBookings()]);
    } finally {
      setRefreshing(false);
    }
  };

  // =====================================================
  // BOOK SESSION
  // =====================================================

  const book = async (sessionId: string) => {
    if (!user || bookingBusy) return;

    if (bookings.some(item => item.session_id === sessionId)) {
      Alert.alert('Already Booked', 'You already booked this session.');
      return;
    }

    const candidate = sessions.find(item => item.id === sessionId);
    const conflict = candidate ? findTimeConflict(candidate) : null;
    if (conflict) {
      Alert.alert('Schedule Conflict', `This session overlaps with ${conflict.title} (${formatTime(conflict.start_at)}). Book anyway?`, [
        { text: 'Go Back', style: 'cancel' },
        { text: 'Book Anyway', onPress: () => { void saveBooking(sessionId); } },
      ]);
      return;
    }
    await saveBooking(sessionId);
  };

  const saveBooking = async (sessionId: string) => {
    if (!user || bookingBusy) return;
    setBookingBusy(true);

    try {
      const { data, error } = await supabase
        .from('bookings')
        .insert({
          student_id: user.id,
          session_id: sessionId,
          status: 'pending',
        })
        .select('id, session_id, status, checked_in')
        .single();

      if (error) throw error;

      setBookings(previous => [...previous, data]);
      setSelected(null);

      Alert.alert('Booking Successful', 'Your booking has been saved.');
    } catch (error: any) {
      console.error('Booking error:', error);

      if (error.code === '23505') {
        Alert.alert('Already Booked', 'You already booked this session.');
      } else {
        Alert.alert('Booking Failed', error.message);
      }
    } finally {
      setBookingBusy(false);
    }
  };

  // =====================================================
  // CANCEL BOOKING
  // =====================================================

  const cancel = (booking: Booking) => {
    if (!user) return;

    Alert.alert(
      'Cancel Booking',
      'Are you sure you want to cancel this booking?',
      [
        { text: 'Keep Booking', style: 'cancel' },
        {
          text: 'Cancel Booking',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('bookings')
                .update({ status: 'cancelled' })
                .eq('id', booking.id)
                .eq('student_id', user.id);

              if (error) throw error;

              setBookings(previous =>
                previous.filter(item => item.id !== booking.id)
              );

              Alert.alert('Cancelled', 'Booking cancelled successfully.');
            } catch (error: any) {
              Alert.alert('Cancel Failed', error.message);
            }
          },
        },
      ]
    );
  };

  // =====================================================
  // SEARCH AND FILTER
  // =====================================================

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();

    return sessions.filter(item => {
      const categoryMatch =
        filter === 'All' ||
        item.subject.toLowerCase() === filter.toLowerCase();

      const searchMatch =
        item.title.toLowerCase().includes(query) ||
        item.subject.toLowerCase().includes(query) ||
        item.tutor.toLowerCase().includes(query);

      const dateMatch = !dateFilter || item.start_at.slice(0, 10) === dateFilter.trim();
      const hourMatch = !timeFilter || new Date(item.start_at).getHours().toString().padStart(2, '0') === timeFilter.trim().slice(0, 2);
      return categoryMatch && searchMatch && dateMatch && hourMatch;
    });
  }, [sessions, search, filter, dateFilter, timeFilter]);

  const handleSessionPress = React.useCallback((sessionId: string) => {
    setSelected(sessionId);
  }, []);

  const bookedSessions = sessions.filter(item =>
    bookings.some(booking => booking.session_id === item.id)
  );

  const formatTime = (date: string) => {
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleString();
  };

  const heading = (title: string, subtitle: string) => (
    <View style={{ marginBottom: 20 }}>
      <Text style={[s.pageTitle, darkMode && { color: '#FFFFFF' }]}>{title}</Text>
      <Text style={[s.subtitle, darkMode && { color: '#C6C9D8' }]}>{subtitle}</Text>
    </View>
  );

  // =====================================================
  // SESSION CARD
  // =====================================================

  const card = (item: TutorSession) => {
    const isBooked = bookings.some(
      booking => booking.session_id === item.id
    );

    return (
      <Pressable
        key={item.id}
        style={s.card}
        onPress={() => setSelected(item.id)}
      >
        <View style={s.cardTop}>
          <View style={s.subjectIcon}>
            <Text style={s.subjectEmoji}>📚</Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={s.subject}>{item.subject}</Text>
            <Text style={s.cardTitle}>{item.title}</Text>
          </View>

          <Text style={s.arrow}>›</Text>
        </View>

        <View style={s.line} />

        <Text style={s.tutor}>Tutor: {item.tutor}</Text>

        <View style={s.infoRow}>
          <Text style={s.muted}>{formatTime(item.start_at)}</Text>
          <Text style={s.muted}>{item.duration_minutes} mins</Text>
        </View>

        <Text style={s.muted}>📍 {item.location}</Text>

        <Text style={[
          s.cardAction,
          isBooked && { color: C.green },
        ]}>
          {isBooked ? 'Already Booked' : 'View Session Details  ›'}
        </Text>
      </Pressable>
    );
  };

  // =====================================================
  // LOADING
  // =====================================================

  if (authLoading) {
    return (
      <SafeAreaView style={[s.safe, s.center]}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color={C.purple} />
        <Text style={s.muted}>Loading TutorHub...</Text>
      </SafeAreaView>
    );
  }

  // =====================================================
  // LOGIN / REGISTER
  // =====================================================

  if (!session) {
    return (
      <SafeAreaView style={s.safe}>
        <StatusBar barStyle="light-content" />

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={s.authContainer}
            keyboardShouldPersistTaps="handled"
          >
            <View style={s.authHero}>
              <Text style={s.logo}>
                Tutor<Text style={{ color: '#A69AFF' }}>Hub.</Text>
              </Text>

              <Text style={s.headerSub}>CAMPUS LEARNING COMMUNITY</Text>

              <Text style={s.authHeroTitle}>
                Learn together.{"\n"}Grow together.
              </Text>

              <Text style={s.heroSub}>
                Your campus learning community starts here.
              </Text>
            </View>

            <View style={s.authCard}>
              <Text style={s.authTitle}>
                {authMode === 'login' ? 'Welcome back!' : 'Create your account'}
              </Text>

              <Text style={[s.subtitle, darkMode && { color: '#C6C9D8' }]}>
                {authMode === 'login'
                  ? 'Log in to continue to TutorHub.'
                  : 'Register as a student to get started.'}
              </Text>

              {authMode === 'register' && (
                <TextInput
                  style={s.authInput}
                  placeholder="Full name"
                  placeholderTextColor={C.muted}
                  value={fullName}
                  onChangeText={setFullName}
                />
              )}

              <TextInput
                style={s.authInput}
                placeholder="Email address"
                placeholderTextColor={C.muted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />

              <TextInput
                style={s.authInput}
                placeholder="Password (minimum 6 characters)"
                placeholderTextColor={C.muted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <Pressable onPress={() => setShowPassword(v => !v)} style={{ alignSelf: 'flex-end', marginBottom: 12 }}>
                <Text style={s.switchAuthText}>{showPassword ? 'Hide password' : 'Show password'}</Text>
              </Pressable>
              {authMode === 'register' && (
                <TextInput
                  style={s.authInput}
                  placeholder="Confirm password"
                  placeholderTextColor={C.muted}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                />
              )}
              {authMode === 'login' && (
                <Pressable onPress={handleForgotPassword} disabled={authBusy} style={{ alignSelf: 'flex-end', marginBottom: 12 }}>
                  <Text style={s.switchAuthText}>Forgot password?</Text>
                </Pressable>
              )}

              <Pressable
                style={s.primary}
                onPress={handleAuth}
                disabled={authBusy}
              >
                {authBusy ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={s.primaryText}>
                    {authMode === 'login' ? 'Log In' : 'Create Account'}
                  </Text>
                )}
              </Pressable>

              <Pressable
                style={s.switchAuth}
                onPress={() =>
                  setAuthMode(old => old === 'login' ? 'register' : 'login')
                }
              >
                <Text style={s.switchAuthText}>
                  {authMode === 'login'
                    ? "Don't have an account? Register"
                    : 'Already have an account? Log In'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // =====================================================
  // HOME
  // =====================================================

  const home = () => (
    <FlatList
      data={visible}
      keyExtractor={(item) => item.id}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 20 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refreshData}
          colors={[C.purple]}
          tintColor={C.purple}
        />
      }
      ListHeaderComponent={
        <View>
          <View style={s.hero}>
            <Text style={s.eyebrow}>WELCOME TO TUTORHUB</Text>
            <Text style={s.heroTitle}>
              Learn together.{"\n"}Grow together.
            </Text>
            <Text style={s.heroSub}>
              Find your study partner and reach your goals.
            </Text>
          </View>

          <View style={[s.stats, darkMode && { backgroundColor: '#1C2038', borderColor: '#303454' }]}>
            <View style={s.stat}>
              <Text style={s.statNumber}>{bookings.length}</Text>
              <Text style={s.muted}>Bookings</Text>
            </View>
            <View style={s.statLine} />
            <View style={s.stat}>
              <Text style={s.statNumber}>{sessions.length}</Text>
              <Text style={s.muted}>Sessions</Text>
            </View>
            <View style={s.statLine} />
            <View style={s.stat}>
              <Text style={s.statNumber}>{CATEGORIES.length - 1}</Text>
              <Text style={s.muted}>Subjects</Text>
            </View>
          </View>

          <Text style={[s.sectionTitle, darkMode && { color: '#FFFFFF' }]}>Find a Tutor</Text>
          <Text style={s.muted}>
            Discover learning opportunities on campus.
          </Text>

          <View style={s.search}>
            <Text style={s.searchIcon}>⌕</Text>
            <TextInput
              style={s.input}
              placeholder="Search subjects or tutors..."
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch('')}>
                <Text style={s.muted}>✕</Text>
              </Pressable>
            )}
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <TextInput
              style={[s.profileInput, { flex: 1, marginBottom: 8 }]}
              placeholder="Filter date YYYY-MM-DD"
              value={dateFilter}
              onChangeText={setDateFilter}
              autoCapitalize="none"
            />
            <TextInput
              style={[s.profileInput, { flex: 1, marginBottom: 8 }]}
              placeholder="Hour 08, 14..."
              value={timeFilter}
              onChangeText={setTimeFilter}
              keyboardType="number-pad"
              maxLength={2}
            />
          </View>

          {(dateFilter || timeFilter) ? (
            <Pressable
              onPress={() => {
                setDateFilter('');
                setTimeFilter('');
              }}
            >
              <Text style={s.switchAuthText}>
                Clear date/time filters
              </Text>
            </Pressable>
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {CATEGORIES.map(category => (
              <Pressable
                key={category}
                onPress={() => setFilter(category)}
                style={[
                  s.chip,
                  filter === category && s.chipActive,
                ]}
              >
                <Text
                  style={[
                    s.chipText,
                    filter === category && s.chipTextActive,
                  ]}
                >
                  {category}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={s.sectionRow}>
            <Text style={[s.sectionTitle, darkMode && { color: '#FFFFFF' }]}>Available Sessions</Text>
            <Text style={s.muted}>
              {visible.length} found
            </Text>
          </View>
        </View>
      }
      renderItem={({ item }) => {
        const isBooked = bookings.some(
          booking => booking.session_id === item.id
        );

        return (
          <SessionCard
            session={item}
            isBooked={isBooked}
            onPress={handleSessionPress}
          />
        );
      }}
      ListEmptyComponent={
        sessionsLoading ? undefined : (
          <View style={s.empty}>
            <Text style={s.emptyTitle}>
              No sessions match your search.
            </Text>
            <Text style={s.muted}>
              Try changing your search or category filter.
            </Text>
            <Pressable
              style={s.outlineButton}
              onPress={refreshData}
            >
              <Text style={s.outlineText}>Refresh Sessions</Text>
            </Pressable>
          </View>
        )
      }
      ListFooterComponent={
        sessionsLoading ? (
          <ActivityIndicator
            size="large"
            color={C.purple}
            style={{ marginVertical: 20 }}
          />
        ) : undefined
      }
    />
  );

  const findTimeConflict = (candidate: TutorSession) => {
    const start = new Date(candidate.start_at).getTime();
    const end = start + candidate.duration_minutes * 60000;
    return bookedSessions.find(other => {
      if (other.id === candidate.id) return false;
      const otherStart = new Date(other.start_at).getTime();
      const otherEnd = otherStart + other.duration_minutes * 60000;
      return new Date(other.start_at).toDateString() === new Date(candidate.start_at).toDateString() && start < otherEnd && end > otherStart;
    }) || null;
  };

  const toggleReminder = async (item: TutorSession) => {
    try {
      const existing = reminders[item.id];
      if (existing) {
        await Notifications.cancelScheduledNotificationAsync(existing);
        setReminders(previous => { const next = { ...previous }; delete next[item.id]; void AsyncStorage.setItem('tutorhub-reminders-v1', JSON.stringify(next)); return next; });
        Alert.alert('Reminder Cancelled', 'Your session reminder was cancelled.');
        return;
      }
      const permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted) { Alert.alert('Permission Required', 'Enable notifications to receive session reminders.'); return; }
      const reminderDate = new Date(new Date(item.start_at).getTime() - 15 * 60 * 1000);
      if (reminderDate.getTime() <= Date.now()) { Alert.alert('Reminder Unavailable', 'This session starts in less than 15 minutes or has already started.'); return; }
      const id = await Notifications.scheduleNotificationAsync({
        content: { title: `${item.subject} session starts soon`, body: `Your session is at ${item.location}.`, data: { sessionId: item.id } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderDate },
      });
      setReminders(previous => { const next = { ...previous, [item.id]: id }; void AsyncStorage.setItem('tutorhub-reminders-v1', JSON.stringify(next)); return next; });
      Alert.alert('Reminder Set', 'You will receive a notification 15 minutes before your session.');
    } catch (error) { Alert.alert('Reminder Error', error instanceof Error ? error.message : 'Unable to set reminder.'); }
  };

  const checkIn = async (item: TutorSession, booking: Booking) => {
    if (item.latitude == null || item.longitude == null) {
      Alert.alert('Check-in Unavailable', 'This session does not have campus GPS coordinates saved yet. Add latitude and longitude to this session in Supabase first.');
      return;
    }
    const sessionLatitude = item.latitude;
    const sessionLongitude = item.longitude;
    if (sessionLatitude == null || sessionLongitude == null) return;
    setCheckInBusy(booking.id);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Location permission is required to check in.');
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const rad = (n: number) => n * Math.PI / 180;
      const dLat = rad(sessionLatitude - position.coords.latitude);
      const dLng = rad(sessionLongitude - position.coords.longitude);
      const a = Math.sin(dLat/2)**2 + Math.cos(rad(position.coords.latitude))*Math.cos(rad(sessionLatitude))*Math.sin(dLng/2)**2;
      const distance = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      if (distance > 200) throw new Error(`You are ${Math.round(distance)} meters away. Check-in is allowed within 200 meters.`);
      const { error } = await supabase.from('bookings').update({ checked_in: true }).eq('id', booking.id).eq('student_id', user?.id);
      if (error) throw error;
      setBookings(previous => previous.map(value => value.id === booking.id ? { ...value, checked_in: true } : value));
      Alert.alert('Check-in Successful', 'Your attendance has been recorded.');
    } catch (error) { Alert.alert('Check-in Failed', error instanceof Error ? error.message : 'Unable to check in.'); }
    finally { setCheckInBusy(null); }
  };

  // =====================================================
  // BOOKINGS
  // =====================================================

  const myBookings = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refreshData} />
      }
    >
      {heading('My Bookings', 'Manage your reserved tutoring sessions.')}

      <View style={[s.bookingHero, darkMode && { backgroundColor: '#1C2038' }]}>
        <Text style={s.bookingNumber}>{bookings.length}</Text>
        <View>
          <Text style={s.bookingTitle}>Reserved Sessions</Text>
          <Text style={s.bookingSub}>Your learning schedule</Text>
        </View>
      </View>

      {bookingLoading ? (
        <ActivityIndicator color={C.purple} />
      ) : bookedSessions.length > 0 ? (
        bookedSessions.map(item => {
          const booking = bookings.find(b => b.session_id === item.id);

          return (
            <View key={item.id}>
              {card(item)}
              {booking && (
                <View style={{ gap: 8, marginBottom: 10 }}>
                  {findTimeConflict(item) && <Text style={{ color: C.red, fontWeight: '900' }}>⚠ Conflict: overlaps with {findTimeConflict(item)?.title}</Text>}
                  {booking.checked_in ? <Text style={{ color: C.green, fontWeight: '900' }}>✓ Checked in</Text> : <Pressable style={s.primary} onPress={() => checkIn(item, booking)} disabled={checkInBusy === booking.id}><Text style={s.primaryText}>{checkInBusy === booking.id ? 'Checking in...' : 'Check In (within 200m)'}</Text></Pressable>}
                  <Pressable style={s.outlineButton} onPress={() => toggleReminder(item)}><Text style={s.outlineText}>{reminders[item.id] ? 'Cancel Reminder' : 'Remind Me'}</Text></Pressable>
                </View>
              )}
              {booking && (
                <Pressable
                  style={s.cancelButton}
                  onPress={() => cancel(booking)}
                >
                  <Text style={s.cancelText}>Cancel Booking</Text>
                </Pressable>
              )}
            </View>
          );
        })
      ) : (
        <View style={s.empty}>
          <Text style={s.emptyTitle}>No bookings yet</Text>
          <Text style={s.muted}>
            Explore sessions and book your first tutor.
          </Text>
          <Pressable style={s.primary} onPress={() => setTab('Home')}>
            <Text style={s.primaryText}>Explore Sessions</Text>
          </Pressable>
        </View>
      )}

      <Text style={[s.sectionTitle, darkMode && { color: '#FFFFFF' }]}>Booking History</Text>
      {bookingHistory.filter(b => !['pending', 'confirmed'].includes(b.status)).length === 0 ? (
        <Text style={s.muted}>No cancelled or completed bookings yet.</Text>
      ) : bookingHistory.filter(b => !['pending', 'confirmed'].includes(b.status)).map(b => {
        const item = sessions.find(x => x.id === b.session_id);
        return (
          <View key={b.id} style={s.card}>
            <Text style={s.cardTitle}>{item?.title || 'Session no longer available'}</Text>
            <Text style={s.muted}>{item?.subject || 'Tutor session'}</Text>
            <Text style={[s.cardAction, { color: b.status === 'completed' ? C.green : C.red }]}>
              {b.status.toUpperCase()}
            </Text>
          </View>
        );
      })}
    </ScrollView>
  );

  // =====================================================
  // PROFILE
  // =====================================================

  const profile = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {heading('My Profile', 'Edit your student information and photo.')}

      <View style={[s.profileCard, darkMode && { backgroundColor: '#1C2038', borderColor: '#303454' }]}>
        <Pressable
          onPress={openProfilePhotoOptions}
          disabled={profileBusy}
          style={s.photoPicker}
        >
          {profileAvatar && !avatarFailed ? (
            <Image
              key={profileAvatar}
              source={{ uri: profileAvatar }}
              style={s.profileImage}
              resizeMode="cover"
              onError={event => {
                console.log('Profile image error:', event.nativeEvent.error);
                setAvatarFailed(true);
              }}
            />
          ) : (
            <View style={s.profileAvatar}>
              <Text style={s.profileInitial}>
                {displayName.charAt(0).toUpperCase()}
              </Text>
            </View>
          )}

          <View style={s.cameraBadge}>
            <Text style={s.cameraBadgeText}>✎</Text>
          </View>
        </Pressable>

        <Text style={[s.muted, { marginTop: 7 }]}>{user?.email}</Text>

        <Pressable onPress={openProfilePhotoOptions} disabled={profileBusy}>
          <Text style={s.changePhotoText}>{profileBusy ? 'Please wait...' : 'Take Photo / Change Photo'}</Text>
        </Pressable>

        <Text style={[s.profileName, darkMode && { color: '#FFFFFF' }]}>{displayName}</Text>
        <Text style={s.studentBadge}>STUDENT ACCOUNT</Text>
      </View>

      <Pressable onPress={toggleTheme} style={[s.themeToggle, darkMode && { backgroundColor: '#303454' }]} accessibilityRole="switch" accessibilityState={{ checked: darkMode }}>
        <Text style={[s.themeToggleText, darkMode && { color: '#FFFFFF' }]}>{darkMode ? '☀  Switch to Light Mode' : '☾  Switch to Dark Mode'}</Text>
      </Pressable>

      <View style={[s.permissionCard, darkMode && { backgroundColor: '#1C2038', borderColor: '#303454' }]}>
        <Text style={[s.permissionHeading, darkMode && { color: '#FFFFFF' }]}>Location & Notifications</Text>
        <Text style={[s.permissionDescription, darkMode && { color: '#B7BCD0' }]}>Allow these permissions to check your distance and receive session reminders.</Text>

        <View style={s.permissionRow}>
          <View style={s.permissionCopy}>
            <Text style={[s.permissionTitle, darkMode && { color: '#FFFFFF' }]}>📍 Location access</Text>
            <Text style={s.permissionStatus}>{locationGranted === null ? 'Not checked' : locationGranted ? 'Enabled' : 'Not allowed'}</Text>
          </View>
          <Pressable style={s.permissionButton} onPress={getDistanceToVillanueva} disabled={locationBusy}>
            {locationBusy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={s.permissionButtonText}>{locationGranted ? 'Update' : 'Allow'}</Text>}
          </Pressable>
        </View>

        <View style={[s.permissionDivider, darkMode && { backgroundColor: '#303454' }]} />

        <View style={s.permissionRow}>
          <View style={s.permissionCopy}>
            <Text style={[s.permissionTitle, darkMode && { color: '#FFFFFF' }]}>🔔 Notifications</Text>
            <Text style={s.permissionStatus}>{notificationGranted === null ? 'Not checked' : notificationGranted ? 'Enabled' : 'Not allowed'}</Text>
          </View>
          <Pressable style={s.permissionButton} onPress={enableNotifications}>
            <Text style={s.permissionButtonText}>{notificationGranted ? 'Enabled' : 'Allow'}</Text>
          </Pressable>
        </View>

        <View style={[s.distancePanel, darkMode && { backgroundColor: '#252A45' }]}>
          <Text style={[s.distanceLabel, darkMode && { color: '#B7BCD0' }]}>DISTANCE TO VILLANUEVA, MISAMIS ORIENTAL</Text>
          <Text style={[s.distanceValue, darkMode && { color: '#FFFFFF' }]}>{locationDistance === null ? 'Not measured yet' : locationDistance >= 1000 ? `${(locationDistance / 1000).toFixed(2)} km` : `${Math.round(locationDistance)} m`}</Text>
          <Text style={[s.distanceHint, darkMode && { color: '#AEB4CB' }]}>Straight-line distance from the municipal center. Not road distance.</Text>
        </View>
      </View>

      <Text style={[s.sectionTitle, darkMode && { color: '#FFFFFF' }]}>Personal Information</Text>

      <Text style={s.fieldLabel}>Full Name</Text>
      <TextInput
        style={[s.profileInput, darkMode && { backgroundColor: '#252A45', color: '#FFFFFF', borderColor: '#414765' }]}
        value={profileName}
        onChangeText={setProfileName}
        placeholder="Full name"
      />

      <Text style={s.fieldLabel}>Email Address</Text>
      <TextInput
        style={[s.profileInput, s.readOnlyInput, darkMode && { backgroundColor: '#252A45', color: '#FFFFFF', borderColor: '#414765' }]}
        value={user?.email || ''}
        editable={false}
      />

      <Text style={s.fieldLabel}>Phone Number</Text>
      <TextInput
        style={[s.profileInput, darkMode && { backgroundColor: '#252A45', color: '#FFFFFF', borderColor: '#414765' }]}
        value={profilePhone}
        onChangeText={setProfilePhone}
        placeholder="09XXXXXXXXX"
        keyboardType="phone-pad"
      />

      <Text style={s.fieldLabel}>Course / Program</Text>
      <TextInput
        style={[s.profileInput, darkMode && { backgroundColor: '#252A45', color: '#FFFFFF', borderColor: '#414765' }]}
        value={profileCourse}
        onChangeText={setProfileCourse}
        placeholder="BS Information Technology"
      />

      <Text style={s.fieldLabel}>Year Level</Text>
      <TextInput
        style={[s.profileInput, darkMode && { backgroundColor: '#252A45', color: '#FFFFFF', borderColor: '#414765' }]}
        value={profileYear}
        onChangeText={setProfileYear}
        placeholder="2nd Year"
      />

      <Pressable
        style={s.primary}
        onPress={saveProfile}
        disabled={profileBusy}
      >
        {profileBusy ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={s.primaryText}>Save Profile Changes</Text>
        )}
      </Pressable>

      <Pressable style={s.cancelButton} onPress={handleLogout}>
        <Text style={s.cancelText}>Log Out</Text>
      </Pressable>
    </ScrollView>
  );

  // =====================================================
  // SESSION DETAILS
  // =====================================================

  const details = () => {
    const item = sessions.find(x => x.id === selected);
    if (!item) return null;

    const isBooked = bookings.some(
      booking => booking.session_id === item.id
    );

    return (
      <ScrollView showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => setSelected(null)}>
          <Text style={s.back}>‹ Back to Sessions</Text>
        </Pressable>

        <View style={s.detailIcon}>
          <Text style={s.subjectEmoji}>📚</Text>
        </View>

        <Text style={s.subject}>{item.subject}</Text>
        <Text style={s.detailTitle}>{item.title}</Text>

        <Text style={s.muted}>
          {item.description ||
            'Improve your understanding through peer tutoring and guided learning.'}
        </Text>

        <View style={[s.detailCard, darkMode && { backgroundColor: '#1C2038', borderColor: '#303454' }]}>
          {[
            ['Tutor', item.tutor],
            ['Date and Time', formatTime(item.start_at)],
            ['Duration', `${item.duration_minutes} minutes`],
            ['Location', item.location],
          ].map(([label, value]) => (
            <View key={label} style={s.detailRow}>
              <Text style={s.muted}>{label}</Text>
              <Text style={s.detailValue}>{value}</Text>
            </View>
          ))}
        </View>

        <Pressable
          style={[s.primary, isBooked && { opacity: 0.6 }]}
          disabled={isBooked || bookingBusy}
          onPress={() => book(item.id)}
        >
          {bookingBusy ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={s.primaryText}>
              {isBooked ? 'Already Booked' : 'Book This Session'}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    );
  };

  // =====================================================
  // SCREEN ROUTER
  // =====================================================

  const screen = () => {
    if (selected !== null) return details();

    switch (tab) {
      case 'Bookings':
        return myBookings();
      case 'Profile':
        return profile();
      default:
        return home();
    }
  };

  // =====================================================
  // MAIN LAYOUT
  // =====================================================

  return (
    <SafeAreaView style={[s.safe, darkMode && { backgroundColor: '#111426' }]}>
      <StatusBar barStyle={darkMode ? 'light-content' : 'dark-content'} />

      <View style={[s.header, darkMode && { backgroundColor: '#090D1C' }]}>
        <View>
          <Text style={s.logo}>
            Tutor<Text style={{ color: '#A69AFF' }}>Hub.</Text>
          </Text>
          <Text style={s.headerSub}>CAMPUS LEARNING COMMUNITY</Text>
        </View>

        <View style={s.headerBadge}>
          <Text style={{ color: C.white }}>TH</Text>
        </View>
      </View>

      <View style={[s.content, darkMode && { backgroundColor: '#111426' }]}>{screen()}</View>

      {selected === null && (
        <View style={[s.nav, darkMode && { backgroundColor: '#1C2038', borderTopColor: '#303454' }]}>
          {[
            ['Home', '⌂'],
            ['Bookings', '▣'],
            ['Profile', '♙'],
          ].map(([name, icon]) => (
            <Pressable
              key={name}
              style={s.navItem}
              onPress={() => setTab(name)}
            >
              <Text style={[
                s.navIcon,
                tab === name && { color: C.purple },
              ]}>
                {icon}
              </Text>

              <Text style={[
                s.navLabel,
                tab === name && {
                  color: C.purple,
                  fontWeight: '900',
                },
              ]}>
                {name}
              </Text>

              {tab === name && <View style={s.indicator} />}
            </Pressable>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}

// =====================================================
// STYLES
// =====================================================

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  themeToggle: { padding: 14, borderRadius: 12, backgroundColor: C.light, marginBottom: 18, alignItems: 'center' },
  themeToggleText: { color: C.navy, fontWeight: '900' },
  permissionCard: { backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 17, marginBottom: 22, shadowColor: '#252A45', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  permissionHeading: { color: C.text, fontSize: 16, fontWeight: '900' },
  permissionDescription: { color: C.muted, fontSize: 11, lineHeight: 17, marginTop: 5, marginBottom: 12 },
  permissionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  permissionCopy: { flex: 1, paddingRight: 10 },
  permissionTitle: { color: C.text, fontSize: 12, fontWeight: '800' },
  permissionStatus: { color: C.muted, fontSize: 10, marginTop: 4 },
  permissionButton: { minWidth: 76, backgroundColor: C.purple, borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  permissionButtonText: { color: C.white, fontSize: 11, fontWeight: '900' },
  permissionDivider: { height: 1, backgroundColor: C.border, marginVertical: 4 },
  distancePanel: { backgroundColor: '#F3F2FF', borderRadius: 13, padding: 14, marginTop: 10 },
  distanceLabel: { color: C.purple, fontSize: 9, fontWeight: '900', letterSpacing: 0.6 },
  distanceValue: { color: C.navy, fontSize: 25, fontWeight: '900', marginTop: 5 },
  distanceHint: { color: C.muted, fontSize: 9, marginTop: 4 },
  center: { alignItems: 'center', justifyContent: 'center' },

  authContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  authHero: {
    backgroundColor: C.navy,
    padding: 25,
    borderRadius: 21,
    marginBottom: 18,
  },
  authHeroTitle: {
    color: C.white,
    fontSize: 28,
    fontWeight: '900',
    marginTop: 30,
    lineHeight: 36,
  },
  authCard: {
    backgroundColor: C.white,
    borderRadius: 19,
    padding: 22,
    borderWidth: 1,
    borderColor: C.border,
  },
  authTitle: { color: C.text, fontSize: 23, fontWeight: '900' },
  authInput: {
    height: 51,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginTop: 14,
    color: C.text,
    backgroundColor: C.bg,
  },
  switchAuth: { paddingVertical: 18, alignItems: 'center' },
  switchAuthText: { color: C.purple, fontSize: 12, fontWeight: '800' },

  header: {
    backgroundColor: C.navy,
    paddingHorizontal: 22,
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logo: { color: C.white, fontSize: 25, fontWeight: '900' },
  headerSub: { color: '#B6B7CC', fontSize: 8, letterSpacing: 2 },
  headerBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#303454',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flex: 1, paddingHorizontal: 19, paddingTop: 19 },

  hero: {
    backgroundColor: C.navy,
    padding: 23,
    borderRadius: 21,
    marginBottom: 17,
  },
  eyebrow: {
    color: '#B8B1FF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  heroTitle: {
    color: C.white,
    fontSize: 28,
    fontWeight: '900',
    marginTop: 12,
    lineHeight: 35,
  },
  heroSub: { color: '#C4C5D6', fontSize: 11, marginTop: 9 },

  stats: {
    backgroundColor: C.white,
    borderRadius: 17,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: C.border,
  },
  stat: { alignItems: 'center', flex: 1 },
  statNumber: { color: C.purple, fontSize: 22, fontWeight: '900' },
  statLine: { width: 1, height: 30, backgroundColor: C.border },

  sectionTitle: {
    color: C.text,
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 6,
  },
  subtitle: { color: C.muted, fontSize: 12, marginTop: 5 },
  muted: { color: C.muted, fontSize: 10, marginTop: 4 },

  search: {
    height: 49,
    backgroundColor: C.white,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    marginTop: 15,
    marginBottom: 15,
  },
  searchIcon: { color: C.purple, fontSize: 25, marginRight: 8 },
  input: { flex: 1, fontSize: 12, color: C.text },

  chip: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 22,
    marginRight: 8,
    marginBottom: 16,
  },
  chipActive: { backgroundColor: C.purple, borderColor: C.purple },
  chipText: { color: C.muted, fontSize: 10, fontWeight: '800' },
  chipTextActive: { color: C.white },

  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  card: {
    backgroundColor: C.white,
    borderRadius: 17,
    padding: 15,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
    shadowColor: '#252A45',
    shadowOpacity: 0.035,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  subjectIcon: {
    width: 44,
    height: 44,
    backgroundColor: C.light,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  subjectEmoji: { fontSize: 20 },
  subject: { color: C.purple, fontSize: 10, fontWeight: '900' },
  cardTitle: { color: C.text, fontSize: 13, fontWeight: '900', marginTop: 4 },
  arrow: { color: C.muted, fontSize: 25 },
  line: { height: 1, backgroundColor: C.border, marginVertical: 13 },
  tutor: { color: C.text, fontSize: 11, fontWeight: '800' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 10,
  },
  cardAction: {
    color: C.purple,
    backgroundColor: '#F8F7FF',
    textAlign: 'center',
    padding: 10,
    borderRadius: 9,
    fontSize: 10,
    fontWeight: '900',
    marginTop: 12,
  },
  empty: {
    backgroundColor: C.white,
    padding: 25,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 15,
  },
  emptyTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 7,
  },

  nav: {
    flexDirection: 'row',
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingVertical: 8,
  },
  navItem: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  navIcon: { color: '#A3A5B5', fontSize: 21 },
  navLabel: { color: '#A3A5B5', fontSize: 9, marginTop: 3 },
  indicator: {
    width: 16,
    height: 3,
    backgroundColor: C.purple,
    borderRadius: 3,
    marginTop: 4,
  },

  pageTitle: { color: C.text, fontSize: 25, fontWeight: '900' },
  bookingHero: {
    backgroundColor: C.navy,
    padding: 22,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  bookingNumber: {
    color: C.white,
    fontSize: 35,
    fontWeight: '900',
    marginRight: 17,
  },
  bookingTitle: { color: C.white, fontWeight: '900', fontSize: 14 },
  bookingSub: { color: '#C4C5D6', fontSize: 10, marginTop: 5 },
  cancelButton: {
    backgroundColor: '#FFF0F0',
    padding: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 14,
    marginTop: 4,
  },
  cancelText: { color: C.red, fontWeight: '800' },
  primary: {
    backgroundColor: C.purple,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 17,
  },
  primaryText: { color: C.white, fontSize: 12, fontWeight: '900' },
  outlineButton: {
    borderWidth: 1,
    borderColor: C.purple,
    padding: 12,
    borderRadius: 10,
    marginTop: 15,
  },
  outlineText: { color: C.purple, fontWeight: '900', fontSize: 11 },

  tip: {
    backgroundColor: C.light,
    padding: 17,
    borderRadius: 15,
    marginVertical: 20,
  },
  tipTitle: { color: C.purple, fontWeight: '900' },
  tipText: { color: C.text, fontSize: 11, lineHeight: 19, marginTop: 8 },

  profileCard: {
    backgroundColor: C.white,
    borderRadius: 19,
    padding: 23,
    alignItems: 'center',
    marginBottom: 22,
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: '#252A45',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  profileAvatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: C.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPicker: { position: 'relative', marginBottom: 8 },
  profileImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: C.light,
  },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.purple,
    borderWidth: 2,
    borderColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadgeText: { color: C.white, fontSize: 15, fontWeight: '900' },
  changePhotoText: {
    color: C.purple,
    fontSize: 11,
    fontWeight: '900',
    marginTop: 3,
  },
  fieldLabel: {
    color: C.text,
    fontSize: 11,
    fontWeight: '900',
    marginTop: 13,
    marginBottom: 6,
  },
  profileInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 11,
    paddingHorizontal: 13,
    color: C.text,
    backgroundColor: C.white,
    fontSize: 12,
  },
  readOnlyInput: { backgroundColor: '#F0F1F5', color: C.muted },
  profileInitial: { color: C.purple, fontSize: 32, fontWeight: '900' },
  profileName: { color: C.text, fontSize: 19, fontWeight: '900', marginTop: 12 },
  studentBadge: {
    color: C.purple,
    backgroundColor: C.light,
    padding: 8,
    borderRadius: 15,
    fontSize: 9,
    fontWeight: '900',
    marginTop: 12,
  },

  back: {
    color: C.purple,
    fontWeight: '900',
    marginBottom: 25,
    fontSize: 13,
  },
  detailIcon: {
    width: 75,
    height: 75,
    borderRadius: 22,
    backgroundColor: C.light,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  detailTitle: {
    color: C.text,
    fontSize: 25,
    fontWeight: '900',
    marginVertical: 9,
  },
  detailCard: {
    backgroundColor: C.white,
    padding: 17,
    borderRadius: 16,
    marginTop: 24,
    borderWidth: 1,
    borderColor: C.border,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: 10,
  },
  detailValue: {
    color: C.text,
    fontWeight: '900',
    fontSize: 11,
    flexShrink: 1,
  },
});
