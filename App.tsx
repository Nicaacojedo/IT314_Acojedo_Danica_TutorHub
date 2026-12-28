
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
} from 'react-native';

import type { Session } from '@supabase/supabase-js';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { supabase } from './lib/supabase';

// =====================================================
// COLORS
// =====================================================

const C = {
  navy: '#171B3A',
  purple: '#6558D3',
  light: '#EFEDFF',
  bg: '#F6F7FC',
  white: '#FFFFFF',
  text: '#202440',
  muted: '#85899F',
  green: '#159B70',
  border: '#ECECF3',
  red: '#D64C58',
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
};

type Booking = {
  id: string;
  session_id: string;
  status: string;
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

  const user = session?.user;

  // PROFILE
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileCourse, setProfileCourse] = useState('');
  const [profileYear, setProfileYear] = useState('');
  const [profileAvatar, setProfileAvatar] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);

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
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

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
    } catch (error: any) {
      Alert.alert('Authentication Failed', error.message);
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

  
const chooseProfilePhoto = async () => {
  if (!user || profileBusy) return;

  try {
    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Permission Required',
        'Allow photo library access to upload your profile picture.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });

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
          tutor_id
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
        .select('id, session_id, status')
        .eq('student_id', user.id)
        .in('status', ['pending', 'confirmed']);

      if (error) throw error;

      setBookings(data || []);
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

    setBookingBusy(true);

    try {
      const { data, error } = await supabase
        .from('bookings')
        .insert({
          student_id: user.id,
          session_id: sessionId,
          status: 'pending',
        })
        .select('id, session_id, status')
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

      return categoryMatch && searchMatch;
    });
  }, [sessions, search, filter]);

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
      <Text style={s.pageTitle}>{title}</Text>
      <Text style={s.subtitle}>{subtitle}</Text>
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

              <Text style={s.subtitle}>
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
                secureTextEntry
                autoCapitalize="none"
              />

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
    <ScrollView
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refreshData} />
      }
    >
      <View style={s.hero}>
        <Text style={s.eyebrow}>WELCOME TO TUTORHUB</Text>
        <Text style={s.heroTitle}>Learn together.{"\n"}Grow together.</Text>
        <Text style={s.heroSub}>
          Find your study partner and reach your goals.
        </Text>
      </View>

      <View style={s.stats}>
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

      <Text style={s.sectionTitle}>Find a Tutor</Text>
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

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {CATEGORIES.map(category => (
          <Pressable
            key={category}
            onPress={() => setFilter(category)}
            style={[s.chip, filter === category && s.chipActive]}
          >
            <Text style={[
              s.chipText,
              filter === category && s.chipTextActive,
            ]}>
              {category}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={s.sectionRow}>
        <Text style={s.sectionTitle}>Available Sessions</Text>
        <Text style={s.muted}>{visible.length} found</Text>
      </View>

      {sessionsLoading ? (
        <ActivityIndicator size="large" color={C.purple} />
      ) : visible.length > 0 ? (
        visible.map(card)
      ) : (
        <View style={s.empty}>
          <Text style={s.emptyTitle}>No sessions found</Text>
          <Text style={s.muted}>
            No upcoming published sessions available yet.
          </Text>
          <Pressable style={s.outlineButton} onPress={refreshData}>
            <Text style={s.outlineText}>Refresh Sessions</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );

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

      <View style={s.bookingHero}>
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
    </ScrollView>
  );

  // =====================================================
  // PLANNER
  // =====================================================

  const planner = () => (
    <ScrollView showsVerticalScrollIndicator={false}>
      {heading('Study Planner', 'Organize your learning week.')}

      <View style={s.hero}>
        <Text style={s.eyebrow}>YOUR LEARNING JOURNEY</Text>
        <Text style={s.heroTitle}>Small steps,{"\n"}big progress.</Text>
        <Text style={s.heroSub}>Consistency makes learning easier.</Text>
      </View>

      <Text style={s.sectionTitle}>Your Booked Sessions</Text>

      {bookedSessions.length > 0 ? (
        bookedSessions.map(item => (
          <View key={item.id} style={s.card}>
            <Text style={s.cardTitle}>{item.title}</Text>
            <Text style={s.muted}>{item.subject}</Text>
            <Text style={s.muted}>{formatTime(item.start_at)}</Text>
            <Text style={s.muted}>📍 {item.location}</Text>
            <Text style={s.muted}>Tutor: {item.tutor}</Text>
          </View>
        ))
      ) : (
        <View style={s.empty}>
          <Text style={s.emptyTitle}>Your planner is empty</Text>
          <Text style={s.muted}>
            Book a session to add it to your planner.
          </Text>
        </View>
      )}

      <View style={s.tip}>
        <Text style={s.tipTitle}>✦ Study Tip</Text>
        <Text style={s.tipText}>
          Try 25 minutes of focused studying followed by a short break.
        </Text>
      </View>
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

      <View style={s.profileCard}>
        <Pressable
          onPress={chooseProfilePhoto}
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

        <Pressable onPress={chooseProfilePhoto} disabled={profileBusy}>
          <Text style={s.changePhotoText}>
            {profileBusy ? 'Please wait...' : 'Change profile photo'}
          </Text>
        </Pressable>

        <Text style={s.profileName}>{displayName}</Text>
        <Text style={s.muted}>{user?.email}</Text>
        <Text style={s.studentBadge}>STUDENT ACCOUNT</Text>
      </View>

      <Text style={s.sectionTitle}>Personal Information</Text>

      <Text style={s.fieldLabel}>Full Name</Text>
      <TextInput
        style={s.profileInput}
        value={profileName}
        onChangeText={setProfileName}
        placeholder="Full name"
      />

      <Text style={s.fieldLabel}>Email Address</Text>
      <TextInput
        style={[s.profileInput, s.readOnlyInput]}
        value={user?.email || ''}
        editable={false}
      />

      <Text style={s.fieldLabel}>Phone Number</Text>
      <TextInput
        style={s.profileInput}
        value={profilePhone}
        onChangeText={setProfilePhone}
        placeholder="09XXXXXXXXX"
        keyboardType="phone-pad"
      />

      <Text style={s.fieldLabel}>Course / Program</Text>
      <TextInput
        style={s.profileInput}
        value={profileCourse}
        onChangeText={setProfileCourse}
        placeholder="BS Information Technology"
      />

      <Text style={s.fieldLabel}>Year Level</Text>
      <TextInput
        style={s.profileInput}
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

        <View style={s.detailCard}>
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
      case 'Planner':
        return planner();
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
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" />

      <View style={s.header}>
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

      <View style={s.content}>{screen()}</View>

      {selected === null && (
        <View style={s.nav}>
          {[
            ['Home', '⌂'],
            ['Bookings', '▣'],
            ['Planner', '▦'],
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
