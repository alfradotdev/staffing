// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingApplicant from "./staffing-applicant.ts";

declare global { interface LooparDocuments { "Staffing Applicant": StaffingApplicant } }

export default defineEntity({
  name: "Staffing Applicant",
  module: "staffing-recruiting",
  naming_series: "APL-.#####",
  title_fields: "full_name",
  doc_structure: [
    {
      node: "sap_2",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "sap_1",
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
      node: "6trqzban0",
      element: ROW,
      data: { layout: "[33,33,33]" },
      elements: [
        {
          node: "fdxqozndz",
          element: COL,
          data: {},
          elements: [
            {
              node: "sap_3",
              element: INPUT,
              data: { name: "full_name", label: "Full name", required: 1, in_list_view: 1, searchable: 1 },
            },
          ],
        },
        {
          node: "o3ctfhul6",
          element: COL,
          data: {},
          elements: [
            {
              node: "sap_5",
              element: INPUT,
              data: {
                name: "email",
                label: "Email address",
                format: "email",
                searchable: 1,
                in_list_view: 1,
                required_on_website: 1,
              },
            },
          ],
        },
        {
          node: "r05ixl6yv",
          element: COL,
          data: {},
          elements: [
            {
              node: "sap_4",
              element: INPUT,
              data: { name: "phone", label: "Phone number", in_list_view: 1, searchable: 1, required_on_website: 1 },
            },
          ],
        },
      ],
    },
    {
      node: "1ibja3931",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "q4vyhm0w2",
          element: COL,
          data: {},
          elements: [
            {
              node: "jxryb5ua8",
              element: INPUT,
              data: {
                name: "city_state",
                label: "City and state",
                placeholder: "e.g. Atlanta, GA",
                in_list_view: 1,
                searchable: 1,
              },
            },
          ],
        },
        {
          node: "qe4w605wt",
          element: COL,
          data: {},
          elements: [
            {
              node: "sap_11",
              element: SELECT,
              data: {
                name: "availability",
                label: "Availability",
                options: `Full-time
Part-time
Weekends
Nights`,
              },
            },
          ],
        },
      ],
    },
    {
      node: "lh6ouk7u1",
      element: SLOT,
      data: {
        name: "job_openings",
        label: "Positions",
        writable: 1,
        description: "Job Openings applied for (comma-separated names): the open, published ones while applying.",
      },
    },
    { node: "sap_20", element: TEXTAREA, data: { name: "experience", label: "Relevant experience" } },
    {
      node: "sap_41",
      element: FILE_INPUT,
      data: {
        name: "resume",
        label: "Résumé (optional)",
        private: 1,
        accept: ".pdf,.doc,.docx",
        description: "PDF or Word. Only Primstone's recruiting staff can open it.",
      },
    },
    {
      node: "wmuvgzswk",
      element: CHECKBOX,
      data: {
        name: "contact_consent",
        label: "I agree to be contacted about potential opportunities",
        required_on_website: 1,
        description: "Submitting your interest does not guarantee an assignment or employment offer. Read our [Privacy Notice](/legal/privacy-notice).",
      },
    },
    {
      node: "sap_47",
      element: PANEL,
      data: {
        label: "Recruiting",
        internal: 1,
        title: "Recruiting",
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
        description: "What the agency asks beyond the erp hiring pipeline.",
      },
      elements: [
        {
          node: "sap_r1",
          element: ROW,
          data: { layout: "[33,33,33]" },
          elements: [
            {
              node: "sap_c1",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sap_10",
                  element: INPUT,
                  data: {
                    name: "applying_for",
                    label: "Requested role",
                    description: "What the applicant asked for, before a position was assigned.",
                    internal: 1,
                  },
                },
              ],
            },
            {
              node: "sap_c2",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sap_15",
                  element: SELECT,
                  data: {
                    name: "drivers_license",
                    label: "Driver's license",
                    options: `None
Driver License
CDL`,
                    default: "None",
                    internal: 1,
                  },
                },
              ],
            },
            {
              node: "sap_c3",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sap_16",
                  element: SELECT,
                  data: {
                    name: "languages",
                    label: "Languages",
                    options: `English
Spanish
Both`,
                    default: "English",
                    internal: 1,
                  },
                },
              ],
            },
          ],
        },
        {
          node: "sap_r2",
          element: ROW,
          data: { layout: "[33,33,33]" },
          elements: [
            {
              node: "sap_c4",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sap_32",
                  element: SELECT,
                  data: {
                    name: "background_check_status",
                    label: "Background check",
                    options: `Not Started
In Progress
Clear
Not Clear`,
                    default: "Not Started",
                    description: "Status only: results live with the screening provider.",
                    internal: 1,
                  },
                },
              ],
            },
            {
              node: "sap_c5",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sap_ja",
                  element: CONNECTION,
                  data: {
                    name: "job_applicant",
                    label: "Job applicant",
                    options: "Job Applicant",
                    internal: 1,
                    write_policy: "display_only",
                    description: "The erp Job Applicant this application opened: its stage, interview, position and hiring are followed there.",
                  },
                },
              ],
            },
            { node: "sap_c6", element: COL, data: {}, elements: [] },
          ],
        },
      ],
    },
    {
      node: "cfb_envelope_row",
      element: ROW,
      data: {
        name: "cfb_envelope",
        hidden: 1,
        layout: "[50,50]",
        spacing: 1,
        col_padding: "p-0",
        horizontal_alignment: "left",
        vertical_alignment: "top",
        row_height: "auto",
        full_height: false,
      },
      elements: [
        {
          node: "cfb_env_col_a",
          element: COL,
          data: {},
          elements: [
            {
              node: "cfb_env_status",
              element: SELECT,
              data: {
                name: "status",
                label: "Status",
                options: `New
Read
Replied
Archived
Spam`,
                default: "New",
                in_list_view: 1,
              },
            },
            {
              node: "cfb_env_app",
              element: INPUT,
              data: { name: "app", label: "App", type: "text", read_only: 1, in_list_view: 1, searchable: 1 },
            },
            {
              node: "cfb_env_submitted",
              element: DATE_TIME,
              data: { name: "submitted_at", label: "Submitted At", read_only: 1 },
            },
          ],
        },
        {
          node: "cfb_env_col_b",
          element: COL,
          data: {},
          elements: [
            {
              node: "cfb_env_score",
              element: INPUT,
              data: { name: "spam_score", label: "Spam Score", type: "number", read_only: 1 },
            },
            {
              node: "cfb_env_reasons",
              element: INPUT,
              data: { name: "spam_reasons", label: "Spam Reasons", type: "text", read_only: 1 },
            },
            {
              node: "cfb_env_email",
              element: INPUT,
              data: { name: "normalized_email", label: "Normalized Email", type: "text", read_only: 1, searchable: 1 },
            },
            {
              node: "cfb_env_ip",
              element: INPUT,
              data: { name: "ip_address", label: "IP Address", type: "text", read_only: 1 },
            },
          ],
        },
      ],
    },
  ],
  __ENTITY__: "Contact Form Builder",
  data_kind: "transaction",
});
