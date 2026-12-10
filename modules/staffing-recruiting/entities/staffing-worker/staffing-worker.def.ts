// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingWorker from "./staffing-worker.ts";

declare global { interface LooparDocuments { "Staffing Worker": StaffingWorker } }

export default defineEntity({
  name: "Staffing Worker",
  module: "staffing-recruiting",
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
  search_fields: "name,employee",
  title_fields: "employee",
  naming_series: "",
  resources: [],
  __ENTITY__: "Entity",
  doc_structure: [
    {
      node: "swk_1",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "swk_2",
          element: COL,
          data: {},
          elements: [
            {
              node: "swk_3",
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
      node: "swk_4",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "swk_5",
          element: COL,
          data: {},
          elements: [
            {
              node: "swk_6",
              element: CONNECTION,
              data: {
                name: "employee",
                label: "Employee",
                options: "Employee",
                required: 1,
                in_list_view: 1,
                searchable: 1,
                write_policy: "create_only",
                description: "The erp Employee: name, contact, employment, positions and pay rates, documents. Here: what the agency adds.",
              },
            },
          ],
        },
        {
          node: "swk_7",
          element: COL,
          data: {},
          elements: [
            {
              node: "swk_8",
              element: CONNECTION,
              data: { name: "home_site", label: "Home site", options: "Staffing Site", in_list_view: 1 },
            },
          ],
        },
        {
          node: "swk_9",
          element: COL,
          data: {},
          elements: [
            {
              node: "swk_10",
              element: SELECT,
              data: {
                name: "languages",
                label: "Languages",
                options: `English
Spanish
Both`,
                default_value: "English",
                default: "English",
              },
            },
          ],
        },
      ],
    },
    {
      node: "swk_27",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "swk_28",
          element: COL,
          data: {},
          elements: [
            {
              node: "swk_26",
              element: CONNECTION,
              data: {
                name: "applicant",
                label: "Website application",
                options: "Staffing Applicant",
                write_policy: "display_only",
              },
            },
          ],
        },
        { node: "swk_29", element: COL, data: {}, elements: [] },
        { node: "swk_30", element: COL, data: {}, elements: [] },
      ],
    },
    {
      node: "swk_shifts",
      element: PANEL,
      data: {
        label: "Shifts",
        title: "Shifts",
        variant: "solid",
        rounded: "lg",
        padding: "lg",
        bg_color: "card",
        bg_opacity: "100",
        border_color: "border",
        border_opacity: "100",
        border_width: "1",
        description: "The worker's shifts from a week ago to two weeks ahead (the erp schedule).",
      },
      elements: [
        { node: "swk_shifts_slot", element: SLOT, data: { name: "worker_shifts" } },
      ],
    },
  ],
  extends_entity: "Employee",
  extends_field: "employee",
  extension_label: "Staffing",
});
