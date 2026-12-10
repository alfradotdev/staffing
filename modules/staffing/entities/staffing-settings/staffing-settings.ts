'use strict';

import { BaseDocument } from 'loopar';
import type definition from './staffing-settings.def.ts';

export default interface StaffingSettings extends FieldsOf<typeof definition> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingSettings> {} }

export default class StaffingSettings extends BaseDocument {
  constructor(props) {
    super(props);
  }
}
