# Quick: making the story runs fully online, and opening the app to the world

Written 2026-12-29 for the owner. Target: up to about 1,000 active readers a month at peak.

## 1. Story runs: already online, but nothing tells you when they fail

**How it works today.** Vercel (the hosting service) starts the run on its own servers six times a day:
7, 8 and 9 a.m. and 5, 6 and 7 p.m. Pacific (vercel.json "crons"). The first start does the work. The
later ones finish anything that got cut off. A GitHub job (audit-worker.yml) checks the new stories
twice a day as a backup. Your laptop plays no part, so shutting it down never stops a run.

**What did go wrong (2026-12-25).** The Anthropic credit ran out, six runs failed, and nobody found out
until you noticed the app looked stale.

**What still runs on the laptop.** Only work I start by hand: catch-up runs, repairs, previews and
ships. None of it is needed for the daily stories.

**To close the gaps:**

| Fix | Who | Cost |
|---|---|---|
| Turn on auto-reload in the Anthropic console (Settings → Billing), e.g. add $25 when the balance falls below $10 | Owner, 2 minutes | none |
| Email the owner when a run fails, or when no story has been published by 10 a.m. / 8 p.m. Pacific | Build | free (Resend's free tier: 3,000 emails a month) |
| Email a warning when the Anthropic balance is low, or when a call fails with "credit balance is too low" | Build | free |
| Have a cron job repair failed drafts itself, so I don't have to run repair-failed by hand | Build | the AI cost we already pay |

## 2. Opening Quick to the world

### What exists already

- **Database:** a Neon Postgres database. Reading progress (`user_state`, `user_events`) is already stored
  per user, but every row says `owner`.
- **Sign-in:** a secret owner link and private beta-tester links. There are no accounts.
- **Private stories:** your PDF stories are already hidden from everyone else (`publicOnly` in
  server/routes/feed.ts).
- **Cost:** stories are written once for everyone. The AI bill does not grow with readers, as long as
  readers can't make the app write things.

### Requirements, in plain words

1. **Accounts and sign-in.** Sign in with Google or Apple, or get a code by email. No passwords.
   - Use a hosted sign-in service instead of building our own.
   - **Recommendation: Clerk.** It's free up to 10,000 monthly users and handles email codes,
     Google/Apple, bot protection and account deletion.
   - Alternative: Neon Auth, which is built into our database and also free. It's newer and has fewer
     ready-made screens.
2. **Read without an account.** Anyone can open the feed and read. Signing in saves your streak, your
   stories read and your bookmarks on every device. Signing in when you already have progress on that
   device carries the progress into the account.
3. **Roles.**
   - **Reader:** reads, bookmarks, sends feedback.
   - **Owner (you):** also gets Add to library, PDFs, Spending, testers and private stories.
   - Today's beta testers become readers.
4. **Database changes.**
   - A `users` table.
   - Every reading-progress row tied to a real user id.
   - Your current progress moved onto your account.
   - The database plan will likely need to move to Neon's $19/month tier for storage and backups
     (point-in-time restore).
5. **Cost guardrails.**
   - Readers can't trigger AI calls. Pasted links and PDFs stay owner-only at launch.
   - Rate limits on sign-up, feedback and progress sync.
   - A monthly spending cap stays on the AI account.
6. **Legal basics.**
   - A privacy policy and terms of use.
   - "Delete my account" and "download my data" buttons.
   - A contact email.
   - **Copyright is the biggest open risk.** Stories retell articles and papers by other people. Each
     story links its source and is written in our own words, but before a public launch a lawyer (or at
     least a careful read of each source's terms) should confirm that summarizing paywalled pieces
     (Stratechery, The Information) in this much depth is fine.
7. **Name and address.**
   - "Quick" is a common word, so check that it's free to use as an app name (trademark search) and
     buy a domain, e.g. getquick.app or quickpm.app.
   - Readers then use that address instead of pm-doomscroller.vercel.app.
8. **Knowing it works.**
   - Error tracking: Sentry, free tier.
   - An outside uptime check.
   - Privacy-friendly visitor counts (Vercel Web Analytics) so you can see active readers.
9. **Feedback and support.** The duckling stays. Readers' notes go into the feedback table, with a daily
   email to you.
10. **Installing.** Quick already installs from the browser (iPhone: Share → Add to Home Screen). Real
    App Store / Play Store apps can come later. They cost $99/year (Apple) and $25 once (Google), plus
    review time.

### Monthly running cost at 1,000 readers

| Service | Plan | Per month |
|---|---|---|
| Vercel hosting | Pro (the free Hobby plan is for non-commercial use only; skip if already on Pro) | $20 |
| Neon database | Launch | $19 |
| Clerk sign-in | Free (under 10,000 monthly users) | $0 |
| Resend email | Free (3,000 emails) | $0 |
| Sentry errors | Free | $0 |
| Anthropic AI (stories, shorts, repairs) | Same as now, not per reader | about $45 |
| Domain | | about $1–2 |
| **Total** | | **about $85–90** |

1,000 readers a month is a small load. The current setup handles it without changes to the hosting.

### Launch plan

| Phase | What | Owner review |
|---|---|---|
| 0. Reliability (first) | Auto-reload credits; failure and low-credit emails; automatic repairs | Test app |
| 1. Accounts | Clerk sign-in; guest reading; users table; your progress moved to your account; roles; testers become readers | Test app with a second test account |
| 2. Public-ready | Privacy and terms pages; delete and download my data; rate limits; Sentry; analytics; custom domain | Test app |
| 3. Soft launch | Invite about 50 people by link, watch errors and feedback for a week | Live |
| 4. Open | Public link, maybe a Product Hunt post | Live |

### Decisions the owner needs to make

1. Clerk (recommended) or Neon Auth for sign-in.
2. Whether people can read without signing in (recommended: yes).
3. The domain name, and whether to search for a trademark on "Quick".
4. Free for everyone, or a paid tier later. This affects whether to add Stripe now; the recommendation
   is later.
5. Whether to get a lawyer to look at the copyright question before Phase 4.
