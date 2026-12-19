# Next

Updated: 2026-12-18

## Where it stands

Design System MCP is a prototype for developing a design system, and its design guide, in conversation with an agent at a canvas, with an MCP server that serves the result to any AI assistant. TJ restarted it on 2026-12-18. Today an agent can generate a whole system from a short conversation or a website, answer questions about it and render components; the canvas, editing the system in conversation, a design guide for people and deployment are still to build. Sign-in is Supabase, and TJ asked for WorkOS, following the pattern of A Rough Idea's other sites, because the server reads and writes each person's data. The README now says all this, in a pull request.

## Next step

Move sign-in from Supabase to WorkOS, following the pattern of A Rough Idea's other sites, in a pull request:

1. The web app: copy the shared access package (`tj60647/aroughidea-access`, `node sync.mjs <dir>`) into the app, at level `members`, with its three routes (`/api/auth/start`, `/callback`, `/logout`), its copy test, and an allow list in `ALLOWED_EMAILS`. Take out `@supabase/ssr`, `@supabase/supabase-js` and the `app/auth` pages.
2. The MCP endpoint: let assistants sign in through the A Rough Idea MCP project in WorkOS, as The Reposar Method's server does (`TheReposarMethod/api/_mcp-signin.ts`, `api/oauth-protected-resource.ts`): `MCP_AUTHKIT_DOMAIN`, `MCP_OWNER_IDS`, `MCP_RESOURCE`, the `/.well-known/oauth-protected-resource` answer, and a 401 that points to it. How to add the server to that project is in `~/.claude/notes/workos-mcp-projects.md`.
3. Between the app and the server: replace the forwarded Supabase token. The recommended route is in the first open question.
4. Rename the `users` table's id to hold WorkOS user ids (`migrations/003_…`), and update the tests, `.env.example` files and README.

TJ's part, before it can be tried: create an AuthKit application for this app in A Rough Idea's Project (Staging first) and put its `sk_…` key in `.env.local`, never in chat.

## After that

- Give it a home: a Vercel project, a Neon project of its own (the `/neon-project-split` skill says how to create one), a health route and a heartbeat.
- Build the canvas: one surface where the system, its components and its guide are laid out and change as the conversation goes.
- Let the agent edit: tools to change a token, add or change a component and write the guide, each change shown on the canvas.
- A design guide page for people, made from the same data the agents read.

## Blocked or waiting

- The WorkOS sign-in can be built and tested with stand-ins, but trying it for real waits on TJ's AuthKit application and key (Next step).

## Open questions

- Fold the server into the web app, as A Rough Idea's other sites do (one Next.js app, one Vercel project, the MCP at `/api/mcp`), or keep two packages? Claude recommends folding: it removes the app-to-server token in step 3 and matches the pattern.
- When an assistant signs in through the A Rough Idea MCP project, its WorkOS user id differs from the same person's id in the web app's project. Should an assistant reach the design systems of the person who signed in (linked by verified email), or only TJ's (`MCP_OWNER_IDS`) at first? Claude recommends TJ's only at first.
