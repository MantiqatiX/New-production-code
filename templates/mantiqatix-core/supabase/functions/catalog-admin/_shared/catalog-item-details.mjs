const asObject = (value) =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

/**
 * Merge owner-editable item details while preserving server-managed visibility,
 * pricing, and stock flags already stored under catalog_public.
 */
export const mergeCatalogItemDetailsMetadata = (metadata, patch) => {
  const root = asObject(metadata);
  const currentCatalog = asObject(root.catalog_public);
  return {
    ...root,
    catalog_public: {
      ...currentCatalog,
      category: String(patch.category || "").trim().slice(0, 100),
      unit: String(patch.unit || "").trim().slice(0, 40),
      image_url: String(patch.imageUrl || ""),
      image_source: ["owner", "ai", "auto"].includes(String(patch.imageSource || "").toLowerCase())
        ? String(patch.imageSource).toLowerCase()
        : "auto",
    },
  };
};
