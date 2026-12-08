import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadePageHeader from "@/lib/components/ArcadePageHeader";

const PRESENTATION_ITEMS = [
  {
    title: "Presentation Slides",
    description:
      "15-slide final presentation PDF covering problem & motivation, workflows, system architecture, grading & overrides, and roadmap.",
    href: "/project/docs/presentation/slides",
    accentColor: "bg-primary" as const,
  },
];

export default function Docs() {
  return (
    <div className="flex flex-col gap-8">
      <ArcadePageHeader
        title="Presentation"
        description="Slide deck for our software engineering milestone presentations."
      />

      <div className="grid gap-6">
        {PRESENTATION_ITEMS.map((item) => (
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
                Open {item.title}
              </ArcadeButton>
            </div>
          </ArcadeCard>
        ))}
      </div>
    </div>
  );
}
