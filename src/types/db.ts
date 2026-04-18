export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      answer_records: {
        Row: {
          answered_at: string
          daily_mission_id: string | null
          id: string
          is_correct: boolean
          question_id: string
          response_ms: number
          selected_index: number
          srs_rating: number | null
        }
        Insert: {
          answered_at?: string
          daily_mission_id?: string | null
          id?: string
          is_correct: boolean
          question_id: string
          response_ms: number
          selected_index: number
          srs_rating?: number | null
        }
        Update: {
          answered_at?: string
          daily_mission_id?: string | null
          id?: string
          is_correct?: boolean
          question_id?: string
          response_ms?: number
          selected_index?: number
          srs_rating?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "answer_records_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_missions: {
        Row: {
          completed_at: string | null
          completed_count: number
          date: string
          id: string
          question_ids: Json
          target_count: number
        }
        Insert: {
          completed_at?: string | null
          completed_count?: number
          date: string
          id?: string
          question_ids?: Json
          target_count?: number
        }
        Update: {
          completed_at?: string | null
          completed_count?: number
          date?: string
          id?: string
          question_ids?: Json
          target_count?: number
        }
        Relationships: []
      }
      points_ledger: {
        Row: {
          created_at: string
          delta: number
          id: string
          reason: string
          ref_id: string | null
        }
        Insert: {
          created_at?: string
          delta: number
          id?: string
          reason: string
          ref_id?: string | null
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          reason?: string
          ref_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          pin_hash: string
        }
        Insert: {
          created_at?: string
          display_name: string
          id?: string
          pin_hash: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          pin_hash?: string
        }
        Relationships: []
      }
      questions: {
        Row: {
          active: boolean
          choices: Json
          correct_index: number
          created_at: string
          difficulty: number
          explanation: string | null
          id: string
          stem: string
          topic_id: string
        }
        Insert: {
          active?: boolean
          choices: Json
          correct_index: number
          created_at?: string
          difficulty: number
          explanation?: string | null
          id?: string
          stem: string
          topic_id: string
        }
        Update: {
          active?: boolean
          choices?: Json
          correct_index?: number
          created_at?: string
          difficulty?: number
          explanation?: string | null
          id?: string
          stem?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      redemption_requests: {
        Row: {
          id: string
          parent_note: string | null
          point_cost_snapshot: number
          requested_at: string
          resolved_at: string | null
          reward_id: string
          status: string
        }
        Insert: {
          id?: string
          parent_note?: string | null
          point_cost_snapshot: number
          requested_at?: string
          resolved_at?: string | null
          reward_id: string
          status?: string
        }
        Update: {
          id?: string
          parent_note?: string | null
          point_cost_snapshot?: number
          requested_at?: string
          resolved_at?: string | null
          reward_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "redemption_requests_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "reward_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_catalog: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          name: string
          point_cost: number
        }
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name: string
          point_cost: number
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          point_cost?: number
        }
        Relationships: []
      }
      srs_cards: {
        Row: {
          difficulty: number
          due_at: string | null
          id: string
          lapses: number
          last_review_at: string | null
          question_id: string
          reps: number
          stability: number
          state: number
        }
        Insert: {
          difficulty?: number
          due_at?: string | null
          id?: string
          lapses?: number
          last_review_at?: string | null
          question_id: string
          reps?: number
          stability?: number
          state?: number
        }
        Update: {
          difficulty?: number
          due_at?: string | null
          id?: string
          lapses?: number
          last_review_at?: string | null
          question_id?: string
          reps?: number
          stability?: number
          state?: number
        }
        Relationships: [
          {
            foreignKeyName: "srs_cards_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: true
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      streaks: {
        Row: {
          current_days: number
          freeze_tokens: number
          id: string
          last_completed_date: string | null
          last_freeze_grant_month: string | null
          last_weekly_bonus_week: string | null
          longest_days: number
        }
        Insert: {
          current_days?: number
          freeze_tokens?: number
          id?: string
          last_completed_date?: string | null
          last_freeze_grant_month?: string | null
          last_weekly_bonus_week?: string | null
          longest_days?: number
        }
        Update: {
          current_days?: number
          freeze_tokens?: number
          id?: string
          last_completed_date?: string | null
          last_freeze_grant_month?: string | null
          last_weekly_bonus_week?: string | null
          longest_days?: number
        }
        Relationships: []
      }
      streak_refill_log: {
        Row: {
          id: string
          note: string | null
          refilled_at: string
        }
        Insert: {
          id?: string
          note?: string | null
          refilled_at?: string
        }
        Update: {
          id?: string
          note?: string | null
          refilled_at?: string
        }
        Relationships: []
      }
      subjects: {
        Row: {
          id: string
          name: string
          order_idx: number
        }
        Insert: {
          id?: string
          name: string
          order_idx: number
        }
        Update: {
          id?: string
          name?: string
          order_idx?: number
        }
        Relationships: []
      }
      topics: {
        Row: {
          id: string
          name: string
          order_idx: number
          subject_id: string
        }
        Insert: {
          id?: string
          name: string
          order_idx: number
          subject_id: string
        }
        Update: {
          id?: string
          name?: string
          order_idx?: number
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topics_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      points_balance: {
        Row: {
          balance: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
