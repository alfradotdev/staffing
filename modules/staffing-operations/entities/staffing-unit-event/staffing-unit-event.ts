'use strict';

import { BaseDocument } from 'loopar';
import type definition from './staffing-unit-event.def.ts';

export default interface StaffingUnitEvent extends FieldsOf<typeof definition> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingUnitEvent> {} }

export default class StaffingUnitEvent extends BaseDocument {
  constructor(props) {
    super(props);
  }
}
