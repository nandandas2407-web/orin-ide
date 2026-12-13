# Security

OrinIDE can run shell commands, so it is built to be **local-first**:

- The server binds to `127.0.0.1` by default. `--lan` / `ORIN_ALLOW_LAN=1` opens it to private-network clients only.
- Every `/api` request and the WebSocket reject cross-origin callers, so a website you visit cannot reach your local terminal.
- ZIP imports are protected against path traversal; the three.js vendor route accepts only a fixed pattern of paths.
- AI provider keys stay in your browser and are only sent to the provider you chose (through your own local proxy).

**Do not expose OrinIDE to the public internet.** If you must share it, put it behind an authenticated reverse proxy.

## Reporting a vulnerability
Please email nandandas2407@gmail.com with details and steps to reproduce. Do not open a public issue for security problems. You will get a reply as soon as possible.
