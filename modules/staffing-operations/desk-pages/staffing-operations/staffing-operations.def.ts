// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
export default defineEntity({
  name: "Staffing Operations",
  module: "staffing-operations",
  icon: "MonitorCheck",
  is_home: 0,
  doc_structure: [
    {
      node: "sto_05",
      element: ROW,
      data: { layout: "[25,25,25,25]" },
      elements: [
        {
          node: "sto_06",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_01",
              element: SHORTCUT,
              data: {
                label: "Shifts",
                description: "Schedule and assignments",
                target: "Shift",
                action: "list",
                icon: "CalendarClock",
                featured: 1,
              },
            },
          ],
        },
        {
          node: "sto_07",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_02",
              element: SHORTCUT,
              data: {
                label: "New shift",
                description: "Schedule workers at a client location",
                target: "Shift",
                action: "create",
                icon: "CalendarPlus",
              },
            },
          ],
        },
        {
          node: "sto_08",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_03",
              element: SHORTCUT,
              data: {
                label: "Sites & stations",
                description: "Each client's sites, stations and devices in one place",
                target: "Operations Manager",
                action: "view",
                icon: "Network",
              },
            },
          ],
        },
        {
          node: "sto_09",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_04",
              element: SHORTCUT,
              data: {
                label: "Timesheets",
                description: "Weekly hours per worker",
                target: "Timesheet",
                action: "list",
                icon: "Clock",
              },
            },
          ],
        },
      ],
    },
    {
      node: "sto_14",
      element: ROW,
      data: { layout: "[25,25,25,25]" },
      elements: [
        {
          node: "sto_15",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_10",
              element: NUMBER_CARD,
              data: {
                label: "Shifts today",
                entity: "Shift",
                aggregate: "count",
                filter: "{\"shift_date\": \"@today\"}",
                icon: "CalendarClock",
              },
            },
          ],
        },
        {
          node: "sto_16",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_11",
              element: NUMBER_CARD,
              data: {
                label: "Unfilled today",
                entity: "Shift",
                aggregate: "count",
                filter: "{\"shift_date\": \"@today\", \"status\": \"Partially Filled\"}",
                icon: "UserMinus",
              },
            },
          ],
        },
        {
          node: "sto_17",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_12",
              element: NUMBER_CARD,
              data: {
                label: "Open shifts",
                entity: "Shift",
                aggregate: "count",
                filter: "{\"status\": \"Open\"}",
                icon: "CalendarX",
              },
            },
          ],
        },
        {
          node: "sto_18",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_13",
              element: NUMBER_CARD,
              data: {
                label: "Active stations",
                entity: "Staffing Station",
                aggregate: "count",
                filter: "{\"active\": 1}",
                icon: "MonitorSmartphone",
              },
            },
          ],
        },
      ],
    },
    {
      node: "sto_21",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "sto_22",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_19",
              element: QUICK_LIST,
              data: {
                label: "Open shifts",
                entity: "Shift",
                fields: "location",
                filter: "{\"status\": \"Open\"}",
                limit: 8,
                view_all_label: "View all",
              },
            },
          ],
        },
        {
          node: "sto_23",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_20",
              element: QUICK_LIST,
              data: {
                label: "Latest scans",
                entity: "Staffing Unit Event",
                fields: "stage, worker",
                limit: 8,
                view_all_label: "View all",
              },
            },
          ],
        },
      ],
    },
    {
      node: "sto_26",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "sto_27",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_24",
              element: QUICK_LIST,
              data: {
                label: "Employees onboarding",
                entity: "Employee",
                fields: "phone",
                filter: "{\"status\": \"Onboarding\"}",
                limit: 6,
                view_all_label: "View all",
              },
            },
          ],
        },
        {
          node: "sto_28",
          element: COL,
          data: {},
          elements: [
            {
              node: "sto_25",
              element: QUICK_LIST,
              data: {
                label: "Units in process",
                entity: "Staffing Unit",
                fields: "current_stage, last_event_at",
                limit: 6,
                view_all_label: "View all",
              },
            },
          ],
        },
      ],
    },
  ],
  __ENTITY__: "Desk Page Builder",
});
