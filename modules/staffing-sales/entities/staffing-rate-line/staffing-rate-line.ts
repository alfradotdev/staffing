'use strict';

import { BaseDocument } from 'loopar';
import type definition from './staffing-rate-line.def.ts';

export default interface StaffingRateLine extends FieldsOf<typeof definition> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingRateLine> {} }

export default class StaffingRateLine extends BaseDocument {
  constructor(props) {
    super(props);
  }
}
