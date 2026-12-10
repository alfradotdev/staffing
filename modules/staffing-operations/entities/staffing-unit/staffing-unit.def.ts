// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingUnit from "./staffing-unit.ts";

declare global { interface LooparDocuments { "Staffing Unit": StaffingUnit } }

export default defineEntity({
  name: "Staffing Unit",
  module: "staffing-operations",
  default_list_view: "List",
  is_single: 0,
  is_static: 0,
  is_virtual: 0,
  include_in_installer: 0,
  data_kind: "master",
  is_child: 0,
  is_builder: 0,
  enable_history: 0,
  enable_comments: 0,
  require_login_to_comment: 0,
  doc_structure: [
    {
      node: "sun_1",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "sun_2",
          element: INPUT,
          data: {
            name: "name",
            label: "Unit code",
            type: "VARCHAR",
            required: 1,
            unique: 1,
            in_list_view: 1,
            searchable: 1,
            description: "Scanned identifier: unit number, plate or VIN.",
            write_policy: "create_only",
          },
        },
      ],
    },
    {
      node: "sun_6",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sun_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "sun_3",
              element: CONNECTION,
              data: { name: "client", label: "Client", options: "Staffing Client", in_list_view: 1 },
            },
          ],
        },
        {
          node: "sun_8",
          element: COL,
          data: {},
          elements: [
            { node: "sun_4", element: INPUT, data: { name: "vin", label: "VIN", searchable: 1 } },
          ],
        },
        {
          node: "sun_9",
          element: COL,
          data: {},
          elements: [
            { node: "sun_5", element: INPUT, data: { name: "plate", label: "Plate", searchable: 1 } },
          ],
        },
      ],
    },
    {
      node: "sun_13",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sun_14",
          element: COL,
          data: {},
          elements: [
            { node: "sun_10", element: INPUT, data: { name: "year", label: "Year" } },
          ],
        },
        {
          node: "sun_15",
          element: COL,
          data: {},
          elements: [
            { node: "sun_11", element: INPUT, data: { name: "make", label: "Make", in_list_view: 1 } },
          ],
        },
        {
          node: "sun_16",
          element: COL,
          data: {},
          elements: [
            { node: "sun_12", element: INPUT, data: { name: "model", label: "Model", in_list_view: 1 } },
          ],
        },
      ],
    },
    {
      node: "sun_24",
      element: PANEL,
      data: {
        label: "Status",
        title: "Status",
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
          node: "sun_20",
          element: ROW,
          data: { layout: "[33,33,33]" },
          elements: [
            {
              node: "sun_21",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sun_17",
                  element: INPUT,
                  data: { name: "current_stage", label: "Current stage", in_list_view: 1, write_policy: "display_only" },
                },
              ],
            },
            {
              node: "sun_22",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sun_18",
                  element: CONNECTION,
                  data: {
                    name: "current_station",
                    label: "Station",
                    options: "Staffing Station",
                    write_policy: "display_only",
                  },
                },
              ],
            },
            {
              node: "sun_23",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sun_19",
                  element: DATE_TIME,
                  data: { name: "last_event_at", label: "Last event", in_list_view: 1, write_policy: "display_only" },
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  search_fields: "name,vin,plate",
  title_fields: "name",
  naming_series: "",
  resources: [],
  __ENTITY__: "Entity",
});
