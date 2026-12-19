# Next

Updated: 2026-12-18

## Where it stands

Design System Studio (renamed from `designsystem-mcp` on 2026-12-18) is a prototype for developing design systems, and their design guides, in conversation with an agent at a canvas, each person keeping their own, with an MCP server that serves them to any AI assistant. TJ restarted it on 2026-12-18 and chose it over `designsystem-mcp-demo`, which it began as a copy of and is now replacing. Today an agent can generate a whole system from a short conversation or a website, answer questions about it and render components; the canvas, editing the system in conversation, a design guide for people, WorkOS sign-in and deployment are still to build. The README says all this (pull request #5, merged 2026-12-18).

## Next step

Bring over the two changes `designsystem-mcp-demo` made after the copy, so one server does everything the demo does, in a pull request. Both are on the demo's main branch:

1. `d77dc7a` (2026-10-24), "Serve one design system from its own published files": `DESIGN_SYSTEM_DATA_URL`, the remote mode in `dataStore.ts`, its use in `index.ts` and `mcp-server.ts`, and `tests/remote-data.test.ts`. Here it must sit beside each person's own design systems in Postgres: a published system is one more source, read by everyone.
2. `6de6976` (2026-10-26), "Answers agents can trust": `src/answers.ts`, the changes to `mcp-server.ts` and `toolRunner.ts`, `tests/answers.test.ts` and its three fixtures.

Apply each to `packages/mcp/src`, run both test files and `test:api`, and check the README's tool list still holds.

## After that

- Move sign-in from Supabase to WorkOS, following the pattern of A Rough Idea's other sites:
  - The web app: copy the shared access package (`tj60647/aroughidea-access`, `node sync.mjs <dir>`) in at level `members`, with its three routes, its copy test and `ALLOWED_EMAILS`; remove the Supabase packages and the `app/auth` pages.
  - The MCP endpoint: assistants sign in through the A Rough Idea MCP project in WorkOS, as The Reposar Method's server does (`TheReposarMethod/api/_mcp-signin.ts`, `api/oauth-protected-resource.ts`); adding a server to that project is in `~/.claude/notes/workos-mcp-projects.md`.
  - The `users` table's id holds WorkOS user ids (a new migration); tests, `.env.example` files and README follow.
  - TJ's part: an AuthKit application for this app in A Rough Idea's Project (Staging first), its `sk_…` key in `.env.local`, never in chat.
- Give it a home: a Vercel project, a Neon project of its own (the `/neon-project-split` skill says how), a health route and a heartbeat.
- Move the server that gives assistants A Rough Idea's design system: point the Vercel project `aroughidea-design-system-mcp` at this repository, update the design system's README, which names the demo, then archive `designsystem-mcp-demo`.
- Build the canvas: one surface where the system, its components and its guide are laid out and change as the conversation goes.
- Let the agent edit: tools to change a token, add or change a component and write the guide, each change shown on the canvas.
- A design guide page for people, made from the same data the agents read.

## Blocked or waiting

- Everything here is paused for TJ's reassessment (2026-12-18, after the rename): what Design System Studio, `designsystem-mcp-demo`, A Rough Idea's design system and the Agent Evaluation Suite are each for, whether each is useful, and how they relate. The plan above stands until he decides; start nothing from it before then.
- Trying WorkOS sign-in for real waits on TJ's AuthKit application and key.

## Open questions

- Fold the server into the web app, as A Rough Idea's other sites do (one Next.js app, one Vercel project, the MCP at `/api/mcp`), or keep two packages? Claude recommends folding: it removes the token the app would pass to the server, and matches the pattern.
- When an assistant signs in through the A Rough Idea MCP project, its WorkOS user id differs from the same person's id in the web app's project. Should an assistant reach the design systems of the person who signed in (linked by verified email), or only TJ's (`MCP_OWNER_IDS`) at first? Claude recommends TJ's only at first.
