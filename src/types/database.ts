/**
 * Database types for the Supabase schema in supabase/migrations.
 * Hand-written to match `supabase gen types typescript` output — regenerate with:
 *   npx supabase gen types typescript --project-id <id> > src/types/database.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "13.0.5";
  };
  public: {
    Tables: {
      profiles: {
        Row: { id: string; display_name: string | null; timezone: string; is_admin: boolean; created_at: string };
        Insert: { id: string; display_name?: string | null; timezone?: string; is_admin?: boolean; created_at?: string };
        Update: { id?: string; display_name?: string | null; timezone?: string; is_admin?: boolean; created_at?: string };
        Relationships: [];
      };
      body_weights: {
        Row: { id: string; user_id: string; measured_on: string; weight_kg: number; created_at: string; updated_at: string };
        Insert: { id?: string; user_id?: string; measured_on: string; weight_kg: number; created_at?: string; updated_at?: string };
        Update: { id?: string; user_id?: string; measured_on?: string; weight_kg?: number; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      exercises: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          target_sets: number;
          rep_min: number;
          rep_max: number;
          notes: string | null;
          image_path: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          target_sets?: number;
          rep_min?: number;
          rep_max?: number;
          notes?: string | null;
          image_path?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          target_sets?: number;
          rep_min?: number;
          rep_max?: number;
          notes?: string | null;
          image_path?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      routine_days: {
        Row: { user_id: string; weekday: number; title: string | null };
        Insert: { user_id?: string; weekday: number; title?: string | null };
        Update: { user_id?: string; weekday?: number; title?: string | null };
        Relationships: [];
      };
      routine_items: {
        Row: { id: string; user_id: string; weekday: number; exercise_id: string; position: number; created_at: string };
        Insert: { id?: string; user_id?: string; weekday: number; exercise_id: string; position?: number; created_at?: string };
        Update: { id?: string; user_id?: string; weekday?: number; exercise_id?: string; position?: number; created_at?: string };
        Relationships: [
          {
            foreignKeyName: "routine_items_exercise_fk";
            columns: ["exercise_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      workouts: {
        Row: { id: string; user_id: string; workout_date: string; title: string | null; completed_at: string | null; created_at: string };
        Insert: { id?: string; user_id?: string; workout_date: string; title?: string | null; completed_at?: string | null; created_at?: string };
        Update: { id?: string; user_id?: string; workout_date?: string; title?: string | null; completed_at?: string | null; created_at?: string };
        Relationships: [];
      };
      exercise_logs: {
        Row: {
          id: string;
          user_id: string;
          workout_id: string;
          exercise_id: string;
          weight_kg: number;
          sets: number | null;
          reps: number | null;
          done: boolean;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          workout_id: string;
          exercise_id: string;
          weight_kg: number;
          sets?: number | null;
          reps?: number | null;
          done?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          workout_id?: string;
          exercise_id?: string;
          weight_kg?: number;
          sets?: number | null;
          reps?: number | null;
          done?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exercise_logs_workout_fk";
            columns: ["workout_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "exercise_logs_exercise_fk";
            columns: ["exercise_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      exercise_sets: {
        Row: { id: string; user_id: string; log_id: string; set_no: number; weight_kg: number; reps: number | null; done: boolean };
        Insert: { id?: string; user_id?: string; log_id: string; set_no: number; weight_kg: number; reps?: number | null; done?: boolean };
        Update: { id?: string; user_id?: string; log_id?: string; set_no?: number; weight_kg?: number; reps?: number | null; done?: boolean };
        Relationships: [
          {
            foreignKeyName: "exercise_sets_log_fk";
            columns: ["log_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "exercise_logs";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
    };
    Views: {
      lift_points: {
        Row: {
          user_id: string;
          exercise_id: string;
          date: string;
          weight_kg: number;
          reps: number | null;
          prev_best: number | null;
          is_pr: boolean;
        };
        Relationships: [];
      };
      exercise_stats: {
        Row: { user_id: string; exercise_id: string; sessions: number; best_kg: number };
        Relationships: [];
      };
    };
    Functions: {
      trained_dates: { Args: never; Returns: string[] };
      user_today: { Args: never; Returns: string };
      dashboard_stats: { Args: never; Returns: Json };
      workout_for: { Args: { p_date: string }; Returns: string };
      log_exercise: { Args: { p_date: string; p_exercise_id: string; p_weight_kg: number; p_done: boolean }; Returns: undefined };
      save_exercise_sets: {
        Args: { p_date: string; p_exercise_id: string; p_sets: Json };
        Returns: undefined;
      };
      save_weight_draft: { Args: { p_date: string; p_exercise_id: string; p_weight_kg: number }; Returns: undefined };
      is_admin: { Args: never; Returns: boolean };
      admin_overview: {
        Args: never;
        Returns: {
          total_users: number;
          new_users_7d: number;
          active_users_7d: number;
          workouts_7d: number;
          disabled_users: number;
        }[];
      };
      admin_users: {
        Args: never;
        Returns: {
          id: string;
          email: string | null;
          display_name: string | null;
          is_admin: boolean;
          created_at: string;
          last_sign_in_at: string | null;
          disabled: boolean;
          workouts: number;
          last_workout_on: string | null;
        }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
