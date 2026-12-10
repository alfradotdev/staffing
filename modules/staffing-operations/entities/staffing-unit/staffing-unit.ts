'use strict';

import { BaseDocument } from 'loopar';
import type definition from './staffing-unit.def.ts';

export default interface StaffingUnit extends FieldsOf<typeof definition> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingUnit> {} }

export default class StaffingUnit extends BaseDocument {
  constructor(props) {
    super(props);
  }
}
