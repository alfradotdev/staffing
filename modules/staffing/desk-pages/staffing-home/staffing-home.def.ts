// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
export default defineEntity({
  name: "Staffing Home",
  module: "staffing",
  icon: "LayoutDashboard",
  is_home: 1,
  doc_structure: [
    {
      node: "sth_05",
      element: ROW,
      data: { layout: "[25,25,25,25]" },
      elements: [
        {
          node: "sth_06",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_01",
              element: SHORTCUT,
              data: {
                label: "Sales pipeline",
                description: "Opportunities by stage",
                url: "/desk/Opportunity/list",
                icon: "Handshake",
                featured: 1,
              },
            },
          ],
        },
        {
          node: "sth_07",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_02",
              element: SHORTCUT,
              data: {
                label: "Website inquiries",
                description: "New requests to review",
                target: "Staffing Inquiry",
                action: "list",
                icon: "Inbox",
                show_count: 1,
                filter: "{\"stage\": \"New\"}",
              },
            },
          ],
        },
        {
          node: "sth_08",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_03",
              element: SHORTCUT,
              data: {
                label: "Applicants",
                description: "New job applicants",
                target: "Job Applicant",
                action: "list",
                icon: "UserSearch",
                show_count: 1,
                filter: "{\"stage\": \"New\"}",
              },
            },
          ],
        },
        {
          node: "sth_09",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_04",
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
      ],
    },
    {
      node: "sth_14",
      element: ROW,
      data: { layout: "[25,25,25,25]" },
      elements: [
        {
          node: "sth_15",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_10",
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
          node: "sth_16",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_11",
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
          node: "sth_17",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_12",
              element: NUMBER_CARD,
              data: {
                label: "Active employees",
                entity: "Employee",
                aggregate: "count",
                filter: "{\"status\": \"Active\"}",
                icon: "Users",
              },
            },
          ],
        },
        {
          node: "sth_18",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_13",
              element: NUMBER_CARD,
              data: {
                label: "Active clients",
                entity: "Staffing Client",
                aggregate: "count",
                filter: "{\"status\": \"Active\"}",
                icon: "Building2",
              },
            },
          ],
        },
      ],
    },
    {
      node: "sth_23",
      element: ROW,
      data: { layout: "[25,25,25,25]" },
      elements: [
        {
          node: "sth_24",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_19",
              element: SHORTCUT,
              data: {
                label: "Awaiting signature",
                description: "Rate contracts sent to clients",
                target: "Contract",
                action: "list",
                icon: "FileSignature",
                show_count: 1,
                filter: "{\"generator_document\": \"Staffing Rate Agreement\", \"status\": \"Pending Signature\"}",
              },
            },
          ],
        },
        {
          node: "sth_25",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_20",
              element: SHORTCUT,
              data: {
                label: "Timesheets to approve",
                description: "Submitted by supervisors",
                target: "Timesheet",
                action: "list",
                icon: "ClipboardCheck",
                show_count: 1,
                filter: "{\"status\": \"Submitted\"}",
              },
            },
          ],
        },
        {
          node: "sth_26",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_21",
              element: NUMBER_CARD,
              data: {
                label: "Unpaid invoices",
                entity: "Invoice",
                aggregate: "sum",
                field: "balance",
                filter: "{\"generator_document\": \"Staffing Client\", \"status.in\": \"Sent,Partially Paid,Overdue\"}",
                format: "currency",
                prefix: "$ ",
                icon: "Receipt",
              },
            },
          ],
        },
        {
          node: "sth_27",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_22",
              element: NUMBER_CARD,
              data: {
                label: "Open job openings",
                entity: "Job Opening",
                aggregate: "count",
                filter: "{\"status\": \"Open\"}",
                icon: "Megaphone",
              },
            },
          ],
        },
      ],
    },
    {
      node: "sth_30",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "sth_31",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_28",
              element: QUICK_LIST,
              data: {
                label: "Latest inquiries",
                entity: "Staffing Inquiry",
                fields: "stage",
                limit: 6,
                view_all_label: "View all",
              },
            },
          ],
        },
        {
          node: "sth_32",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_29",
              element: QUICK_LIST,
              data: {
                label: "Latest applicants",
                entity: "Job Applicant",
                fields: "stage",
                limit: 6,
                view_all_label: "View all",
              },
            },
          ],
        },
      ],
    },
    {
      node: "sth_36",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "sth_37",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_33",
              element: SHORTCUT,
              data: {
                label: "Operations board",
                description: "Today's shifts, stations and scans",
                target: "Staffing Operations",
                action: "view",
                icon: "MonitorCheck",
              },
            },
          ],
        },
        {
          node: "sth_38",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_34",
              element: SHORTCUT,
              data: {
                label: "Help & guides",
                description: "How each part of the system works",
                target: "Staffing Help",
                action: "view",
                icon: "LifeBuoy",
              },
            },
          ],
        },
        {
          node: "sth_39",
          element: COL,
          data: {},
          elements: [
            {
              node: "sth_35",
              element: SHORTCUT,
              data: {
                label: "Settings",
                description: "Company, billing and attendance",
                url: "/desk/Staffing Settings/update",
                icon: "Settings",
              },
            },
          ],
        },
      ],
    },
    { node: "sth_40", element: MODULE_CARDS, data: { label: "Modules" } },
  ],
  __ENTITY__: "Desk Page Builder",
});
