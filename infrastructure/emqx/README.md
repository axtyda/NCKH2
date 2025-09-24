EMQX Broker (MQTT) - Local Deployment with TLS, Auth, and ACLs

This setup runs EMQX in Docker with:
- TLS listener on 8883 (bring your own certs)
- Dashboard on 18083
- Username/password authentication (built-in DB)
- ACLs from `conf/acl.conf` (deny by default)

1) Prerequisites
- Docker Desktop (Windows)
- OpenSSL (use Git Bash or install OpenSSL for Windows)

2) Directory layout
```
infrastructure/emqx/
  docker-compose.yml
  conf/
    acl.conf
  certs/
    server.crt
    server.key
    # (optional) ca.crt if you enable mutual TLS
  data/
  log/
```

Create `certs/` if it does not exist.

3) Create TLS certificates (self-signed for local)
Run in `infrastructure/emqx/`:
```
mkdir -p certs
cd certs
openssl genrsa -out server.key 2048
openssl req -new -x509 -key server.key -out server.crt -days 365 -subj "/C=VN/ST=CT/O=NCKH/OU=Parking/CN=localhost"
```

Notes:
- For production, use a real certificate matching your hostname.
- For mutual TLS later, also generate `ca.crt` and client certs.

4) Environment
Create `.env` next to `docker-compose.yml` with:
```
EMQX_DASHBOARD_USER=admin
EMQX_DASHBOARD_PASS=changeme-strong
```

5) Start EMQX
From `infrastructure/emqx/`:
```
docker compose up -d
```

Ports:
- 1883: MQTT (plain, for local testing)
- 8883: MQTT over TLS
- 8083: MQTT over WebSocket
- 18083: Dashboard (http://localhost:18083)

Login with the dashboard credentials from `.env`.

6) Authentication (username/password)
Dashboard → Access Control → Users → Add:
- `backend_service` (for Node backend)
- One per device (e.g., `GATE_01`, `SLOT_A_001`)

7) ACLs (Authorization)
Using file-based ACLs: `conf/acl.conf`. Examples:
- Allow `backend_service` to pub/sub `parking/#` and `$SYS/#`.
- Template for devices: replace `DID` with actual username/device_id.
Example entries per device:
```
{allow, {user, "SLOT_A_001"}, publish, ["parking/+/+/SLOT_A_001/#"]}.
{allow, {user, "SLOT_A_001"}, subscribe, ["parking/+/+/SLOT_A_001/cmd/#", "parking/+/+/SLOT_A_001/shadow"]}.
```
Apply changes:
```
docker compose restart emqx
```

8) Quick test (no TLS)
```
mosquitto_sub -h localhost -p 1883 -u backend_service -P changeme -t 'parking/#' -v
mosquitto_pub -h localhost -p 1883 -u backend_service -P changeme -t 'parking/lotA/zone1/GATE_01/status' -m '{"status":"online"}'
```

9) Connect with TLS
- Backend URL: `mqtts://localhost:8883`
- Provide username/password
- With self-signed certs, clients must trust the cert (or skip verify for local only).

10) Next steps
- Optional mutual TLS: set CACERTFILE and VERIFY envs in compose
- Migrate ACLs to DB/HTTP for large fleets
- Create per-device users and enforce least-privilege topics

Troubleshooting
- Logs: `docker compose logs -f emqx`
- Health: Dashboard → Overview → Listeners


