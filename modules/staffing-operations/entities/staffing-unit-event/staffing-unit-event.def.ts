// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingUnitEvent from "./staffing-unit-event.ts";

declare global { interface LooparDocuments { "Staffing Unit Event": StaffingUnitEvent } }

export default defineEntity({
  name: "Staffing Unit Event",
  module: "staffing-operations",
  default_list_view: "List",
  is_single: 0,
  is_static: 0,
  is_virtual: 0,
  include_in_installer: 0,
  data_kind: "transaction",
  is_child: 0,
  is_builder: 0,
  enable_history: 0,
  enable_comments: 0,
  require_login_to_comment: 0,
  doc_structure: [
    {
      node: "sue_1",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "sue_2",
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
      node: "sue_6",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sue_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_3",
              element: CONNECTION,
              data: {
                name: "unit",
                label: "Unit",
                options: "Staffing Unit",
                in_list_view: 1,
                searchable: 1,
                write_policy: "display_only",
              },
            },
          ],
        },
        {
          node: "sue_8",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_4",
              element: INPUT,
              data: { name: "stage", label: "Stage", in_list_view: 1, searchable: 1, write_policy: "display_only" },
            },
          ],
        },
        {
          node: "sue_9",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_5",
              element: DATE_TIME,
              data: { name: "event_at", label: "At", in_list_view: 1, write_policy: "display_only" },
            },
          ],
        },
      ],
    },
    {
      node: "sue_13",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sue_14",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_10",
              element: CONNECTION,
              data: {
                name: "worker",
                label: "Worker",
                options: "Staffing Worker",
                in_list_view: 1,
                write_policy: "display_only",
              },
            },
          ],
        },
        {
          node: "sue_15",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_11",
              element: CONNECTION,
              data: {
                name: "station",
                label: "Station",
                options: "Staffing Station",
                in_list_view: 1,
                write_policy: "display_only",
              },
            },
          ],
        },
        {
          node: "sue_16",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_12",
              element: CONNECTION,
              data: { name: "shift", label: "Shift", options: "Shift", write_policy: "display_only" },
            },
          ],
        },
      ],
    },
    {
      node: "sue_20",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sue_21",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_17",
              element: CONNECTION,
              data: { name: "site", label: "Site", options: "Staffing Site", write_policy: "display_only" },
            },
          ],
        },
        {
          node: "sue_22",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_18",
              element: CONNECTION,
              data: { name: "client", label: "Client", options: "Staffing Client", write_policy: "display_only" },
            },
          ],
        },
        {
          node: "sue_23",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_19",
              element: CONNECTION,
              data: { name: "process", label: "Process", options: "Staffing Process", write_policy: "display_only" },
            },
          ],
        },
      ],
    },
    {
      node: "sue_26",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "sue_27",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_24",
              element: INPUT,
              data: {
                name: "minutes_since_previous",
                label: "Minutes since previous stage",
                format: "decimal",
                write_policy: "display_only",
              },
            },
          ],
        },
        {
          node: "sue_28",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_25",
              element: SWITCH,
              data: { name: "is_final", label: "Final stage", write_policy: "display_only" },
            },
          ],
        },
      ],
    },
    {
      node: "sue_40",
      element: ROW,
      data: { layout: "[33,67]" },
      elements: [
        {
          node: "sue_41",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_42",
              element: SWITCH,
              data: {
                name: "inferred",
                label: "Inferred",
                in_list_view: 1,
                write_policy: "display_only",
                description: "Not scanned: recorded by the system so the unit's path stays complete.",
              },
            },
          ],
        },
        {
          node: "sue_43",
          element: COL,
          data: {},
          elements: [
            {
              node: "sue_44",
              element: INPUT,
              data: { name: "note", label: "Note", write_policy: "display_only" },
            },
          ],
        },
      ],
    },
  ],
  search_fields: "name,unit,stage,worker",
  title_fields: "unit",
  naming_series: "UEV-.YYYY.-.######",
  resources: [],
  __ENTITY__: "Entity",
});
