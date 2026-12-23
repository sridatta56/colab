# LMS Platform

A multi-institute learning platform in the style of Classplus. Coaching institutes and tutors sign up, sell courses, run live classes and tests, and the platform owner earns a commission on every sale plus a monthly fee from each institute.

| Part | Folder | Stack |
| --- | --- | --- |
| Web app + REST API | `apps/web` | Next.js 15 (App Router), TypeScript, Prisma, PostgreSQL, Tailwind CSS |
| Student mobile app | `apps/mobile` | Expo SDK 58 (React Native), Expo Router |
| Shared code | `packages/shared` | Fee calculation and API types used by both apps |

## Who does what

**Platform super-admin** (you) — `/admin`
- Sees total sales, commission earned, subscription income and GST collected.
- Sets commission %, GST %, monthly fee and grace period.
- Links each institute's Razorpay payout account, and suspends or reactivates institutes.

**Institute owner / teacher** — `/manage/<institute>`
- Courses → modules → lessons (YouTube/Vimeo/MP4 video, PDF, text notes), free-preview lessons, publish/unpublish, manual enrolment.
- Batches, live classes (Zoom/Meet link or an auto-created Jitsi room), attendance.
- MCQ tests with timer, +/− marking, publish, leaderboard.
- Coupons (% or ₹ off, usage limits, expiry).
- Earnings with per-sale commission breakdown and receipts.
- Settings: branding, commission mode, GSTIN. Owners also add teachers and pay the monthly platform fee.

**Student** — web `/learn/<institute>` or the mobile app
- OTP login with mobile number, join an institute by code.
- Buy courses (UPI/cards/netbanking via Razorpay), apply coupons.
- Watch lessons, track progress, join live classes, take timed tests and see results with rank.
- Download receipts.

## Money rules

All amounts are stored as integer **paise**, so there are no rounding errors. The logic lives in `packages/shared/src/fees.ts` and is unit-tested.

- **Commission:** 5% of the course price (after any coupon), plus **18% GST on the commission**.
- **Each institute chooses who bears it** (Settings → Platform commission):

  | ₹10,000 course | Student pays | Institute receives | Platform keeps |
  | --- | --- | --- | --- |
  | Deducted from institute | ₹10,000 | ₹9,410 | ₹590 (₹500 + ₹90 GST) |
  | Added to student's price | ₹10,590 | ₹10,000 | ₹590 |

- **Monthly platform fee (internet handling charges):** ₹1,000 + 18% GST = **₹1,180 per institute per month**.
  - A new institute's fee is due on signup.
  - After the paid-until date there is a grace period (default 7 days). After that the institute's store pauses: students can't buy courses until the fee is paid.
  - Paying early extends from the current end date.

All of these rates can be changed by the super-admin. A rate change applies only to new payments, because each payment stores a snapshot of the rates it used.

### How the split happens (Razorpay Route)

1. The student pays the full amount into the **platform's** Razorpay account.
2. The order is created with a Route `transfer` of the institute's share to the institute's **linked account** (`acc_…`), so Razorpay pays the institute automatically.
3. The platform keeps the commission + GST. Razorpay's own gateway fee (about 2%) is charged to the platform account, so take it into account when setting your commission.

To get there:
- Enable **Route** on your Razorpay account.
- Create a linked account for each institute in the Razorpay dashboard, or through the API once you automate onboarding.
- Paste the linked account id into `/admin`.

An institute can't sell paid courses until it has a linked account.

## Running locally

Requirements: Node 20+, pnpm 10, PostgreSQL 16 (or Docker).

```bash
cd lms-platform
docker compose up -d                 # or use your own Postgres
pnpm install
cp apps/web/.env.example apps/web/.env   # then set AUTH_SECRET
pnpm db:migrate                      # create tables
pnpm db:seed                         # optional demo data
pnpm dev                             # http://localhost:3000
```

Demo logins after seeding:

| Mobile | Role |
| --- | --- |
| 9999999999 | Super-admin |
| 9000000001 | Owner of "Sharma Classes" |
| 9000000002 | Student |

In development the OTP is printed on the login screen (and in the server log), and payments use a built-in **test checkout**: a confirmation dialog stands in for Razorpay. The test checkout only runs when `NODE_ENV` is not `production` and no Razorpay key is set.

### Mobile app

```bash
cd apps/mobile
EXPO_PUBLIC_API_URL=http://<your-computer's-LAN-IP>:3000 pnpm start
```

Then scan the QR code with Expo Go. Payments open the web checkout page in the phone's browser and return to the app through the `lmsapp://` deep link. A short-lived token, scoped to that single payment, keeps the student signed in for checkout. For store builds use EAS: `npx eas-cli@latest build`.

## Tests

```bash
pnpm test        # unit tests: fees, grading, dates, router
pnpm typecheck   # all packages
# End-to-end API check against a running dev server:
apps/web/scripts/smoke.sh
```

## Going to production

1. **Database:** a managed PostgreSQL (Neon, Supabase, RDS…). Run `pnpm --filter web db:deploy` on each release.
2. **Hosting:** deploy `apps/web` to Vercel or any Node host. Set every variable from `.env.example`:
   - `AUTH_SECRET`: at least 32 random characters.
   - `APP_URL`: your public https URL.
3. **SMS OTP:** set `SMS_PROVIDER=msg91` with `MSG91_AUTH_KEY` and an OTP `MSG91_TEMPLATE_ID` (DLT-registered). The `console` provider refuses to run in production.
4. **Razorpay:** set the live `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`, then add a webhook to `https://<your-domain>/api/webhooks/razorpay`:
   - Events: `payment.captured`, `order.paid`, `payment.failed`.
   - Set `RAZORPAY_WEBHOOK_SECRET` to the webhook's secret.

   The webhook completes purchases even when the student closes the page mid-payment.
5. **Invoices:** set `PLATFORM_NAME`, `PLATFORM_GSTIN`, `PLATFORM_ADDRESS`. Have your accountant review the invoice format and the SAC code for your services before going live.
6. **Mobile:**
   - Set `extra.apiUrl` in `apps/mobile/app.json` to your domain.
   - Change `ios.bundleIdentifier` and `android.package`.
   - Replace the icons.
   - Build with EAS.

## Not built yet

These are natural next steps; the data model leaves room for them.

- **Uploads and video hosting:** lessons currently take a link. Add uploads to S3/Cloudflare R2, or a video host with DRM and download protection (VdoCipher, Mux) to stop piracy.
- **Built-in live streaming:** live classes currently link out to Zoom, Meet or Jitsi.
- **Teacher tools in the mobile app:** the mobile app is for students; teachers use the web dashboard.
- **Notifications:** push (Expo Notifications), WhatsApp and SMS reminders for classes and fee due dates.
- **Automated Razorpay linked-account onboarding (KYC) and refunds.**
- **Custom domains and white-label app builds per institute.**

## API

Both apps use the same JSON API at `/api/v1`. The web app authenticates with an httpOnly cookie; the mobile app sends `Authorization: Bearer <token>`. All routes are listed in `apps/web/src/lib/api/routes.ts`.
