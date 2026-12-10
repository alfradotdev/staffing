// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingSite from "./staffing-site.ts";

declare global { interface LooparDocuments { "Staffing Site": StaffingSite } }

export default defineEntity({
  name: "Staffing Site",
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
  search_fields: "name,client,customer_address",
  title_fields: "customer_address",
  naming_series: "SITE-.####",
  resources: [],
  __ENTITY__: "Entity",
  doc_structure: [
    {
      node: "sst_1",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "sst_2",
          element: COL,
          data: {},
          elements: [
            { node: "sst_3", element: INPUT, data: { name: "name", label: "Name", required: 1, hidden: 1 } },
          ],
        },
      ],
    },
    {
      node: "sst_4",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sst_5",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_6",
              element: CONNECTION,
              data: {
                name: "customer_address",
                label: "Location",
                options: "Customer Address",
                required: 1,
                in_list_view: 1,
                searchable: 1,
                description: "The place of the client's Customer (address, map, on-site contact, access notes).",
              },
            },
          ],
        },
        {
          node: "sst_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_8",
              element: CONNECTION,
              data: { name: "client", label: "Client", options: "Staffing Client", required: 1, in_list_view: 1 },
            },
          ],
        },
        {
          node: "sst_9",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_10",
              element: SELECT,
              data: {
                name: "status",
                label: "Status",
                options: `Planned
Active
Paused
Closed`,
                default_value: "Active",
                default: "Active",
                in_list_view: 1,
              },
            },
          ],
        },
      ],
    },
    {
      node: "sst_geo_1",
      element: PANEL,
      data: {
        label: "Location",
        title: "Location",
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
          node: "sst_geo_2",
          element: ROW,
          data: { layout: "[50,25,25]" },
          elements: [
            {
              node: "sst_geo_3",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sst_geo_4",
                  element: INPUT,
                  data: { name: "address", label: "Address", virtual: 1, formula: "customer_address.address" },
                },
              ],
            },
            {
              node: "sst_geo_5",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sst_geo_6",
                  element: INPUT,
                  data: { name: "city", label: "City", virtual: 1, formula: "customer_address.city" },
                },
              ],
            },
            {
              node: "sst_geo_7",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sst_geo_8",
                  element: INPUT,
                  data: { name: "state", label: "State", virtual: 1, formula: "customer_address.state" },
                },
              ],
            },
          ],
        },
        {
          node: "sst_geo_9",
          element: INPUT,
          data: {
            name: "latitude",
            label: "Latitude",
            virtual: 1,
            formula: "customer_address.latitude",
            format: "decimal",
            precision: 10,
            scale: 6,
            hidden: 1,
          },
        },
        {
          node: "sst_geo_10",
          element: INPUT,
          data: {
            name: "longitude",
            label: "Longitude",
            virtual: 1,
            formula: "customer_address.longitude",
            format: "decimal",
            precision: 10,
            scale: 6,
            hidden: 1,
          },
        },
        {
          node: "sst_geo_11",
          element: MAP,
          data: { name: "location_map", label: "Map", height: "280", zoom: "16" },
        },
      ],
    },
    {
      node: "sst_11",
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
          node: "sst_12",
          element: ROW,
          data: { layout: "[33,33,33]" },
          elements: [
            {
              node: "sst_13",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sit_ap1",
                  element: SWITCH,
                  data: {
                    name: "clock_in_requires_approval",
                    label: "Clock-in needs approval",
                    description: "Workers who clock in at a station of this site wait for a supervisor's approval before they can work.",
                  },
                },
                {
                  node: "sit_phone1",
                  element: SWITCH,
                  data: {
                    name: "clock_in_confirm_on_phone",
                    label: "Confirm clock-in on the worker's phone",
                    description: "When a worker scans their badge to clock in, the station shows a one-time QR: they scan it with their phone, which confirms they are on site (location) before the clock-in counts.",
                  },
                },
              ],
            },
            { node: "sst_15", element: COL, data: {}, elements: [] },
            { node: "sst_16", element: COL, data: {}, elements: [] },
          ],
        },
      ],
    },
    {
      node: "sit_rel1",
      element: RELATED_LIST,
      data: {
        label: "Stations",
        entity: "Staffing Station",
        link_field: "site",
        fields: "stage, process, active, operator",
        empty_message: "No stations yet: add one per stage this site tracks.",
      },
    },
  ],
});
