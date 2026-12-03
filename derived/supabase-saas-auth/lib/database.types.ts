export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type OrgRelationship = {
  foreignKeyName: string
  columns: ['org_id']
  isOneToOne: false
  referencedRelation: 'organizations'
  referencedColumns: ['id']
}

export type Database = {
  __InternalSupabase: { PostgrestVersion: '12' }
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string | null
          full_name: string | null
          avatar_url: string | null
          onboarding_completed: boolean | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id: string
          email?: string | null
          full_name?: string | null
          avatar_url?: string | null
          onboarding_completed?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          email?: string | null
          full_name?: string | null
          avatar_url?: string | null
          onboarding_completed?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      organizations: {
        Row: {
          id: string
          name: string
          slug: string
          logo_url: string | null
          plan: string
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          name: string
          slug: string
          logo_url?: string | null
          plan?: string
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          logo_url?: string | null
          plan?: string
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      organization_members: {
        Row: {
          id: string
          org_id: string
          user_id: string
          role: string
          joined_at: string | null
        }
        Insert: {
          id?: string
          org_id: string
          user_id: string
          role?: string
          joined_at?: string | null
        }
        Update: {
          id?: string
          org_id?: string
          user_id?: string
          role?: string
          joined_at?: string | null
        }
        Relationships: [
          OrgRelationship,
          {
            foreignKeyName: 'organization_members_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          }
        ]
      }
      invitations: {
        Row: {
          id: string
          org_id: string
          email: string
          token?: string
          role?: string
          invited_by: string | null
          accepted_at: string | null
          expires_at: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          org_id: string
          email: string
          token?: string
          role?: string
          invited_by?: string | null
          accepted_at?: string | null
          expires_at?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          org_id?: string
          email?: string
          token?: string
          role?: string
          invited_by?: string | null
          accepted_at?: string | null
          expires_at?: string | null
          created_at?: string | null
        }
        Relationships: [
          OrgRelationship,
          {
            foreignKeyName: 'invitations_invited_by_fkey'
            columns: ['invited_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          }
        ]
      }
      subscriptions: {
        Row: {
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
        }
        Insert: {
          id?: string
          org_id: string
          stripe_subscription_id?: string | null
          stripe_customer_id?: string | null
          plan?: string
          status?: string
          current_period_start?: string | null
          current_period_end?: string | null
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          org_id?: string
          stripe_subscription_id?: string | null
          stripe_customer_id?: string | null
          plan?: string
          status?: string
          current_period_start?: string | null
          current_period_end?: string | null
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: [OrgRelationship]
      }
      notifications: {
        Row: {
          id: string
          user_id: string
          org_id: string | null
          type: string
          title: string
          body: string | null
          data: Json | null
          read_at: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          org_id?: string | null
          type: string
          title: string
          body?: string | null
          data?: Json | null
          read_at?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          org_id?: string | null
          type?: string
          title?: string
          body?: string | null
          data?: Json | null
          read_at?: string | null
          created_at?: string | null
        }
        Relationships: [OrgRelationship]
      }
      api_keys: {
        Row: {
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
        }
        Insert: {
          id?: string
          org_id: string
          user_id: string
          name: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          expires_at?: string | null
          revoked_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          org_id?: string
          user_id?: string
          name?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          expires_at?: string | null
          revoked_at?: string | null
          created_at?: string
        }
        Relationships: [OrgRelationship]
      }
      webhooks: {
        Row: {
          id: string
          org_id: string
          url: string
          secret: string
          events: string[]
          enabled: boolean
          last_fired_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          org_id: string
          url: string
          secret: string
          events?: string[]
          enabled?: boolean
          last_fired_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          org_id?: string
          url?: string
          secret?: string
          events?: string[]
          enabled?: boolean
          last_fired_at?: string | null
          created_at?: string
        }
        Relationships: [OrgRelationship]
      }
      audit_logs: {
        Row: {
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
        }
        Insert: {
          id?: string
          org_id?: string | null
          user_id?: string | null
          action: string
          resource_type: string
          resource_id?: string | null
          metadata?: Json | null
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          org_id?: string | null
          user_id?: string | null
          action?: string
          resource_type?: string
          resource_id?: string | null
          metadata?: Json | null
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Relationships: [OrgRelationship]
      }
      stripe_webhook_events: {
        Row: {
          event_id: string
          event_type: string
          status: 'processing' | 'processed' | 'failed'
          attempts: number
          received_at: string
          processing_started_at: string | null
          processed_at: string | null
          last_error: string | null
        }
        Insert: {
          event_id: string
          event_type: string
          status: 'processing' | 'processed' | 'failed'
          attempts?: number
          received_at?: string
          processing_started_at?: string | null
          processed_at?: string | null
          last_error?: string | null
        }
        Update: {
          event_id?: string
          event_type?: string
          status?: 'processing' | 'processed' | 'failed'
          attempts?: number
          received_at?: string
          processing_started_at?: string | null
          processed_at?: string | null
          last_error?: string | null
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      accept_invitation: {
        Args: { invite_token: string }
        Returns: Json
      }
      create_organization_with_owner: {
        Args: { org_name: string }
        Returns: string
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
