// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingClient from "./staffing-client.ts";

declare global { interface LooparDocuments { "Staffing Client": StaffingClient } }

export default defineEntity({
  name: "Staffing Client",
  module: "staffing-sales",
  default_list_view: "List",
  is_single: 0,
  is_static: 0,
  is_virtual: 0,
  include_in_installer: 0,
  data_kind: "master",
  is_child: 0,
  is_builder: 0,
  enable_history: 1,
  enable_comments: 1,
  require_login_to_comment: 0,
  search_fields: "name,customer",
  title_fields: "customer",
  naming_series: "CLI-.####",
  resources: [],
  doc_structure: [
    {
      node: "scl_2",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "scl_1",
          element: INPUT,
          data: {
            name: "name",
            label: "Name",
            type: "VARCHAR",
            required: 1,
            unique: 1,
            in_list_view: 1,
            searchable: 1,
            hidden: 1,
            write_policy: "create_only",
          },
        },
      ],
    },
    {
      node: "scl_9",
      element: ROW,
      data: { layout: "[50,25,25]" },
      elements: [
        {
          node: "scl_6",
          element: COL,
          data: {},
          elements: [
            {
              node: "scl_50",
              element: CONNECTION,
              data: {
                name: "customer",
                label: "Customer",
                options: "Customer",
                required: 1,
                in_list_view: 1,
                searchable: 1,
                description: "The core Customer holds the company name, email, phone, billing address and contacts.",
              },
            },
          ],
        },
        {
          node: "scl_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "scl_4",
              element: SELECT,
              data: {
                name: "status",
                label: "Status",
                options: `Prospect
Active
On Hold
Inactive`,
                default: "Prospect",
                in_list_view: 1,
              },
            },
          ],
        },
        {
          node: "scl_8",
          element: COL,
          data: {},
          elements: [
            {
              node: "scl_5",
              element: SELECT,
              data: {
                name: "industry",
                label: "Industry",
                options: `Car Rental
Parking
Logistics
Hospitality
Dealership
Facility Services
Other`,
                in_list_view: 1,
              },
            },
          ],
        },
      ],
    },
    {
      node: "scl_51",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "scl_52",
          element: COL,
          data: {},
          elements: [
            { node: "scl_10", element: INPUT, data: { name: "website", label: "Website" } },
          ],
        },
        { node: "scl_53", element: COL, data: {}, elements: [] },
      ],
    },
    {
      node: "scl_rel1",
      element: RELATED_LIST,
      data: {
        label: "Sites",
        entity: "Staffing Site",
        link_field: "client",
        fields: "customer_address, status",
        empty_message: "No sites yet: add the places where this client needs staff.",
      },
    },
    {
      node: "scl_33",
      element: TEXTAREA,
      data: { name: "notes", label: "Notes", description: "Internal notes." },
    },
  ],
  __ENTITY__: "Entity",
});
