import ArcadePageHeader from "@/lib/components/ArcadePageHeader";
import ArcadePdfCard from "@/lib/components/ArcadePdfCard";

export default function Docs() {
  return (
    <div className="flex flex-col gap-8">
      <ArcadePageHeader
        title="Requirements Definition"
        description="Initial customer-facing requirements PDF for Anything Else (see the full SRS for the latest release scope, privacy deletion, and username moderation rules)."
      />

      <ArcadePdfCard
        title="Project Requirements Document"
        description="Full requirements specification PDF."
        pdfUrl="/project-files/project_requirements.pdf"
        iframeTitle="Project requirements PDF"
        accentColor="bg-primary"
      />
    </div>
  );
}
