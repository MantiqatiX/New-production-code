// Supabase Edge Runtime provides Deno.serve at runtime; no runtime import is needed for its ambient type declarations.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sanitizeActivityModuleOverrides } from "./_shared/activity-module-overrides.mjs";
import { filterRowsToPubliclyPricedItems, getExplicitlyPublicComparePrice } from "./_shared/public-price-visibility.mjs";
import { getExplicitPublicContact } from "./_shared/public-contact-visibility.mjs";
import { sanitizePublicPromotionalImages } from "./_shared/promotional-images.mjs";
import { sanitizePublicText } from "./_shared/public-text-visibility.mjs";

const CANONICAL_PUBLIC_ORIGIN = "https://mantiqatix.github.io";
const allowedOrigins = new Set([CANONICAL_PUBLIC_ORIGIN, "http://localhost:3000", "http://localhost:5173", "http://localhost:8080", "http://127.0.0.1:3000", "http://127.0.0.1:5173", "http://127.0.0.1:8080"]);
const headersFor = (origin: string | null) => ({
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : CANONICAL_PUBLIC_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store",
});
const response = (origin: string | null, body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: headersFor(origin) });

// Return only display-safe catalogue metadata. Inventory controls and tenant-specific fields stay server-side.
const publicCatalogItemMetadata = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const metadata = value as Record<string, unknown>;
  const rawPublic = metadata.catalog_public && typeof metadata.catalog_public === "object" && !Array.isArray(metadata.catalog_public)
    ? metadata.catalog_public as Record<string, unknown> : {};
  const catalogPublic: Record<string, unknown> = {};
  if (typeof rawPublic.is_available === "boolean") catalogPublic.is_available = rawPublic.is_available;
  if (typeof rawPublic.show_price === "boolean") catalogPublic.show_price = rawPublic.show_price;
  if (typeof rawPublic.image_url === "string") catalogPublic.image_url = rawPublic.image_url.slice(0, 1500);
  if (typeof rawPublic.image_source === "string") catalogPublic.image_source = rawPublic.image_source.slice(0, 24);
  if (typeof rawPublic.category === "string") catalogPublic.category = sanitizePublicText(rawPublic.category, 100);
  if (typeof rawPublic.unit === "string") catalogPublic.unit = sanitizePublicText(rawPublic.unit, 40);
  const comparePrice = getExplicitlyPublicComparePrice({ metadata: { catalog_public: rawPublic } });
  if (comparePrice !== null) catalogPublic.compare_price = comparePrice;
  const result: Record<string, unknown> = { catalog_public: catalogPublic };
  if (typeof metadata.image_url === "string") result.image_url = metadata.image_url.slice(0, 1500);
  return result;
};
const safeImage = (value: unknown, allowLegacyShowcaseImage = false) => {
  const s = String(value || "").trim();
  if (s.length > 1500 || !/^https:\/\//i.test(s)) return "";
  // Older official showcase cards already have category photos saved in production.
  // Restore those visuals only for platform-owned showcase activities; ordinary
  // businesses still require their own supplied images.
  if (/^https:\/\/images\.unsplash\.com\//i.test(s) && !allowLegacyShowcaseImage) return "";
  return s;
};

const isOfficialShowcase = (business: any) =>
  business?.settings?.source === "OFFICIAL_PLATFORM_SHOWCASE" ||
  business?.settings?.managed_by === "SUPER_ADMIN";

type DefaultImageKind = "activity" | "product" | "service" | "cover";
interface DefaultImageInput { name?: string | null; description?: string | null; category?: string | null; kind?: DefaultImageKind; }
const IMAGE_PUBLIC_BASE = "https://mantiqatix.github.io/mantiqatiX/";
type ArtKey = "food" | "health" | "pharmacy" | "auto" | "education" | "fitness" | "home" | "real-estate" | "travel" | "digital" | "fashion" | "grocery" | "marketing" | "maintenance" | "labs";
const imageContextText = (input: DefaultImageInput) => [input.name, input.description, input.category].filter(Boolean).join(" ").toLocaleLowerCase();
function imageArt(input: DefaultImageInput): ArtKey {
  const t = imageContextText(input);
  if (/صيدل|دواء|أدوية|pharmacy|medicine/.test(t)) return "pharmacy";
  if (/معمل|تحاليل|أشعة|مختبر|laborator|radiolog|lab/.test(t)) return "labs";
  if (/عياد|طبي|طبيب|أسنان|مستشفى|صحة|health|medical|clinic|hospital|dent/.test(t)) return "health";
  if (/مطعم|مأكولات|أطعمة|غذاء|أغذية|وجبات|مخبز|حلويات|قهوة|كافيه|food|restaurant|bakery|cafe|coffee/.test(t)) return "food";
  if (/سيار|قطع غيار|ميكانيك|كهرباء سيارات|auto|car|vehicle/.test(t)) return "auto";
  if (/ملابس|أزياء|موضة|خياطة|بوتيك|fashion|clothing|apparel/.test(t)) return "fashion";
  if (/بقال|سوبر ماركت|خضروات|فاكهة|مواد غذائية|تسوق|grocery|market|supermarket/.test(t)) return "grocery";
  if (/تعليم|تدريب|مدرس|دروس|جامعة|كتب|education|training|school|tutor/.test(t)) return "education";
  if (/جيم|لياقة|رياضة|تمارين|fitness|gym|sport/.test(t)) return "fitness";
  if (/سفر|سياحة|رحلات|حجز طيران|travel|tourism|flight/.test(t)) return "travel";
  if (/عقار|عقارات|تشطيب|ديكور|أثاث|منزل|مفروشات|سباكة|نجار|حداد|صيانة|تنظيف|home|furniture|real estate|property|maintenance|repair|plumb|carpenter/.test(t)) return /عقار|عقارات|real estate|property/.test(t) ? "real-estate" : "home";
  if (/تسويق|إعلان|إعلانات|تصميم|برمجة|رقمي|تكنولوجيا|software|digital|marketing|design|developer|technology/.test(t)) return "digital";
  if (/خدمات|استشارات|محام|قانون|مكتب|ترجمة|محاسبة|خدمة|service|legal|consult|account/.test(t)) return "marketing";
  return "grocery";
}
const activityImageAssets: Record<ArtKey, string> = {
  food:"legacy/activity/food.svg", health:"legacy/activity/medical.svg", pharmacy:"legacy/activity/pharmacy.svg",
  auto:"legacy/activity/auto.svg", education:"legacy/activity/education.svg", fitness:"legacy/activity/fitness.svg",
  home:"legacy/activity/home.svg", "real-estate":"legacy/activity/real-estate.svg", travel:"legacy/activity/travel.svg",
  digital:"legacy/activity/digital.svg", fashion:"legacy/activities/fashion.svg", grocery:"legacy/activities/grocery.svg",
  marketing:"legacy/activities/marketing.svg", maintenance:"legacy/activities/maintenance.svg", labs:"legacy/activity/labs.svg",
};
const itemImageAssets: Record<ArtKey, string> = {
  food:"legacy/activities/food.svg", health:"legacy/activities/health.svg", pharmacy:"legacy/activities/health.svg",
  auto:"legacy/activities/auto.svg", education:"legacy/activities/education.svg", fitness:"legacy/activities/health.svg",
  home:"legacy/activity/home.svg", "real-estate":"legacy/activity/real-estate.svg", travel:"legacy/activity/travel.svg",
  digital:"legacy/activities/marketing.svg", fashion:"legacy/activities/fashion.svg", grocery:"legacy/activities/grocery.svg",
  marketing:"legacy/activities/marketing.svg", maintenance:"legacy/activities/maintenance.svg", labs:"legacy/activities/health.svg",
};
function resolveDefaultImage(input: DefaultImageInput = {}): string {
  const art = imageArt(input);
  return IMAGE_PUBLIC_BASE + ((input.kind === "activity" || input.kind === "cover") ? activityImageAssets[art] : itemImageAssets[art]);
}
function resolveDefaultActivityImages(input: Omit<DefaultImageInput, "kind">) {
  return { logoUrl: resolveDefaultImage({ ...input, kind: "activity" }), coverUrl: resolveDefaultImage({ ...input, kind: "cover" }) };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) return response(origin, { error: "ORIGIN_NOT_ALLOWED" }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: headersFor(origin) });
  if (req.method !== "GET") return response(origin, { error: "METHOD_NOT_ALLOWED" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return response(origin, { error: "SERVER_MISCONFIGURED" }, 500);
  const db = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    // Never publish isolated security-test tenants in the public directory.
    const { data: tenants, error: tenantError } = await db.from("tenants")
      .select("id,name,code,status,settings").eq("status", "ACTIVE").limit(100);
    if (tenantError) throw tenantError;
    const productionTenantIds = (tenants || []).filter((t: any) => {
      const id = String(t.id || "").toUpperCase();
      const code = String(t.code || "").toUpperCase();
      const name = String(t.name || "").toLowerCase();
      const purpose = String(t.settings?.purpose || "").toLowerCase();
      const testIdentity = /(^|[-_])TEST([-_]|$)|ISOLATION/.test(id) || /(^|[-_])TEST([-_]|$)|ISOLATION/.test(code);
      return !testIdentity && !purpose.includes("test") && !purpose.includes("isolation")
        && !name.includes("isolation test") && !name.includes("اختبار العزل");
    }).map((t: any) => String(t.id)).filter(Boolean);
    if (!productionTenantIds.length) return response(origin, { businesses: [], activityModuleOverrides: {}, activityModuleOverridesAvailable: false, accessMode: "PUBLIC_DIRECTORY_READ_ONLY" });

    // Publish only the explicitly public activity-module copy. Never return the
    // complete platform settings object or private contact/payment configuration.
    let activityModuleOverrides: Record<string, unknown> = {};
    let activityModuleOverridesAvailable = false;
    const { data: platformSettings, error: platformSettingsError } = await db.from("bizcatalog_platform_settings")
      .select("settings").eq("settings_key", "bizcatalog").maybeSingle();
    if (platformSettingsError) {
      console.warn("public activity module settings unavailable", platformSettingsError.message);
    } else {
      try {
        activityModuleOverrides = Object.fromEntries(Object.entries(sanitizeActivityModuleOverrides(platformSettings?.settings?.activityModuleOverrides || {})));
        activityModuleOverridesAvailable = true;
      } catch {
        console.warn("public activity module settings failed validation");
      }
    }
    const { data: businesses, error: businessError } = await db.from("businesses")
      .select("id,tenant_id,organization_id,name,code,status,settings")
      .in("tenant_id", productionTenantIds).eq("status", "ACTIVE").limit(250);
    if (businessError) throw businessError;
    // Customer-owned catalogues remain opt-in. Platform-owned showcase activities
    // are public directory cards even before their module/catalog is separately enabled.
    // Directory publication is independent of operational availability.
    // Paused/frozen businesses may keep their approved profile page, but will not
    // expose products/services and are filtered out of homepage promotional covers.
    const directoryBusinesses = (businesses || []).filter((b: any) =>
      b.settings?.catalog_public_enabled === true || isOfficialShowcase(b)
    );
    if (!directoryBusinesses.length) return response(origin, { businesses: [], activityModuleOverrides, activityModuleOverridesAvailable, accessMode: "PUBLIC_DIRECTORY_READ_ONLY" });
    const ids = directoryBusinesses.map((b: any) => b.id);
    const { data: providers, error: providerError } = await db.from("marketing_provider_profiles")
      .select("business_id,name_ar,name_en,provider_kind,description,slug,status,is_verified,is_featured")
      .in("business_id", ids).eq("status", "ACTIVE").limit(250);
    if (providerError) throw providerError;
    const providerMap = new Map((providers || []).map((p: any) => [String(p.business_id), p]));
    const requestedSlugs = new Set(
      String(new URL(req.url).searchParams.get("slugs") || "").slice(0, 4000)
        .split(",").map((value) => value.trim().slice(0, 140)).filter(Boolean).slice(0, 20)
    );
    const publicBusinesses = directoryBusinesses.filter((b: any) => {
      const provider: any = providerMap.get(String(b.id));
      return Boolean(provider) && (requestedSlugs.size === 0 || requestedSlugs.has(String(provider?.slug || "").trim()));
    });
    const buildPublicBusiness = async (business: any): Promise<any | null> => {
      const tenantId = String(business.tenant_id || "");
      const { data: branches, error: branchError } = await db.from("branches")
        .select("id,name,code,status,address,phone").eq("tenant_id", tenantId).eq("business_id", business.id).eq("status", "ACTIVE").order("name").limit(100);
      if (branchError) throw branchError;
      const catalogPublished = business.settings?.catalog_public_enabled === true;
      const bizcatalog = business.settings?.bizcatalog && typeof business.settings.bizcatalog === "object"
        ? business.settings.bizcatalog : {};
      const operationalStatus = String(bizcatalog.operationalStatus || (bizcatalog.isFrozen ? "FROZEN" : "ACTIVE")).toUpperCase();
      const operationallyActive = operationalStatus === "ACTIVE"
        && bizcatalog.isFrozen !== true
        && String(bizcatalog.paymentStatus || "").toLowerCase() !== "frozen";
      // A public catalogue needs a real branch even while operations are paused;
      // the approved profile may remain visible without exposing sellable items.
      if (!branches?.length && catalogPublished) return null;
      const branch: any = branches?.[0] || null;
      const branchId = String(branch?.id || "");
      const provider: any = providerMap.get(String(business.id));
      const officialShowcase = isOfficialShowcase(business);
      let items: any[] = [];
      let prices: any[] = [];
      if (catalogPublished && operationallyActive) {
        const { data: itemRows, error: itemError } = await db.from("catalog_items")
          .select("id,tenant_id,business_id,branch_id,item_type,name_ar,name_en,description,status,metadata")
          .eq("tenant_id", tenantId).eq("business_id", business.id).eq("status", "ACTIVE")
          .or(`branch_id.is.null,branch_id.eq.${branchId}`).order("name_ar").limit(150);
        if (itemError) throw itemError;
        items = (itemRows || []).filter((i: any) => i.metadata?.catalog_public?.is_available === true);
        const itemIds = items.map((i: any) => i.id);
        if (itemIds.length) {
          const now = new Date().toISOString();
          const { data: p, error: priceError } = await db.from("catalog_item_prices")
            .select("id,catalog_item_id,branch_id,currency,unit_price,version,status,effective_from,effective_to")
            .eq("tenant_id", tenantId).in("catalog_item_id", itemIds).eq("status", "ACTIVE")
             .or(`branch_id.is.null,branch_id.eq.${branchId}`)
            .lte("effective_from", now).or(`effective_to.is.null,effective_to.gte.${now}`).order("version", { ascending: false }).limit(1000);
          if (priceError) throw priceError;
          // Stored prices are returned only when the owner explicitly opted in with show_price=true.
          prices = filterRowsToPubliclyPricedItems(items, p || []);
        }
      }
      const profile = business.settings?.catalog_profile || {};
      const activityName = sanitizePublicText(String(provider?.name_ar || provider?.name_en || business.name), 180) || "نشاط";
      const activityCategory = sanitizePublicText(String(profile.category || business.settings?.category_code || business.settings?.activity_code || (provider?.provider_kind !== "OFFICIAL" ? provider?.provider_kind : "")), 100);
      const defaultImages = resolveDefaultActivityImages({
        name: activityName,
        description: sanitizePublicText(String(profile.bio || provider?.description || business.settings?.headline || ""), 1200),
        category: activityCategory,
      });
      const externalLogoUrl = safeImage(profile.logo_url, officialShowcase);
      const externalCoverUrl = safeImage(profile.cover_url, officialShowcase);
      const publicContact = getExplicitPublicContact(profile, branch);
      const whatsappPhone = publicContact.whatsappNumber;
      return {
        id: business.id,
        status: String(business.status || "").trim().toUpperCase(),
        name: activityName,
        slug: provider?.slug || String(business.code || business.id),
        code: business.code, category: activityCategory,
        activityGroupCode: String(business.settings?.activity_group_code || business.settings?.taxonomy_group_code || ""),
        activityCategoryCode: String(business.settings?.activity_category_code || ""),
        activityClassificationType: String(business.settings?.activity_classification_type || "activity").toLowerCase() === "profession" ? "profession" : "activity",
        activitySpecialty: sanitizePublicText(String(business.settings?.activity_specialty || ""), 180),
        profile: { bio: sanitizePublicText(String(profile.bio || provider?.description || business.settings?.headline || ""), 1200), governorate: sanitizePublicText(String(profile.governorate || ""), 100), markaz: sanitizePublicText(String(profile.markaz || ""), 100), village: sanitizePublicText(String(profile.village || ""), 160), workingHours: sanitizePublicText(String(profile.working_hours || ""), 160), logoUrl: externalLogoUrl || defaultImages.logoUrl, coverUrl: externalCoverUrl || defaultImages.coverUrl, logo_image_source: String(profile.logo_image_source || ""), cover_image_source: String(profile.cover_image_source || ""), promotionalImages: sanitizePublicPromotionalImages(profile.promotional_images), externalLogoUrl, externalCoverUrl, google_maps_url: publicContact.googleMapsUrl, public_contact_enabled: profile.public_contact_enabled === true, public_contact_consent_audit_verified: profile.public_contact_consent_audit_verified === true, category: activityCategory, phoneDisplay: publicContact.phoneDisplay, whatsappNumber: publicContact.whatsappNumber, whatsappUrl: publicContact.whatsappUrl, address: publicContact.address, additionalContactPhones: publicContact.additionalContactPhones, whatsappPhone },
        provider: { kind: activityCategory, description: sanitizePublicText(String(provider?.description || profile.bio || business.settings?.headline || ""), 1200), slug: provider?.slug || "", verified: Boolean(provider?.is_verified), featured: Boolean(provider?.is_featured) },
        branches: (branches || []).map((entry: any) => ({ id: entry.id, name: entry.name, code: entry.code })),
        selectedBranchId: branchId || null,
        items: items.map((item: any) => ({
          id: item.id, status: String(item.status || "ACTIVE").trim().toUpperCase(),
          item_type: item.item_type, name_ar: sanitizePublicText(String(item.name_ar || ""), 180), name_en: sanitizePublicText(String(item.name_en || ""), 180),
          description: sanitizePublicText(String(item.description || ""), 1200), metadata: publicCatalogItemMetadata(item.metadata),
        })),
        prices: prices.map((price: any) => ({
          catalog_item_id: price.catalog_item_id, branch_id: price.branch_id,
          currency: price.currency, unit_price: price.unit_price,
        })),
        contactPhone: publicContact.phoneDisplay || publicContact.whatsappNumber,
        catalogPublished, publicEnabled: catalogPublished, isOfficialShowcase: officialShowcase,
        operationalStatus,
        operationallyAvailable: operationallyActive,
        paymentsEnabled: false, accessMode: "PUBLIC_READ_ONLY",
      };
    };

    // Limit concurrency to avoid a long serial N+1 request chain without flooding
    // PostgREST when the directory contains many businesses.
    const results: any[] = [];
    const batchSize = 8;
    const publicBusinessList = publicBusinesses.slice(0, 100);
    for (let offset = 0; offset < publicBusinessList.length; offset += batchSize) {
      const batch = publicBusinessList.slice(offset, offset + batchSize);
      const built = await Promise.all(batch.map((business: any) => buildPublicBusiness(business)));
      results.push(...built.filter((business: any) => business !== null));
    }
    return response(origin, { businesses: results, activityModuleOverrides, activityModuleOverridesAvailable, accessMode: "PUBLIC_DIRECTORY_READ_ONLY" });
  } catch (error) {
    console.error("public-catalog-directory failed", error instanceof Error ? error.message : "UNKNOWN");
    return response(origin, { error: "PUBLIC_DIRECTORY_UNAVAILABLE" }, 500);
  }
});
