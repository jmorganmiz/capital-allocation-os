# Activate frequent underwriting recovery

The GitHub Actions workflow `Underwriting recovery` calls the authenticated production worker every five minutes. The existing daily Vercel cron remains a fallback. GitHub schedules can be delayed and are not a guaranteed real-time queue.

## One-time setup

1. Deploy the app version that verifies GitHub Actions identity tokens.
2. In GitHub Actions, enable **Underwriting recovery** if it is disabled.
3. Select **Run workflow** on `main` and verify that the job reports visited runs and processed steps.

The workflow requests a short-lived GitHub identity token. The app verifies the signature, intended endpoint, repository, workflow file, and branch. The existing daily Vercel cron continues to authenticate with its production `CRON_SECRET`.

## Operational checks

- Inspect Actions failures and the in-app underwriting monitor.
- Start a run and close its tab; verify it advances without client calls after a scheduled sweep.
- Track queue age and throughput. The worker handles at most eight runs per sweep; move to a dedicated queue when this cannot keep up.
- If this repository or workflow is renamed, update the trusted workflow identity in the app before the next run.
