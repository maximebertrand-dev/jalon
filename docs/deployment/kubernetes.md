# Deploy on Kubernetes (Helm)

```bash
helm install jalon oci://ghcr.io/maximebertrand-dev/charts/jalon \
  -n jalon --create-namespace \
  --set config.publicUrl=https://projects.example.com \
  --set ingress.enabled=true --set ingress.hosts[0].host=projects.example.com
```

Production: use an external PostgreSQL (`postgresql.enabled=false`, `secrets.existingSecret=jalon-secrets` with a
`DATABASE_URL` key), enable `web.autoscaling`, and `metrics.serviceMonitor` if you run the Prometheus Operator.

The chart deploys the web Deployment (startup/liveness/readiness probes, optional HPA, PDB) with migrations as an
advisory-locked initContainer, an optional single-instance PostgreSQL for evaluation, Ingress and ServiceMonitor.
Pods run non-root, read-only, `seccomp: RuntimeDefault`.

When Vigie runs in the same cluster, point its webhook to
`http://jalon.<namespace>.svc.cluster.local/api/integrations/vigie/<token>`.
