# LED Signage Sales & Production CRM

A CRM for an LED sign board manufacturing and installation business. It will connect customer
enquiries to quotations and production orders while retaining general CRM capabilities such as
owners, follow-ups, activities, reporting, and lead sources.

## Planned modules

- Customer enquiries with signage specifications, requirements, and reference image metadata.
- Configurable lead pipeline from new enquiry through won or lost.
- Versioned quotations with material, LED component, fabrication, installation, transportation,
  tax, and total amounts.
- Production orders linked to the source enquiry and accepted quotation.
- Independent manual entry and CSV/Excel import, plus a modular IndiaMART integration.

The CRM includes lead management, quotations, customer facing quotation links, and AI Quick Enquiry.

## Database

PostgreSQL is modeled with Prisma. The initial schema covers customer companies and contacts,
enquiries and signage requirements, quotation versions and cost lines, production orders and stage
history, CRM follow-ups and activities, CSV/Excel import batches and row results, and IndiaMART
external identifiers and synchronization logs. IndiaMART `UNIQUE_QUERY_ID` is protected by a unique
constraint per provider. Reference images are represented by object-storage metadata rather than
database blobs.

Copy `.env.example` to `.env.local` and set `DATABASE_URL` before applying migrations. Useful
commands are `npm run db:validate`, `npm run db:generate`, `npm run db:migrate`, and
`npm run db:status`.

## Getting started

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and fill in server-side values when the corresponding integrations are implemented.
3. Start the development server with `npm run dev`.

The application uses Next.js App Router, TypeScript, Tailwind CSS, and the PostgreSQL schema above.
The CRM workflows and integrations will be added in later phases.

## Quotation branding

Quotation previews and downloads use the branding variables in `.env.local`. Set the company name,
tagline, contact information, payment terms, and warranty text there. To use a logo, put it in
`public/` and set `QUOTATION_LOGO_URL` to its root-relative path, such as `/brand-logo.png`. The
quotation PDF and PNG are exported from the same preview; the PDF page height follows the document
content so long project descriptions and line items are retained.

Set `APP_BASE_URL` to the externally reachable HTTPS origin before copying public quotation links
to customers. The default `http://localhost:3000` is only for local development.

## AI Quick Enquiry

Set `OPENAI_API_KEY` in the server environment to enable requirement extraction. The key is only
used on the server. `OPENAI_MODEL` can select a compatible Responses API model; the default is
`gpt-6-luna`. An employee reviews and confirms extracted fields before an enquiry is saved. The AI
receives the requirement description only; customer contact details are matched in the CRM database
separately. An enquiry can be saved without a quotation when prices or GST are unknown.

Set `QUOTATION_DEFAULT_GST_RATE` only when the company wants an explicit GST prefill. Otherwise GST
must be entered by the employee before a quotation can be issued. Product cost is required, and each
other charge and discount must have a value or be explicitly marked not applicable. Calculations are
validated and recomputed on the server before creating the lead and quotation in one database
transaction. Run `npm run test:quick-enquiry` for the unit and rollback integration checks.

## Employee attendance

Attendance uses the existing `User` accounts and login session. Each employee can record one session per Asia/Kolkata calendar day; employees see their own history, while administrators can review the team and audit corrections. GPS, multiple shifts, and multiple sessions per day are outside Phase 1.

Set `ATTENDANCE_OFFICE_START`, `ATTENDANCE_OFFICE_CLOSE`, and `ATTENDANCE_LATE_GRACE_MINUTES` in the server environment to configure the displayed office schedule and late classification. Defaults are 09:30, 18:00, and 10 minutes. Apply the new migration with the normal deployment migration process after reviewing it; it has not been applied as part of this implementation.

Run `npm run test:attendance` for attendance logic tests.


gh auth switch --user amansharma12055
