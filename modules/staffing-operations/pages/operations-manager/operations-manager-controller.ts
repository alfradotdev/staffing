'use strict';

import { PageController } from 'loopar';
import { managerClients, managerClient } from '../../../staffing/shared/manager.ts';

const input = (c?) => ({ ...(c.query || {}), ...(c.body || {}), ...(c.data || {}) });

/**
 * Operations Manager (staffing/shared/manager.js):
 *   clients → the clients with their number of sites
 *   client  → { client } its sites, their stations and today's shifts
 */
export default class OperationsManagerController extends PageController {
  async actionClients() { return { clients: await managerClients() }; }
  async actionClient() { return await managerClient(input(this).client); }
}
