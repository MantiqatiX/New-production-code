import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { Building2, Users } from 'lucide-react'

export const metadata = { title: 'Organization settings' }

async function updateOrg(formData: FormData) {
  'use server'

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Only owners/admins can update org
  const orgIdValue = formData.get('org_id')
  const orgId = typeof orgIdValue === 'string' ? orgIdValue : ''
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orgId)) {
    redirect('/org?status=invalid')
  }

  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (membershipError || !membership || !['owner', 'admin'].includes(membership.role)) {
    redirect('/org?status=forbidden')
  }

  const nameValue = formData.get('name')
  const name = typeof nameValue === 'string' ? nameValue.trim() : ''
  if (!name || name.length > 120) {
    redirect('/org?status=invalid')
  }

  const { error: updateError } = await supabase
    .from('organizations')
    .update({ name })
    .eq('id', orgId)

  if (updateError) {
    console.error('Organization update failed:', updateError)
    redirect('/org?status=save_error')
  }

  revalidatePath('/org')
  redirect('/org?status=saved')
}

type OrgPageProps = {
  searchParams: Promise<{ status?: string }>
}

export default async function OrgPage({ searchParams }: OrgPageProps) {
  const { status } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Get user's primary org with member count
  const { data: membership } = await supabase
    .from('organization_members')
    .select('role, org_id, organizations(id, name, slug, plan, created_at)')
    .eq('user_id', user.id)
    .order('joined_at', { ascending: true })
    .limit(1)
    .single()

  if (!membership) redirect('/onboarding')

  const org = membership.organizations as {
    id: string
    name: string
    slug: string
    plan: string
    created_at: string
  } | null

  if (!org) redirect('/onboarding')

  // Count members
  const { count: memberCount } = await supabase
    .from('organization_members')
    .select('*', { count: 'exact', head: true })
    .eq('org_id', org.id)

  const isOwnerOrAdmin = ['owner', 'admin'].includes(membership.role)
  const notices: Record<string, { kind: 'success' | 'error'; text: string }> = {
    saved: { kind: 'success', text: 'Organization settings saved.' },
    invalid: { kind: 'error', text: 'Enter a valid organization name and try again.' },
    forbidden: { kind: 'error', text: 'You do not have permission to update this organization.' },
    save_error: { kind: 'error', text: 'Organization settings could not be saved.' },
  }
  const notice = status ? notices[status] : undefined

  return (
    <div className="p-6 max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Organization</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage your organization settings and preferences.
        </p>
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={notice.kind === 'error'
            ? 'mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700'
            : 'mb-6 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700'}
        >
          {notice.text}
        </div>
      )}

      {/* Overview */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center gap-3 mb-2">
            <Building2 className="h-5 w-5 text-gray-400" />
            <p className="text-sm font-medium text-gray-500">Plan</p>
          </div>
          <p className="text-lg font-bold text-gray-900 capitalize">{org.plan}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center gap-3 mb-2">
            <Users className="h-5 w-5 text-gray-400" />
            <p className="text-sm font-medium text-gray-500">Members</p>
          </div>
          <p className="text-lg font-bold text-gray-900">{memberCount ?? 0}</p>
        </div>
      </div>

      {/* Org details form */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="text-base font-semibold text-gray-900 mb-1">General</h2>
        <p className="text-sm text-gray-500 mb-5">
          Basic information about your organization.
        </p>

        <form action={updateOrg} className="space-y-4">
          <input type="hidden" name="org_id" value={org.id} />

          <div>
            <label htmlFor="org_name" className="block text-sm font-medium text-gray-700 mb-1">
              Organization name
            </label>
            <input
              id="org_name"
              type="text"
              name="name"
              defaultValue={org.name}
              required
              disabled={!isOwnerOrAdmin}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 disabled:text-gray-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              URL slug
            </label>
            <div className="flex items-center gap-2">
              <span className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-l-lg text-sm text-gray-500 border-r-0">
                app.example.com/
              </span>
              <input
                type="text"
                value={org.slug}
                disabled
                readOnly
                className="flex-1 px-3 py-2 border border-gray-200 rounded-r-lg text-sm bg-gray-50 text-gray-400 cursor-not-allowed"
              />
            </div>
            <p className="mt-1 text-xs text-gray-400">
              Slug cannot be changed after creation.
            </p>
          </div>

          {isOwnerOrAdmin && (
            <div className="pt-1">
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
              >
                Save changes
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Your role */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Your role</h2>
        <div className="flex items-center gap-3">
          <span className="capitalize inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700">
            {membership.role}
          </span>
          <p className="text-sm text-gray-500">
            {membership.role === 'owner' && 'Full control over the organization and billing.'}
            {membership.role === 'admin' && 'Can manage members, settings, and invitations.'}
            {membership.role === 'member' && 'Can access all features within the organization.'}
            {membership.role === 'viewer' && 'Read-only access to organization resources.'}
          </p>
        </div>
      </div>

      {membership.role === 'owner' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-1">Additional organization controls</h2>
          <p className="text-sm text-gray-500">
            Ownership transfer and organization deletion are not implemented in this starter yet.
            No destructive action is available from this screen.
          </p>
        </div>
      )}
    </div>
  )
}
