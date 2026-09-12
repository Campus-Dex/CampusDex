This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

### Timezone
CampusDex standardizes on Indian Standard Time (`Asia/Kolkata`, UTC +05:30).

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load fonts.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

## Deploy

The stack is GitHub + Cloudflare + Supabase + ImageKit. Pushing to `main`
triggers a Cloudflare Workers Build, which builds and deploys both Workers
(`campusdex` for the app, `campus-api` for `/api/*`) to campusdex.com — see
`SECURITY.md` for env var management and `TESTING.md` for the staging flow.

To deploy manually instead:

```bash
npm run deploy          # main app
cd api-worker && npm run deploy   # API worker
```
