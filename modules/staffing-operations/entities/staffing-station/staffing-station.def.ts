// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingStation from "./staffing-station.ts";

declare global { interface LooparDocuments { "Staffing Station": StaffingStation } }

export default defineEntity({
  name: "Staffing Station",
  module: "staffing-operations",
  default_list_view: "List",
  is_single: 0,
  is_static: 0,
  is_virtual: 0,
  include_in_installer: 0,
  data_kind: "master",
  is_child: 0,
  is_builder: 0,
  enable_history: 1,
  enable_comments: 0,
  require_login_to_comment: 0,
  doc_structure: [
    {
      node: "sst_1",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "sst_2",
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
      node: "sst_6",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sst_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_3",
              element: INPUT,
              data: {
                name: "station_name",
                label: "Station name",
                required: 1,
                in_list_view: 1,
                searchable: 1,
                description: "e.g. Wash bay 1",
              },
            },
          ],
        },
        {
          node: "sst_8",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_4",
              element: CONNECTION,
              data: { name: "site", label: "Site", options: "Staffing Site", required: 1, in_list_view: 1 },
            },
          ],
        },
        {
          node: "sst_9",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_5",
              element: CONNECTION,
              data: { name: "process", label: "Process", options: "Staffing Process", required: 1, in_list_view: 1 },
            },
          ],
        },
      ],
    },
    {
      node: "sst_13",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sst_14",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_10",
              element: SELECT,
              data: {
                name: "stage",
                label: "Stage",
                required: 1,
                in_list_view: 1,
                description: "The one stage of the process this station records: every unit scanned here moves to it.",
                options_from: "process",
                options_table: "stages",
                options_column: "stage",
              },
            },
          ],
        },
        {
          node: "sst_15",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_11",
              element: SWITCH,
              data: { name: "active", label: "Active", default: 1, in_list_view: 1 },
            },
          ],
        },
        {
          node: "sst_16",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_12",
              element: SWITCH,
              data: {
                name: "require_clock_in",
                label: "Require clock-in",
                default: 1,
                description: "Only workers clocked in at this site can work here. The station clocks them in when they scan their badge.",
              },
            },
          ],
        },
      ],
    },
    {
      node: "sst_50",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sst_51",
          element: COL,
          data: {},
          elements: [
            {
              node: "sst_52",
              element: INPUT,
              data: {
                name: "undo_seconds",
                label: "Undo window (seconds)",
                format: "int",
                default: "30",
                description: "How long the worker can undo their last scan on the station.",
              },
            },
          ],
        },
        { node: "sst_53", element: COL, data: {}, elements: [] },
        { node: "sst_54", element: COL, data: {}, elements: [] },
      ],
    },
    {
      node: "sst_23",
      element: PANEL,
      data: {
        label: "Device",
        title: "Device",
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
        { node: "sst_43", element: SLOT, data: { name: "device_status" } },
        {
          node: "sst_55",
          element: CONNECTION,
          data: {
            name: "operator",
            label: "Worker at the station",
            options: "Staffing Worker",
            write_policy: "display_only",
            description: "Signed in with their badge; every scan is theirs until another badge, a sign-out or their clock-out.",
          },
        },
        {
          node: "sst_56",
          element: DATE_TIME,
          data: { name: "operator_since", label: "Since", hidden: 1, write_policy: "display_only" },
        },
        {
          node: "sst_19",
          element: ROW,
          data: { layout: "[50,50]" },
          elements: [
            {
              node: "sst_20",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sst_17",
                  element: DATE_TIME,
                  data: { name: "device_linked_at", label: "Device linked", hidden: 1, write_policy: "display_only" },
                },
              ],
            },
            {
              node: "sst_21",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sst_18",
                  element: DATE_TIME,
                  data: { name: "last_seen_at", label: "Last activity", hidden: 1, write_policy: "display_only" },
                },
              ],
            },
          ],
        },
        {
          node: "sst_22",
          element: INPUT,
          data: { name: "device_token_hash", label: "Device token", hidden: 1 },
        },
        { node: "sst_40", element: INPUT, data: { name: "pairing_hash", label: "Pairing link", hidden: 1 } },
        {
          node: "sst_41",
          element: INPUT,
          data: { name: "pairing_expires_ts", label: "Pairing link expires", format: "long_int", hidden: 1 },
        },
        {
          node: "sst_60",
          element: INPUT,
          data: { name: "phone_confirm_hash", label: "Phone confirmation code", hidden: 1 },
        },
        {
          node: "sst_61",
          element: INPUT,
          data: { name: "phone_confirm_worker", label: "Phone confirmation worker", hidden: 1 },
        },
        {
          node: "sst_62",
          element: INPUT,
          data: { name: "phone_confirm_shift", label: "Phone confirmation shift", hidden: 1 },
        },
        {
          node: "sst_63",
          element: INPUT,
          data: {
            name: "phone_confirm_expires_ts",
            label: "Phone confirmation expires",
            format: "long_int",
            hidden: 1,
          },
        },
        {
          node: "sst_42",
          element: INPUT,
          data: { name: "last_seen_ts", label: "Last activity (ms)", format: "long_int", hidden: 1 },
        },
      ],
    },
    { node: "sst_24", element: TEXTAREA, data: { name: "notes", label: "Notes" } },
  ],
  search_fields: "name,station_name,site",
  title_fields: "station_name",
  naming_series: "STN-.####",
  resources: [],
  __ENTITY__: "Entity",
});
