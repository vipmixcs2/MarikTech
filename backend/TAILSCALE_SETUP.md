# Tailscale enforcement setup

1. Enable Device approval in Tailscale admin console.
2. Create dedicated API credential with devices:core scope and intended tag. Never commit secrets.
3. Create real D1 database and replace placeholder ID in wrangler.toml.
4. Back up existing production data and confirm migration history before applying migrations.
5. Apply all pending migrations in order, including 0003 and 0004.
6. Set TAILSCALE_API_TOKEN through Wrangler secret prompt.
7. Deploy Worker and confirm scheduled trigger.
8. Bind a test device ID from Machines in Owner.
9. Test timed expiry, block, unblock, unlimited and retry. Verify in Machines and Worker logs.
10. Do not pre-approve all devices. This controls Tailscale, not other VPNs.

Commands from backend directory:

npx wrangler d1 create mariktech-control
npx wrangler d1 migrations apply mariktech-control --remote
npx wrangler secret put TAILSCALE_API_TOKEN
npx wrangler deploy

Credentials expire and require rotation. Do not paste them into chat.