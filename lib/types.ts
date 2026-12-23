export type Priority = "normal" | "emergency" | "followup";
export type VisitStatus = "waiting" | "serving" | "completed" | "skipped";

export type LanguageCode =
  | "en"
  | "ta"
  | "hi"
  | "te"
  | "kn"
  | "ml"
  | "bn"
  | "mr"
  | "gu"
  | "pa"
  | "or"
  | "as"
  | "ur"
  | "kok"
  | "mni"
  | "sa";

export interface Patient {
  id: string;
  phone: string;
  name: string;
  age: number | null;
  email: string | null;
  preferred_lang: LanguageCode | string;
  created_at: string;
}

export interface Visit {
  id: string;
  patient_id: string;
  token_number: string;
  priority: Priority;
  status: VisitStatus;
  symptoms: string | null;
  doctor_notes: string | null;
  prescription: string | null;
  wait_minutes: number;
  created_at: string;
  called_at: string | null;
  completed_at: string | null;
  patient?: Patient;
}

export interface ClinicState {
  id: number;
  is_paused: boolean;
  emergency_active: boolean;
  emergency_delay_mins: number;
  avg_consult_mins: number;
  updated_at: string;
}

export interface BookTokenPayload {
  phone: string;
  name: string;
  age?: number | null;
  email?: string | null;
  preferred_lang?: LanguageCode | string;
  priority: Priority;
  symptoms?: string;
}

export interface VisitEtaResult {
  token_number: string;
  position: number;
  eta_minutes: number;
  priority: Priority;
  base_minutes: number;
}

export interface OfflineQueuedBooking {
  localId: string;
  tokenNumber: string;
  payload: BookTokenPayload;
  createdAt: string;
  synced: boolean;
}

export interface SendVisitPdfPayload {
  patientName: string;
  patientEmail: string;
  patientPhone?: string;
  patientAge?: number | null;
  tokenNumber: string;
  priority: Priority;
  symptoms?: string;
  arrivalTime: string;
  consultationTime: string;
  waitMinutes: number;
  doctorNotes: string;
  prescription: string;
  nextVisitSummary: string;
  clinicName?: string;
}
