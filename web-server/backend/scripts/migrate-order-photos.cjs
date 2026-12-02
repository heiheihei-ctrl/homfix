/* 把历史订单里内嵌的 base64 图片迁移到 uploads 目录，并改存相对路径。 */
const { PrismaClient } = require('@prisma/client');
const { storeImagesDeep } = require('../dist/mobile/mobile-uploads');

const prisma = new PrismaClient();
const hasEmbeddedImage = (value) => JSON.stringify(value ?? null).includes('data:image');

async function main() {
  const rows = await prisma.order.findMany({
    select: { id: true, orderNo: true, mobileData: true, taskData: true },
  });

  let migrated = 0;
  for (const row of rows) {
    if (!hasEmbeddedImage(row.mobileData) && !hasEmbeddedImage(row.taskData)) continue;

    const folder = `orders/${row.orderNo}`;
    const mobileData = await storeImagesDeep(row.mobileData, folder);
    const taskData = await storeImagesDeep(row.taskData, folder);
    await prisma.order.update({
      where: { id: row.id },
      data: { mobileData, taskData },
    });
    migrated += 1;
    console.log('migrated', row.orderNo);
  }

  console.log(`done: ${migrated}/${rows.length} orders migrated`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
