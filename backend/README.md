# MarikTech control backend (prototype)
Cloudflare Workers + D1. This is a separate backend, not included in the APK and not deployed by this commit.
1. Install Wrangler and authenticate locally.
2. Run `npx wrangler d1 create mariktech-control`; put the returned database_id into wrangler.toml.
3. Run `npx wrangler d1 execute mariktech-control --remote --file=./schema.sql`.
4. Set ADMIN_TOKEN and ENROLL_CODE using `npx wrangler secret put ...`. Use independent high-entropy values, never commit them or put ADMIN_TOKEN in the user APK.
5. Deploy with `npx wrangler deploy`. Verify /health and test authorization before integration.

API: POST /enroll {code,name} -> id,token (store token securely); GET /devices (admin bearer); POST /devices/:id/commands (admin bearer) kinds message/disconnect/block/unblock/extend; POST /heartbeat (device bearer) {vpnState}; GET /commands (device bearer); POST /commands/:id/ack {result}.
Online means recent app heartbeat, not proof of VPN. Block/disconnect/extend are queued commands, not network-level enforcement. Existing Tailscale authorization and offline devices can bypass client-only enforcement. A production rollout needs a VPN gateway or Tailscale control-plane integration with per-device ACLs, secure push, token rotation/revocation, and audit/rate limiting. No end-to-end testing or deployment has been performed.

## Connection requests
POST /request with device bearer submits a request; GET /requests with admin bearer returns recent requests. Run the schema command again on an existing D1 database to add the new table before deploying. Run npm test locally or check the Backend tests workflow. The admin screen refreshes every 15 seconds only while open; background push is not implemented. Requests do not connect or authorize a VPN.

## Manual deployment from GitHub Actions
A workflow named Deploy backend (manual) is available. Configure GitHub Actions secrets CLOUDFLARE_API_TOKEN (scoped to this account and Worker/D1), CLOUDFLARE_ACCOUNT_ID, D1_DATABASE_ID (UUID of an already-created database named mariktech-control), ADMIN_TOKEN and ENROLL_CODE (independent random secrets, at least 32 bytes). Do not paste credentials into chat or source. Optionally require approval in the production environment. Run the workflow manually; it applies the idempotent schema, configures Worker secrets and deploys. This workflow has not been run with credentials and is not proof of deployment. Verify /health and authorization before use. Pin the Wrangler version before production use.
