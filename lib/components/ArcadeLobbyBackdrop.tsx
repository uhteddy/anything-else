type GradientOrb = {
  gradient: string;
  position: string;
  size: string;
  animation: string;
  delay: string;
};

const GRADIENT_ORBS: GradientOrb[] = [
  {
    gradient: "bg-radial from-primary/30 via-primary/12 to-transparent to-70%",
    position: "-top-24 -left-24",
    size: "size-96 sm:size-136",
    animation: "animate-arcade-orb-float",
    delay: "0s",
  },
  {
    gradient: "bg-radial from-secondary/28 via-secondary/10 to-transparent to-70%",
    position: "-top-20 -right-24",
    size: "h-88 w-104 sm:h-128 sm:w-144",
    animation: "animate-arcade-orb-drift",
    delay: "-5s",
  },
  {
    gradient: "bg-radial from-accent/30 via-accent/12 to-transparent to-70%",
    position: "-bottom-28 -left-16",
    size: "h-96 w-112 sm:h-136 sm:w-152",
    animation: "animate-arcade-orb-drift",
    delay: "-11s",
  },
  {
    gradient: "bg-radial from-info/30 via-info/12 to-transparent to-70%",
    position: "-bottom-24 -right-20",
    size: "size-96 sm:size-132",
    animation: "animate-arcade-orb-float",
    delay: "-8s",
  },
  {
    gradient: "bg-radial from-primary/20 via-secondary/10 to-transparent to-70%",
    position: "inset-x-0 top-[14%] mx-auto",
    size: "h-80 w-112 sm:h-112 sm:w-168",
    animation: "animate-arcade-orb-breathe",
    delay: "-4s",
  },
  {
    gradient: "bg-radial from-accent/22 via-info/10 to-transparent to-70%",
    position: "top-[44%] right-[8%]",
    size: "size-64 sm:size-88",
    animation: "animate-arcade-orb-float",
    delay: "-13s",
  },
];

export default function ArcadeLobbyBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {GRADIENT_ORBS.map((orb, idx) => (
        <div
          key={idx}
          style={{ animationDelay: orb.delay }}
          className={`absolute rounded-full blur-2xl will-change-transform ${orb.position} ${orb.size} ${orb.gradient} ${orb.animation}`}
        />
      ))}
    </div>
  );
}
