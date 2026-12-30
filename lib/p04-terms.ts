import { createHash } from 'node:crypto';
import type { Pool, RowDataPacket } from 'mysql2/promise';

const text = `UseRuah — Ambiente de testes

Esta é uma simulação destinada exclusivamente à validação das funcionalidades da plataforma.

Os produtos, preços, condições de entrega e participantes apresentados possuem finalidade experimental.

Nenhuma cobrança, fabricação, contratação comercial ou entrega será realizada.

Ao confirmar, você declara estar ciente de que está participando de uma operação simulada e que os registros serão utilizados para validação técnica do sistema.`;

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const term = Object.freeze({ type: 'consumer_experimental', version: 'v1.0', contentId: digest(text), text });

type Owner = 'A' | 'B';
type Db = Pick<Pool, 'execute'>;
export const idFor = (owner: Owner) => digest(['04a', owner, term.type, term.version].join(':'));

export async function readAcceptance(db: Db, owner: Owner) {
  const acceptanceId = idFor(owner);
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT acceptance_id, user_id, entity_type, entity_id, term_type, term_version, accepted_at
     FROM useruah_04a_disposable.terms_acceptances WHERE acceptance_id = ?`, [acceptanceId]);
  const row = rows[0];
  if (!row) return null;
  if (row.acceptance_id !== acceptanceId || row.user_id !== owner || row.entity_type !== 'consumer_experimental' ||
      row.entity_id !== term.contentId || row.term_type !== term.type || row.term_version !== term.version ||
      typeof row.accepted_at !== 'string') throw new Error('acceptance_integrity_failure');
  return { acceptanceId, acceptedAt: new Date(row.accepted_at.replace(' ', 'T') + 'Z').toISOString() };
}

export async function acceptTerms(db: Db, owner: 'A') {
  let created = true;
  try {
    await db.execute(
      `INSERT INTO useruah_04a_disposable.terms_acceptances
       (acceptance_id, user_id, entity_type, entity_id, term_type, term_version, accepted_at)
       VALUES (?, ?, 'consumer_experimental', ?, ?, ?, UTC_TIMESTAMP(3))`,
      [idFor(owner), owner, term.contentId, term.type, term.version]);
  } catch (error) {
    created = false;
    // Concurrent sessions may accept the same version. Keep the first timestamp.
    if ((error as { code?: string }).code !== 'ER_DUP_ENTRY') throw error;
  }
  const acceptance = await readAcceptance(db, owner);
  if (!acceptance) throw new Error('missing_acceptance');
  return { acceptance, created };
}
