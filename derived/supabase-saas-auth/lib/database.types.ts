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
  Relationships extends Relationship[] = [],
> = {
  Row: Row
  Insert: Partial<Row> & Record<string, unknown>
  Update: Partial<Row> & Record<string, unknown>
  Relationships: Relationships
}

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12'
  }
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
      organization_members: Table<
        {
          id: string
          org_id: string
          user_id: string
          role: string
          joined_at: string | null
        },
        [
          {
            foreignKeyName: 'organization_members_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'organization_members_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      >
      invitations: Table<
        {
          id: string
          org_id: string
          email: string
          token: string
          role: string
          invited_by: string | null
          accepted_at: string | null
          expires_at: string | null
          created_at: string | null
        },
        [
          {
            foreignKeyName: 'invitations_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'invitations_invited_by_fkey'
            columns: ['invited_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      >
      subscriptions: Table<
        {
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
        },
        [
          {
            foreignKeyName: 'subscriptions_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      >
      notifications: Table<
        {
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
        },
        [
          {
            foreignKeyName: 'notifications_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      >
      api_keys: Table<
        {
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
        },
        [
          {
            foreignKeyName: 'api_keys_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      >
      webhooks: Table<
        {
          id: string
          org_id: string
          url: string
          secret: string
          events: string[]
          enabled: boolean
          last_fired_at: string | null
          created_at: string
        },
        [
          {
            foreignKeyName: 'webhooks_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      >
      audit_logs: Table<
        {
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
        },
        [
          {
            foreignKeyName: 'audit_logs_org_id_fkey'
            columns: ['org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      >
    }
    Views: { [_ in never]: never }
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
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
