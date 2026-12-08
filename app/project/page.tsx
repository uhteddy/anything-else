import Image from "next/image";
import Link from "next/link";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadeFigureCard from "@/lib/components/ArcadeFigureCard";
import ArcadePageHeader from "@/lib/components/ArcadePageHeader";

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

        {/* Live Demo Video */}
        <ArcadeCard accentColor="bg-secondary" accentSize="sm" bodyClassName="gap-5 p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex flex-col gap-1">
              <h2 className="card-title text-2xl font-black">Live Prototype Demo Video</h2>
              <p className="text-base opacity-75">
                Walkthrough of hosting a live Anything Else game, joining from student devices, answering in color groups, and grading with Jev.
              </p>
            </div>
            <ArcadeButton
              href="/project-files/Anything_Else_Demo.mp4"
              external
              variant="neutral"
            >
              Open Video ↗
            </ArcadeButton>
          </div>
          <div className="overflow-hidden rounded-box border-2 border-base-300 bg-black">
            <video
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full"
            >
              <source src="/project-files/Anything_Else_Demo.mp4" type="video/mp4" />
              Your browser does not support embedded MP4 playback.
            </video>
          </div>
        </ArcadeCard>

        {/* UI Mockups */}
        <div className="flex flex-col gap-6">
          <div>
            <h2 className="text-2xl font-black tracking-tight">UI Mockups</h2>
            <p className="text-base opacity-75">
              Updated instructor classroom display and student mobile phone views from the live Anything Else interface.
            </p>
          </div>

          <ArcadeFigureCard
            title="Instructor Screen Mockup"
            description="Classroom host display showing the live question prompt, game PIN, countdown timer, and real-time color group submission status."
            src="/project-files/new_instructor_mockup.png"
            alt="Anything Else instructor screen showing a live question, game PIN, countdown timer, and group status"
            width={3028}
            height={1550}
            accentColor="bg-primary"
          />

          <ArcadeCard accentColor="bg-secondary" bodyClassName="gap-5 p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex flex-col gap-1">
                <h2 className="card-title text-2xl font-black">Student Phone Mockup</h2>
                <p className="text-base opacity-75">
                  Mobile student view displaying the assigned color group banner, live prompt, countdown clock, and open-response answer input.
                </p>
              </div>
              <ArcadeButton
                href="/project-files/new_phone_mockup.png"
                external
                variant="neutral"
              >
                View Full Size ↗
              </ArcadeButton>
            </div>
            <div className="flex justify-center rounded-box border-2 border-base-300 bg-base-200/70 p-4 sm:p-6">
              <figure className="w-full max-w-xs overflow-hidden rounded-box border-2 border-base-300 bg-white shadow-md">
                <Image
                  src="/project-files/new_phone_mockup.png"
                  alt="Anything Else student phone view showing the Red Group color banner, live question, timer, and answer box"
                  width={606}
                  height={1312}
                  className="h-auto w-full"
                />
              </figure>
            </div>
          </ArcadeCard>
        </div>
      </div>
    </main>
  );
}
