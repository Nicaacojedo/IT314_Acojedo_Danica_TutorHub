export type TutorSession = {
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

export type Booking = {
  id: string;
  session_id: string;
  status: string;
};