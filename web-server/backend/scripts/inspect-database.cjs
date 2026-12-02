require('dotenv').config({ quiet: true });
const { PrismaClient } = require('@prisma/client');
const url = new URL(process.env.DATABASE_URL);
if (process.argv.includes('--create')) url.pathname = '/postgres';
const prisma = new PrismaClient({ datasourceUrl: url.href });
async function main() {
  console.log('Connection:', await prisma.$queryRaw`SELECT current_database() AS database, current_user AS username, inet_server_addr()::text AS address, inet_server_port() AS port, version() AS version`);
  console.log('Data directory:', await prisma.$queryRawUnsafe('SHOW data_directory'));
  let databases = await prisma.$queryRaw`
    SELECT
      datname AS name,
      pg_get_userbyid(datdba) AS owner,
      datallowconn AS allow_connections,
      pg_encoding_to_char(encoding) AS encoding,
      datcollate AS collate,
      shobj_description(oid, 'pg_database') AS comment
    FROM pg_database
    WHERE datistemplate = false
    ORDER BY datname
  `;
  if (process.argv.includes('--create') && !databases.some((entry) => entry.name === 'homfix')) {
    await prisma.$executeRawUnsafe('CREATE DATABASE homfix');
    console.log('Created homfix database.');
    databases = await prisma.$queryRaw`
      SELECT
        datname AS name,
        pg_get_userbyid(datdba) AS owner,
        datallowconn AS allow_connections,
        pg_encoding_to_char(encoding) AS encoding,
        datcollate AS collate,
        shobj_description(oid, 'pg_database') AS comment
      FROM pg_database
      WHERE datistemplate = false
      ORDER BY datname
    `;
  }
  if (databases.some((entry) => entry.name === 'homfix')) {
    await prisma.$executeRawUnsafe(
      "COMMENT ON DATABASE homfix IS 'Homfix 业务库'",
    );
  }
  console.log('Databases:', databases);
  const tables =
    await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  console.log('Tables:', tables);
  for (const table of ['orders', 'payments', 'leads', 'technicians', 'business_centers', 'service_items', 'mobile_accounts', 'users']) {
    console.log(table, await prisma.$queryRawUnsafe(`SELECT count(*)::int AS count FROM "${table}"`));
  }
  console.log(
    'mobile_accounts by kind:',
    await prisma.mobileAccount.groupBy({ by: ['kind'], _count: { _all: true } }),
  );
  console.log(
    'customer accounts:',
    await prisma.mobileAccount.findMany({
      where: { kind: 'customer' },
      select: { phone: true, createdAt: true },
    }),
  );
}
main()
  .catch((error) => {
    console.error(error.message.replace(/postgresql:\/\/[^\s]+/g, '[database URL]'));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
