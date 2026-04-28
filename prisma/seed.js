const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

function hashPassword(password) {
  return bcrypt.hashSync(password, 12);
}

const users = [
  { email: "parent1@pixelcraft.test", name: "Sarah Miller", passwordHash: hashPassword("password123"), role: "USER" },
  { email: "parent2@pixelcraft.test", name: "Omar Haddad", passwordHash: hashPassword("password123"), role: "USER" },
  { email: "admin@pixelcraft.test", name: "PixelCraft Admin", passwordHash: hashPassword("admin12345"), role: "ADMIN" }
];

const categories = [
  { name: "Personalized Stories", slug: "personalized-stories" },
  { name: "Coloring Books", slug: "coloring-books" },
  { name: "Activity Packs", slug: "activity-packs" },
  { name: "Bedtime Stories", slug: "bedtime-stories" }
];

const plans = [
  { name: "Starter", slug: "starter", amount: 9.99, interval: "month", intervalCount: 1 },
  { name: "Family", slug: "family", amount: 19.99, interval: "month", intervalCount: 1 }
];

const products = [
  {
    title: "Galaxy Hero Story",
    slug: "galaxy-hero-story",
    description: "A personalized space adventure ebook starring your child.",
    price: 14.99,
    imageUrl: "/images/product-galaxy.svg",
    categorySlug: "personalized-stories",
    ageRange: "4-8",
    featured: true
  },
  {
    title: "Ocean Coloring Collection",
    slug: "ocean-coloring-collection",
    description: "Printable coloring bundle with sea creatures and quests.",
    price: 9.99,
    imageUrl: "/images/product-ocean.svg",
    categorySlug: "coloring-books",
    ageRange: "3-7",
    featured: true
  },
  {
    title: "Early Math Activity Pack",
    slug: "early-math-activity-pack",
    description: "Hands-on printable activities to build basic math confidence.",
    price: 11.99,
    imageUrl: "/images/product-math.svg",
    categorySlug: "activity-packs",
    ageRange: "5-9",
    featured: false
  }
];

async function seedUsers() {
  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: user,
      create: user
    });
  }
}

async function seedCategories() {
  for (const category of categories) {
    await prisma.productCategory.upsert({
      where: { slug: category.slug },
      update: category,
      create: category
    });
  }
}

async function seedPlans() {
  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { slug: plan.slug },
      update: { ...plan, currency: "USD", isActive: true },
      create: { ...plan, currency: "USD", isActive: true }
    });
  }
}

async function seedProducts() {
  for (const item of products) {
    const category = await prisma.productCategory.findUnique({
      where: { slug: item.categorySlug }
    });

    const asset = await prisma.digitalAsset.create({
      data: {
        fileName: `${item.slug}.pdf`,
        fileUrl: `https://cdn.pixelcraft.local/assets/${item.slug}.pdf`,
        mimeType: "application/pdf"
      }
    });

    await prisma.product.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        description: item.description,
        price: item.price,
        imageUrl: item.imageUrl,
        ageRange: item.ageRange,
        featured: item.featured,
        currency: "USD",
        isActive: true,
        categoryId: category.id,
        digitalAssetId: asset.id
      },
      create: {
        title: item.title,
        slug: item.slug,
        description: item.description,
        price: item.price,
        imageUrl: item.imageUrl,
        ageRange: item.ageRange,
        featured: item.featured,
        currency: "USD",
        isActive: true,
        categoryId: category.id,
        digitalAssetId: asset.id
      }
    });
  }
}

async function main() {
  await seedUsers();
  await seedCategories();
  await seedPlans();
  await seedProducts();

  console.log("Seed completed.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
