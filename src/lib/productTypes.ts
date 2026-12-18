// Mahsulot turi (product type): shared constants and validation used by the
// API routes, the Admin UI and the seed scripts.

export type ProductTypeDTO = { id: string; name: string; color: string; sortOrder: number };

// Initial list. prisma/seed-product-types.mjs repeats it for the live
// database (plain Node cannot import this TypeScript file); keep both equal.
export const DEFAULT_PRODUCT_TYPES: { name: string; color: string }[] = [
  { name: "Tapochka", color: "#38bdf8" },
  { name: "Ayollar uchun", color: "#f472b6" },
  { name: "Splashno'y", color: "#a78bfa" },
  { name: "Loropiano", color: "#fbbf24" },
  { name: "Polklassika", color: "#34d399" },
  { name: "Makasima", color: "#fb923c" },
];

// Swatches offered when adding or recoloring a type; any #rrggbb is accepted.
export const TYPE_COLOR_SWATCHES = [
  "#38bdf8", "#22d3ee", "#2dd4bf", "#34d399", "#a3e635", "#fbbf24",
  "#fb923c", "#f87171", "#f472b6", "#e879f9", "#a78bfa", "#94a3b8",
];

export const TYPE_NAME_MAX = 40;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export const TYPE_ERRORS = {
  nameRequired: "Tur nomini kiriting",
  nameTooLong: `Tur nomi ${TYPE_NAME_MAX} belgidan oshmasligi kerak`,
  colorInvalid: "Rang noto'g'ri",
  duplicate: "Bu nomdagi tur allaqachon mavjud",
  notFound: "Tur topilmadi",
  inUse: (n: number) => `Bu tur ${n} ta modelda ishlatilmoqda, uni o'chirib bo'lmaydi. Avval modellarning turini o'zgartiring.`,
  required: "Mahsulot turini tanlang",
} as const;

/** Returns the trimmed name, or an error message. */
export function cleanTypeName(value: unknown): { name: string } | { error: string } {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!name) return { error: TYPE_ERRORS.nameRequired };
  if (name.length > TYPE_NAME_MAX) return { error: TYPE_ERRORS.nameTooLong };
  return { name };
}

export function cleanTypeColor(value: unknown): { color: string } | { error: string } {
  if (typeof value !== "string" || !HEX_RE.test(value)) return { error: TYPE_ERRORS.colorInvalid };
  return { color: value.toLowerCase() };
}
