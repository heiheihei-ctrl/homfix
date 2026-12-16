import { readPrivateImage } from '../mobile/mobile-uploads';
import { NotFoundException, StreamableFile } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const CREDENTIAL_MODULES = Prisma.sql`('worker-credentials', 'worker-certs')`;
const INLINE_IMAGE = /^data:image\/(png|jpe?g|webp|gif);base64,([a-z0-9+/=\s]+)$/i;

function photoReferences(data: Prisma.Sql, url: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    CASE WHEN jsonb_typeof(${data}) = 'object' THEN
      ${data} || jsonb_build_object('photos', COALESCE((
        SELECT jsonb_agg(
          CASE WHEN photo.value #>> '{}' ~* '^(data:image/|private:)' THEN
            to_jsonb(${url} || '/' || (photo.position - 1)::text)
          ELSE photo.value END
          ORDER BY photo.position
        )
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(${data}->'photos') = 'array'
            THEN ${data}->'photos' ELSE '[]'::jsonb END
        ) WITH ORDINALITY AS photo(value, position)
      ), '[]'::jsonb))
    ELSE '{}'::jsonb END
  `;
}

export function loadCredentialRecords(db: Prisma.TransactionClient, technicianId: number) {
  const url = `/api/technicians/${technicianId}/credential-photo/record/`;
  return db.$queryRaw<Array<{ id: string; module: string; data: Prisma.JsonValue }>>`
    SELECT id, module, ${photoReferences(Prisma.sql`data`, Prisma.sql`${url}::text || id`)} AS data
    FROM management_records
    WHERE module IN ${CREDENTIAL_MODULES} AND data->>'technicianId' = ${String(technicianId)}
    ORDER BY "updatedAt" DESC, id DESC
  `;
}

export async function loadCredentialAccount(db: Prisma.TransactionClient, technicianId: number) {
  const url = `/api/technicians/${technicianId}/credential-photo/`;
  const rows = await db.$queryRaw<Array<{
    state: Prisma.JsonValue;
    profile: Prisma.JsonValue;
    createdAt: Date;
  }>>`
    SELECT profile, "createdAt", jsonb_build_object(
      'courses', state->'courses',
      'certApplications', state->'certApplications',
      'realName', ${photoReferences(Prisma.sql`(state->'realName')`, Prisma.sql`${url + 'realName/legacy'}::text`)},
      'insurance', ${photoReferences(Prisma.sql`(state->'insurance')`, Prisma.sql`${url + 'insurance/legacy'}::text`)},
      'certs', (
        SELECT jsonb_agg(
          ${photoReferences(Prisma.sql`cert.value`, Prisma.sql`${url + 'certs/'}::text || (cert.position - 1)::text`)}
          ORDER BY cert.position
        )
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(state->'certs') = 'array' THEN state->'certs' ELSE '[]'::jsonb END
        ) WITH ORDINALITY AS cert(value, position)
      )
    ) AS state
    FROM mobile_accounts
    WHERE "technicianId" = ${technicianId}
  `;
  return rows[0];
}

export async function loadCredentialPhoto(
  db: Prisma.TransactionClient,
  input: { technicianId: number; source: string; key: string; index: number },
): Promise<StreamableFile> {
  const { technicianId, source, key, index } = input;
  if (!Number.isSafeInteger(index) || index < 0 || index > 2_147_483_647) {
    throw new NotFoundException();
  }

  let rows: { photo: string | null }[];
  if (source === 'record') {
    rows = await db.$queryRaw`
      SELECT data #>> ARRAY['photos', ${String(index)}] AS photo
      FROM management_records
      WHERE id = ${key} AND module IN ${CREDENTIAL_MODULES}
        AND data->>'technicianId' = ${String(technicianId)}
    `;
  } else {
    const path = legacyPhotoPath(source, key, index);
    rows = await db.$queryRaw`
      SELECT state #>> ARRAY[${Prisma.join(path)}]::text[] AS photo
      FROM mobile_accounts
      WHERE "technicianId" = ${technicianId}
    `;
  }

  if (rows[0]?.photo?.startsWith('private:')) {
    const { bytes, type } = await readPrivateImage(rows[0].photo);
    return new StreamableFile(bytes, { type });
  }
  const match = INLINE_IMAGE.exec(rows[0]?.photo ?? '');
  if (!match) throw new NotFoundException();
  const format = match[1].toLowerCase().replace(/^jpg$/, 'jpeg');
  return new StreamableFile(Buffer.from(match[2], 'base64'), { type: `image/${format}` });
}

function legacyPhotoPath(source: string, key: string, index: number): string[] {
  const photo = ['photos', String(index)];
  if ((source === 'realName' || source === 'insurance') && key === 'legacy') {
    return [source, ...photo];
  }
  if (source === 'certs' && /^(0|[1-9]\d{0,9})$/.test(key) && Number(key) <= 2_147_483_647) {
    return [source, key, ...photo];
  }
  throw new NotFoundException();
}
