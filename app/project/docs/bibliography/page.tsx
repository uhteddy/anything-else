import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadePageHeader from "@/lib/components/ArcadePageHeader";

const BIBLIOGRAPHY_GROUPS = [
  {
    title: "Project Resources, Standards & AI Service",
    accentColor: "bg-info" as const,
    items: [
      {
        label: "Anything Else Live Application & Project Website",
        href: "https://www.anythingelse.app/project",
        note: "live web application (anythingelse.app) and COMP 4110 Team 3 project portal.",
      },
      {
        label: "Anything Else GitHub Source Repository",
        href: "https://github.com/uhteddy/anything-else",
        note: "complete source code, database migrations, automated tests, and documentation.",
      },
      {
        label: "TypeSafe AI — Jev Grading Service",
        href: "https://typesafe.ai/",
        note: "external System One API (https://api.typesafe.ai/v1/systemone) used for open-response answer grading and classroom username moderation.",
      },
      {
        label: "IEEE Std 830-1998",
        href: "https://standards.ieee.org/ieee/830/1222/",
        note: "IEEE Recommended Practice for Software Requirements Specifications followed by the Team 3 SRS.",
      },
    ],
  },
  {
    title: "Application and UI",
    accentColor: "bg-primary" as const,
    items: [
      {
        label: "Next.js Docs",
        href: "https://nextjs.org/docs",
        note: "web framework (v16.4, App Router, Turbopack, Cache Components) and API route handlers.",
      },
      {
        label: "React Quick Start",
        href: "https://react.dev/learn",
        note: "UI library (v19) used for instructor and student game screens.",
      },
      {
        label: "TypeScript Documentation",
        href: "https://www.typescriptlang.org/docs/",
        note: "typed language (v5) used throughout the application and domain engine.",
      },
      {
        label: "Get Started with Tailwind CSS",
        href: "https://tailwindcss.com/docs",
        note: "utility-first CSS framework (v4).",
      },
      {
        label: "Using daisyUI",
        href: "https://daisyui.com/docs/use",
        note: "component and theme classes (v5) used for the Arcade interface.",
      },
      {
        label: "DiceBear Avatar Library",
        href: "https://www.dicebear.com/introduction/",
        note: "deterministic per-game student critter avatars (@dicebear/core & @dicebear/styles).",
      },
      {
        label: "qrcode.react",
        href: "https://github.com/zpao/qrcode.react",
        note: "SVG QR code component linking directly to /join?pin=... on the host lobby screen.",
      },
    ],
  },
  {
    title: "Backend, Auth and Data",
    accentColor: "bg-secondary" as const,
    items: [
      {
        label: "Supabase Documentation",
        href: "https://supabase.com/docs",
        note: "PostgreSQL hosting, Instructor Auth (@supabase/ssr), Row-Level Security, and Realtime WebSocket sync.",
      },
      {
        label: "Supabase CLI Quickstart",
        href: "https://supabase.com/docs/guides/local-development/cli/getting-started",
        note: "local Supabase Docker stack and database migration workflow.",
      },
      {
        label: "PostgreSQL Documentation",
        href: "https://www.postgresql.org/docs/",
        note: "relational database (PostgreSQL 17) serving as the authoritative single source of truth.",
      },
      {
        label: "Get Started with Drizzle",
        href: "https://orm.drizzle.team/docs/get-started",
        note: "TypeScript database schema, migration generator, and transactional SQL toolkit.",
      },
      {
        label: "Postgres.js GitHub Repository",
        href: "https://github.com/porsager/postgres",
        note: "PostgreSQL driver used by Drizzle.",
      },
      {
        label: "jose JWT Library",
        href: "https://github.com/panva/jose",
        note: "HS256 signing and verification for 6-hour scoped student game sessions.",
      },
    ],
  },
  {
    title: "Development and Testing",
    accentColor: "bg-accent" as const,
    items: [
      {
        label: "Node.js Documentation",
        href: "https://nodejs.org/docs/latest/api/",
        note: "JavaScript runtime for development, build, and test scripts.",
      },
      {
        label: "npm Docs",
        href: "https://docs.npmjs.com/",
        note: "package management and project scripts.",
      },
      {
        label: "Docker Docs",
        href: "https://docs.docker.com/",
        note: "container runtime for local Supabase services.",
      },
      {
        label: "Vitest Getting Started",
        href: "https://vitest.dev/guide/",
        note: "test runner (v4) executing 6 test suites (27 unit, RLS, API, and live Realtime E2E tests).",
      },
      {
        label: "ESLint Documentation",
        href: "https://eslint.org/docs/latest/",
        note: "static code linting (v9) with Next.js and Tailwind canonical class rules.",
      },
      {
        label: "Git & GitHub Docs",
        href: "https://docs.github.com/",
        note: "source control, pull requests, and GitHub Actions CI testing.",
      },
    ],
  },
];

export default function Docs() {
  return (
    <div className="flex flex-col gap-8">
      <ArcadePageHeader
        title="Bibliography & References"
        description="Standards, external services, frameworks, databases, and developer tooling referenced in the Team 3 SRS and prototype."
      />

      <div className="flex flex-col gap-6">
        {BIBLIOGRAPHY_GROUPS.map((group) => (
          <ArcadeCard
            key={group.title}
            accentColor={group.accentColor}
            accentSize="sm"
            bodyClassName="gap-4 p-6 sm:p-8"
          >
            <h2 className="card-title text-2xl font-black">{group.title}</h2>
            <ul className="list-disc space-y-2 ps-6 text-base">
              {group.items.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="link link-primary font-bold"
                  >
                    {item.label} ↗
                  </a>{" "}
                  — {item.note}
                </li>
              ))}
            </ul>
          </ArcadeCard>
        ))}

        <ArcadeCard accentColor="bg-primary" accentSize="sm" bodyClassName="gap-3 p-6 sm:p-8">
          <h2 className="card-title text-2xl font-black">Course Materials (COMP 4110, Fall 2026)</h2>
          <ul className="list-disc space-y-2 ps-6 text-base">
            <li>
              <strong>J. Daly</strong>, &ldquo;Capturing the Requirements,&rdquo; &ldquo;Unified
              Modeling Language (UML): Use Cases,&rdquo; &ldquo;Unified Modeling Language (UML):
              Class and Object Diagrams,&rdquo; and &ldquo;Object Modeling Approach: Sequence
              Diagrams,&rdquo; COMP 4110 Software Engineering I lecture slides, University of
              Massachusetts Lowell, Fall 2026 (available on the course Canvas site).
            </li>
            <li>
              <strong>Team 3</strong>, &ldquo;Live Quiz Game: Requirements and Use Cases&rdquo;
              (October 2026), &ldquo;Live Quiz Game System: Background and Motivation&rdquo;
              (November 2026), and &ldquo;Software Requirements Specification: Anything Else&rdquo;
              (December 2026), COMP 4110 — available in the Assignments section of this website.
            </li>
          </ul>
        </ArcadeCard>
      </div>
    </div>
  );
}
