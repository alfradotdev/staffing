'use strict';

import { BaseDocument, loopar } from 'loopar';

/**
 * How the agency sells an erp Job Position: its default bill rate, the
 * license it requires and the website service it is sold under. The
 * position itself (category, default pay rate, billing item) is the Job
 * Position in `job_position`; both carry the same name.
 */
export default class StaffingPosition extends BaseDocument {
  constructor(props) {
    super(props);
  }

  async beforeSave() {
    // A new record has no name yet, and a lookup without one returns any row.
    const key = this.__DOCUMENT_NAME__ || this.name;
    const stored = key ? await loopar.db.getRow('Staffing Position', key, ['job_position'], { ifNotFound: null }).catch(() => null) : null;
    if (stored) {
      this.job_position = stored.job_position;
      return;
    }
    if (!this.job_position) loopar.throw('Choose the position.');
    if (await loopar.db.count('Staffing Position', { name: this.job_position })) loopar.throw(`${this.job_position} already is a staffing position.`);
    this.name = this.job_position;
    this.__KEEP_NAME__ = true;
  }
}
