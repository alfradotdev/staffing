'use strict';

import { BaseDocument } from 'loopar';
import type definition from './staffing-opportunity-line.def.ts';

export default interface StaffingOpportunityLine extends FieldsOf<typeof definition> {}

export default class StaffingOpportunityLine extends BaseDocument {
  constructor(props) {
    super(props);
  }
}
