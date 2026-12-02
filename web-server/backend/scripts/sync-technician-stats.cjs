const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function reviewRating(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const rating = Number(value.rating);
  return Number.isFinite(rating) && rating > 0 ? rating : null;
}

async function main() {
  const technicians = await prisma.technician.findMany({
    select: { id: true, name: true, rating: true, orderCount: true },
    orderBy: { id: 'asc' },
  });
  const orders = await prisma.order.findMany({
    where: { technicianId: { not: null }, status: { not: 'CANCELLED' } },
    select: { technicianId: true, mobileData: true },
  });

  const totals = new Map();
  for (const order of orders) {
    if (!order.technicianId) continue;
    const entry = totals.get(order.technicianId) ?? { count: 0, sum: 0, rated: 0 };
    entry.count += 1;
    const rating = reviewRating(order.mobileData);
    if (rating !== null) {
      entry.sum += rating;
      entry.rated += 1;
    }
    totals.set(order.technicianId, entry);
  }

  for (const technician of technicians) {
    const entry = totals.get(technician.id);
    const rating = entry && entry.rated ? Math.round((entry.sum / entry.rated) * 10) / 10 : 0;
    const orderCount = entry?.count ?? 0;
    await prisma.technician.update({
      where: { id: technician.id },
      data: { rating, orderCount },
    });
    console.log(
      `${technician.id}\t${technician.name}\trating ${Number(technician.rating)} -> ${rating}\torders ${technician.orderCount} -> ${orderCount}`,
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
