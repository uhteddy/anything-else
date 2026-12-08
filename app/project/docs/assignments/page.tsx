import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadePageHeader from "@/lib/components/ArcadePageHeader";

const ASSIGNMENT_ITEMS = [
  {
    title: "Software Requirements Specification (SRS)",
    description:
      "Complete 48-page IEEE Std 830-1998 SRS PDF with context & goal diagrams, numbered requirements, updated UML models, data dictionary, and live prototype walkthroughs.",
    href: "/project/docs/assignments/srs_v1",
    accentColor: "bg-primary" as const,
  },
  {
    title: "Requirements Definition (Initial)",
    description:
      "Earlier customer-facing functional and non-functional requirements PDF (updated and superseded by Section 3 & Section 2.6 of the full SRS).",
    href: "/project/docs/assignments/requirements",
    accentColor: "bg-secondary" as const,
  },
  {
    title: "Use Case Diagrams",
    description:
      "Actor interactions for instructors, students, and Jev (TypeSafe AI) for grading and username moderation.",
    href: "/project/docs/assignments/use_case",
    accentColor: "bg-accent" as const,
  },
  {
    title: "Class Diagrams",
    description:
      "Domain entities, relationships, and methods for the Anything Else live group quiz system.",
    href: "/project/docs/assignments/class",
    accentColor: "bg-info" as const,
  },
  {
    title: "Sequence Diagrams",
    description:
      "End-to-end message flows for hosting a game, joining, submitting answers, and Jev / manual grading.",
    href: "/project/docs/assignments/sequence",
    accentColor: "bg-primary" as const,
  },
];

export default function Docs() {
  return (
    <div className="flex flex-col gap-8">
      <ArcadePageHeader
        title="Assignments"
        description="Course deliverables, UML diagrams, and requirements documentation."
      />

      <div className="grid gap-6 md:grid-cols-2">
        {ASSIGNMENT_ITEMS.map((item) => (
          <ArcadeCard
            key={item.href}
            accentColor={item.accentColor}
            accentSize="sm"
            hoverLift
            bodyClassName="justify-between gap-6 p-6"
          >
            <div className="flex flex-col gap-2">
              <h2 className="card-title text-2xl font-black">{item.title}</h2>
              <p className="text-base opacity-75">{item.description}</p>
            </div>
            <div className="card-actions justify-end">
              <ArcadeButton href={item.href} variant="primary" block>
                View Deliverable
              </ArcadeButton>
            </div>
          </ArcadeCard>
        ))}
      </div>
    </div>
  );
}
