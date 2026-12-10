// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingRateAgreement from "./staffing-rate-agreement.ts";

declare global { interface LooparDocuments { "Staffing Rate Agreement": StaffingRateAgreement } }

export default defineEntity({
  name: "Staffing Rate Agreement",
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
  search_fields: "name,client,contract",
  title_fields: "contract",
  naming_series: "RATE-.####",
  resources: [],
  __ENTITY__: "Entity",
  doc_structure: [
    {
      node: "sra_1",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "sra_2",
          element: COL,
          data: {},
          elements: [
            {
              node: "sra_3",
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
      node: "sra_4",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sra_5",
          element: COL,
          data: {},
          elements: [
            {
              node: "sra_6",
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
          node: "sra_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "sra_8",
              element: CONNECTION,
              data: {
                name: "site",
                label: "Site",
                options: "Staffing Site",
                in_list_view: 1,
                description: "Empty = applies to every site of the client.",
              },
            },
          ],
        },
        {
          node: "sra_9",
          element: COL,
          data: {},
          elements: [
            {
              node: "sra_10",
              element: CONNECTION,
              data: {
                name: "contract",
                label: "Contract",
                options: "Contract",
                in_list_view: 1,
                write_policy: "display_only",
                description: "The erp Contract these rates are signed in: title, validity, signer and signature live there. Created with the agreement.",
              },
            },
          ],
        },
      ],
    },
    {
      node: "sra_11",
      element: PANEL,
      data: {
        label: "Rates",
        title: "Rates",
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
          node: "sra_12",
          element: FORM_TABLE,
          data: { name: "lines", label: "Lines", options: "Staffing Rate Line" },
        },
        {
          node: "sra_13",
          element: ROW,
          data: { layout: "[50,50]" },
          elements: [
            {
              node: "sra_14",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sra_15",
                  element: INPUT,
                  data: {
                    name: "overtime_multiplier",
                    label: "Overtime multiplier",
                    format: "decimal",
                    default_value: "1.5",
                    description: "Applied to bill and pay rates for overtime hours.",
                  },
                },
              ],
            },
            {
              node: "sra_16",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sra_17",
                  element: CONNECTION,
                  data: {
                    name: "opportunity",
                    label: "Opportunity",
                    options: "Staffing Opportunity",
                    write_policy: "display_only",
                  },
                },
              ],
            },
          ],
        },
      ],
    },
    { node: "sra_18", element: TEXTAREA, data: { name: "notes", label: "Notes" } },
  ],
});
