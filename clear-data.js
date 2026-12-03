'use strict';

/**
 * What staffing keeps derived from its transactions, reset after Clear data
 * (core/document/clear-data.js empties the records; this runs once it has).
 */

import { loopar } from 'loopar';

export default {
  async after({ entities }) {
    const cleared = new Set(entities);

    // A unit's position on the line comes from its events: with none left it hasn't started.
    if (cleared.has('Staffing Unit Event') && !cleared.has('Staffing Unit') && loopar.getRef('Staffing Unit', false)) {
      await loopar.db.qx()('Staffing Unit').update({ current_stage: null, current_station: null, last_event_at: null });
    }
  },
};
