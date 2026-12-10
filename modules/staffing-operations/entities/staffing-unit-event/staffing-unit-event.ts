'use strict';

import { BaseDocument } from 'loopar';
import type definition from './staffing-unit-event.def.ts';

export default interface StaffingUnitEvent extends FieldsOf<typeof definition> {}

export default class StaffingUnitEvent extends BaseDocument {
  constructor(props) {
    super(props);
  }
}
