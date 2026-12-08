import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadePageHeader from "@/lib/components/ArcadePageHeader";
import ArcadePdfCard from "@/lib/components/ArcadePdfCard";

export default function Docs() {
  return (
    <div className="flex flex-col gap-8">
      <ArcadePageHeader
        title="Presentation Slides"
        description="Final project presentation slide deck for Anything Else — COMP.4110 Software Engineering I, Fall 2026 (Team 3)."
        actions={
          <>
            <ArcadeButton href="/" variant="primary">
              Play Live Prototype
            </ArcadeButton>
            <ArcadeButton href="/project" variant="neutral">
              Project Overview
            </ArcadeButton>
          </>
        }
      />

      <ArcadePdfCard
        title="Anything Else — Final Project Presentation (PDF)"
        description="15-slide deck covering problem & motivation, instructor and student workflows, system architecture, 6-phase game lifecycle, AI grading & overrides, non-functional guarantees, and roadmap."
        pdfUrl="/project-files/presentation_slides.pdf"
        iframeTitle="Anything Else Final Project Presentation PDF"
        accentColor="bg-primary"
      />
    </div>
  );
}
