// The entity's definition, written by the Loopar designer. Loopar runs the
// definition below; what comes before it is types only.
export default defineEntity({
  name: "Operations Manager",
  module: "staffing-operations",
  enable_history: 0,
  enable_comments: 0,
  doc_structure: [
    { node: "opm_slot", element: SLOT, data: { label: "Operations Manager", name: "manager" } },
  ],
  seo: "",
  __version__: 1,
  __ENTITY__: "Page Builder",
});
