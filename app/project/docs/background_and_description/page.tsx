import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadePageHeader from "@/lib/components/ArcadePageHeader";

export default function Docs() {
  return (
    <div className="flex flex-col gap-8">
      <ArcadePageHeader
        title="Background and Description"
        description="How Anything Else combines fast-paced live classroom review with collaborative open-response AI grading and student privacy."
      />

      <ArcadeCard accentColor="bg-primary" accentSize="sm" bodyClassName="gap-3 p-6 sm:p-8">
        <h2 className="card-title text-2xl font-black">Overview</h2>
        <p className="text-base leading-relaxed">
          <strong>Anything Else</strong> is a web-based classroom response game available at{" "}
          <a
            href="https://www.anythingelse.app/"
            target="_blank"
            rel="noreferrer"
            className="link link-primary font-bold"
          >
            https://www.anythingelse.app/
          </a>{" "}
          designed for live, group review sessions. Instructors prepare reusable open-response
          question sets and host one live game at a time; students join from a personal phone or
          laptop using a 6-digit Game PIN (or scannable lobby QR code) without creating an account
          or installing an app. Students are sorted into balanced, color-coded groups and work
          together to submit one shared written answer per question.
        </p>
        <p className="text-base leading-relaxed">
          The external AI service <strong>Jev (TypeSafe AI)</strong> compares each group&apos;s
          written response against the instructor&apos;s reference answer in seconds and screens
          student lobby usernames for classroom appropriateness. Groups earn full or partial credit
          based on correctness, completeness, and submission speed, while a live leaderboard keeps
          the room engaged. When a game finishes, all student records and submitted answers are
          deleted automatically in keeping with FERPA-aligned privacy expectations for minors,
          preserving only each group&apos;s color and total points for the final standings.
        </p>
      </ArcadeCard>

      <ArcadeCard accentColor="bg-secondary" accentSize="sm" bodyClassName="gap-3 p-6 sm:p-8">
        <h2 className="card-title text-2xl font-black">Background and Motivation</h2>
        <p className="text-base leading-relaxed">
          Live quiz tools such as Kahoot! make classroom review engaging with timed questions,
          speed bonuses, and leaderboards. However, multiple-choice questions mainly measure
          recognition, invite guessing, and are poorly suited to questions asking students to
          explain why or how. Individual competition can also leave students who fall behind
          disengaged rather than encouraging peer discussion.
        </p>
        <p className="text-base leading-relaxed">
          Open-ended answers have historically been impractical in a fast-paced classroom game
          because manually grading dozens of written responses takes too long. Modern decision
          models make it possible to evaluate short written answers against an instructor&apos;s
          reference answer within seconds, enabling a live game built around both written reasoning
          and teamwork.
        </p>
        <ul className="list-disc space-y-2 ps-6 text-base">
          <li>
            <strong>Open responses with partial credit:</strong> Students explain ideas in their
            own words. Jev evaluates correctness (confidence threshold 0.65) and completeness across
            four accuracy levels, awarding partial credit for valid but incomplete answers.
          </li>
          <li>
            <strong>Collaborative play:</strong> Students are randomly sorted into balanced color
            groups (up to 12 accessible colors) and submit one shared answer per group, keeping
            every student involved through peer discussion.
          </li>
          <li>
            <strong>Instructor control &amp; student privacy:</strong> Instructors can override any
            grade or grade manually if Jev times out (10-second limit), and student usernames and
            answers are deleted as soon as the game finishes.
          </li>
        </ul>
      </ArcadeCard>

      <ArcadeCard accentColor="bg-accent" accentSize="sm" bodyClassName="gap-3 p-6 sm:p-8">
        <h2 className="card-title text-2xl font-black">How It Works</h2>
        <ol className="list-decimal space-y-2 ps-6 text-base">
          <li>
            <strong>Prepare:</strong> The instructor signs in and builds a question set of 1 to 50
            open-response questions, each with a text prompt, a reference answer, and a 30-to-300
            second time limit.
          </li>
          <li>
            <strong>Host:</strong> The instructor launches a game from a question set (locking it
            from edits while live) and projects the Lobby screen displaying the 6-digit Game PIN,
            the <code className="rounded bg-base-200 px-1 font-mono text-sm">/join</code> URL, and
            a scannable QR code.
          </li>
          <li>
            <strong>Join:</strong> Students enter the PIN (or scan the QR code) and choose a 2-to-24
            character nickname with a generated avatar. Duplicates are rejected and Jev screens
            usernames for classroom appropriateness (4-second fail-open).
          </li>
          <li>
            <strong>Group:</strong> The instructor selects a target group size (2–6) and assigns
            groups. Each student&apos;s screen fills with their assigned group color and color name
            in text so teammates can find one another.
          </li>
          <li>
            <strong>Play:</strong> Questions appear one at a time with synchronized countdown
            timers. Any group member can submit the group&apos;s answer; the first submission locks
            in for the whole group and late submissions are rejected.
          </li>
          <li>
            <strong>Grade &amp; Override:</strong> Jev compares each group answer against the
            reference answer, awarding points based on accuracy and speed. Instructors see every
            group&apos;s response during Question Closed and can grade manually on timeout or
            override any grade (100%, 50%, or 0%).
          </li>
          <li>
            <strong>Standings &amp; Privacy Cleanup:</strong> Live leaderboards appear between
            questions. When the game enters Finished, final standings name the winning group and
            the system deletes every student record and submitted answer from the game.
          </li>
        </ol>
      </ArcadeCard>

      <div className="grid gap-6 md:grid-cols-2">
        <ArcadeCard accentColor="bg-info" accentSize="sm" bodyClassName="gap-3 p-6">
          <h2 className="card-title text-2xl font-black">High-Level Goals (G0–G6)</h2>
          <p className="text-sm font-semibold opacity-75">
            Top Goal (G0): Run engaging, open-response group review sessions in class.
          </p>
          <ul className="list-disc space-y-2 ps-6 text-base">
            <li>
              <strong>G1:</strong> Instructors prepare and manage reusable question sets.
            </li>
            <li>
              <strong>G2:</strong> Instructors run a live game and stay in control of pacing.
            </li>
            <li>
              <strong>G3:</strong> Students join easily without accounts and form balanced color
              groups.
            </li>
            <li>
              <strong>G4:</strong> Open answers are graded quickly and fairly with partial credit
              and manual backup.
            </li>
            <li>
              <strong>G5:</strong> Students see how their group is doing via scores and
              leaderboards.
            </li>
            <li>
              <strong>G6:</strong> Student data stays private and appropriate through username
              moderation and deletion on game finish.
            </li>
          </ul>
        </ArcadeCard>

        <ArcadeCard accentColor="bg-primary" accentSize="sm" bodyClassName="gap-3 p-6">
          <h2 className="card-title text-2xl font-black">Stakeholders and Users</h2>
          <ul className="list-disc space-y-2 ps-6 text-base">
            <li>
              <strong>Instructors (Customer):</strong> Teachers and teaching assistants who build
              question sets in minutes, start games in a few clicks, control pacing, and expect
              fair, overridable grading.
            </li>
            <li>
              <strong>Students:</strong> Upper elementary (age 9+), middle school, high school, or
              college learners joining from personal phones or laptops without accounts; because
              some students are minors, privacy rules strictly limit and purge student data.
            </li>
            <li>
              <strong>Jev (TypeSafe AI):</strong> External AI service providing automated answer
              grading and classroom username moderation.
            </li>
            <li>
              <strong>Course Instructor &amp; Team 3:</strong> Prof. James Daly (COMP.4110
              Software Engineering I, Fall 2026) and the five-member Team 3 development group.
            </li>
          </ul>
        </ArcadeCard>
      </div>

      <ArcadeCard accentColor="bg-secondary" accentSize="sm" bodyClassName="gap-4 p-6 sm:p-8">
        <h2 className="card-title text-2xl font-black">Project Scope (SRS Sections 1.2 &amp; 2.6)</h2>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-box border-2 border-base-300 bg-base-200 p-4">
            <h3 className="mb-2 text-lg font-black">In Scope (Current Release)</h3>
            <ul className="list-disc space-y-1.5 ps-6 text-base">
              <li>Instructor accounts and reusable open-response text question sets (locked while in use)</li>
              <li>One active live game per instructor with 6-digit PIN and QR code join</li>
              <li>Accountless student sessions (6-hour JWT) with Jev classroom username moderation</li>
              <li>Balanced random color groups (up to 12 accessible color + text labels)</li>
              <li>Timed open-response questions with atomic 1-answer-per-group locking and mid-game rejoin</li>
              <li>TypeSafe AI (Jev) grading with partial credit, speed scoring, 10s manual fallback, and live overrides</li>
              <li>Live &amp; final leaderboards with automatic deletion of student records and answers on game finish</li>
            </ul>
          </div>
          <div className="rounded-box border-2 border-base-300 bg-base-200 p-4">
            <h3 className="mb-2 text-lg font-black">Out of Scope / Future Releases</h3>
            <ul className="list-disc space-y-1.5 ps-6 text-base">
              <li>Image prompts for questions (removed from this release)</li>
              <li>Moving a student between groups after groups are assigned</li>
              <li>Student &ldquo;found my group&rdquo; confirmation button and host count</li>
              <li>Reviewing or exporting a game&apos;s answers after the game ends (deleted on finish per Req 11.5)</li>
              <li>Joining a game for the first time after groups are assigned</li>
              <li>Multiple-choice or other question types</li>
              <li>Self-paced or homework games outside a live session</li>
              <li>Student accounts, cross-game progress, LMS/gradebook integrations, and native mobile apps</li>
            </ul>
          </div>
        </div>
      </ArcadeCard>

      <ArcadeCard accentColor="bg-accent" accentSize="sm" bodyClassName="gap-3 p-6 sm:p-8">
        <h2 className="card-title text-2xl font-black">Constraints, Assumptions &amp; Key Properties</h2>
        <ul className="list-disc space-y-2 ps-6 text-base">
          <li>
            <strong>Student privacy (FERPA alignment):</strong> No personal information is collected
            beyond a temporary nickname, usernames are moderated by Jev, and every student record
            and submitted answer is deleted when the game enters Finished.
          </li>
          <li>
            <strong>Fairness &amp; server-authoritative rules:</strong> Each group can submit at
            most one answer per question (even under simultaneous teammate clicks), elapsed time is
            measured by the server, and reference answers are never sent to student devices before
            Question Closed.
          </li>
          <li>
            <strong>Service availability &amp; fallbacks:</strong> If Jev fails or exceeds 10
            seconds while grading, the answer automatically switches to manual instructor grading;
            if a username check exceeds 4 seconds, the system fails open so students are never
            blocked from joining.
          </li>
          <li>
            <strong>Class size &amp; device access:</strong> Up to 12 distinct group colors support
            60+ students per game (guiding the instructor to a larger group size if needed), and a
            group can still play even if some members do not have a personal device.
          </li>
        </ul>
      </ArcadeCard>
    </div>
  );
}
