// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingRateLine from "./staffing-rate-line.ts";

declare global { interface LooparDocuments { "Staffing Rate Line": StaffingRateLine } }

export default defineEntity({
  name: "Staffing Rate Line",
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
      node: "srl_1",
      element: INPUT,
      data: { name: "parent_id", label: "Parent ID", type: "INTEGER", hidden: 1 },
    },
    {
      node: "srl_2",
      element: INPUT,
      data: { name: "parent_document", label: "Parent Entity", type: "VARCHAR", hidden: 1 },
    },
    {
      node: "srl_3",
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
      node: "srl_12",
      element: ROW,
      data: { layout: "[34,22,22,22]" },
      elements: [
        {
          node: "srl_8",
          element: COL,
          data: {},
          elements: [
            {
              node: "srl_4",
              element: CONNECTION,
              data: { name: "position", label: "Position", options: "Job Position", required: 1, in_list_view: 1 },
            },
          ],
        },
        {
          node: "srl_9",
          element: COL,
          data: {},
          elements: [
            {
              node: "srl_5",
              element: INPUT,
              data: { name: "bill_rate", label: "Bill rate (/h)", format: "currency", required: 1, in_list_view: 1 },
            },
          ],
        },
        {
          node: "srl_10",
          element: COL,
          data: {},
          elements: [
            {
              node: "srl_6",
              element: INPUT,
              data: {
                name: "pay_rate",
                label: "Pay rate (/h)",
                format: "currency",
                in_list_view: 1,
                description: "Empty = the worker's or the position's pay rate.",
              },
            },
          ],
        },
        {
          node: "srl_11",
          element: COL,
          data: {},
          elements: [
            {
              node: "srl_7",
              element: INPUT,
              data: {
                name: "overtime_bill_rate",
                label: "Overtime bill rate (/h)",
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
