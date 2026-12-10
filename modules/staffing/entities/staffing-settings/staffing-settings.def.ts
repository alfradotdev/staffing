// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingSettings from "./staffing-settings.ts";

declare global { interface LooparDocuments { "Staffing Settings": StaffingSettings } }

export default defineEntity({
  name: "Staffing Settings",
  module: "staffing",
  default_list_view: "List",
  is_single: 1,
  is_static: 0,
  is_virtual: 0,
  include_in_installer: 0,
  data_kind: "config",
  is_child: 0,
  is_builder: 0,
  enable_history: 1,
  enable_comments: 0,
  require_login_to_comment: 0,
  search_fields: "",
  title_fields: "",
  naming_series: "",
  resources: [],
  doc_structure: [
    {
      node: "sse_f_8",
      element: PANEL,
      data: {
        label: "Field attendance",
        title: "Field attendance",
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
          node: "sse_f_7",
          element: ROW,
          data: { layout: "[33,33,33]" },
          elements: [
            { node: "sse_f_4", element: COL, data: {}, elements: [] },
            { node: "sse_f_5", element: COL, data: {}, elements: [] },
            { node: "sse_f_6", element: COL, data: {}, elements: [] },
          ],
        },
      ],
    },
    {
      node: "sse_22",
      element: PANEL,
      data: {
        label: "Notifications",
        title: "Notifications",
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
          node: "sse_21",
          element: ROW,
          data: { layout: "[34,33,33]" },
          elements: [
            { node: "sse_19", element: COL, data: {}, elements: [] },
            {
              node: "sse_20",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sse_18",
                  element: INPUT,
                  data: {
                    name: "sales_notify_email",
                    label: "Sales email",
                    description: "New contact requests. Comma-separated.",
                  },
                },
              ],
            },
            { node: "sse_ops_col", element: COL, data: {}, elements: [] },
          ],
        },
      ],
    },
  ],
  __ENTITY__: "Entity",
});
