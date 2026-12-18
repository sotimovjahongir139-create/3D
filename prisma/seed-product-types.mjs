// Adds the initial Mahsulot turi list to the database. Safe to run more than
// once: a type whose name already exists is left as it is (an admin may have
// recolored it). Usage, from the project folder (reads DATABASE_URL from .env):
//   node prisma/seed-product-types.mjs
import { PrismaClient } from "@prisma/client";

// Same list as DEFAULT_PRODUCT_TYPES in src/lib/productTypes.ts.
const TYPES = [
  { name: "Tapochka", color: "#38bdf8" },
  { name: "Ayollar uchun", color: "#f472b6" },
  { name: "Splashno'y", color: "#a78bfa" },
  { name: "Loropiano", color: "#fbbf24" },
  { name: "Polklassika", color: "#34d399" },
  { name: "Makasima", color: "#fb923c" },
];

const prisma = new PrismaClient();
try {
  let added = 0;
  for (const [i, t] of TYPES.entries()) {
    const exists = await prisma.productType.findUnique({ where: { name: t.name } });
    if (exists) continue;
    await prisma.productType.create({ data: { ...t, sortOrder: i } });
    added++;
  }
  const total = await prisma.productType.count();
  console.log(`Mahsulot turlari: ${added} ta qo'shildi, jami ${total} ta.`);
} finally {
  await prisma.$disconnect();
}
