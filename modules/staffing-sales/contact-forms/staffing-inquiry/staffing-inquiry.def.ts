// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
import type StaffingInquiry from "./staffing-inquiry.ts";

declare global { interface LooparDocuments { "Staffing Inquiry": StaffingInquiry } }

export default defineEntity({
  name: "Staffing Inquiry",
  module: "staffing-sales",
  naming_series: "INQ-.#####",
  title_fields: "company_name",
  search_fields: "name,company_name,contact_name,email",
  doc_structure: [
    {
      node: "sinq_2",
      element: ROW,
      data: { name: "name_and_status_container" },
      elements: [
        {
          node: "sinq_1",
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
      node: "mn0aw3jqt",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "kfyvmbzop",
          element: COL,
          data: {},
          elements: [
            {
              node: "sinq_4",
              element: INPUT,
              data: { name: "contact_name", label: "Full name", required: 1, in_list_view: 1, searchable: 1 },
            },
          ],
        },
        {
          node: "9hv8rcthz",
          element: COL,
          data: {},
          elements: [
            {
              node: "sinq_3",
              element: INPUT,
              data: { name: "company_name", label: "Company name", required: 1, in_list_view: 1, searchable: 1 },
            },
          ],
        },
      ],
    },
    {
      node: "57328lluk",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "2w3sr3lnz",
          element: COL,
          data: {},
          elements: [
            {
              node: "sinq_8",
              element: INPUT,
              data: { name: "email", label: "Business email", format: "email", required: 1, searchable: 1 },
            },
          ],
        },
        {
          node: "19b1uqvii",
          element: COL,
          data: {},
          elements: [
            {
              node: "sinq_9",
              element: INPUT,
              data: { name: "phone", label: "Phone number", searchable: 1, description: "Optional." },
            },
          ],
        },
      ],
    },
    {
      node: "u7fgwa8mi",
      element: ROW,
      data: { layout: "[50,50]" },
      elements: [
        {
          node: "zi3uy399y",
          element: COL,
          data: {},
          elements: [
            {
              node: "86t0zoc16",
              element: SELECT,
              data: {
                name: "industry",
                label: "Industry",
                options: `Fleet & Automotive Operations
Transportation & Logistics
Aviation-Related Operations
Hospitality & Customer Service
Retail Operations
Facilities & Site Services
Other`,
                in_list_view: 1,
                searchable: 1,
              },
            },
          ],
        },
        {
          node: "t8ly6ng55",
          element: COL,
          data: {},
          elements: [
            {
              node: "sinq_16",
              element: INPUT,
              data: { name: "location", label: "Business location", placeholder: "e.g. Atlanta, GA" },
            },
          ],
        },
      ],
    },
    {
      node: "sinq_service_model",
      element: SELECT,
      data: {
        name: "service_model",
        label: "Service model",
        options: `Workforce Staffing Solutions
Managed Workforce & Operational Solutions
Both / Not Sure Yet`,
        required_on_website: 1,
        in_list_view: 1,
      },
    },
    {
      node: "sinq_15",
      element: SLOT,
      data: {
        name: "services",
        label: "Services needed",
        writable: 1,
        description: "Comma-separated Service names, picked from the services published on the website.",
      },
    },
    {
      node: "sinq_24",
      element: TEXTAREA,
      data: { name: "message", label: "Description of business needs", required: 1 },
    },
    {
      node: "duh5b8nth",
      element: CHECKBOX,
      data: {
        name: "privacy_consent",
        label: "I agree to the Privacy Notice",
        description: "Read our [Privacy Notice](/legal/privacy-notice) to learn how we use the information you send us.",
        required_on_website: 1,
      },
    },
    {
      node: "sinq_30",
      element: PANEL,
      data: {
        label: "Follow-up",
        internal: 1,
        title: "Follow-up",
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
          node: "m3a8h1qqz",
          element: ROW,
          data: { layout: "[33,33,33]" },
          elements: [
            {
              node: "zqszcf49t",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sinq_10",
                  element: INPUT,
                  data: { name: "job_title", label: "Contact's job title", internal: 1 },
                },
              ],
            },
            {
              node: "p0y9rpphh",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sinq_17",
                  element: INPUT,
                  data: {
                    name: "headcount",
                    label: "Headcount",
                    format: "int",
                    internal: 1,
                    description: "Confirmed with the client.",
                  },
                },
              ],
            },
            {
              node: "8oqvqyliy",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sinq_18",
                  element: DATE,
                  data: { name: "start_date", label: "Expected start", internal: 1 },
                },
              ],
            },
          ],
        },
        {
          node: "sinq_followup_row",
          element: ROW,
          data: { layout: "[33,33,33]" },
          elements: [
            {
              node: "sinq_followup_c1",
              element: COL,
              data: {},
              elements: [
                {
                  node: "afcm8yo6h",
                  element: SELECT,
                  data: {
                    name: "preferred_contact_method",
                    label: "Preferred contact method",
                    options: `Email
Phone`,
                    internal: 1,
                  },
                },
              ],
            },
            {
              node: "sinq_followup_c2",
              element: COL,
              data: {},
              elements: [
                {
                  node: "vt2mi3kvx",
                  element: INPUT,
                  data: {
                    name: "estimated_need",
                    label: "Estimated workforce or operational need",
                    placeholder: "e.g. 6 shuttle drivers, two shifts",
                    internal: 1,
                  },
                },
              ],
            },
            {
              node: "sinq_followup_c3",
              element: COL,
              data: {},
              elements: [
                {
                  node: "qzq5iwfio",
                  element: SELECT,
                  data: {
                    name: "timeline",
                    label: "Desired start date or timeline",
                    options: `As soon as possible
Within 30 days
1–3 months
More than 3 months
Not sure yet`,
                    internal: 1,
                  },
                },
              ],
            },
          ],
        },
        {
          node: "sinq_stage_row",
          element: ROW,
          data: { layout: "[50,50]" },
          elements: [
            {
              node: "sinq_stage_col",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sinq_stage",
                  element: SELECT,
                  data: {
                    name: "stage",
                    label: "Stage",
                    options: `New
In Review
Converted
Discarded`,
                    default: "New",
                    in_list_view: 1,
                    internal: 1,
                  },
                },
              ],
            },
            { node: "sinq_stage_col2", element: COL, data: {}, elements: [] },
          ],
        },
        {
          node: "sinq_29",
          element: ROW,
          data: { layout: "[50,50]" },
          elements: [
            {
              node: "sinq_27",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sinq_25",
                  element: CONNECTION,
                  data: {
                    name: "opportunity",
                    label: "Opportunity",
                    options: "Staffing Opportunity",
                    in_list_view: 1,
                    description: "Set by the Create opportunity action.",
                    internal: 1,
                    write_policy: "display_only",
                  },
                },
              ],
            },
            {
              node: "sinq_28",
              element: COL,
              data: {},
              elements: [
                {
                  node: "sinq_26",
                  element: TEXTAREA,
                  data: { name: "internal_notes", label: "Internal notes", internal: 1 },
                },
              ],
            },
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
