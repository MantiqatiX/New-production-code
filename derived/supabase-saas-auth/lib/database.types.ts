export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type Relationship = {
  foreignKeyName: string
  columns: string[]
  isOneToOne: boolean
  referencedRelation: string
  referencedColumns: string[]
}

type Table<
  Row extends Record<string, unknown>,
  Required extends keyof Row = never,
  Relations extends Relationship[] = [],
> = {
  Row: Row
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>
  Update: Partial<Row>
  Relationships: Relations
}

type OrgRel = [{
  foreignKeyName: string
  columns: ['org_id']
  isOneToOne: false
  referencedRelation: 'organizations'
  referencedColumns: ['id']
}]

export interface Database {
  public: {
    Tables: {
      profiles: Table<{
        id: string; email: string | null; full_name: string | null
        avatar_url: string | null; onboarding_completed: boolean | null
        created_at: string | null; updated_at: string | null
      }, 'id'>
      organizations: Table<{
        id: string; name: string; slug: string; logo_url: string | null
        plan: string; created_at: string | null; updated_at: string | null
      }, 'name' | 'slug'>
      organization_members: Table<{
        id: string; org_id: string; user_id: string; role: string; joined_at: string | null
      }, 'org_id' | 'user_id', OrgRel>
      invitations: Table<{
        id: string; org_id: string; email: string; token: string; role: string
        invited_by: string | null; accepted_at: string | null
        expires_at: string | null; created_at: string | null
      }, 'org_id' | 'email', OrgRel>
      subscriptions: Table<{
        id: string; org_id: string; stripe_subscription_id: string | null
        stripe_customer_id: string | null; plan: string; status: string
        current_period_start: string | null; current_period_end: string | null
        cancel_at_period_end: boolean | null; created_at: string | null; updated_at: string | null
      }, 'org_id', OrgRel>
      notifications: Table<{
        id: string; user_id: string; org_id: string | null; type: string; title: string
        body: string | null; data: Json | null; read_at: string | null; created_at: string | null
      }, 'user_id' | 'type' | 'title', OrgRel>
      api_keys: Table<{
        id: string; org_id: string; user_id: string; name: string; key_hash: string; key_prefix: string
        last_used_at: string | null; expires_at: string | null; revoked_at: string | null; created_at: string
      }, 'org_id' | 'user_id' | 'name' | 'key_hash' | 'key_prefix', OrgRel>
      webhooks: Table<{
        id: string; org_id: string; url: string; secret: string; events: string[]
        enabled: boolean; last_fired_at: string | null; created_at: string
      }, 'org_id' | 'url' | 'secret', OrgRel>
      audit_logs: Table<{
        id: string; org_id: string | null; user_id: string | null; action: string
        resource_type: string; resource_id: string | null; metadata: Json | null
        ip_address: string | null; user_agent: string | null; created_at: string
      }, 'action' | 'resource_type', OrgRel>
      stripe_webhook_events: Table<{
        event_id: string; event_type: string; status: 'processing' | 'processed' | 'failed'
        attempts: number; received_at: string; processed_at: string | null; last_error: string | null
      }, 'event_id' | 'event_type' | 'status'>
    }
    Views: { [_ in never]: never }
    Functions: {
      accept_invitation: { Args: { invite_token: string }; Returns: Json }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
