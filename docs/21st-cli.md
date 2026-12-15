# 21st.dev CLI for Mindprint

Use the 21st.dev component catalog from this GitHub project without spending Lovable build credits.

## Local development

Install and log in on your own workstation (browser authentication cannot be completed by GitHub):

```bash
npm i -g @21st-dev/cli@1.18.0
21st login
21st whoami
21st usage
```

The login token is saved locally at `~/.config/21st/auth.json`. Never commit it.

Alternatively, use the pinned CLI without a global install:

```bash
npm run 21st -- search "dashboard"
npm run 21st -- search "brain visualization"
```

When using a key, export `API_KEY_21ST` in your shell or pass `--api-key "$API_KEY_21ST"` to the command. Do **not** paste a secret in committed scripts, logs, or pull requests.

## GitHub Actions / CI

Create a repository Actions secret called `API_KEY_21ST` using your key from https://21st.dev/settings/api-keys.

The optional manual workflow `.github/workflows/21st-catalog.yml` performs a read-only component metadata search; no login is required.

For other CI scripts, use:

```bash
npm i -g @21st-dev/cli@1.18.0
21st search "dashboard" --api-key "$API_KEY_21ST"
```

The `API_KEY_21ST` environment variable is also supported without an explicit flag.

## Cost and safety

Search and metadata are free according to 21st.dev docs. Retrieving components may count against the 21st free daily quota, and hosted 21st AI generation can incur separate 21st AI credits. This setup does not invoke hosted generation, component installs, or Lovable builds.

Check `21st usage` before metered operations. Never use `21st generate` automatically.
