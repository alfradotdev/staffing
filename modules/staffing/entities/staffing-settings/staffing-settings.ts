'use strict';

import { BaseDocument } from 'loopar';
import type definition from './staffing-settings.def.ts';

export default interface StaffingSettings extends FieldsOf<typeof definition> {}

export default class StaffingSettings extends BaseDocument {
  constructor(props) {
    super(props);
  }
}
