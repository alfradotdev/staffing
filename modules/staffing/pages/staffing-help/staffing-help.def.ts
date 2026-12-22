// The entity's definition, written by the Loopar designer.
export default defineEntity({
  name: "Staffing Help",
  module: "staffing",
  enable_history: 0,
  enable_comments: 0,
  doc_structure: [
    {
      node: "sthp_01",
      element: TABS,
      data: { label: "Help" },
      elements: [
        {
          node: "sthp_02",
          element: TAB,
          data: { label: "Getting started" },
          elements: [
            {
              node: "sthp_03",
              element: MARKDOWN,
              data: {
                label: "Getting started",
                value: `## How the system is organized

The staffing app follows the life of a client account and of the people who work it:

1. **Sales & Clients** — a company asks for staff on the website (*Inquiry*), sales works it as an *Opportunity* (the erp's, with the requested staff in its *Staffing Opportunity*), and the rates are agreed in a *Rate Agreement* and signed as its *Contract*.
2. **Recruiting** — candidates apply on the website, are screened and interviewed as *Job Applicants* and hired as *Employees*, each with its *Worker* record.
3. **Operations** — supervisors schedule *Shifts* at each client site's location; workers clock in and out from their phone; *Stations* record the vehicles they process.
4. **Billing & Payroll** — worked hours become weekly *Timesheets*, approved timesheets are exported to payroll and billed to the client in *Invoices*.
5. **Setup** — staffing settings, positions and station processes. People (employees, their documents, job openings and applicants, shifts and timesheets) are documents of the erp's **HR** module; staffing adds what the agency needs on top. The company itself (name, address, contact) is the core *Company*; the contract texts are *Contract Templates*.

## Finding your way

- The **logo** (top left) opens every app, your pinned pages and the recent ones. The **app name** next to it shows or hides the menu of the app you are in; its first entry, **Home**, has shortcuts, today's figures and the latest inquiries and applicants.
- Open a **module** (*Setup*, *Operations*, *Workforce*, *Sales & Clients*) to see everything in it on one page: its **dashboards**, its **records**, its **settings** and its **pages**. The search box looks through all of it.
- **Ctrl + K** (**⌘ + K** on a Mac) jumps to any list, form, page or record from anywhere.
- Every list can be shown as a **list**, a **grid** or a **board** (Kanban) when the document has stages.
- Documents with a workflow show their **state** at the top and the **actions** you may run (e.g. *Send for signature*). States only change through those actions.
- What you see depends on your **role**: if a menu or a button is missing, ask a manager for the permission.

## Roles

| Role | What it does |
|---|---|
| Staffing Manager | Everything in the app, settings and deletes |
| Staffing Sales | Inquiries, opportunities, clients, sites and their locations, rate agreements and their contracts, invoices |
| Staffing Recruiter | Job openings, applicants, interview evaluations, employees, their documents and worker records |
| Staffing Supervisor | Shifts, attendance, stations, timesheets |
| Staffing User | Reads everything, edits only what they created |
`,
              },
            },
          ],
        },
        {
          node: "sthp_04",
          element: TAB,
          data: { label: "Sales & Clients" },
          elements: [
            {
              node: "sthp_05",
              element: MARKDOWN,
              data: {
                label: "Sales & Clients",
                value: `## From inquiry to signed rates

1. **Inquiry** — requests sent from the website's contact form arrive in *Staffing Inquiry* with stage **New**. **Review** them, then **Create opportunity** (a *Staffing Opportunity* is created with one line per requested position, and with it the erp *Opportunity* of the deal, same code) or **Discard** them.
2. **Opportunity** — move the erp *Opportunity* through the pipeline: *New → Contacted → Qualified → Proposal Sent → Negotiation → Won / Lost*; its title, **owner** (the responsible salesperson), source, next step and notes live there. The requested staff lines, the site and the expected start are on its *Staffing Opportunity*, whose weekly value is the deal's expected value. A deal can't be won without its requested staff.
3. **Won** — the client and its planned sites become Active and a **Rate Agreement** is created with the requested positions and rates, and with it a Draft **Contract** (from the active *Rate Schedule* template).
4. **Rate Agreement** — check the client, site (empty = every site of the client) and hourly rates. Open its **Contract** for the title, the validity dates and the signer (by default the client's **primary contact**).
5. **Send for signature** (on the contract) — the client receives an email with a personal link. The first time, the active **Master Agreement** template is sent together with the rate schedule.
6. When the client **signs**, the contract becomes **Active** and the agreement's rates price shifts, timesheets and invoices within its dates. If the client **declines**, it returns to *Draft* with the reason in the notes.

## Good to know

- While its contract is *Pending Signature* or *Active*, an agreement's rates and the contract's terms are **locked**. Use **Cancel signature** or **Revise** on the contract to change them; a new signature is needed.
- If the email doesn't arrive, open the *Signature Request* and use **Send new link** to copy a fresh link (the old one stops working).
- A contract can be **Activated** without e-signature (for example, a paper contract), and **Terminated** or **Expired** when it ends.
- **Clients** link to a core **Customer**, which holds the company name, email, phone, billing address and contacts (each contact with its job title and the primary one); the client keeps the pipeline status and industry; the payment terms are the Customer's. **Sites** link a **Customer Address** (address, map point, clock-in radius, on-site contact and access notes) and keep their status and clock-in rules.
`,
              },
            },
          ],
        },
        {
          node: "sthp_06",
          element: TAB,
          data: { label: "Recruiting" },
          elements: [
            {
              node: "sthp_07",
              element: MARKDOWN,
              data: {
                label: "Recruiting",
                value: `## From application to worker

1. **Job openings** — publish open positions; published openings appear on the website's Careers page.
2. **Applicants** — every application from the website (*Staffing Applicant*: the form's answers, the requested role, driver's license, languages and background check) opens a **Job Applicant** with stage **New**. Move the Job Applicant through *Screening → Interview → Background Check → Offer → Hired*, or *Rejected / Withdrawn*; an offer needs the background check of the website application to be **Clear**.
3. **Interview** — **Video interview** on the Job Applicant (when the *Meet* app is installed) opens the meeting already filled in, for the applicant's email. Scheduling it sets the interview date and the interviewer and moves the applicant to *Interview*; moving or cancelling the meeting is recorded in the applicant's history.
4. **Evaluate** — each interviewer scores the applicant from 1 to 5 on the position's **Interview criteria** (or a general set: communication, experience, reliability, availability and attitude) and gives a recommendation, from the applicant or beside the call. The applicant's form lists every interview and evaluation.
5. **Hire** — the **Hire** action creates the **Employee** from the applicant, and with it its **Worker** record. A **Clear** background check on the website application is recorded as the employee's *Background check* document.
6. **Employee** — complete the positions the employee is qualified for (and their pay rate when it differs from the position's) and the payroll ID. On the **Worker**: the home site and languages.
7. **Requirements to work** — the screening and permits are *Employee Documents* (with their expiry date; the system warns before they expire). Their kinds are the *Employee Document Types*; a type marked **Required to work** (for everyone), or listed in a position's **Required documents** (for those working it), must be held, valid on the day, before someone can be scheduled on a shift or clock in. The agency's are installed: **I-9 (Form)** and **Background check** (required) and **Drug test** (turn it on, or list positions, when a client asks for it). The employee's **Compliance** panel shows what they hold and what is missing; **Find staff** on a shift shows who is missing something.

## Mobile clock link and badge

- A **Worker** is an Employee the agency places at client sites; both share the same code. The **Workers** list shows every employee and whether they are a worker: open one and turn **Staffing** on to make them a worker; **New** creates the employee and the worker together. The worker's form has the employee's form (*General*) and the worker's own data.
- **Clock link** (menu ⋯ on the worker) sends the worker a personal link to clock in and out from their phone. Sending a new one disables the previous link.
- **Badge** shows the employee's badge code as a barcode and prints a card-size badge; stations scan it to know who is working. Every employee has one (on the Employee too).
`,
              },
            },
          ],
        },
        {
          node: "sthp_08",
          element: TAB,
          data: { label: "Operations" },
          elements: [
            {
              node: "sthp_09",
              element: MARKDOWN,
              data: {
                label: "Operations",
                value: `## Scheduling

- A **Shift** is a block of work for one position at a **location** (the Customer Address of a client site): date, start, end, unpaid break and headcount.
- Add the employees in **Assignments**, or use **Find staff** (who is qualified, busy or missing a document, with their hours this week) or **Suggest staff** (fills the open seats). The system checks that each one is active, qualified for the position and not booked on another shift at the same time, and that the headcount is not exceeded.
- The shift status follows its assignments: *Open → Partially Filled → Filled → Completed*.

## Attendance from the phone

- Workers open their **clock link**, see their shifts around now and tap **Clock in** / **Clock out**.
- The phone's location must be within the **site's radius** of the shift's location (150 m when its address sets none), plus the GPS margin of *HR Settings*. The distance is saved on the assignment.
- Clock-in opens a few minutes before the start (*HR Settings → Clock in early*).
- Workers who work at a **station** don't need the link: their badge clocks them in there (see below).
- Supervisors can still correct check-in and check-out times on the shift.

## Stations

- **Sites & stations** (*Operations Manager*) shows each client's sites with their stations (stage, device online or offline, worker at it) and today's shifts; add or edit sites, stations and shifts there without leaving the page. The client's form also lists its sites, and the site's form its stations.
- A **Process** lists the stages a vehicle goes through (e.g. *Received → Washing → Detailing → Inspection → Ready*).
- A **Station** is a scanning point at a site (a tablet or phone) that records **one stage**: the check-in station receives, the wash bay washes, the exit station releases (the final stage). A site has one station per stage it tracks. To link its tablet: on the tablet itself, sign in, open the station and choose **Use this device as kiosk** (you are signed out and the tablet opens the station); or, from another device, use **Link device** and scan the QR code with the tablet (it works once and for 10 minutes). The tablet then stays linked, and linking another device disconnects the previous one. The station shows whether its tablet is **Online**; if the tablet loses its link (browser data cleared), it shows a button to sign in and link it again. On phones and tablets the station can be added to the home screen to open like an app.
- At the start of the shift, scan your **badge** at the station. If you haven't clocked in yet, the station clocks you in to your shift at that site (when the site's *Clock-in needs approval* is on, you wait until a supervisor approves it on the shift: **Approve check-in**). When the site's *Confirm clock-in on the worker's phone* is on, the station shows a one-time QR instead: scan it with your phone's camera and tap **Confirm clock-in**; your phone shares its location once and the clock-in counts only if you are on site (within the site's geofence). The QR is valid for 2 minutes; if it expires, scan your badge again. The station stays yours until another worker scans their badge, you tap **Sign out**, or you **Clock out** there.
- Then just scan **vehicles** (unit number, plate or VIN): each one moves to the station's stage. There is nothing to choose.
- A vehicle scanned twice at the same stage is refused. One that skipped stages (seen first at the wash bay, say) gets them recorded for it, marked *Inferred*. One back at an earlier stage is recorded as rework. One still in process scanned again at check-in asks whether to close that visit (without exit) and start a new one.
- **Undo** takes back your last scan for a few seconds (the station's *Undo window*); after that, a supervisor corrects it on the desk.
- USB/Bluetooth scanners work on any tablet; the camera scanner works on Chrome (Android).
- Every scan is saved as a **Unit Event** with the worker, time and minutes since the previous stage. The client's *Workforce Dashboard* counts vehicles in process whatever day they came in, and lists those waiting longer than their next stage's target.
`,
              },
            },
          ],
        },
        {
          node: "sthp_10",
          element: TAB,
          data: { label: "Billing & Payroll" },
          elements: [
            {
              node: "sthp_11",
              element: MARKDOWN,
              data: {
                label: "Billing & Payroll",
                value: `## Weekly timesheets

1. **Generate week** (on the timesheet list) creates a Draft timesheet per employee from the completed shifts of the week. Each line takes its pay rate (the rate agreement's when it sets one, else the employee's own for the position, else the position's) and its bill rate (the rate agreement of the client and site in force that day, else the price of the position's billing item).
2. Overtime is computed per week above the threshold of *HR Settings* (40 h by default).
3. Supervisors **Submit** them; a manager **Approves** them (or rejects them with a note).
4. Hours worked for a client can't be approved without their pay and bill rate.

## Payroll export

- **Export payroll** (timesheet list) downloads a CSV of the approved timesheets of a week for the payroll provider and marks them **Exported** with a batch number.
- Social security numbers and bank details are never stored here: they live only at the payroll provider.

## Invoices

1. **Generate invoices** (on the timesheet list) creates one Draft invoice per client from the approved, not yet billed hours of a period, grouped by site, position and rate, with overtime on its own line.
2. The invoices are regular *Invoices* of the ERP: review the draft, **Issue** or **Send** it, and **Record payment** when it arrives. Payment terms, taxes, credit notes and the customer's purchase order reference are handled there.
3. **Cancelling** an invoice, or deleting its draft, releases the hours to be billed again.
4. A *Job Position* with a *Billing Item* is invoiced as that item (its income account and tax apply).
`,
              },
            },
          ],
        },
        {
          node: "sthp_14",
          element: TAB,
          data: { label: "Dashboards" },
          elements: [
            {
              node: "sthp_15",
              element: MARKDOWN,
              data: {
                label: "Dashboards",
                value: `## The ones that come with the system

- **Staffing Home** — what the app opens with: the daily shortcuts, today's shifts, contracts awaiting signature, timesheets to approve, unpaid invoices and the latest inquiries and applicants.
- **Staffing Operations** — the day at the sites: shifts and open seats, active stations, vehicles in process and the latest scans.

## Create your own

1. Open the module it is about (*Operations*, *Sales & Clients*…) and choose **New Dashboard**.
2. Give it a name and, if you want it always at hand, turn on **Show in sidebar**.
3. Drag elements from the panel on the right into the designer. The first group, **Dashboard**, has the ones that show your data:

| Element | What it is for | Example |
|---|---|---|
| Number card | One figure | Open shifts |
| Quick list | The latest records | Latest applicants |
| Chart | A *Dashboard Chart*: bars, line, area or donut | Applicants by stage |
| Shortcut | A button to a list, a new record or a page | New shift |

4. Click an element to choose its data: the **Entity** (Shift, Timesheet, Invoice…) and, for a figure, whether it counts records or adds up a field.
5. **Save**. The dashboard is listed in the page of its module, under *Dashboards*; **Edit** changes it.

To count only some records, write the condition in **Filter**: \`{"status": "Open"}\` counts the open ones, \`{"shift_date": "@today"}\` today's shifts and \`{"interviewer": "@me"}\` your own interviews.

## Who sees what

- Creating and opening these dashboards needs a permission on *Dashboard*. If **New Dashboard** doesn't show, ask your administrator.
- A dashboard never shows more than your role allows: a card about something you can't see is left out, and the figures count only the records you may see.

## The client's dashboard

Clients who sign in to the portal have their own **Workforce Dashboard**, live: who is on site, coverage per position, attendance and hours at their locations, and the vehicles their stations processed against the targets of each stage. They only see their own locations, and workers appear with their first name and last initial.
`,
              },
            },
          ],
        },
        {
          node: "sthp_12",
          element: TAB,
          data: { label: "Setup" },
          elements: [
            {
              node: "sthp_13",
              element: MARKDOWN,
              data: {
                label: "Setup",
                value: `## Settings

*Staffing Settings* holds the sales notification email (new inquiries). *HR Settings* holds the overtime threshold and multiplier, the document alert days, the recruiting and scheduling emails, and the attendance rules: how early employees may clock in, when they count as late, the GPS margin and whether the phone's location is required. The distance allowed at each site is the **Geofence radius** of its *Customer Address*. The company name, address, phone and email (used in contracts and emails) are the core *Company*.

## Catalogs

- **Positions** — a *Job Position* (erp) is the role: its category, default pay rate, **Required documents** (e.g. Driver License, CDL: no shift without them), **Interview criteria**, billing item (whose price is the default bill rate when no rate agreement sets one) and **Website service** (an inquiry for that service proposes the position).
- **Contract templates** (erp) — the *Master Agreement* and the *Rate Schedule* sent for signature. Edit the text with your attorney; placeholders like \`{{customer.name}}\` or \`{{rates_table}}\` are filled when the contract is sent. Only one template of each kind is active.
- **Processes** — the stages used by the stations.

## Scheduled jobs

The system runs these automatically (see *Scheduled Job*): expiring documents (daily), understaffed shifts (daily) and weekly timesheets (Mondays) are jobs of the erp, and overdue invoices (daily) of staffing. Their emails go to the addresses of *HR Settings* and *Staffing Settings*.
`,
              },
            },
          ],
        },
      ],
    },
  ],
  __ENTITY__: "Page Builder",
});
