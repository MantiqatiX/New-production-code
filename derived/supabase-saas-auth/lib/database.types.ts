export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      profiles: Table<{
        id: string
        email: string | null
        full_name: string | null
        avatar_url: string | null
        onboarding_completed: boolean | null
        created_at: string | null
        updated_at: string | null
      }>
      organizations: Table<{
        id: string
        name: string
        slug: string
        logo_url: string | null
        plan: string
        created_at: string | null
        updated_at: string | null
      }>
      organization_members: Table<{
        id: string
        org_id: string
        user_id: string
        role: string
        joined_at: string | null
      }>
      invitations: Table<{
        id: string
        org_id: string
        email: string
        token: string
        role: string
        invited_by: string | null
        accepted_at: string | null
        expires_at: string | null
        created_at: string | null
      }>
      subscriptions: Table<{
        id: string
        org_id: string
        stripe_subscription_id: string | null
        stripe_customer_id: string | null
        plan: string
        status: string
        current_period_start: string | null
        current_period_end: string | null
        cancel_at_period_end: boolean | null
        created_at: string | null
        updated_at: string | null
      }>
      notifications: Table<{
        id: string
        user_id: string
        org_id: string | null
        type: string
        title: string
        body: string | null
        message: string | null
        data: Json | null
        read: boolean
        read_at: string | null
        created_at: string | null
      }>
      api_keys: Table<{
        id: string
        org_id: string
        user_id: string
        name: string
        key_hash: string
        key_prefix: string
        last_used_at: string | null
        expires_at: string | null
        revoked_at: string | null
        created_at: string
      }>
      webhooks: Table<{
        id: string
        org_id: string
        url: string
        secret: string
        events: string[]
        enabled: boolean
        last_fired_at: string | null
        created_at: string
      }>
      audit_logs: Table<{
        id: string
        org_id: string | null
        user_id: string | null
        action: string
        resource_type: string
        resource_id: string | null
        metadata: Json | null
        ip_address: string | null
        user_agent: string | null
        created_at: string
      }>
    }
    Views: Record<string, never>
    Functions: {
      accept_invitation: {
        Args: { invite_token: string }
        Returns: Json
      }
      log_audit_event: {
        Args: {
          p_org_id: string | null
          p_user_id: string | null
          p_action: string
          p_resource_type: string
          p_resource_id?: string | null
          p_metadata?: Json
        }
        Returns: string
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
