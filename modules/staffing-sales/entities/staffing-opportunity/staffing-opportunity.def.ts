// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingOpportunity from "./staffing-opportunity.ts";

declare global { interface LooparDocuments { "Staffing Opportunity": StaffingOpportunity } }

export default defineEntity({
  name: "Staffing Opportunity",
  module: "staffing-sales",
  default_list_view: "List",
  is_single: 0,
  is_static: 0,
  is_virtual: 0,
  include_in_installer: 0,
  data_kind: "transaction",
  is_child: 0,
  is_builder: 0,
  enable_history: 1,
  enable_comments: 1,
  require_login_to_comment: 0,
  search_fields: "name,client",
  title_fields: "opportunity",
  naming_series: "",
  resources: [],
  __ENTITY__: "Entity",
  doc_structure: [
    {
      node: "sop_1",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "sop_2",
          element: COL,
          data: {},
          elements: [
            {
              node: "sop_3",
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
      ],
    },
    {
      node: "sop_4",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sop_5",
          element: COL,
          data: {},
          elements: [
            {
              node: "sop_6",
              element: CONNECTION,
              data: {
                name: "client",
                label: "Client",
                options: "Staffing Client",
                required: 1,
                in_list_view: 1,
                searchable: 1,
              },
            },
          ],
        },
        {
          node: "sop_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "sop_8",
              element: CONNECTION,
              data: { name: "site", label: "Site", options: "Staffing Site" },
            },
          ],
        },
        {
          node: "sop_9",
          element: COL,
          data: {},
          elements: [
            {
              node: "sop_10",
              element: DATE,
              data: { name: "expected_start", label: "Expected start", in_list_view: 1 },
            },
          ],
        },
      ],
    },
    {
      node: "sop_11",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "sop_12",
          element: COL,
          data: {},
          elements: [
            {
              node: "sop_13",
              element: CONNECTION,
              data: {
                name: "opportunity",
                label: "Opportunity",
                options: "Opportunity",
                in_list_view: 1,
                write_policy: "display_only",
                description: "The erp Opportunity of this deal (same code): title, stage, owner, source, next step and notes live there. Created with this record.",
              },
            },
          ],
        },
        { node: "sop_14", element: COL, data: {}, elements: [] },
      ],
    },
    {
      node: "sop_15",
      element: PANEL,
      data: {
        label: "Requested staff",
        title: "Requested staff",
        variant: "solid",
        rounded: "lg",
        padding: "lg",
        bg_color: "card",
        bg_opacity: "100",
        border_color: "border",
        border_opacity: "100",
        border_width: "1",
        glow_color: "none",
        backdrop_blur: false,
        hoverable: false,
        focusable: false,
      },
      elements: [
        {
          node: "sop_16",
          element: FORM_TABLE,
          data: { name: "lines", label: "Lines", options: "Staffing Opportunity Line" },
        },
        {
          node: "sop_17",
          element: ROW,
          data: { layout: "[50,50]" },
          elements: [
            {
              node: "sop_18",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sop_19",
                  element: INPUT,
                  data: {
                    name: "estimated_weekly_hours",
                    label: "Estimated weekly hours",
                    format: "decimal",
                    write_policy: "display_only",
                  },
                },
              ],
            },
            {
              node: "sop_20",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sop_21",
                  element: INPUT,
                  data: {
                    name: "estimated_weekly_value",
                    label: "Estimated weekly value",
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
    },
    {
      node: "sop_22",
      element: CONNECTION,
      data: {
        name: "inquiry",
        label: "Inquiry",
        options: "Staffing Inquiry",
        description: "Website inquiry this opportunity came from.",
        write_policy: "display_only",
      },
    },
  ],
});
