'use strict';

/**
 * A Staffing Position keeps only what the agency adds (1.28.0); the rest is
 * the erp Job Position's:
 * - License required (Driver License / CDL) → an Employee Document Type of
 *   that name in the position's Required documents (enforced on shifts).
 * - Default bill rate → the price of the position's billing item. An item
 *   without a price takes it; a position without an item, or whose item
 *   already has another price (or is shared with a position billed at
 *   another rate), gets its own service item (copying the old item's income
 *   account and tax).
 * Then the old columns go. Needs erp 1.41.0 (Job Position Required documents).
 */
export const description = 'Staffing Position: license → required documents, default bill rate → billing item price';

const STAFFING = 'Staffing Position';
const POSITION = 'Job Position';
const LICENSES = {
  'Driver License': 'Valid driver license, for positions that drive.',
  CDL: 'Commercial driver license (CDL), for positions that drive commercial vehicles.',
};

const list = (v?) => {
  if (v === null || v === undefined || v === '') return [];
  try {
    const parsed = JSON.parse(v);
    return (Array.isArray(parsed) ? parsed : [parsed]).map(String).filter(Boolean);
  } catch {
    return String(v).split(',').map((s) => s.trim()).filter(Boolean);
  }
};
const num = (v?) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);

export async function up({ loopar, db, knex, migrate, log }: Record<string, any>) {
  const license = await migrate.hasColumn(STAFFING, 'license_required');
  const billRate = await migrate.hasColumn(STAFFING, 'default_bill_rate');
  if (!license && !billRate) return;
  if (!(await migrate.hasColumn(POSITION, 'required_documents'))) {
    throw new Error('Update erp to 1.41.0 or later first (Job Position Required documents).');
  }

  const rows = await knex(STAFFING).select('name', 'job_position', ...(license ? ['license_required'] : []), ...(billRate ? ['default_bill_rate'] : []));

  if (license) {
    let required = 0;
    for (const row of rows) {
      const type = String(row.license_required || '').trim();
      if (!LICENSES[type]) continue;
      if (!(await knex('Employee Document Type').where({ name: type }).first('id'))) {
        const doc = await loopar.newDocument('Employee Document Type', { name: type, active: 1, required_to_work: 0, description: LICENSES[type] });
        doc.name = type;
        doc.__KEEP_NAME__ = true;
        await doc.save();
      }
      const position = row.job_position || row.name;
      const current = await knex(POSITION).where({ name: position }).first('required_documents');
      if (!current) continue;
      const documents = list(current.required_documents);
      if (!documents.includes(type)) {
        await knex(POSITION).where({ name: position }).update({ required_documents: JSON.stringify([...documents, type]) });
      }
      required++;
    }
    log(`${required} position(s) now require their license as a document`);
  }

  if (billRate) {
    const hour = await knex('Unit of Measure').where({ name: 'Hour' }).first('name').catch(() => null);
    const freeCode = async (base?) => {
      let code = base;
      for (let i = 2; await knex('Item').where({ name: code }).first('id'); i++) code = `${base} ${i}`;
      return code;
    };
    let priced = 0;
    let created = 0;
    for (const row of rows) {
      const rate = num(row.default_bill_rate);
      const position = row.job_position || row.name;
      const jp = rate > 0 ? await knex(POSITION).where({ name: position }).first('item') : null;
      if (!jp) continue;
      const item = jp.item ? await knex('Item').where({ name: jp.item }).first('name', 'rate', 'item_type', 'income_account', 'tax_template', 'item_group', 'unit') : null;

      if (item && num(item.rate) === rate) continue;
      if (item && !num(item.rate)) {
        await knex('Item').where({ name: item.name }).update({ rate });
        priced++;
        continue;
      }
      // No item, or one priced otherwise: the position gets its own.
      const code = await freeCode(position);
      const doc = await loopar.newDocument('Item', {
        name: code, item_name: position, item_type: 'Service', rate,
        unit: item?.unit || hour?.name || null,
        income_account: item?.income_account || null, tax_template: item?.tax_template || null, item_group: item?.item_group || null,
        description: `Hours of ${position}.`,
      });
      doc.name = code;
      doc.__KEEP_NAME__ = true;
      await doc.save();
      await knex(POSITION).where({ name: position }).update({ item: code });
      created++;
      if (item) log(`${position}: its item ${item.name} is priced ${num(item.rate)}; billed at ${rate} as the new item ${code}`);
    }
    log(`${priced} item(s) priced, ${created} item(s) created for positions`);
  }

  // From 1.29.0 the staffing position is no entity: 0006 drops its whole table.
  if (loopar.getRef(STAFFING, false)) {
    if (license) await db.dropOrphanColumn(STAFFING, 'license_required');
    if (billRate) await db.dropOrphanColumn(STAFFING, 'default_bill_rate');
  }
}
