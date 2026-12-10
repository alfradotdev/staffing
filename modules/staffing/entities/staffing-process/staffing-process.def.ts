// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingProcess from "./staffing-process.ts";

declare global { interface LooparDocuments { "Staffing Process": StaffingProcess } }

export default defineEntity({
  name: "Staffing Process",
  module: "staffing",
  default_list_view: "List",
  is_single: 0,
  is_static: 0,
  is_virtual: 0,
  include_in_installer: 0,
  data_kind: "config",
  is_child: 0,
  is_builder: 0,
  enable_history: 1,
  enable_comments: 0,
  require_login_to_comment: 0,
  doc_structure: [
    {
      node: "spr_1",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "spr_2",
          element: INPUT,
          data: {
            name: "name",
            label: "Process",
            type: "VARCHAR",
            required: 1,
            unique: 1,
            in_list_view: 1,
            searchable: 1,
            write_policy: "create_only",
          },
        },
      ],
    },
    {
      node: "spr_5",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "spr_6",
          element: COL,
          data: {},
          elements: [
            {
              node: "spr_3",
              element: CONNECTION,
              data: {
                name: "position",
                label: "Position",
                options: "Job Position",
                description: "Role that works the process (optional).",
              },
            },
          ],
        },
        {
          node: "spr_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "spr_4",
              element: SWITCH,
              data: { name: "active", label: "Active", default: 1, in_list_view: 1 },
            },
          ],
        },
      ],
    },
    { node: "spr_8", element: TEXTAREA, data: { name: "description", label: "Description" } },
    {
      node: "spr_10",
      element: PANEL,
      data: {
        label: "Stages",
        title: "Stages",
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
          node: "spr_9",
          element: FORM_TABLE,
          data: {
            name: "stages",
            label: "Stages",
            options: "Staffing Process Stage",
            description: "In order. Stations record units moving through them.",
          },
        },
      ],
    },
  ],
  search_fields: "name",
  title_fields: "name",
  naming_series: "",
  resources: [],
  __ENTITY__: "Entity",
});
