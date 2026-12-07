import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadePageHeader from "@/lib/components/ArcadePageHeader";
import ArcadePdfCard from "@/lib/components/ArcadePdfCard";

const SRS_SECTIONS = [
  "1. Introduction — Purpose, Scope, Domain Terms & Acronyms, IEEE Std 830-1998 Organization",
  "2. Overall Description — Context Diagram, Goal Diagram (G0–G6), User Profiles, Constraints (C1–C5), Assumptions & Apportioning",
  "3. Specific Requirements — Numbered Functional (1–8) & Non-Functional (9–11) Requirements with Priorities (E/D/O)",
  "4. Modeling Requirements — Use Case Diagram & Traceability, Class Diagram & Data Dictionary, 3 Representative Scenarios with Sequence Diagrams, and State Diagrams (Game, GroupAnswer, QuestionSet)",
  "5. Prototype — Live System Capabilities at anythingelse.app, How to Run, and 2 Recorded Sample Scenarios with Screenshots",
  "6. References & 7. Point of Contact — Standards, Course Slides, External Services, Repository & Prof. James Daly",
];

export default function Docs() {
  return (
    <div className="flex flex-col gap-8">
      <ArcadePageHeader
        title="Software Requirements Specification (SRS)"
        description="Complete IEEE Std 830-1998 specification for Anything Else: Live Group Quiz Game — COMP.4110 Fall 2026, Team 3."
        actions={
          <>
            <ArcadeButton href="/" variant="primary">
              Launch Live Prototype
            </ArcadeButton>
            <ArcadeButton
              href="https://github.com/uhteddy/anything-else"
              external
              variant="neutral"
            >
              Source Repository ↗
            </ArcadeButton>
          </>
        }
      />

      <ArcadeCard accentColor="bg-secondary" accentSize="sm" bodyClassName="gap-4 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="card-title text-2xl font-black">Document Overview</h2>
          <span className="badge badge-primary font-extrabold">54 Pages · IEEE 830-1998</span>
        </div>
        <p className="text-base leading-relaxed opacity-85">
          Authored by <strong>Cassie Manning, David Suy, Samuel Pimentel, Senghak Heng, and Teddy Hartling</strong> for{" "}
          <strong>Prof. James Daly</strong> (COMP.4110 Software Engineering I, University of Massachusetts Lowell). Covers the complete requirements baseline, updated UML models, FERPA-aligned privacy rules (username moderation and student data deletion on game finish), and live screenshots recorded on{" "}
          <a
            href="https://www.anythingelse.app/"
            target="_blank"
            rel="noreferrer"
            className="link link-primary font-bold"
          >
            anythingelse.app
          </a>
          .
        </p>
        <ul className="list-disc space-y-1.5 ps-6 text-sm sm:text-base">
          {SRS_SECTIONS.map((section) => (
            <li key={section}>{section}</li>
          ))}
        </ul>
      </ArcadeCard>

      <ArcadePdfCard
        title="Team 3 SRS — Anything Else (PDF)"
        description="Full compiled Software Requirements Specification including all UML diagrams, data dictionary, and live prototype walkthroughs."
        pdfUrl="/project-files/team3_srs.pdf"
        iframeTitle="Team 3 Software Requirements Specification PDF"
        accentColor="bg-primary"
      />
    </div>
  );
}
