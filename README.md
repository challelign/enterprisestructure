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

pnpm exec prisma format
pnpm exec prisma validate

## Run your TypeScript check:

pnpm exec tsc --noEmit

pnpm build

npm install -D prisma@latest @prisma/client@latest

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Prisma

### Architecture

controller → service → repository → prisma

### Generate Prisma Client

npx prisma generate

## Run Migrations

npx prisma migrate dev --name initial_enterprise_schema

## if neeeded, and the above migration is not working then run this

npx prisma migrate reset // this will delete all the data

## then run again this

npx prisma migrate dev --name initial_enterprise_schema // this will create migrations with name and migration.sql file

## Create the database migration if new modle is created

pnpm exec prisma migrate dev --name add_employee_domain_models --create-only

<!-- Why --create-only?
It generates the migration SQL without applying it yet. -->

## To Seed All the seed file from Prisma folder inside seed

npx prisma db seed

Tenant
├── Federal Organization
├── Region Organization
├── Zone Organization
├── Woreda Organization

# npm run db-seed

(Use `bun --trace-warnings ...` to show where the warning was created)
✅ Development database cleaned.
✅ Tenants synchronized: 4
✅ Global permissions synchronized: 28

🏢 Seeding tenant: Ministry Of Agriculture (MOA)
✅ Organization: Head Office
✅ Positions seeded: 3
✅ Positions: 3
✅ Employees seeded: 6
✅ Employees: 6
✅ Roles: 9
✅ Role permissions assigned
✅ MOA test users: 9
🎉 Completed tenant: MOA

🏢 Seeding tenant: Amhara Reginal Agricultural Research Institute (ARARI)
✅ Organization: Head Office
✅ Positions seeded: 3
✅ Positions: 3
✅ Employees seeded: 6
✅ Employees: 6
✅ Roles: 9
✅ Role permissions assigned
🎉 Completed tenant: ARARI

🏢 Seeding tenant: Amhara Metal and Engineering Corporation (AMEC)
✅ Organization: Head Office
✅ Positions seeded: 3
✅ Positions: 3
✅ Employees seeded: 6
✅ Employees: 6
✅ Roles: 9
✅ Role permissions assigned
🎉 Completed tenant: AMEC

🏢 Seeding tenant: Ethiopian Scholarship Agency (ETSA)
✅ Organization: Head Office
✅ Positions seeded: 3
✅ Positions: 3
✅ Employees seeded: 6
✅ Employees: 6
✅ Roles: 9
✅ Role permissions assigned
🎉 Completed tenant: ETSA

🎉 Database seed completed successfully!
