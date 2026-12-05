import Link from "next/link";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadePageHeader from "@/lib/components/ArcadePageHeader";
import ArcadePdfCard from "@/lib/components/ArcadePdfCard";

const PROTOTYPE_FEATURES = [
  {
    functionName: "Instructor Accounts & Question Sets",
    summary:
      "Email/password sign-up and login for instructors, plus a dashboard and editor for reusable open-response question sets (1–50 text prompts, reference answers, 30–300s time limits). Sets in use by an unfinished game are locked.",
  },
  {
    functionName: "Live Hosting, PIN & QR Code Join",
    summary:
      "One active game per instructor with a unique 6-digit PIN, live domain /join marquee, scannable QR code that pre-fills the PIN, live lobby roster with student removal, group size selector (2–6), Close Early, and End Game.",
  },
  {
    functionName: "Accountless Joining & Username Moderation",
    summary:
      "Students join from any phone or laptop browser with no account or app install. Jev (TypeSafe AI) screens nicknames for classroom appropriateness (with a 4-second fail-open limit), and disconnected students rejoin their exact group.",
  },
  {
    functionName: "Balanced Color Groups",
    summary:
      "Shuffles students into the fewest balanced groups (differing by at most 1 student, up to 12 accessible colors), filling each student's screen with their group color and explicit color name in text.",
  },
  {
    functionName: "Synchronized Open-Response Answering",
    summary:
      "Server-clock countdowns synchronized within 1 second, atomic 1-answer-per-group locking across teammates, live Answered/Thinking pills on the host screen, and strict rejection of late or post-finish submissions.",
  },
  {
    functionName: "Jev AI Grading, Manual Overrides & Privacy",
    summary:
      "Jev grades written answers in seconds with partial credit (0–1 accuracy across 4 rubric levels) and speed bonuses, backed by a 10-second manual fallback and live Override controls (100% / 50% / 0%). Ending a game deletes all student records and answers while keeping group scores for Final Standings.",
  },
];

const EARLY_MOCKUPS = [
  {
    title: "Host Screen Mockup (Early Prototype)",
    description:
      "Initial classroom display mockup for the lobby PIN, live questions, timer, and leaderboard.",
    pdfUrl: "/project-files/demo_host_screen.pdf",
    iframeTitle: "Host screen demo PDF",
    accentColor: "bg-primary" as const,
    buttonVariant: "primary" as const,
  },
  {
    title: "Student Phone Mockup (Early Prototype)",
    description:
      "Initial mobile device flow mockup for entering a PIN, choosing a nickname, and submitting answers.",
    pdfUrl: "/project-files/demo_student_phone.pdf",
    iframeTitle: "Student phone demo PDF",
    accentColor: "bg-secondary" as const,
    buttonVariant: "secondary" as const,
  },
];

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center bg-base-200 px-4 py-10">
      <div className="flex w-full max-w-6xl flex-col gap-10">
        <ArcadePageHeader
          title="Anything Else: Live Group Quiz Game"
          description="COMP.4110 Fall 2026 · Team 3 · Prof. James Daly — Live open-response classroom review powered by collaborative color groups and TypeSafe AI (Jev)."
          actions={
            <>
              <ArcadeButton href="/" variant="primary">
                Play Live Prototype
              </ArcadeButton>
              <ArcadeButton href="/project/docs/assignments/srs_v1" variant="secondary">
                Read Full SRS (PDF)
              </ArcadeButton>
              <ArcadeButton href="/project/docs" variant="neutral">
                View Docs
              </ArcadeButton>
            </>
          }
        />

        {/* Live Prototype Overview (SRS Section 5) */}
        <ArcadeCard accentColor="bg-primary" accentSize="sm" bodyClassName="gap-5 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="card-title text-2xl font-black">Executable Live Prototype</h2>
            <span className="badge badge-success font-extrabold">Live at anythingelse.app</span>
          </div>
          <p className="text-base leading-relaxed opacity-85">
            Anything Else is a complete, executable web application published at{" "}
            <a
              href="https://www.anythingelse.app/"
              target="_blank"
              rel="noreferrer"
              className="link link-primary font-bold"
            >
              https://www.anythingelse.app/
            </a>{" "}
            rather than a set of static mock screens. Every use case in the Team 3 SRS is implemented with real-time database synchronization, live TypeSafe AI (Jev) grading and nickname moderation, manual instructor overrides, and FERPA-aligned deletion of student data when a game finishes.
          </p>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {PROTOTYPE_FEATURES.map((item) => (
              <div
                key={item.functionName}
                className="rounded-box border-2 border-base-300 bg-base-200/70 p-4"
              >
                <h3 className="mb-1.5 text-base font-black">{item.functionName}</h3>
                <p className="text-sm leading-relaxed opacity-80">{item.summary}</p>
              </div>
            ))}
          </div>
        </ArcadeCard>

        {/* How to Try the Prototype (SRS Section 5.1) */}
        <ArcadeCard accentColor="bg-accent" accentSize="sm" bodyClassName="gap-4 p-6 sm:p-8">
          <h2 className="card-title text-2xl font-black">How to Run &amp; Try the Prototype</h2>
          <p className="text-base leading-relaxed opacity-85">
            The live application runs in any current browser (Chrome, Safari, Firefox, or Edge) on laptops and phones with no plugins or installs required.
          </p>
          <ul className="list-disc space-y-2 ps-6 text-base">
            <li>
              <strong>Host a game:</strong> Open{" "}
              <Link href="/" className="link link-primary font-bold">
                Home
              </Link>
              , choose <strong>Choose a Question Set</strong>, sign up or log in as an instructor, create a question set, and click <strong>Start Game</strong> to project the lobby PIN and QR code.
            </li>
            <li>
              <strong>Join as a student:</strong> Scan the lobby QR code or open{" "}
              <Link href="/join" className="link link-primary font-bold">
                /join
              </Link>{" "}
              on a phone or laptop, enter the 6-digit PIN, and pick a nickname.
            </li>
            <li>
              <strong>Try it solo:</strong> Open the host screen in one browser window and open{" "}
              <code className="rounded bg-base-200 px-1.5 py-0.5 font-mono text-sm">/join</code> in multiple browser tabs — each tab counts as a separate student session.
            </li>
          </ul>
        </ArcadeCard>

        {/* Early UI Mockups Archive */}
        <div className="flex flex-col gap-6">
          <div>
            <h2 className="text-2xl font-black tracking-tight">Early UI Mockups</h2>
            <p className="text-base opacity-75">
              Original screen-flow mockups created prior to wiring the live real-time prototype.
            </p>
          </div>
          {EARLY_MOCKUPS.map((demo) => (
            <ArcadePdfCard
              key={demo.pdfUrl}
              title={demo.title}
              description={demo.description}
              pdfUrl={demo.pdfUrl}
              iframeTitle={demo.iframeTitle}
              accentColor={demo.accentColor}
              buttonVariant={demo.buttonVariant}
            />
          ))}
        </div>
      </div>
    </main>
  );
}
