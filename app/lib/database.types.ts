
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "accepted_reports": {
                  Row: {
                    "accepted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"blocked_senders": {
                  Row: {
                    "blocked_at": string,"email": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_at"?: string,"email": string,"reason": string
                  }
                  Update: {
                    "blocked_at"?: string,"email"?: string,"reason"?: string
                  }
                  Relationships: [
                    
                  ]
                },"collection_sources": {
                  Row: {
                    "enabled_at": string,"has_permission": boolean,"is_enabled": boolean,"last_success_at": string | null,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled_at"?: string,"has_permission"?: boolean,"is_enabled"?: boolean,"last_success_at"?: string | null,"name": string
                  }
                  Update: {
                    "enabled_at"?: string,"has_permission"?: boolean,"is_enabled"?: boolean,"last_success_at"?: string | null,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"daily_counts": {
                  Row: {
                    "amount": number,"day": string,"kind": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"day": string,"kind": string
                  }
                  Update: {
                    "amount"?: number,"day"?: string,"kind"?: string
                  }
                  Relationships: [
                    
                  ]
                },"event_emails": {
                  Row: {
                    "attempts": number,"created_at": string,"event_id": string,"id": string,"kind": string,"last_problem": string | null,"next_attempt_at": string,"sent_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"event_id": string,"id"?: string,"kind": string,"last_problem"?: string | null,"next_attempt_at"?: string,"sent_at"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"event_id"?: string,"id"?: string,"kind"?: string,"last_problem"?: string | null,"next_attempt_at"?: string,"sent_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_emails_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_submissions"
      referencedColumns: ["event_id"]
    }
                  ]
                },"event_performances": {
                  Row: {
                    "ends_at": string | null,"event_id": string,"id": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ends_at"?: string | null,"event_id": string,"id"?: string,"starts_at": string
                  }
                  Update: {
                    "ends_at"?: string | null,"event_id"?: string,"id"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_performances_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_reports": {
                  Row: {
                    "attempts": number,"event_id": string,"id": string,"kind": string,"last_problem": string | null,"message": string | null,"next_attempt_at": string,"reported_at": string,"sent_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"event_id": string,"id"?: string,"kind": string,"last_problem"?: string | null,"message"?: string | null,"next_attempt_at"?: string,"reported_at"?: string,"sent_at"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"event_id"?: string,"id"?: string,"kind"?: string,"last_problem"?: string | null,"message"?: string | null,"next_attempt_at"?: string,"reported_at"?: string,"sent_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_reports_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_submissions": {
                  Row: {
                    "changes_event": string | null,"contact_email": string,"decided_at": string | null,"decision": string | null,"event_id": string,"fingerprint": string,"refusal_reason": string | null,"submitted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changes_event"?: string | null,"contact_email": string,"decided_at"?: string | null,"decision"?: string | null,"event_id": string,"fingerprint": string,"refusal_reason"?: string | null,"submitted_at"?: string
                  }
                  Update: {
                    "changes_event"?: string | null,"contact_email"?: string,"decided_at"?: string | null,"decision"?: string | null,"event_id"?: string,"fingerprint"?: string,"refusal_reason"?: string | null,"submitted_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_submissions_changes_event_fkey"
      columns: ["changes_event"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_submissions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "address": string | null,"age_max": number | null,"age_min": number | null,"area": string | null,"cancelled_at": string | null,"category": string,"checked_at": string | null,"created_at": string,"description": string | null,"id": string,"is_published": boolean,"organiser": string | null,"organiser_url": string | null,"price_max": number | null,"price_min": number | null,"source": string | null,"source_key": string | null,"title": string,"venue": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"age_max"?: number | null,"age_min"?: number | null,"area"?: string | null,"cancelled_at"?: string | null,"category": string,"checked_at"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_published"?: boolean,"organiser"?: string | null,"organiser_url"?: string | null,"price_max"?: number | null,"price_min"?: number | null,"source"?: string | null,"source_key"?: string | null,"title": string,"venue"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"age_max"?: number | null,"age_min"?: number | null,"area"?: string | null,"cancelled_at"?: string | null,"category"?: string,"checked_at"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_published"?: boolean,"organiser"?: string | null,"organiser_url"?: string | null,"price_max"?: number | null,"price_min"?: number | null,"source"?: string | null,"source_key"?: string | null,"title"?: string,"venue"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"site_admins": {
                  Row: {
                    "email_hash": string,"is_only": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "email_hash": string,"is_only"?: boolean
                  }
                  Update: {
                    "email_hash"?: string,"is_only"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"site_keys": {
                  Row: {
                    "is_only": boolean,"key_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "is_only"?: boolean,"key_hash": string
                  }
                  Update: {
                    "is_only"?: boolean,"key_hash"?: string
                  }
                  Relationships: [
                    
                  ]
                },"source_alerts": {
                  Row: {
                    "attempts": number,"created_at": string,"id": string,"kind": string,"last_problem": string | null,"next_attempt_at": string,"quiet_since": string,"sent_at": string | null,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"kind": string,"last_problem"?: string | null,"next_attempt_at"?: string,"quiet_since": string,"sent_at"?: string | null,"source": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"kind"?: string,"last_problem"?: string | null,"next_attempt_at"?: string,"quiet_since"?: string,"sent_at"?: string | null,"source"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "source_alerts_source_fkey"
      columns: ["source"]
isOneToOne: false
      referencedRelation: "collection_sources"
      referencedColumns: ["name"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_block_sender":
{ Args: { "hide_events": boolean,"reason": string,"wanted_id": string }; Returns: string
                           },
"admin_close_report":
{ Args: { "report_id": string }; Returns: string
                           },
"admin_event":
{ Args: { "wanted_id": string }; Returns: Json
                           },
"admin_find_events":
{ Args: { "wanted": string }; Returns: {
              "event_id": string,"starts_at": string,"state": string,"title": string
            }[]
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_show_event":
{ Args: { "is_shown": boolean,"wanted_id": string }; Returns: string
                           },
"admin_site_use":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_switch_source":
{ Args: { "is_on": boolean,"source": string }; Returns: string
                           },
"admin_unblock_sender":
{ Args: { "blocked_email": string }; Returns: string
                           },
"allow_sending_again":
{ Args: { "sent_id": string }; Returns: undefined
                           },
"apply_change":
{ Args: { "change_id": string,"changed_event": string }; Returns: undefined
                           },
"change_my_event":
{ Args: { "submission": Json,"wanted_id": string }; Returns: string
                           },
"check_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"check_site_key":
{ Args: { "site_key": string }; Returns: undefined
                           },
"count_visits":
{ Args: { "kinds": (string)[],"site_key": string }; Returns: undefined
                           },
"decide_submission":
{ Args: { "reason": string,"site_key": string,"verdict": string,"wanted_id": string }; Returns: string
                           },
"decide_submission_as_admin":
{ Args: { "reason": string,"verdict": string,"wanted_id": string }; Returns: string
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_old_accounts":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_old_blocks":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_old_reports":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_old_submissions":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"event_details":
{ Args: { "as_of": string,"wanted_id": string }; Returns: {
              "address": string,"age_max": number,"age_min": number,"area": string,"category": string,"checked_at": string,"description": string,"event_id": string,"is_cancelled": boolean,"last_performance": Json,"organiser": string,"organiser_url": string,"performances": Json,"price_max": number,"price_min": number,"title": string,"unchecked_since": string,"venue": string
            }[]
                           },
"event_is_over":
{ Args: { "wanted_id": string }; Returns: boolean
                           },
"event_is_waiting":
{ Args: { "wanted_id": string }; Returns: boolean
                           },
"event_state":
{ Args: { "wanted_id": string }; Returns: string
                           },
"health_check":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"hide_event":
{ Args: { "wanted_id": string }; Returns: undefined
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin_email":
{ Args: { "email": string }; Returns: boolean
                           },
"is_put_away":
{ Args: { "wanted_id": string }; Returns: boolean
                           },
"last_change":
{ Args: { "wanted_id": string }; Returns: Json
                           },
"lock_own_event":
{ Args: { "my_email": string,"wanted_id": string }; Returns: boolean
                           },
"manage_my_event":
{ Args: { "step": string,"wanted_id": string }; Returns: string
                           },
"match_key":
{ Args: { "written": string }; Returns: string
                           },
"my_event":
{ Args: { "wanted_id": string }; Returns: Json
                           },
"my_events":
{ Args: Record<PropertyKey, never>; Returns: {
              "category": string,"change_refusal_reason": string,"change_state": string,"event_id": string,"refusal_reason": string,"starts_at": string,"state": string,"title": string
            }[]
                           },
"organiser_email":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"quiet_sources":
{ Args: Record<PropertyKey, never>; Returns: {
              "last_success_at": string,"source": string
            }[]
                           },
"record_alert_result":
{ Args: { "alert_id": string,"problem": string,"site_key": string,"was_sent": boolean }; Returns: undefined
                           },
"record_email_result":
{ Args: { "email_id": string,"problem": string,"site_key": string,"was_sent": boolean }; Returns: undefined
                           },
"record_report_result":
{ Args: { "problem": string,"report_id": string,"site_key": string,"was_sent": boolean }; Returns: undefined
                           },
"report_event":
{ Args: { "kind": string,"message": string,"site_key": string,"wanted_id": string }; Returns: string
                           },
"set_site_admin":
{ Args: { "email_hash": string }; Returns: undefined
                           },
"set_site_key":
{ Args: { "key_hash": string }; Returns: undefined
                           },
"source_is_enabled":
{ Args: { "source": string }; Returns: boolean
                           },
"source_is_shown":
{ Args: { "source": string }; Returns: boolean
                           },
"store_collection":
{ Args: { "accept_fewer"?: boolean,"collected_events": Json,"collected_source": string,"from_day": string,"until_day": string }; Returns: Json
                           },
"store_submission":
{ Args: { "changed_event": string,"submission": Json }; Returns: string
                           },
"submission_for_review":
{ Args: { "site_key": string,"wanted_id": string }; Returns: Json
                           },
"submit_event":
{ Args: { "submission": Json }; Returns: string
                           },
"take_due_alerts":
{ Args: { "site_key": string }; Returns: Json
                           },
"take_due_emails":
{ Args: { "site_key": string }; Returns: Json
                           },
"take_due_reports":
{ Args: { "site_key": string }; Returns: Json
                           },
"title_key":
{ Args: { "title": string }; Returns: string
                           },
"unchecked_since":
{ Args: { "as_of": string,"checked_at": string }; Returns: string
                           },
"upcoming_event_cards":
{ Args: { "as_of": string,"at_times"?: (string)[],"for_age"?: number,"in_area"?: string,"in_categories"?: (string)[],"on_weekdays"?: (number)[],"page_offset": number,"page_size": number,"price_limit"?: number }; Returns: {
              "age_max": number,"age_min": number,"area": string,"category": string,"day": string,"event_id": string,"is_match": boolean,"performances": Json,"price_max": number,"price_min": number,"title": string,"unchecked_since": string
            }[]
                           },
"upcoming_event_ids":
{ Args: { "as_of": string }; Returns: (string)[]
                           },
"waiting_too_long":
{ Args: Record<PropertyKey, never>; Returns: {
              "emails_waiting": number,"events_waiting": number,"has_site_key": boolean
            }[]
                           },
"withdraw_waiting":
{ Args: { "wanted_id": string }; Returns: boolean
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
