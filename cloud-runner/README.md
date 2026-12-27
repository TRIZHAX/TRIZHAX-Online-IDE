# TRIZHAX IDE — Isolated Cloud Linux & Desktop GUI Runner

This optional backend executes native compiled/interpreted languages (**C, C++, Java, PHP, Ruby, Go, Node.js, Bash, Python**) and **Desktop GUI applications (Tkinter, PyQt, Java Swing, C++ Qt)** inside hardened ephemeral Docker containers with **Xvfb + Fluxbox + x11vnc + noVNC**.

## Quick Start (Requires Docker)

```bash
cd cloud-runner
# 1. Build the unprivileged sandbox image
docker compose --profile build-only build

# 2. Start the runner orchestrator on http://127.0.0.1:8787
docker compose up -d
```

Then open **TRIZHAX IDE → Settings → Cloud Linux & Desktop GUI Runner**, set:
- **Runner Endpoint URL**: `http://localhost:8787`
- Click **Test Cloud Runner Connection**

## Extending Languages
To add **Rust, C# (.NET), Kotlin, or Dart**, install their SDKs in `Dockerfile`, add the language case to `sandbox-entrypoint.sh`, and add the language ID to `SUPPORTED_LANGUAGES` in `server.mjs`.

## Production Deployment Note
For public multi-user deployments:
- Set `RUNNER_TOKEN` and place behind TLS (HTTPS/WSS reverse proxy).
- Restrict `ALLOWED_ORIGIN` to your IDE origin.
- Consider gVisor (`runsc`) or Firecracker microVMs instead of raw Docker socket mounting.
- Never execute untrusted user code on your main web application server.
