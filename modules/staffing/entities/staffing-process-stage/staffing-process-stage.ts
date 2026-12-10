'use strict';

import { BaseDocument } from 'loopar';
import type definition from './staffing-process-stage.def.ts';

export default interface StaffingProcessStage extends FieldsOf<typeof definition> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingProcessStage> {} }

export default class StaffingProcessStage extends BaseDocument {
  constructor(props) {
    super(props);
  }
}
