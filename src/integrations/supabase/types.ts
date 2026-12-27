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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      forensic_scans: {
        Row: {
          brand_kit: Json | null
          brand_kit_status: NonNullable<Json>
          company_name: string | null
          completed_at: string | null
          created_at: string
          creator_email: string | null
          creator_name: string | null
          creator_profile_id: string | null
          creator_user_id: string | null
          error_message: string | null
          hubspot_account_id: string | null
          id: string
          lead_email: string | null
          lead_name: string | null
          lead_phone: string | null
          portal_source: string | null
          private_intake: boolean
          raw_findings: NonNullable<Json>
          rep_code: string | null
          report: Json | null
          report_source: string
          requested_by: string | null
          requester_kind: string
          source_notified_at: string | null
          stage_status: NonNullable<Json>
          status: string
          target_url: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_kit?: Json | null
          brand_kit_status?: NonNullable<Json>
          company_name?: string | null
          completed_at?: string | null
          created_at?: string
          creator_email?: string | null
          creator_name?: string | null
          creator_profile_id?: string | null
          creator_user_id?: string | null
          error_message?: string | null
          hubspot_account_id?: string | null
          id?: string
          lead_email?: string | null
          lead_name?: string | null
          lead_phone?: string | null
          portal_source?: string | null
          private_intake?: boolean
          raw_findings?: NonNullable<Json>
          rep_code?: string | null
          report?: Json | null
          report_source?: string
          requested_by?: string | null
          requester_kind?: string
          source_notified_at?: string | null
          stage_status?: NonNullable<Json>
          status?: string
          target_url: string
          updated_at?: string
        }
        Update: {
          brand_kit?: Json | null
          brand_kit_status?: NonNullable<Json>
          company_name?: string | null
          completed_at?: string | null
          created_at?: string
          creator_email?: string | null
          creator_name?: string | null
          creator_profile_id?: string | null
          creator_user_id?: string | null
          error_message?: string | null
          hubspot_account_id?: string | null
          id?: string
          lead_email?: string | null
          lead_name?: string | null
          lead_phone?: string | null
          portal_source?: string | null
          private_intake?: boolean
          raw_findings?: NonNullable<Json>
          rep_code?: string | null
          report?: Json | null
          report_source?: string
          requested_by?: string | null
          requester_kind?: string
          source_notified_at?: string | null
          stage_status?: NonNullable<Json>
          status?: string
          target_url?: string
          updated_at?: string
        }
        Relationships: []
      }
      mindprint_account_links: {
        Row: {
          auth_user_id: string
          linked_at: string
          vault_id: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          linked_at?: string
          vault_id: string
        }
        Update: {
          auth_user_id?: string
          linked_at?: string
          vault_id?: string
        }
        Relationships: []
      }
      mindprint_campaigns: {
        Row: {
          body_text: string
          created_at: string
          id: string
          last_error: string | null
          name: string
          provider_broadcast_id: string | null
          queued_at: string | null
          segment_id: string | null
          status: string
          subject: string
          test_sent_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_text: string
          created_at?: string
          id?: string
          last_error?: string | null
          name: string
          provider_broadcast_id?: string | null
          queued_at?: string | null
          segment_id?: string | null
          status?: string
          subject: string
          test_sent_at?: string | null
          updated_at?: string
        }
        Update: {
          body_text?: string
          created_at?: string
          id?: string
          last_error?: string | null
          name?: string
          provider_broadcast_id?: string | null
          queued_at?: string | null
          segment_id?: string | null
          status?: string
          subject?: string
          test_sent_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      mindprint_conversations: {
        Row: {
          id: string
          messages: NonNullable<Json>
          mindprint_id: string
          owner_id: string
          subject_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          messages?: NonNullable<Json>
          mindprint_id: string
          owner_id: string
          subject_name: string
          updated_at?: string
        }
        Update: {
          id?: string
          messages?: NonNullable<Json>
          mindprint_id?: string
          owner_id?: string
          subject_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      mindprint_import_contacts: {
        Row: {
          company_name: string | null
          email: string | null
          first_name: string
          full_name: string
          id: number
          imported_at: string
          last_name: string
          linkedin_profile_key: string
          linkedin_url: string
          phone: string | null
          source_file: string
          source_record_id: string | null
          vault_id: string
        }
        ComputedFields: never
        Insert: {
          company_name?: string | null
          email?: string | null
          first_name?: string
          full_name?: string
          id?: number
          imported_at?: string
          last_name?: string
          linkedin_profile_key: string
          linkedin_url: string
          phone?: string | null
          source_file?: string
          source_record_id?: string | null
          vault_id: string
        }
        Update: {
          company_name?: string | null
          email?: string | null
          first_name?: string
          full_name?: string
          id?: number
          imported_at?: string
          last_name?: string
          linkedin_profile_key?: string
          linkedin_url?: string
          phone?: string | null
          source_file?: string
          source_record_id?: string | null
          vault_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mindprint_import_contacts_vault_id_fkey"
            columns: ["vault_id"]
            isOneToOne: false
            referencedRelation: "mindprint_vault"
            referencedColumns: ["id"]
          },
        ]
      }
      mindprint_public_leads: {
        Row: {
          company: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          input_mode: string
          linkedin_url: string | null
          notes: string | null
          phone: string | null
          profile_text: string | null
          scan_preview: Json | null
          scan_status: string
          source_count: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          input_mode: string
          linkedin_url?: string | null
          notes?: string | null
          phone?: string | null
          profile_text?: string | null
          scan_preview?: Json | null
          scan_status?: string
          source_count?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          input_mode?: string
          linkedin_url?: string | null
          notes?: string | null
          phone?: string | null
          profile_text?: string | null
          scan_preview?: Json | null
          scan_status?: string
          source_count?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      mindprint_public_orders: {
        Row: {
          access_token_hash: string | null
          created_at: string
          delivered_at: string | null
          delivery_error: string | null
          delivery_message_id: string | null
          email: string | null
          expires_at: string
          id: string
          linkedin_url: string
          paid_at: string | null
          preview: NonNullable<Json>
          report_html: string
          status: string
          stripe_payment_id: string | null
          stripe_session_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_token_hash?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_error?: string | null
          delivery_message_id?: string | null
          email?: string | null
          expires_at?: string
          id?: string
          linkedin_url: string
          paid_at?: string | null
          preview?: NonNullable<Json>
          report_html?: string
          status?: string
          stripe_payment_id?: string | null
          stripe_session_id?: string | null
        }
        Update: {
          access_token_hash?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_error?: string | null
          delivery_message_id?: string | null
          email?: string | null
          expires_at?: string
          id?: string
          linkedin_url?: string
          paid_at?: string | null
          preview?: NonNullable<Json>
          report_html?: string
          status?: string
          stripe_payment_id?: string | null
          stripe_session_id?: string | null
        }
        Relationships: []
      }
      mindprint_public_scan_usage: {
        Row: {
          client_hash: string
          created_at: string
          id: string
          url_hash: string
        }
        ComputedFields: never
        Insert: {
          client_hash: string
          created_at?: string
          id?: string
          url_hash: string
        }
        Update: {
          client_hash?: string
          created_at?: string
          id?: string
          url_hash?: string
        }
        Relationships: []
      }
      mindprint_research_cache: {
        Row: {
          cache_key: string
          changed_at: string
          checked_at: string
          content_hash: string
          expires_at: string
          first_seen_at: string
          kind: string
          owner_id: string
          payload: NonNullable<Json>
          provider: string
          source_url: string | null
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          changed_at?: string
          checked_at?: string
          content_hash: string
          expires_at: string
          first_seen_at?: string
          kind: string
          owner_id: string
          payload: NonNullable<Json>
          provider?: string
          source_url?: string | null
        }
        Update: {
          cache_key?: string
          changed_at?: string
          checked_at?: string
          content_hash?: string
          expires_at?: string
          first_seen_at?: string
          kind?: string
          owner_id?: string
          payload?: NonNullable<Json>
          provider?: string
          source_url?: string | null
        }
        Relationships: []
      }
      mindprint_site_events: {
        Row: {
          campaign: string
          country: string
          created_at: string
          device: string
          event: string
          id: number
          label: string
          path: string
          referrer_host: string
          session: string
          visitor: string
        }
        ComputedFields: never
        Insert: {
          campaign?: string
          country?: string
          created_at?: string
          device?: string
          event: string
          id?: number
          label?: string
          path?: string
          referrer_host?: string
          session: string
          visitor: string
        }
        Update: {
          campaign?: string
          country?: string
          created_at?: string
          device?: string
          event?: string
          id?: number
          label?: string
          path?: string
          referrer_host?: string
          session?: string
          visitor?: string
        }
        Relationships: []
      }
      mindprint_vault: {
        Row: {
          id: string
          state: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id: string
          state?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          id?: string
          state?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      mindprint_apply_vault_delta: {
        Args: { p_delta: Json; p_id: string; p_max: number }
        Returns: Json
      }
      mindprint_vault_text: {
        Args: { p_id: string }
        Returns: {
          state: string
          updated_at: string
        }[]
      }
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
