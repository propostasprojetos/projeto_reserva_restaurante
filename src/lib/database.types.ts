export type AdminRole = 'owner' | 'manager' | 'staff';
export type ApprovalMode = 'auto' | 'manual';
export type CapacityMode = 'location' | 'table';
export type EntityStatus = 'active' | 'inactive' | 'archived';
export type BlockScope = 'full_day' | 'time_range' | 'date_range' | 'location';
export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'completed'
  | 'no_show'
  | 'expired';

export type RestaurantRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  whatsapp_template: string | null;
  primary_color: string;
  accent_color: string;
  background_color: string;
  surface_color: string;
  text_muted_color: string;
  timezone: string;
  approval_mode: ApprovalMode;
  pending_expiration_minutes: number;
  capacity_mode: CapacityMode;
  default_duration_min: number;
  slot_interval_min: number;
  min_advance_min: number;
  max_advance_days: number;
  low_availability_threshold: number;
  privacy_policy_text: string | null;
  data_retention_days: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type AdminUserRow = {
  id: string;
  restaurant_id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type LocationRow = {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  max_capacity: number;
  status: EntityStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type TableRow = {
  id: string;
  restaurant_id: string;
  location_id: string;
  code: string;
  seats: number;
  min_seats: number;
  status: EntityStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type OperatingHourRow = {
  id: string;
  restaurant_id: string;
  day_of_week: number;
  open_time: string;
  close_time: string;
  slot_step_min: number | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type CapacityRuleRow = {
  id: string;
  restaurant_id: string;
  enable_max_reservations_per_day: boolean;
  max_reservations_per_day: number | null;
  enable_max_guests_per_day: boolean;
  max_guests_per_day: number | null;
  enable_max_guests_per_res: boolean;
  max_guests_per_reservation: number;
  enable_max_reservations_per_slot: boolean;
  max_reservations_per_slot: number | null;
  enable_max_concurrent_guests: boolean;
  max_concurrent_guests: number;
  enable_location_capacity: boolean;
  enable_table_capacity: boolean;
  created_at: string;
  updated_at: string;
}

export type RuleExceptionRow = {
  id: string;
  restaurant_id: string;
  exception_date: string;
  location_id: string | null;
  max_reservations_per_day: number | null;
  max_guests_per_day: number | null;
  max_guests_per_reservation: number | null;
  max_reservations_per_slot: number | null;
  max_concurrent_guests: number | null;
  location_max_capacity: number | null;
  notes: string | null;
  active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type BlockRow = {
  id: string;
  restaurant_id: string;
  scope: BlockScope;
  location_id: string | null;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  reason: string;
  active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type ReservationReasonRow = {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  suggested_duration_min: number | null;
  status: EntityStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type PublicReservationReason = {
  id: string;
  name: string;
  description: string | null;
  suggested_duration_min: number | null;
  sort_order: number;
};

export type DurationAnalyticsBucket = {
  sample_count: number;
  avg_min: number;
  median_min: number;
  suggested_min: number | null;
};

export type DurationAnalytics = {
  ok: boolean;
  message?: string;
  overall: DurationAnalyticsBucket & { min_min: number; max_min: number };
  by_reason: Array<
    DurationAnalyticsBucket & {
      reason_id: string | null;
      reason_name: string;
      configured_duration_min: number | null;
      min_min: number;
      max_min: number;
    }
  >;
  by_party_size: Array<DurationAnalyticsBucket & { bucket_label: string; sort_idx: number }>;
};

export type ReservationRow = {
  id: string;
  restaurant_id: string;
  protocol: string;
  location_id: string;
  table_id: string | null;
  reason_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  notes: string | null;
  party_size: number;
  reservation_date: string;
  start_at: string;
  end_at: string;
  duration_min: number;
  checked_in_at: string | null;
  checked_out_at: string | null;
  actual_duration_min: number | null;
  status: ReservationStatus;
  expires_at: string | null;
  source: 'public' | 'admin';
  idempotency_key: string | null;
  cancelled_by: 'customer' | 'admin' | 'system' | null;
  cancellation_reason: string | null;
  lgpd_consent_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export type ReservationHistoryRow = {
  id: string;
  reservation_id: string;
  restaurant_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  change_summary: string | null;
  created_at: string;
}

export type AuditLogRow = {
  id: string;
  restaurant_id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type PrivacyRequestRow = {
  id: string;
  restaurant_id: string;
  requester_name: string;
  requester_contact: string;
  request_type: 'access' | 'correction' | 'anonymization' | 'deletion' | 'other';
  status: 'open' | 'in_progress' | 'resolved' | 'rejected';
  notes: string | null;
  handled_by: string | null;
  created_at: string;
  resolved_at: string | null;
}

export type PublicRestaurantInfo = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  primary_color: string;
  accent_color: string;
  background_color: string;
  surface_color: string;
  text_muted_color: string;
  timezone: string;
  approval_mode: ApprovalMode;
  capacity_mode: CapacityMode;
  default_duration_min: number;
  min_advance_min: number;
  max_advance_days: number;
  privacy_policy_text: string | null;
};

export type PublicLocation = {
  id: string;
  name: string;
  description: string | null;
  max_capacity: number;
  sort_order: number;
};

export type AvailableSlot = {
  slot_time: string;
  location_id: string;
  location_name: string;
  available: boolean;
  reason_code: string;
  reason_message: string;
  remaining_guests: number;
};

export type MonthAvailabilityDay = {
  day_date: string;
  status: 'available' | 'low' | 'full' | 'closed';
  available_slots: number;
  total_slots: number;
  availability_pct: number;
};

export type ReservationRpcResponse = {
  ok: boolean;
  duplicate?: boolean;
  code?: string;
  message?: string;
  id?: string;
  protocol?: string;
  date?: string;
  time?: string;
  party_size?: number;
  location_name?: string;
  reason_name?: string | null;
  duration_min?: number;
  status?: ReservationStatus;
  expires_at?: string | null;
};

type TableDef<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      restaurants: TableDef<RestaurantRow>;
      admin_users: TableDef<AdminUserRow>;
      locations: TableDef<LocationRow>;
      tables: TableDef<TableRow>;
      operating_hours: TableDef<OperatingHourRow>;
      capacity_rules: TableDef<CapacityRuleRow>;
      rule_exceptions: TableDef<RuleExceptionRow>;
      blocks: TableDef<BlockRow>;
      reservation_reasons: TableDef<ReservationReasonRow>;
      reservations: TableDef<ReservationRow>;
      reservation_history: TableDef<ReservationHistoryRow>;
      audit_logs: TableDef<AuditLogRow>;
      privacy_requests: TableDef<PrivacyRequestRow>;
    };
    Views: Record<string, never>;
    Functions: {
      get_public_restaurant_info: {
        Args: { p_slug?: string };
        Returns: PublicRestaurantInfo[];
      };
      get_public_locations: {
        Args: { p_restaurant_id: string };
        Returns: PublicLocation[];
      };
      get_public_reservation_reasons: {
        Args: { p_restaurant_id: string };
        Returns: PublicReservationReason[];
      };
      get_available_slots: {
        Args: {
          p_restaurant_id: string;
          p_date: string;
          p_party_size: number;
          p_location_id?: string | null;
          p_reason_id?: string | null;
        };
        Returns: AvailableSlot[];
      };
      get_month_availability: {
        Args: {
          p_restaurant_id: string;
          p_year: number;
          p_month: number;
          p_party_size?: number;
          p_location_id?: string | null;
        };
        Returns: MonthAvailabilityDay[];
      };
      create_public_reservation: {
        Args: {
          p_restaurant_id: string;
          p_date: string;
          p_time: string;
          p_party_size: number;
          p_location_id: string;
          p_customer_name: string;
          p_customer_phone: string;
          p_customer_email?: string | null;
          p_notes?: string | null;
          p_idempotency_key?: string | null;
          p_lgpd_consent?: boolean;
          p_reason_id?: string | null;
        };
        Returns: ReservationRpcResponse;
      };
      admin_create_reservation: {
        Args: {
          p_restaurant_id: string;
          p_date: string;
          p_time: string;
          p_party_size: number;
          p_location_id: string;
          p_customer_name: string;
          p_customer_phone: string;
          p_customer_email?: string | null;
          p_notes?: string | null;
          p_duration_min?: number | null;
          p_table_id?: string | null;
          p_status?: string;
          p_reason_id?: string | null;
        };
        Returns: ReservationRpcResponse;
      };
      admin_approve_reservation: {
        Args: { p_reservation_id: string };
        Returns: ReservationRpcResponse;
      };
      admin_update_reservation: {
        Args: {
          p_reservation_id: string;
          p_date: string;
          p_time: string;
          p_party_size: number;
          p_location_id: string;
          p_customer_name: string;
          p_customer_phone: string;
          p_customer_email?: string | null;
          p_notes?: string | null;
          p_duration_min?: number | null;
          p_table_id?: string | null;
          p_reason_id?: string | null;
        };
        Returns: ReservationRpcResponse;
      };
      admin_record_checkin: {
        Args: {
          p_reservation_id: string;
          p_checked_in_at?: string;
        };
        Returns: { ok: boolean; message?: string; checked_in_at?: string };
      };
      admin_record_checkout: {
        Args: {
          p_reservation_id: string;
          p_checked_out_at?: string;
          p_checked_in_at?: string | null;
        };
        Returns: {
          ok: boolean;
          message?: string;
          checked_in_at?: string;
          checked_out_at?: string;
          actual_duration_min?: number;
          status?: ReservationStatus;
        };
      };
      get_duration_analytics: {
        Args: { p_restaurant_id: string };
        Returns: DurationAnalytics;
      };
      submit_privacy_request: {
        Args: {
          p_restaurant_id: string;
          p_requester_name: string;
          p_contact: string;
          p_request_type: string;
          p_notes?: string | null;
        };
        Returns: {
          ok: boolean;
          id?: string;
          message?: string;
        };
      };
      admin_anonymize_expired_data: {
        Args: {
          p_restaurant_id: string;
          p_dry_run?: boolean;
        };
        Returns: {
          ok: boolean;
          dry_run?: boolean;
          retention_days?: number;
          cutoff_date?: string;
          affected_count?: number;
          message?: string;
        };
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
