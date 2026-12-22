# Security policy

Security reports are welcome for the current `main` branch, the official web demo, and the current self-hosted version. Fixes are published on `main`.

## Report a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/luizbizzio/chronobot/security/advisories/new). Include the affected version or commit, whether it affects the static demo or the self-hosted app, the conditions needed for impact, and any relevant logs with secrets and personal information removed.

Keep details private while the maintainer assesses the report and prepares a fix. Test only systems you own or have permission to test.

## Self-hosted updates

After updating the checkout, run `npm ci` and restart the app so the running process loads the updated dependencies.

