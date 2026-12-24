ALTER TABLE devices ADD COLUMN tailscale_id TEXT;
ALTER TABLE devices ADD COLUMN tailscale_synced INTEGER;
CREATE UNIQUE INDEX devices_tailscale_unique ON devices(tailscale_id) WHERE tailscale_id IS NOT NULL;
