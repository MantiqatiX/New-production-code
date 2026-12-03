import type { Session } from '@supabase/supabase-js';
import {
  OFFICIAL_SUPABASE_PUBLISHABLE_KEY,
  OFFICIAL_SUPABASE_URL,
  isSupabaseConfigured,
  supabase,
} from './supabaseClient';

const CATALOG_ADMIN_URL = OFFICIAL_SUPABASE_URL + '/functions/v1/catalog-admin';

export interface OwnerMembership {
  id: string;
  tenant_id: string;
  business_id: string | null;
  branch_id: string | null;
  role: string;
  status: string;
  permissions: Record<string, unknown> | null;
}

export interface OwnerCatalogItem {
  id: string;
  name_ar: string;
  name_en?: string | null;
  description?: string | null;
  item_type: 'PRODUCT' | 'SERVICE' | string;
  sku?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' | string;
  tax_rate?: number;
  metadata?: Record<string, any>;
  branch_id?: string | null;
  price?: number | null;
  currency?: string;
}

export interface OwnerCatalogWorkspace {
  id: string;
  tenantId: string;
  businessId: string;
  branchId: string;
  businessName: string;
  businessStatus: string;
  role: string;
  profile: Record<string, any>;
  provider: Record<string, any> | null;
  branches: Array<{ id: string; name: string; code: string; phone: string; address: string }>;
  items: OwnerCatalogItem[];
  isBranchScoped: boolean;
  permissions: Record<string, unknown> | null;
  canManageCatalog: boolean;
  isPlatformAdmin: boolean;
  readiness?: string;
  message?: string;
}

const READ_ROLES = new Set([
  'OWNER', 'BUSINESS_OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE', 'STAFF',
  'SERVICE_PROVIDER', 'PROVIDER_OWNER', 'PROVIDER_ADMIN', 'BRANCH_MANAGER',
]);
const WRITE_ROLES = new Set([
  'OWNER', 'BUSINESS_OWNER', 'ADMIN', 'MANAGER',
  'PROVIDER_OWNER', 'PROVIDER_ADMIN', 'BRANCH_MANAGER',
]);

const rowObject = (value: unknown): Record<string, any> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, any>
    : {};

const textValue = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

export function isSupabaseOwnerPortalAvailable(): boolean {
  return Boolean(isSupabaseConfigured && supabase);
}

export async function getOwnerPortalSession(): Promise<Session | null> {
  if (!supabase) throw new Error('SUPABASE_CLIENT_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) return null;

  // Validate the persisted session with Auth before using its access token.
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user || userData.user.is_anonymous) {
    await supabase.auth.signOut().catch(() => undefined);
    return null;
  }
  return data.session;
}

export async function requestOwnerPortalOtp(email: string): Promise<void> {
  if (!supabase) throw new Error('SUPABASE_CLIENT_NOT_CONFIGURED');
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) throw new Error('EMAIL_REQUIRED');

  const { error } = await supabase.auth.signInWithOtp({
    email: normalizedEmail,
    options: { shouldCreateUser: false },
  });
  if (error) throw error;
}

export async function verifyOwnerPortalOtp(email: string, token: string): Promise<Session> {
  if (!supabase) throw new Error('SUPABASE_CLIENT_NOT_CONFIGURED');
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedToken = token.replace(/\D/g, '').slice(0, 6);
  if (!normalizedEmail || normalizedToken.length !== 6) throw new Error('EMAIL_AND_VALID_OTP_REQUIRED');

  const { data, error } = await supabase.auth.verifyOtp({
    email: normalizedEmail,
    token: normalizedToken,
    type: 'email',
  });
  if (error) throw error;
  if (!data.session || !data.user || data.user.is_anonymous) {
    throw new Error('AUTH_SESSION_NOT_CREATED');
  }
  return data.session;
}

export async function signOutOwnerPortal(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function subscribeToOwnerPortalAuth(
  callback: (session: Session | null) => void,
): () => void {
  if (!supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session && !session.user.is_anonymous ? session : null);
  });
  return () => data.subscription.unsubscribe();
}

async function invokeCatalogAdmin(
  session: Session,
  body: Record<string, unknown>,
): Promise<Record<string, any>> {
  const response = await fetch(CATALOG_ADMIN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + session.access_token,
      apikey: OFFICIAL_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'omit',
  });

  let payload: Record<string, any>;
  try {
    payload = rowObject(await response.json());
  } catch {
    throw new Error('CATALOG_ADMIN_RESPONSE_INVALID');
  }
  if (!response.ok) {
    const error = textValue(payload.message) || textValue(payload.error) || 'CATALOG_ADMIN_REQUEST_FAILED';
    throw new Error(error);
  }
  return payload;
}

function canManageCatalog(membership: OwnerMembership, platformAdmin: boolean, business: Record<string, any>): boolean {
  if (platformAdmin) return true;
  const role = membership.role.toUpperCase();
  if (!WRITE_ROLES.has(role)) return false;
  const permissions = rowObject(membership.permissions);
  const modules = rowObject(permissions.modules);
  const catalog = modules.CATALOG;
  if (permissions.account_restricted === true || permissions.catalog === false || catalog === false) return false;
  if (permissions.catalog_write === false || permissions.catalog_read_only === true) return false;
  if (rowObject(catalog).write === false) return false;
  if (Array.isArray(catalog) &&
      !catalog.some((action) => ['create', 'update', 'approve', 'manage'].includes(String(action)))) return false;

  const bizcatalog = rowObject(business.bizcatalog);
  return String(business.status || '').toUpperCase() === 'ACTIVE' &&
    bizcatalog.isFrozen !== true &&
    String(bizcatalog.paymentStatus || '').toLowerCase() !== 'frozen';
}

function choosePrice(itemId: string, branchId: string, prices: unknown[]): { price: number | null; currency: string } {
  const rows = (Array.isArray(prices) ? prices : [])
    .map(rowObject)
    .filter((price) => textValue(price.catalog_item_id) === itemId &&
      (!price.branch_id || textValue(price.branch_id) === branchId) &&
      textValue(price.status).toUpperCase() === 'ACTIVE')
    .sort((a, b) =>
      Number(textValue(b.branch_id) === branchId) - Number(textValue(a.branch_id) === branchId) ||
      Number(b.version || 0) - Number(a.version || 0)
    );
  const selected = rows[0];
  if (!selected) return { price: null, currency: 'EGP' };
  const value = Number(selected.unit_price);
  return {
    price: Number.isFinite(value) && value >= 0 ? value : null,
    currency: textValue(selected.currency) || 'EGP',
  };
}

async function readWorkspace(
  session: Session,
  membership: OwnerMembership,
  business: Record<string, any> | null,
  platformAdmin: boolean,
  branchIdOverride?: string | null,
): Promise<OwnerCatalogWorkspace> {
  const businessId = textValue(business?.id) || textValue(membership.business_id);
  const tenantId = textValue(business?.tenantId) || textValue(business?.tenant_id) || membership.tenant_id;
  const requestedBranchId = branchIdOverride !== undefined ? branchIdOverride : membership.branch_id || null;
  const payload = await invokeCatalogAdmin(session, {
    action: 'CATALOG_READ',
    tenantId,
    businessId,
    ...(requestedBranchId ? { branchId: requestedBranchId } : {}),
  });

  const businessData = rowObject(payload.business);
  const branches = Array.isArray(payload.branches)
    ? payload.branches.map((branch: unknown) => {
        const value = rowObject(branch);
        return {
          id: textValue(value.id),
          name: textValue(value.name) || 'فرع',
          code: textValue(value.code),
          phone: textValue(value.phone),
          address: textValue(value.address),
        };
      }).filter((branch: { id: string }) => Boolean(branch.id))
    : [];
  const selectedBranchId = textValue(payload.selectedBranchId) || requestedBranchId || '';
  const prices = Array.isArray(payload.prices) ? payload.prices : [];
  const items: OwnerCatalogItem[] = Array.isArray(payload.items)
    ? payload.items.map((raw: unknown) => {
        const item = rowObject(raw);
        const id = textValue(item.id);
        const chosen = choosePrice(id, selectedBranchId, prices);
        return {
          id,
          name_ar: textValue(item.name_ar),
          name_en: textValue(item.name_en),
          description: textValue(item.description),
          item_type: textValue(item.item_type).toUpperCase() || 'PRODUCT',
          sku: textValue(item.sku),
          status: textValue(item.status).toUpperCase() || 'ACTIVE',
          tax_rate: Number(item.tax_rate || 0),
          metadata: rowObject(item.metadata),
          branch_id: textValue(item.branch_id) || null,
          price: chosen.price,
          currency: chosen.currency,
        };
      }).filter((item: OwnerCatalogItem) => Boolean(item.id))
    : [];

  const membershipForWrite: OwnerMembership = {
    ...membership,
    business_id: businessId,
    tenant_id: tenantId,
  };

  return {
    id: businessId + ':' + selectedBranchId,
    tenantId,
    businessId,
    branchId: selectedBranchId,
    businessName: textValue(businessData.name) || textValue(business?.name) || 'نشاط',
    businessStatus: textValue(businessData.status) || textValue(business?.status) || 'ACTIVE',
    role: membership.role,
    profile: rowObject(businessData.profile),
    provider: payload.provider ? rowObject(payload.provider) : null,
    branches,
    items,
    isBranchScoped: Boolean(membership.branch_id),
    permissions: membership.permissions,
    canManageCatalog: canManageCatalog(membershipForWrite, platformAdmin, {
      status: businessData.status || business?.status,
      bizcatalog: businessData.bizcatalog || business?.bizcatalog,
    }),
    isPlatformAdmin: platformAdmin,
    readiness: textValue(payload.catalogReadiness),
    message: textValue(payload.message),
  };
}

/**
 * Resolve workspaces from the current user's own RLS-visible memberships.
 * Final business and catalogue authorization is repeated by catalog-admin.
 */
export async function loadOwnerCatalogWorkspaces(session: Session): Promise<OwnerCatalogWorkspace[]> {
  if (!supabase) throw new Error('SUPABASE_CLIENT_NOT_CONFIGURED');
  const { data, error } = await supabase
    .from('user_memberships')
    .select('id,tenant_id,business_id,branch_id,role,status,permissions')
    .eq('user_id', session.user.id)
    .eq('status', 'ACTIVE')
    .limit(250);

  if (error) throw error;
  const memberships: OwnerMembership[] = (data || []).map((raw: unknown) => {
    const value = rowObject(raw);
    return {
      id: textValue(value.id),
      tenant_id: textValue(value.tenant_id),
      business_id: textValue(value.business_id) || null,
      branch_id: textValue(value.branch_id) || null,
      role: textValue(value.role).toUpperCase(),
      status: textValue(value.status).toUpperCase(),
      permissions: rowObject(value.permissions),
    };
  }).filter((m) => m.id && m.tenant_id && m.status === 'ACTIVE');

  // Platform authority comes only from the private admin registry, exposed
  // through this authenticated, server-side checked RPC. Never infer it from
  // editable membership role/permission JSON supplied to the browser.
  const { data: platformAdminResult, error: platformAdminError } =
    await supabase.rpc('mnty_can_platform_admin');
  if (platformAdminError) throw platformAdminError;
  const platformAdmin = platformAdminResult === true;

  const scopedRequests: Array<{ membership: OwnerMembership; business?: Record<string, any> | null }> = [];
  const scopeIndex = new Map<string, number>();
  const rolePriority: Record<string, number> = {
    SUPER_ADMIN: 10,
    OWNER: 7, BUSINESS_OWNER: 7, ADMIN: 7, MANAGER: 6,
    PROVIDER_OWNER: 6, PROVIDER_ADMIN: 6, BRANCH_MANAGER: 5,
    EMPLOYEE: 3, STAFF: 3, SERVICE_PROVIDER: 3,
  };

  const addScope = (membership: OwnerMembership, business?: Record<string, any> | null) => {
    const businessId = textValue(business?.id) || textValue(membership.business_id);
    const branchId = membership.branch_id || '';
    if (!businessId) return;
    const key = businessId + ':' + branchId;
    const existingIndex = scopeIndex.get(key);
    if (existingIndex !== undefined) {
      const existing = scopedRequests[existingIndex];
      if ((rolePriority[membership.role] || 0) > (rolePriority[existing.membership.role] || 0)) {
        scopedRequests[existingIndex] = { membership, business: business || existing.business || null };
      }
      return;
    }
    scopeIndex.set(key, scopedRequests.length);
    scopedRequests.push({ membership, business: business || null });
  };

  for (const membership of memberships) {
    const role = membership.role;
    if (!READ_ROLES.has(role)) continue;
    if (membership.business_id) {
      addScope(membership);
      continue;
    }
    if (role === 'OWNER' && !membership.branch_id) {
      const response = await invokeCatalogAdmin(session, {
        action: 'BUSINESS_LIST',
        tenantId: membership.tenant_id,
      });
      for (const row of Array.isArray(response.businesses) ? response.businesses : []) {
        addScope(membership, rowObject(row));
      }
    }
  }

  if (platformAdmin) {
    const response = await invokeCatalogAdmin(session, { action: 'BUSINESS_LIST' });
    // A registered platform administrator may not have a tenant/business
    // membership row at all. Build an internal scope marker only after the
    // trusted RPC confirms platform authority; the Edge Function confirms it
    // again before returning any workspace data.
    const platformMembership: OwnerMembership = {
      id: 'registered-platform-admin',
      tenant_id: '',
      business_id: null,
      branch_id: null,
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      permissions: null,
    };
    for (const row of Array.isArray(response.businesses) ? response.businesses : []) {
      addScope(platformMembership, rowObject(row));
    }
  }

  const results = await Promise.all(scopedRequests.map(async ({ membership, business }) => {
    try {
      return await readWorkspace(session, membership, business || null, platformAdmin);
    } catch (error) {
      // One revoked or read-only membership must not prevent the remaining
      // workspaces from loading. Do not reveal data for a scope the server denies.
      if (error instanceof Error && /FORBIDDEN|RESTRICTED|NOT_FOUND|SCOPE/i.test(error.message)) return null;
      throw error;
    }
  }));
  return results.filter((workspace): workspace is OwnerCatalogWorkspace => workspace !== null);
}

/**
 * Reload the same business workspace for another branch.
 * This is offered only for business-wide memberships; the Edge Function still
 * validates the requested branch against the user's active database membership.
 */
export async function loadOwnerCatalogWorkspaceForBranch(
  session: Session,
  workspace: OwnerCatalogWorkspace,
  branchId: string,
): Promise<OwnerCatalogWorkspace> {
  if (workspace.isBranchScoped) throw new Error('BRANCH_SCOPE_SWITCH_FORBIDDEN');
  const selectedBranch = workspace.branches.find((branch) => branch.id === branchId);
  if (!selectedBranch) throw new Error('BRANCH_SCOPE_FORBIDDEN');

  const membership: OwnerMembership = {
    id: 'branch-switch:' + workspace.businessId,
    tenant_id: workspace.tenantId,
    business_id: workspace.businessId,
    branch_id: null,
    role: workspace.role,
    status: 'ACTIVE',
    permissions: workspace.permissions,
  };

  return readWorkspace(
    session,
    membership,
    {
      id: workspace.businessId,
      tenantId: workspace.tenantId,
      name: workspace.businessName,
      status: workspace.businessStatus,
    },
    workspace.isPlatformAdmin,
    branchId,
  );
}

export async function saveOwnerBusinessProfile(
  session: Session,
  workspace: OwnerCatalogWorkspace,
  input: {
    name: string;
    bio: string;
    phone: string;
    address: string;
    governorate: string;
    markaz: string;
    village: string;
    workingHours: string;
    logoUrl: string;
    coverUrl: string;
    facebookUrl: string;
    instagramUrl: string;
    tiktokUrl: string;
    additionalContactPhones: string[];
    promotionalImages: string[];
    publicContactEnabled?: boolean;
  },
): Promise<void> {
  const role = workspace.role.toUpperCase();
  // The production profile RPC requires a direct business-level OWNER,
  // BUSINESS_OWNER, or ADMIN membership (branch_id IS NULL). Platform-root
  // authority alone is not enough for this narrower profile mutation.
  if (workspace.isBranchScoped || !['OWNER', 'BUSINESS_OWNER', 'ADMIN'].includes(role)) {
    throw new Error('CATALOG_PROFILE_WRITE_FORBIDDEN');
  }

  const body: Record<string, unknown> = {
    action: 'BUSINESS_PROFILE_UPSERT',
    tenantId: workspace.tenantId,
    businessId: workspace.businessId,
    branchId: workspace.branchId || null,
    name: input.name.trim().slice(0, 200),
    bio: input.bio.trim().slice(0, 3000),
    phone: input.phone.trim().slice(0, 40),
    address: input.address.trim().slice(0, 500),
    governorate: input.governorate.trim().slice(0, 100),
    markaz: input.markaz.trim().slice(0, 100),
    village: input.village.trim().slice(0, 100),
    workingHours: input.workingHours.trim().slice(0, 300),
    logoUrl: input.logoUrl.trim().slice(0, 1500),
    coverUrl: input.coverUrl.trim().slice(0, 1500),
    publicEnabled: workspace.profile.publicEnabled === true,
    facebookUrl: input.facebookUrl.trim(),
    instagramUrl: input.instagramUrl.trim(),
    tiktokUrl: input.tiktokUrl.trim(),
    additionalContactPhones: input.additionalContactPhones,
    promotionalImages: input.promotionalImages,
  };

  if (typeof input.publicContactEnabled === 'boolean') {
    body.publicContactEnabled = input.publicContactEnabled;
  }

  await invokeCatalogAdmin(session, body);
}

export async function createOwnerCatalogItem(
  session: Session,
  workspace: OwnerCatalogWorkspace,
  input: { name: string; type: 'PRODUCT' | 'SERVICE'; category: string; description: string; sku: string; unit: string },
): Promise<void> {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 160) throw new Error('اسم الصنف يجب أن يكون بين حرفين و160 حرفًا.');
  const metadata = {
    catalog_public: {
      is_available: true,
      show_price: false,
      category: input.category.trim().slice(0, 100),
      unit: input.unit.trim().slice(0, 40),
    },
  };
  await invokeCatalogAdmin(session, {
    action: 'ITEM_UPSERT',
    tenantId: workspace.tenantId,
    businessId: workspace.businessId,
    branchId: workspace.branchId || null,
    itemType: input.type,
    nameAr: name,
    description: input.description.trim().slice(0, 1200),
    sku: input.sku.trim().slice(0, 80) || null,
    taxRate: 0,
    metadata,
  });
}

export async function updateOwnerCatalogItem(
  session: Session,
  workspace: OwnerCatalogWorkspace,
  itemId: string,
  input: {
    name: string;
    type: 'PRODUCT' | 'SERVICE';
    category: string;
    description: string;
    sku: string;
    unit: string;
    imageUrl: string;
    imageSource: string;
  },
): Promise<void> {
  if (!workspace.canManageCatalog) throw new Error('CATALOG_READ_ONLY');
  const name = input.name.trim();
  if (name.length < 2 || name.length > 180) throw new Error('اسم الصنف يجب أن يكون بين حرفين و180 حرفًا.');

  await invokeCatalogAdmin(session, {
    action: 'ITEM_DETAILS_UPDATE',
    tenantId: workspace.tenantId,
    businessId: workspace.businessId,
    branchId: workspace.branchId || null,
    catalogItemId: itemId,
    nameAr: name,
    itemType: input.type,
    category: input.category.trim().slice(0, 100),
    description: input.description.trim().slice(0, 1200),
    sku: input.sku.trim().slice(0, 80),
    unit: input.unit.trim().slice(0, 40),
    imageUrl: input.imageUrl.trim().slice(0, 1500),
    imageSource: input.imageSource,
  });
}

export async function saveOwnerCatalogItemPrice(
  session: Session,
  workspace: OwnerCatalogWorkspace,
  itemId: string,
  input: { price: number },
): Promise<void> {
  if (!workspace.canManageCatalog) throw new Error('CATALOG_READ_ONLY');
  if (!workspace.branchId) throw new Error('BRANCH_REQUIRED');
  if (!itemId) throw new Error('INVALID_CATALOG_ITEM_ID');
  if (!Number.isFinite(input.price) || input.price < 0) throw new Error('INVALID_PRICE');

  await invokeCatalogAdmin(session, {
    action: 'PRICE_UPSERT',
    tenantId: workspace.tenantId,
    businessId: workspace.businessId,
    branchId: workspace.branchId,
    catalogItemId: itemId,
    currency: 'EGP',
    unitPrice: input.price,
    effectiveFrom: new Date().toISOString(),
    effectiveTo: null,
  });
}

export async function setOwnerCatalogItemStatus(
  session: Session,
  workspace: OwnerCatalogWorkspace,
  itemId: string,
  status: 'ACTIVE' | 'INACTIVE',
): Promise<void> {
  await invokeCatalogAdmin(session, {
    action: 'ITEM_STATUS_UPDATE',
    tenantId: workspace.tenantId,
    businessId: workspace.businessId,
    branchId: workspace.branchId || null,
    catalogItemId: itemId,
    status,
  });
}
