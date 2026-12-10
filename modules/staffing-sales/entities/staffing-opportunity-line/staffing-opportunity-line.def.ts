// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingOpportunityLine from "./staffing-opportunity-line.ts";

declare global { interface LooparDocuments { "Staffing Opportunity Line": StaffingOpportunityLine } }

export default defineEntity({
  name: "Staffing Opportunity Line",
  module: "staffing-sales",
  default_list_view: "List",
  is_single: 0,
  is_static: 0,
  is_virtual: 0,
  include_in_installer: 0,
  is_child: 1,
  is_builder: 0,
  enable_history: 0,
  enable_comments: 0,
  require_login_to_comment: 0,
  search_fields: "position",
  title_fields: "position",
  naming_series: "",
  resources: [],
  doc_structure: [
    {
      node: "sol_1",
      element: INPUT,
      data: { name: "parent_id", label: "Parent ID", type: "INTEGER", hidden: 1 },
    },
    {
      node: "sol_2",
      element: INPUT,
      data: { name: "parent_document", label: "Parent Entity", type: "VARCHAR", hidden: 1 },
    },
    {
      node: "sol_3",
      element: INPUT,
      data: {
        name: "name",
        label: "Name",
        type: "VARCHAR",
        required: 1,
        unique: 1,
        hidden: 1,
        write_policy: "create_only",
      },
    },
    {
      node: "sol_16",
      element: ROW,
      data: { layout: "[25,10,15,15,15,20]" },
      elements: [
        {
          node: "sol_10",
          element: COL,
          data: {},
          elements: [
            {
              node: "sol_4",
              element: CONNECTION,
              data: { name: "position", label: "Position", options: "Job Position", required: 1, in_list_view: 1 },
            },
          ],
        },
        {
          node: "sol_11",
          element: COL,
          data: {},
          elements: [
            {
              node: "sol_5",
              element: INPUT,
              data: {
                name: "headcount",
                label: "Headcount",
                format: "int",
                default: "1",
                in_list_view: 1,
                description: "People per shift.",
              },
            },
          ],
        },
        {
          node: "sol_12",
          element: COL,
          data: {},
          elements: [
            {
              node: "sol_6",
              element: SELECT,
              data: {
                name: "shift",
                label: "Shift",
                options: `Morning
Evening
Night
Rotating
24/7`,
                in_list_view: 1,
              },
            },
          ],
        },
        {
          node: "sol_13",
          element: COL,
          data: {},
          elements: [
            {
              node: "sol_7",
              element: INPUT,
              data: {
                name: "hours_per_week",
                label: "Hours / week",
                format: "decimal",
                default: "40",
                in_list_view: 1,
                description: "Per person.",
              },
            },
          ],
        },
        {
          node: "sol_14",
          element: COL,
          data: {},
          elements: [
            {
              node: "sol_8",
              element: INPUT,
              data: { name: "bill_rate", label: "Bill rate (/h)", format: "currency", in_list_view: 1 },
            },
          ],
        },
        {
          node: "sol_15",
          element: COL,
          data: {},
          elements: [
            {
              node: "sol_9",
              element: INPUT,
              data: {
                name: "weekly_value",
                label: "Weekly value",
                format: "currency",
                in_list_view: 1,
                write_policy: "display_only",
              },
            },
          ],
        },
      ],
    },
  ],
  __ENTITY__: "Entity",
});
