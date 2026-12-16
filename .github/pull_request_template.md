## What & why

<!-- Describe the change and the problem it solves. -->

Closes #

## How it was tested

- [ ] `npm run lint && npm run typecheck && npm test`
- [ ] E2E (`npx playwright test`) when user flows change
- [ ] Manually verified in light & dark mode / on mobile (UI changes)

## Checklist

- [ ] PR title follows [Conventional Commits](https://www.conventionalcommits.org) (`feat(ui): …`, `fix(tickets): …`)
- [ ] Database changes come with a migration (`npm run db:generate`)
- [ ] Docs / Helm values / `.env.example` updated if configuration changed
- [ ] No secrets, tokens or personal data in code, logs or screenshots
