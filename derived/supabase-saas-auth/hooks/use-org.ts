'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

interface OrgMembership {
  org_id: string
  role: 'owner' | 'admin' | 'member' | 'viewer'
  org: {
    id: string
    name: string
    slug: string
    plan: string
  } | null
}

interface OrgState {
  membership: OrgMembership | null
  loading: boolean
  isOwner: boolean
  isAdmin: boolean
  canManageMembers: boolean
}

const EMPTY_STATE: OrgState = {
  membership: null,
  loading: false,
  isOwner: false,
  isAdmin: false,
  canManageMembers: false,
}

/**
 * useOrg returns the user's primary organization membership.
 * Pass orgId to look up a specific organization.
 */
export function useOrg(orgId?: string | null): OrgState {
  const [state, setState] = useState<OrgState>({
    ...EMPTY_STATE,
    loading: true,
  })
  const supabase = createClient()

  useEffect(() => {
    let cancelled = false

    async function loadMembership() {
      let query = supabase
        .from('organization_members')
        .select('org_id, role, organizations(id, name, slug, plan)')

      if (orgId) {
        query = query.eq('org_id', orgId) as typeof query
      } else {
        // organization_members stores joined_at, not created_at.
        query = query.order('joined_at', { ascending: true }).limit(1) as typeof query
      }

      const { data, error } = await query.maybeSingle()
      if (cancelled) return

      if (error) {
        console.error('Unable to load organization membership:', error.message)
        setState(EMPTY_STATE)
        return
      }

      if (!data) {
        setState(EMPTY_STATE)
        return
      }

      const membership: OrgMembership = {
        org_id: data.org_id,
        role: data.role as OrgMembership['role'],
        org: data.organizations as OrgMembership['org'],
      }

      const canManageMembers = ['owner', 'admin'].includes(membership.role)
      setState({
        membership,
        loading: false,
        isOwner: membership.role === 'owner',
        isAdmin: canManageMembers,
        canManageMembers,
      })
    }

    void loadMembership()
    return () => {
      cancelled = true
    }
  }, [orgId, supabase])

  return state
}
