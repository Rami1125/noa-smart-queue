export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          branch_id: string | null;
          created_at: string;
          details: Json | null;
          id: number;
          staff_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          branch_id?: string | null;
          created_at?: string;
          details?: Json | null;
          id?: never;
          staff_id?: string | null;
        };
        Update: {
          action?: string;
          branch_id?: string | null;
          created_at?: string;
          details?: Json | null;
          id?: never;
          staff_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_users";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          id: string;
          name: string;
          timezone: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          id?: string;
          name: string;
          timezone?: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          id?: string;
          name?: string;
          timezone?: string;
        };
        Relationships: [];
      };
      counters: {
        Row: {
          active: boolean;
          branch_id: string;
          id: string;
          label: string;
          number: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          branch_id: string;
          id?: string;
          label: string;
          number: number;
        };
        Update: {
          active?: boolean;
          branch_id?: string;
          id?: string;
          label?: string;
          number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "counters_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_request_items: {
        Row: {
          branch_id: string;
          created_at: string;
          customer_note: string | null;
          id: string;
          product_name: string;
          quantity: number;
          request_id: string;
          sku: string | null;
          unit: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          created_at?: string;
          customer_note?: string | null;
          id?: string;
          product_name: string;
          quantity: number;
          request_id: string;
          sku?: string | null;
          unit?: string;
        };
        Update: {
          branch_id?: string;
          created_at?: string;
          customer_note?: string | null;
          id?: string;
          product_name?: string;
          quantity?: number;
          request_id?: string;
          sku?: string | null;
          unit?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_request_items_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_request_items_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "customer_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_requests: {
        Row: {
          access_token: string;
          branch_id: string;
          created_at: string;
          id: string;
          noa_summary: string | null;
          short_code: string;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_token: string;
          branch_id: string;
          created_at?: string;
          id?: string;
          noa_summary?: string | null;
          short_code: string;
          ticket_id: string;
        };
        Update: {
          access_token?: string;
          branch_id?: string;
          created_at?: string;
          id?: string;
          noa_summary?: string | null;
          short_code?: string;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_requests_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_requests_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: true;
            referencedRelation: "queue_tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_counters: {
        Row: {
          branch_id: string;
          day: string;
          last_number: number;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          day: string;
          last_number?: number;
        };
        Update: {
          branch_id?: string;
          day?: string;
          last_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "daily_counters_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      display_devices: {
        Row: {
          active: boolean;
          branch_id: string;
          created_at: string;
          id: string;
          kind: string;
          last_seen_at: string | null;
          name: string;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          branch_id: string;
          created_at?: string;
          id?: string;
          kind: string;
          last_seen_at?: string | null;
          name: string;
          token: string;
        };
        Update: {
          active?: boolean;
          branch_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          last_seen_at?: string | null;
          name?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "display_devices_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      queue_events: {
        Row: {
          branch_id: string;
          counter_id: string | null;
          created_at: string;
          event: string;
          id: number;
          staff_id: string | null;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          counter_id?: string | null;
          created_at?: string;
          event: string;
          id?: never;
          staff_id?: string | null;
          ticket_id: string;
        };
        Update: {
          branch_id?: string;
          counter_id?: string | null;
          created_at?: string;
          event?: string;
          id?: never;
          staff_id?: string | null;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "queue_events_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "queue_events_counter_id_fkey";
            columns: ["counter_id"];
            isOneToOne: false;
            referencedRelation: "counters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "queue_events_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "queue_events_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "queue_tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      queue_tickets: {
        Row: {
          branch_id: string;
          called_at: string | null;
          completed_at: string | null;
          counter_id: string | null;
          created_at: string;
          customer_list_id: string | null;
          day: string;
          id: string;
          kiosk_device_id: string | null;
          language: string;
          queued_at: string;
          recall_count: number;
          service_type: string;
          serving_at: string | null;
          status: string;
          ticket_number: number;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          called_at?: string | null;
          completed_at?: string | null;
          counter_id?: string | null;
          created_at?: string;
          customer_list_id?: string | null;
          day: string;
          id?: string;
          kiosk_device_id?: string | null;
          language?: string;
          queued_at?: string;
          recall_count?: number;
          service_type?: string;
          serving_at?: string | null;
          status?: string;
          ticket_number: number;
        };
        Update: {
          branch_id?: string;
          called_at?: string | null;
          completed_at?: string | null;
          counter_id?: string | null;
          created_at?: string;
          customer_list_id?: string | null;
          day?: string;
          id?: string;
          kiosk_device_id?: string | null;
          language?: string;
          queued_at?: string;
          recall_count?: number;
          service_type?: string;
          serving_at?: string | null;
          status?: string;
          ticket_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "queue_tickets_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "queue_tickets_counter_id_fkey";
            columns: ["counter_id"];
            isOneToOne: false;
            referencedRelation: "counters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "queue_tickets_kiosk_device_id_fkey";
            columns: ["kiosk_device_id"];
            isOneToOne: false;
            referencedRelation: "display_devices";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_sessions: {
        Row: {
          created_at: string;
          expires_at: string;
          staff_id: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at: string;
          staff_id: string;
          token_hash: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          staff_id?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_sessions_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_users";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_users: {
        Row: {
          active: boolean;
          branch_id: string | null;
          created_at: string;
          id: string;
          name: string;
          pin_hash: string;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          branch_id?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          pin_hash: string;
          role: string;
        };
        Update: {
          active?: boolean;
          branch_id?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          pin_hash?: string;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_users_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      system_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      call_next: {
        Args: { _counter: string; _staff: string };
        Returns: {
          branch_id: string;
          called_at: string | null;
          completed_at: string | null;
          counter_id: string | null;
          created_at: string;
          customer_list_id: string | null;
          day: string;
          id: string;
          kiosk_device_id: string | null;
          language: string;
          queued_at: string;
          recall_count: number;
          service_type: string;
          serving_at: string | null;
          status: string;
          ticket_number: number;
        };
        SetofOptions: {
          from: "*";
          to: "queue_tickets";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      issue_ticket: {
        Args: {
          _branch: string;
          _device: string;
          _lang: string;
          _service: string;
        };
        Returns: {
          branch_id: string;
          called_at: string | null;
          completed_at: string | null;
          counter_id: string | null;
          created_at: string;
          customer_list_id: string | null;
          day: string;
          id: string;
          kiosk_device_id: string | null;
          language: string;
          queued_at: string;
          recall_count: number;
          service_type: string;
          serving_at: string | null;
          status: string;
          ticket_number: number;
        };
        SetofOptions: {
          from: "*";
          to: "queue_tickets";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
