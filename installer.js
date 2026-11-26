
'use strict';

import {CoreInstaller, loopar, Op, CHILD_POSITION_COLUMN, revokeWorkflowRoles} from 'loopar';
import {movePeopleToErp} from './migrations/people-to-erp.js';
import {moveOpportunitiesToErp} from './migrations/opportunities-to-erp.js';

const READ = ['view', 'list', 'search'];

/** Read-only access (view, list, search) to each document. */
const read = (...documents) => documents.flatMap(document => READ.map(action => ({document, action})));

/**
 * Day-to-day work on each document: everything except delete, bulkDelete,
 * rename and moderate (Manager only). Explicit actions instead of `*` + deny,
 * because a deny would also win over the Manager role for a user holding both.
 */
const WORK = ['view', 'list', 'search', 'create', 'update', 'print', 'history', 'addComment'];
// Workflow moves (`transition`) are granted per document below; the workflow
// itself narrows each transition to its allowed roles.
const work = (...documents) => documents.flatMap(document => WORK.map(action => ({document, action})));

/** E-signature requests sent for the rate contracts: read them, resend the link or revoke it. */
const SIGNATURES = [
    ...read('Signature Request'),
    {document: 'Signature Request', action: 'resend'},
    {document: 'Signature Request', action: 'revoke'},
];

/** erp CRM documents: Sales keeps the clients' customers, contacts and places (the sites' locations), the other roles read them. */
const CUSTOMERS_WORK = ['view', 'list', 'search', 'create', 'update'].flatMap(action =>
    ['Customer', 'Customer Contact', 'Customer Address'].map(document => ({document, action})));

/**
 * People are erp hr documents. Recruiting hires (openings, applicants,
 * employees and their documents); supervisors schedule shifts and submit
 * timesheets; the workflows keep approving, exporting and reopening for a
 * manager (see #grantWorkflows).
 */
const HIRING = [
    ...work('Job Opening', 'Job Applicant', 'Employee', 'Employee Document'),
    {document: 'Job Applicant', action: 'transition'},
    ...read('Job Position', 'Employee Document Type'),
];
const SCHEDULING = [
    ...work('Shift', 'Timesheet', 'Employee Document'),
    {document: 'Timesheet', action: 'transition'},
    {document: 'Timesheet', action: 'generateWeek'},
    ...read('Employee', 'Job Position', 'Employee Document Type'),
];
const HR_ALL = [
    ...['Employee', 'Employee Document', 'Employee Document Type', 'Job Position', 'Job Opening', 'Job Applicant', 'Shift', 'Timesheet', 'HR Settings']
        .map(document => ({document, action: '*'})),
];

/**
 * Transitions the erp keeps for its own manager roles, which the agency's
 * manager runs too: granted as the permission `transition:<Action>` on each
 * document (core workflow.js), so the erp's workflows name no staffing role.
 */
const MANAGER_TRANSITIONS = {
    Contract: ['Activate', 'Supersede', 'Terminate', 'Expire'],
    Timesheet: ['Approve', 'Reject', 'Mark exported'],
    'Job Applicant': ['Reopen'],
    Opportunity: ['Reopen'],
};
const MANAGER_MOVES = Object.entries(MANAGER_TRANSITIONS)
    .flatMap(([document, actions]) => actions.map(action => ({document, action: `transition:${action}`})));

/** Rate agreements are signed as erp Contracts (from the erp Contract Templates). */
const CONTRACTS = [
    ...work('Contract'),
    {document: 'Contract', action: 'transition'},
    ...read('Contract Template'),
];

/**
 * Client invoices are erp Invoices (generated from approved hours): work on
 * them, issue and send them, record and apply payments, credit them. Writing
 * a balance off stays with whoever holds an accounting role.
 */
const INVOICING = [
    ...work('Invoice', 'Payment'),
    ...['issue', 'send', 'cancel', 'price', 'creditNote', 'credits', 'openInvoices', 'applyCredit', 'unapplyCredit']
        .map(action => ({document: 'Invoice', action})),
    // Recording a payment is the Payment's: its own grants, not the invoice's.
    ...['receive', 'methods', 'post', 'cancel'].map(action => ({document: 'Payment', action})),
    ...read('Item', 'Payment Method', 'Payment Terms Template', 'Tax Template'),
];

const CLIENT = 'Staffing Client';
const SETTINGS = 'Staffing Settings';
const SINGLE_VALUES = 'Document Single Values';
const OLD_CONTACT = 'Staffing Client Contact';
/** Staffing Client columns that moved to the core Customer (1.12.0), old → Customer field. */
const MOVED_COLUMNS = {
    company_name: 'customer_name',
    email: 'email',
    phone: 'phone',
    billing_address: 'address',
    billing_city: 'city',
    billing_state: 'state',
    billing_zip_code: 'zip_code',
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');

/** Example process for the stations, created once (the admin may edit or delete it). */
const SAMPLE_PROCESS = {
    name: 'Vehicle Turn',
    active: 1,
    description: 'Sample: a returned rental car through wash, detail and inspection until it is ready to rent. Edit the stages to match each client.',
    stages: [
        {stage: 'Received', is_final: 0, target_minutes: 10},
        {stage: 'Washing', is_final: 0, target_minutes: 15},
        {stage: 'Detailing', is_final: 0, target_minutes: 20},
        {stage: 'Inspection', is_final: 0, target_minutes: 5},
        {stage: 'Ready', is_final: 1, target_minutes: null},
    ],
};

export default class installer extends CoreInstaller {
    constructor(props){
        super(props);
    }

    async install(reinstall = false) {
        const result = await super.install(reinstall);
        await this.#migrateClientsToCustomers();
        await this.#moveBillingToErp();
        await this.#moveCompanyToCore();
        await this.#moveSitesToErp();
        await this.#moveContractsToErp();
        await movePeopleToErp();
        await moveOpportunitiesToErp();
        await this.#moveAttendanceToErp();
        await this.#grantWorkflows();
        return result;
    }

    /**
     * 1.18.0: the agency's manager runs the erp's manager-only transitions
     * through permissions (MANAGER_MOVES), not by being named in the erp's
     * workflows: earlier versions wrote the role into them, which is taken
     * back here. Idempotent.
     */
    async #grantWorkflows() {
        const manager = ['Staffing Manager'];
        try {
            for (const [workflow, actions] of Object.entries(MANAGER_TRANSITIONS)) {
                await revokeWorkflowRoles(workflow, Object.fromEntries(actions.map(action => [action, manager])));
            }
        } catch (e) {
            console.error('[staffing] workflow roles not cleaned:', e.message);
        }
    }

    /**
     * One-time migration (1.12.0): a Staffing Client keeps only its staffing
     * data and a `customer` link; company name, email, phone and billing
     * address moved to the core Customer, and the client contacts (the
     * removed Staffing Client Contact child table) to the Customer's contacts.
     *
     * The old columns survive alterSchema as orphans, so they are read here.
     * Every client gets a Customer (once) and each old contact a Customer
     * Contact linked to it (matched by email, or by name when it has none);
     * an old `portal_user` is linked to its contact. Only when nothing failed
     * are the old columns, the child table and its entity meta and grants
     * removed; otherwise everything stays and the next update retries.
     * Idempotent; delete once every tenant is past 1.12.0.
     */
    async #migrateClientsToCustomers() {
        const q = () => loopar.db.qx();
        // A knex SchemaBuilder accumulates statements: take a fresh one per call.
        const schema = () => q().schema;

        try {
            if (!(await schema().hasTable(CLIENT)) || !(await schema().hasColumn(CLIENT, 'customer'))) return;
            if (!(await schema().hasTable('Customer')) || !loopar.getRef('Customer Contact', false)) {
                console.warn('[staffing] The core Customer is not installed yet: update the loopar app, then staffing again.');
                return;
            }

            const moved = [];
            for (const column of Object.keys(MOVED_COLUMNS)) {
                if (await schema().hasColumn(CLIENT, column)) moved.push(column);
            }
            const deletedColumn = await schema().hasColumn(CLIENT, '__deleted_at__');
            const oldContacts = await schema().hasTable(OLD_CONTACT);

            let failed = 0;
            const clients = await q()(CLIENT).select(['id', 'name', 'customer', 'status', ...moved, ...(deletedColumn ? ['__deleted_at__'] : [])]);
            for (const client of clients) {
                try {
                    const customer = client.customer || await this.#customerFor(client, moved);
                    if (oldContacts) failed += await this.#migrateContacts(client, customer);
                } catch (e) {
                    failed++;
                    console.error(`[staffing] Staffing Client ${client.name}: not migrated to a Customer:`, e.message);
                }
            }

            // Keep the old data while anything is still to migrate (the next update retries).
            if (failed) {
                console.warn(`[staffing] ${failed} client(s)/contact(s) not migrated; the old client columns and contacts are kept.`);
                return;
            }

            for (const column of moved) await loopar.db.dropOrphanColumn(CLIENT, column);
            const removed = await this.#dropOldContactEntity();
            if (moved.length || removed) {
                console.log('[staffing] Staffing Clients migrated to core Customers');
                await loopar.build();
            }
        } catch (e) {
            console.error('[staffing] Staffing Client → Customer migration failed:', e.message);
        }
    }

    /**
     * One-time migration (1.13.0): client invoices are erp Invoices.
     *
     * - A client's payment terms (the removed select: "Net 30"…) become its
     *   Customer's terms when a Payment Terms Template of that name exists
     *   and the Customer has none; then the orphan column goes.
     * - What the removed Staffing Invoice left behind goes too: its workflow
     *   and grants, and its tables when they hold no invoices. Tables with
     *   invoices stay (nothing reads them) and are reported.
     * Idempotent; delete once every tenant is past 1.13.0.
     */
    async #moveBillingToErp() {
        const q = () => loopar.db.qx();
        const schema = () => q().schema;
        try {
            if (await schema().hasTable(CLIENT) && await schema().hasColumn(CLIENT, 'payment_terms')) {
                const templates = await schema().hasTable('Payment Terms Template')
                    ? new Set((await q()('Payment Terms Template').select('name')).map(t => t.name))
                    : new Set();
                const clients = await q()(CLIENT).select('name', 'customer', 'payment_terms');
                for (const client of clients) {
                    const terms = clean(client.payment_terms);
                    if (!terms || !client.customer) continue;
                    if (!templates.has(terms) && await this.#termsTemplate(terms)) templates.add(terms);
                    if (!templates.has(terms)) {
                        console.warn(`[staffing] client ${client.name}: payment terms "${terms}" have no template; set them on its Customer.`);
                        continue;
                    }
                    const current = await loopar.db.getValue('Customer', 'payment_terms', client.customer, {ifNotFound: null});
                    if (!current) await q()('Customer').where({name: client.customer}).update({payment_terms: terms});
                }
                await loopar.db.dropOrphanColumn(CLIENT, 'payment_terms');
            }

            // Settings is a single: its values are rows of Document Single Values.
            await this.#dropSettingValues(['default_payment_terms', 'invoice_tax_rate', 'invoice_footer']);

            const OLD = ['Staffing Invoice', 'Staffing Invoice Line'];
            if (await schema().hasTable('Workflow')) {
                // Names matched in JS: MySQL compares case-insensitively.
                const flows = (await q()('Workflow').select('id', 'name')).filter(w => w.name === OLD[0]);
                if (flows.length) await q()('Workflow').whereIn('id', flows.map(w => w.id)).delete();
            }
            if (await schema().hasTable('Permission')) {
                const grants = (await q()('Permission').select('id', 'document')).filter(p => OLD.includes(p.document));
                if (grants.length) await q()('Permission').whereIn('id', grants.map(p => p.id)).delete();
            }
            if (await schema().hasTable(OLD[0])) {
                const [{count}] = await q()(OLD[0]).count({count: '*'});
                if (Number(count)) {
                    console.warn(`[staffing] ${count} old Staffing Invoice record(s) kept in their table: invoices are erp Invoices now.`);
                } else {
                    for (const table of OLD) if (await schema().hasTable(table)) await schema().dropTable(table);
                }
            }
        } catch (e) {
            console.error('[staffing] moving billing to erp failed:', e.message);
        }
    }

    /**
     * A Payment Terms Template for an old free-text term that reads as one
     * ("Net 45", "Due on Receipt"). Returns whether it was created.
     */
    async #termsTemplate(terms) {
        if (!loopar.getRef('Payment Terms Template', false)) return false;
        const net = /^net\s*(\d{1,3})$/i.exec(terms);
        const credit = net ? Number(net[1]) : /^due\s+(on|upon)\s+receipt$/i.test(terms) ? 0 : null;
        if (credit === null) return false;
        const doc = await loopar.newDocument('Payment Terms Template', {
            name: terms,
            terms: [{description: 'Full amount', invoice_portion: 100, due_basis: 'Days after the invoice date', credit}],
        });
        doc.__KEEP_NAME__ = true;
        await doc.save();
        return true;
    }

    /**
     * One-time migration (1.14.0): the company identity (name, phone, email,
     * address) moved from Staffing Settings to the core Company, which
     * contracts and emails read. Only empty Company fields are filled; the
     * old address (one text) becomes the Company street address. Then the
     * old columns are dropped. Idempotent.
     */
    async #moveCompanyToCore() {
        const MOVED = {company_name: 'company_name', phone: 'phone', email: 'email', company_address: 'address'};
        try {
            const old = await this.#settingValues(Object.keys(MOVED));
            if (!Object.keys(old).length) return;
            const values = Object.fromEntries(Object.entries(old).map(([c, v]) => [MOVED[c], String(v ?? '').trim()]).filter(([, v]) => v));
            if (Object.keys(values).length && loopar.getRef('Company', false)) {
                const company = await loopar.getDocument('Company');
                let changed = false;
                for (const [field, value] of Object.entries(values)) {
                    if (!String(company[field] ?? '').trim()) {
                        company[field] = value;
                        changed = true;
                    }
                }
                if (changed) await company.save({validate: false});
            }
            await this.#dropSettingValues(Object.keys(MOVED));
        } catch (e) {
            console.error('[staffing] moving the company to the core Company failed:', e.message);
        }
    }

    /**
     * One-time migration (1.14.0): a Staffing Site keeps its staffing data
     * (client, status) and links an erp Customer Address of the
     * client's Customer, which holds the place: the site name becomes its
     * title, address and coordinates move as they are, the on-site contact
     * and access notes go to its notes. The old columns are dropped only
     * when every site has its address; otherwise the next update retries.
     * Idempotent.
     */
    async #moveSitesToErp() {
        const q = () => loopar.db.qx();
        const schema = () => q().schema;
        const SITE = 'Staffing Site';
        const OLD = ['site_name', 'address', 'city', 'state', 'zip_code', 'latitude', 'longitude', 'site_contact', 'access_notes'];
        try {
            if (!(await schema().hasTable(SITE)) || !(await schema().hasColumn(SITE, 'site_name')) || !loopar.getRef('Customer Address', false)) return;
            const columns = [];
            for (const column of OLD) if (await schema().hasColumn(SITE, column)) columns.push(column);
            const sites = await q()(SITE).select('id', 'name', 'client', 'customer_address', ...columns);

            let failed = 0;
            for (const site of sites) {
                if (site.customer_address) continue;
                try {
                    const customer = site.client ? await loopar.db.getValue(CLIENT, 'customer', site.client, {ifNotFound: null}) : null;
                    if (!customer) throw new Error('its client has no Customer');
                    const notes = [
                        clean(site.site_contact) ? `On-site contact: ${clean(site.site_contact)}` : null,
                        String(site.access_notes ?? '').trim() || null,
                    ].filter(Boolean).join('\n');
                    const number = (v) => v === null || v === undefined || v === '' ? null : Number(v);
                    const place = await loopar.newDocument('Customer Address');
                    Object.assign(place, {
                        title: clean(site.site_name) || site.name,
                        customer,
                        address_type: 'Service Location',
                        active: 1,
                        address: clean(site.address) || null,
                        city: clean(site.city) || null,
                        state: clean(site.state) || null,
                        zip_code: clean(site.zip_code) || null,
                        latitude: number(site.latitude),
                        longitude: number(site.longitude),
                        notes: notes || null,
                    });
                    await place.save({validate: false});
                    await q()(SITE).where({id: site.id}).update({customer_address: place.name});
                } catch (e) {
                    failed++;
                    console.error(`[staffing] site ${site.name} not moved to a Customer Address:`, e.message);
                }
            }
            if (failed) return;
            for (const column of columns) await loopar.db.dropOrphanColumn(SITE, column);
        } catch (e) {
            console.error('[staffing] moving the sites to erp failed:', e.message);
        }
    }

    /**
     * One-time migration (1.14.0): contracts are erp Contracts.
     *
     * - Every Staffing Contract Template becomes a Contract Template (kind
     *   "Master Services Agreement" → "Master Agreement"); the placeholders
     *   that changed name are rewritten ({{client.*}} → {{customer.*}},
     *   {{agreement.title|valid_from|valid_to}} → {{contract.*}}).
     * - Every Rate Agreement gets its Contract with what it held: title,
     *   state, validity, signer, signature (its request now points to the
     *   contract) and whether it carried the MSA.
     * - A client whose MSA was signed outside its agreements keeps it as an
     *   Active "Master Services Agreement" contract.
     *
     * The old template table, agreement and client columns, workflow and
     * grants are removed only when nothing failed. Idempotent.
     */
    async #moveContractsToErp() {
        const q = () => loopar.db.qx();
        const schema = () => q().schema;
        const AGREEMENT = 'Staffing Rate Agreement';
        const OLD_TEMPLATE = 'Staffing Contract Template';
        const AGREEMENT_COLUMNS = ['title', 'status', 'valid_from', 'valid_to', 'signer_name', 'signer_email', 'signature_request', 'signed_at', 'includes_msa'];
        const KIND = {'Master Services Agreement': 'Master Agreement', 'Rate Schedule': 'Rate Schedule'};
        const PLACEHOLDERS = {
            'client.company_name': 'customer.name', 'client.address': 'customer.address', 'client.payment_terms': 'customer.payment_terms',
            'agreement.title': 'contract.title', 'agreement.valid_from': 'contract.valid_from', 'agreement.valid_to': 'contract.valid_to',
        };
        const rewrite = (text) => String(text ?? '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, path) => PLACEHOLDERS[path] ? `{{${PLACEHOLDERS[path]}}}` : match);
        const day = (v) => v ? (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10) : null;
        if (!loopar.getRef('Contract', false)) return;

        let failed = 0;
        try {
            // Templates first: the contracts take the active Rate Schedule.
            if (await schema().hasTable(OLD_TEMPLATE)) {
                for (const row of await q()(OLD_TEMPLATE).select('*')) {
                    try {
                        if (await loopar.db.getRow('Contract Template', row.name, ['name'], {ifNotFound: null}).catch(() => null)) continue;
                        const doc = await loopar.newDocument('Contract Template', {
                            name: row.name, kind: KIND[row.kind] || 'Other', active: loopar.utils.trueValue(row.active) ? 1 : 0,
                            sign_once: row.kind === 'Master Services Agreement' ? 1 : 0,
                            document_title: rewrite(row.document_title), body: rewrite(row.body),
                        });
                        doc.__KEEP_NAME__ = true;
                        await doc.save({validate: false});
                    } catch (e) {
                        failed++;
                        console.error(`[staffing] contract template ${row.name} not moved:`, e.message);
                    }
                }
            }

            const oldAgreements = await schema().hasTable(AGREEMENT) && await schema().hasColumn(AGREEMENT, 'valid_from');
            if (oldAgreements) {
                const columns = [];
                for (const column of AGREEMENT_COLUMNS) if (await schema().hasColumn(AGREEMENT, column)) columns.push(column);
                const schedule = (await q()('Contract Template').where({kind: 'Rate Schedule', active: 1}).first('name'))?.name || null;
                const signOnce = (await q()('Contract Template').where({sign_once: 1, active: 1}).first('name'))?.name || null;
                for (const row of await q()(AGREEMENT).select('id', 'name', 'client', 'site', 'contract', ...columns)) {
                    if (row.contract) continue;
                    try {
                        await loopar.db.withTransaction(async () => {
                            const customer = await loopar.db.getValue(CLIENT, 'customer', row.client, {ifNotFound: null});
                            if (!customer) throw new Error('its client has no Customer');
                            const address = row.site ? await loopar.db.getValue('Staffing Site', 'customer_address', row.site, {ifNotFound: null}) : null;
                            const status = ['Draft', 'Pending Signature', 'Active', 'Expired'].includes(row.status) ? row.status : 'Draft';
                            const contract = await loopar.newDocument('Contract', {
                                title: clean(row.title) || `${row.name} rates`, customer, address, template: schedule, status,
                                valid_from: day(row.valid_from) || day(new Date()), valid_to: day(row.valid_to),
                                signer_name: row.signer_name || null, signer_email: row.signer_email || null,
                                signature_request: row.signature_request || null, signed_at: row.signed_at || null,
                                base_templates: loopar.utils.trueValue(row.includes_msa) ? signOnce : null,
                                generator_document: AGREEMENT, generator_name: row.name,
                            });
                            await contract.save({validate: false});
                            // A new record starts in the workflow's first state: the old one is set as it was.
                            await q()('Contract').where({name: contract.name}).update({status});
                            await q()(AGREEMENT).where({id: row.id}).update({contract: contract.name});
                            // The signer's link now answers to the contract.
                            await q()('Signature Request').where({document: AGREEMENT, document_name: row.name})
                                .update({document: 'Contract', document_name: contract.name});
                        });
                    } catch (e) {
                        failed++;
                        console.error(`[staffing] rate agreement ${row.name} not moved to a Contract:`, e.message);
                    }
                }
            }

            // An MSA signed on its own (not carried by a migrated agreement) stays signed.
            if (await schema().hasTable(CLIENT) && await schema().hasColumn(CLIENT, 'msa_signed_at')) {
                const master = (await q()('Contract Template').where({sign_once: 1, active: 1}).first('name'))?.name || null;
                const msaRequest = await schema().hasColumn(CLIENT, 'msa_signature');
                for (const client of await q()(CLIENT).select('name', 'customer', 'msa_signed_at', ...(msaRequest ? ['msa_signature'] : [])).whereNotNull('msa_signed_at')) {
                    try {
                        if (!client.customer) throw new Error('it has no Customer');
                        const carried = await q()('Contract').where({customer: client.customer}).whereIn('status', ['Active', 'Expired'])
                            .where((b) => b.where('base_templates', master).orWhere('template', master)).first('name');
                        if (carried) continue;
                        const contract = await loopar.newDocument('Contract', {
                            title: 'Master Services Agreement', customer: client.customer, template: master, status: 'Active',
                            valid_from: day(client.msa_signed_at), signed_at: client.msa_signed_at,
                            signature_request: client.msa_signature || null,
                        });
                        await contract.save({validate: false});
                        await q()('Contract').where({name: contract.name}).update({status: 'Active'});
                    } catch (e) {
                        failed++;
                        console.error(`[staffing] MSA of client ${client.name} not moved to a Contract:`, e.message);
                    }
                }
            }

            if (failed) return;
            if (oldAgreements) {
                for (const column of AGREEMENT_COLUMNS) if (await schema().hasColumn(AGREEMENT, column)) await loopar.db.dropOrphanColumn(AGREEMENT, column);
            }
            for (const column of ['msa_signed_at', 'msa_signature']) {
                if (await schema().hasTable(CLIENT) && await schema().hasColumn(CLIENT, column)) await loopar.db.dropOrphanColumn(CLIENT, column);
            }
            await this.#dropWorkflow(AGREEMENT);
            if (await schema().hasTable('Permission')) {
                const grants = (await q()('Permission').select('id', 'document')).filter(p => p.document === OLD_TEMPLATE);
                if (grants.length) await q()('Permission').whereIn('id', grants.map(p => p.id)).delete();
            }
            if (await schema().hasTable(OLD_TEMPLATE)) await schema().dropTable(OLD_TEMPLATE);
        } catch (e) {
            console.error('[staffing] moving the contracts to erp failed:', e.message);
        }
    }

    /**
     * One-time migration (1.17.0): the phone clock moved to the erp (hr).
     * Each worker's clock link goes to its Employee, a site's geofence to its
     * Customer Address, the clock settings to HR Settings, and website menus
     * point at the erp page. Then the old columns are dropped. Idempotent.
     */
    async #moveAttendanceToErp() {
        const q = () => loopar.db.qx();
        const schema = () => q().schema;
        const has = async (table, column) => await schema().hasTable(table) && await schema().hasColumn(table, column);
        const CLOCK_SETTINGS = ['clock_in_early_minutes', 'clock_gps_slack_m', 'clock_require_location'];
        try {
            if (await has('Staffing Worker', 'clock_token_hash') && await has('Employee', 'clock_token_hash')) {
                const sentAt = await has('Staffing Worker', 'clock_link_sent_at');
                const rows = await q()('Staffing Worker').select('name', 'employee', 'clock_token_hash', ...(sentAt ? ['clock_link_sent_at'] : []))
                    .whereNotNull('clock_token_hash').whereNot('clock_token_hash', '');
                for (const row of rows) {
                    await q()('Employee').where({name: row.employee || row.name})
                        .where((b) => b.whereNull('clock_token_hash').orWhere('clock_token_hash', ''))
                        .update({clock_token_hash: row.clock_token_hash, clock_link_sent_at: row.clock_link_sent_at || null});
                }
                await schema().alterTable('Staffing Worker', (t) => {
                    t.dropColumn('clock_token_hash');
                    if (sentAt) t.dropColumn('clock_link_sent_at');
                });
            }

            if (await has('Staffing Site', 'geofence_radius_m') && await has('Customer Address', 'geofence_radius_m')) {
                for (const row of await q()('Staffing Site').select('customer_address', 'geofence_radius_m').whereNotNull('geofence_radius_m')) {
                    if (!row.customer_address) continue;
                    await q()('Customer Address').where({name: row.customer_address}).whereNull('geofence_radius_m')
                        .update({geofence_radius_m: row.geofence_radius_m});
                }
                await schema().alterTable('Staffing Site', (t) => t.dropColumn('geofence_radius_m'));
            }

            const old = await this.#settingValues(CLOCK_SETTINGS);
            if (Object.keys(old).length && loopar.getRef('HR Settings', false)) {
                const settings = await loopar.getDocument('HR Settings');
                Object.assign(settings, old);
                await settings.save();
                await this.#dropSettingValues(CLOCK_SETTINGS);
            }

            if (await has('Menu Item', 'page')) await q()('Menu Item').where({page: 'Staffing Clock'}).update({page: 'Employee Clock'});
        } catch (e) {
            console.error('[staffing] moving the phone clock to erp failed:', e.message);
        }
    }

    /** Stored values of Staffing Settings fields (a single: rows of Document Single Values), as { field: value }. */
    async #settingValues(fields) {
        const q = () => loopar.db.qx();
        if (!(await q().schema.hasTable(SINGLE_VALUES))) return {};
        const rows = await q()(SINGLE_VALUES).where({document: SETTINGS}).whereIn('field', fields).select('field', 'value');
        return Object.fromEntries(rows.map(r => [r.field, r.value]));
    }

    /** Removes the stored values of Staffing Settings fields the app no longer has. */
    async #dropSettingValues(fields) {
        const q = () => loopar.db.qx();
        if (!(await q().schema.hasTable(SINGLE_VALUES))) return;
        await q()(SINGLE_VALUES).where({document: SETTINGS}).whereIn('field', fields).delete();
    }

    /** Removes a workflow the app no longer ships: the record and its states and transitions. */
    async #dropWorkflow(name) {
        const q = () => loopar.db.qx();
        const schema = () => q().schema;
        if (!(await schema().hasTable('Workflow'))) return;
        // Names matched in JS: MySQL compares case-insensitively.
        const ids = (await q()('Workflow').select('id', 'name')).filter(w => w.name === name).map(w => w.id);
        if (!ids.length) return;
        for (const child of ['Workflow State', 'Workflow Transition']) {
            if (await schema().hasTable(child)) await q()(child).where({parent_document: 'Workflow'}).whereIn('parent_id', ids).delete();
        }
        await q()('Workflow').whereIn('id', ids).delete();
    }

    /** Creates the Customer of an old client row and links it. Returns the customer name. */
    async #customerFor(client, moved) {
        const values = {};
        for (const column of moved) {
            const value = clean(client[column]);
            if (value) values[MOVED_COLUMNS[column]] = value;
        }

        const customer = await loopar.newDocument('Customer');
        Object.assign(customer, {
            ...values,
            customer_name: values.customer_name || client.name,
            customer_type: 'Company',
            status: client.__deleted_at__ || client.status === 'Inactive' ? 'Inactive' : 'Active',
        });
        await customer.save();

        // Linked right away (not through the document: a soft-deleted client
        // must stay deleted), so a later failure never creates it twice.
        await loopar.db.qx()(CLIENT).where({id: client.id}).update({customer: customer.name});
        return customer.name;
    }

    /**
     * Old contacts of a client → contacts of its Customer (job title and
     * primary flag on the link row), skipping the ones already linked.
     * Returns the number of failures.
     */
    async #migrateContacts(client, customerName) {
        const q = () => loopar.db.qx();
        const old = await q()(OLD_CONTACT).select('*').where({parent_id: client.id, parent_document: CLIENT});
        if (!old.length) return 0;
        old.sort((a, b) => (a[CHILD_POSITION_COLUMN] ?? a.id) - (b[CHILD_POSITION_COLUMN] ?? b.id));

        const parent = await loopar.db.getRow('Customer', customerName, ['id']);
        if (!parent) throw new Error(`Customer ${customerName} does not exist.`);
        const links = (await loopar.db.getAll('Customer Contact Link', ['name', 'contact', 'job_title', 'is_primary', CHILD_POSITION_COLUMN],
            {parent_id: parent.id, parent_document: 'Customer'}))
            .sort((a, b) => (a[CHILD_POSITION_COLUMN] ?? 0) - (b[CHILD_POSITION_COLUMN] ?? 0))
            .map(({[CHILD_POSITION_COLUMN]: _position, ...row}) => row);
        const known = links.length
            ? await loopar.db.getAll('Customer Contact', ['name', 'full_name', 'email', 'user'], {name: {[Op.in]: links.map(l => l.contact)}})
            : [];

        let changed = false;
        const portal = [];
        for (const row of old) {
            const email = clean(row.email).toLowerCase();
            const validEmail = EMAIL_RE.test(email) ? email : null;
            const fullName = clean(row.full_name) || validEmail || 'Contact';

            let contact = known.find(k => validEmail ? k.email === validEmail : !k.email && k.full_name === fullName)?.name;
            if (!contact) {
                if (validEmail) contact = (await loopar.db.getRow('Customer Contact', {email: validEmail}, ['name']))?.name;
                if (!contact) {
                    const doc = await loopar.newDocument('Customer Contact');
                    Object.assign(doc, {full_name: fullName, email: validEmail, phone: clean(row.phone) || null});
                    await doc.save();
                    contact = doc.name;
                }
                known.push({name: contact, full_name: fullName, email: validEmail});
            }
            if (!links.some(l => l.contact === contact)) {
                links.push({contact, job_title: clean(row.job_title) || null, is_primary: loopar.utils.trueValue(row.is_primary) ? 1 : 0});
                changed = true;
            }
            if (row.portal_user) portal.push([contact, row.portal_user]);
        }

        if (changed) {
            const doc = await loopar.getDocument('Customer', customerName);
            doc.contacts = links;
            await doc.save();
        }

        let failed = 0;
        const {linkPortalUser} = await loopar.api('Customer Contact');
        for (const [contact, user] of portal) {
            try {
                if (!(await loopar.db.getRow('User', user, ['name']))) continue; // the user no longer exists
                await linkPortalUser(contact, user);
            } catch (e) {
                failed++;
                console.error(`[staffing] Portal user ${user} of client ${client.name} not linked to contact ${contact}:`, e.message);
            }
        }
        return failed;
    }

    /** Removes the Staffing Client Contact entity: meta row, grants and table. Returns whether anything was removed. */
    async #dropOldContactEntity() {
        const q = () => loopar.db.qx();
        const schema = () => q().schema;
        let removed = false;

        // Names matched in JS: MySQL compares case-insensitively.
        const meta = (await q()('Entity').select('id', 'name')).filter(e => e.name === OLD_CONTACT);
        if (meta.length) {
            await q()('Entity').whereIn('id', meta.map(e => e.id)).delete();
            removed = true;
        }
        if (await schema().hasTable('Permission')) {
            const grants = (await q()('Permission').select('id', 'document')).filter(p => p.document === OLD_CONTACT);
            if (grants.length) await q()('Permission').whereIn('id', grants.map(p => p.id)).delete();
        }
        if (await schema().hasTable(OLD_CONTACT)) {
            await schema().dropTable(OLD_CONTACT);
            removed = true;
        }
        return removed;
    }

    async installData(reinstall = false) {
        const result = await super.installData(reinstall);
        // Documents with child rows can't come from installer.json without
        // being re-applied on every update, so the sample is created here.
        if (!(await loopar.db.count('Staffing Process', {name: SAMPLE_PROCESS.name}))) {
            const process = await loopar.newDocument('Staffing Process', SAMPLE_PROCESS);
            await process.save({validate: false, forceChildren: true});
        }
        return result;
    }

    /**
     * Application roles (seeded idempotently by CoreInstaller.seedRoles).
     * By convention CoreInstaller also seeds "Staffing Manager" (the whole
     * app, including Settings, the Position catalog and deletes) and
     * "Staffing User" (reads everything, edits only its own records).
     *
     * Job roles below follow the business flow. Nobody but the Manager
     * deletes or renames records or edits Staffing Settings / Staffing Position.
     * Child tables (lines, worker positions) are saved through their parent
     * and need no grant of their own. Clients' companies and contacts are
     * core Customers / Customer Contacts, granted explicitly below.
     */
    static roles = [
        {
            // Convention role, declared to add the core documents the app
            // works with (Signature Request lives in loopar).
            name: 'Staffing Manager',
            description: 'Full access to every document of the Staffing app, plus the e-signature requests it sends.',
            is_system_role: 1,
            grants: [
                {document: 'App:staffing', action: '*'},
                ...SIGNATURES,
                ...CUSTOMERS_WORK,
                ...INVOICING,
                ...CONTRACTS,
                ...work('Contract Template'),
                ...HR_ALL,
                {document: 'Opportunity', action: '*'},
                ...MANAGER_MOVES,
            ],
        },
        {
            name: 'Staffing Sales',
            description: 'Sells and bills the service: website inquiries (review, convert, discard), opportunities (pipeline), rate agreements and their contracts (e-signature), client invoices (generated from approved hours), clients, their sites and locations. Reads positions, job openings, workers and contract templates.',
            is_system_role: 1,
            grants: [
                ...work('Staffing Inquiry', 'Staffing Opportunity', 'Staffing Client', 'Staffing Site'),
                {document: 'Staffing Inquiry', action: 'transition'},
                // The pipeline itself is the erp Opportunity.
                ...work('Opportunity'),
                {document: 'Opportunity', action: 'transition'},
                ...work('Staffing Rate Agreement'),
                ...CUSTOMERS_WORK,
                ...CONTRACTS,
                ...read('Timesheet'),
                {document: 'Timesheet', action: 'generateInvoices'},
                ...INVOICING,
                ...read('Staffing Position', 'Staffing Worker', 'Job Position', 'Job Opening', 'Employee', 'Shift'),
                ...SIGNATURES,
            ],
        },
        {
            name: 'Staffing Recruiter',
            description: 'Hires the workforce: job openings, applicants (screening to Hire), employees, their documents and their worker records. Reads clients, sites and positions.',
            is_system_role: 1,
            grants: [
                ...work('Staffing Applicant', 'Staffing Worker'),
                ...HIRING,
                {document: 'Employee', action: 'sendClockLink'},
                {document: 'Staffing Worker', action: 'identity'},
                ...read('Staffing Position', 'Staffing Site', 'Staffing Client', 'Shift', 'Customer', 'Customer Address'),
            ],
        },
        {
            name: 'Staffing Supervisor',
            description: 'Runs a site day to day: schedules shifts and assignments, records check-in/out, sends clock links, sets up scanning stations, submits weekly timesheets and keeps worker documents up to date.',
            is_system_role: 1,
            grants: [
                ...read('Staffing Worker', 'Staffing Site', 'Staffing Client', 'Staffing Position', 'Customer', 'Customer Address'),
                ...SCHEDULING,
                ...work('Staffing Station', 'Staffing Unit'),
                ...read('Staffing Process', 'Staffing Unit Event'),
                {document: 'Staffing Station', action: 'linkDevice'},
                {document: 'Staffing Station', action: 'useThisDevice'},
                {document: 'Employee', action: 'sendClockLink'},
                {document: 'Staffing Worker', action: 'identity'},
            ],
        },
    ];
}
