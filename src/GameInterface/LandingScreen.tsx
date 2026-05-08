import { useState } from "react";
import {
  ChevronDown,
  Play,
  Shield,
  Search,
  BarChart3,
  Zap,
  Monitor,
  Smartphone,
  Gamepad2,
  Globe,
  Twitter,
  Github,
} from "lucide-react";

const navLinks = [
  { name: "Home", href: "#" },
  { name: "Play", href: "/start" },
  { name: "Features", href: "#features" },
  { name: "FAQ", href: "#faq" },
];

const stats = [
  { label: "Managers Online", value: "142,892" },
  { label: "Transfer Volume", value: "€1.2B+" },
  { label: "Sim Efficiency", value: "S++" },
  { label: "Match Speed", value: "HYPER" },
];

const features = [
  {
    icon: Shield,
    title: "Manage Your Dream Club",
    description:
      "Take the reins of any club and lead them to glory through tactical masterclasses and strategic growth.",
  },
  {
    icon: Search,
    title: "Scout & Develop Talent",
    description:
      "Unearth future stars and watch them evolve through intensive training and crucial match experience.",
  },
  {
    icon: BarChart3,
    title: "Financial Strategy",
    description:
      "Balance the books, navigate the transfer market, and build a sustainable footballing empire.",
  },
  {
    icon: Zap,
    title: "Arcade Simulation",
    description:
      "Experience fast-paced match results with high-octane visual highlights that skip the boredom.",
  },
];

const faqs = [
  {
    question: "What makes FutSim different?",
    answer:
      "FutSim focuses on the arcade experience - quick decisions, instant feedback, and satisfying progression without the 90-minute match simulations. It's football management distilled to pure fun.",
  },
  {
    question: "Do I need to watch 90-min matches?",
    answer:
      "Never! Our arcade simulation gives you match highlights and key moments in seconds, not hours. You control the pace of your career.",
  },
  {
    question: "Can I manage any club?",
    answer:
      "Choose from 50+ clubs across 10+ leagues worldwide. From giants to underdogs, write your own story.",
  },
  {
    question: "Does it work on mobile?",
    answer:
      "Yes! FutSim is designed to work seamlessly across desktop and mobile browsers. Manage your club anywhere.",
  },
  {
    question: "How does player development work?",
    answer:
      "Players grow through training sessions, match experience, and mentoring. Watch young talents become legends under your guidance.",
  },
  {
    question: "Is there multiplayer?",
    answer:
      "Multiplayer leagues and head-to-head matches are coming soon. For now, build your dynasty in single-player mode.",
  },
];

const PRIMARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground font-bold uppercase tracking-wider transition-all hover:scale-[1.02] active:scale-[0.98] glow-primary no-underline border-0 cursor-pointer";

const OUTLINE_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-border/50 bg-transparent text-foreground font-bold uppercase tracking-wider transition-all hover:border-foreground/50 hover:bg-card/30 no-underline cursor-pointer";

export function LandingScreen() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Navigation */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border/30">
        <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <a
            href="/"
            className="text-xl font-black font-display tracking-wider text-primary no-underline"
          >
            FUTSIM
          </a>

          <div className="hidden md:flex items-center gap-8">
            {navLinks.map((link, index) => (
              <a
                key={link.name}
                href={link.href}
                className={`text-sm font-medium transition-colors uppercase tracking-wider no-underline ${
                  index === 0
                    ? "text-foreground border-b-2 border-primary pb-0.5"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {link.name}
              </a>
            ))}
          </div>

          <a href="/start" className={`${PRIMARY_BUTTON} h-9 px-4 text-sm`}>
            Play Now
          </a>
        </nav>
      </header>

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center justify-center pt-16 px-6">
        {/* Background glow */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-primary/20 rounded-full blur-[150px]" />
        </div>

        <div className="relative z-10 text-center max-w-4xl mx-auto">
          {/* Badge */}
          <div className="inline-block mb-6">
            <span className="px-4 py-1.5 bg-primary/20 border border-primary/50 rounded text-xs font-bold uppercase tracking-widest text-primary">
              The Ultimate Management Sim
            </span>
          </div>

          {/* Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-7xl font-black font-display uppercase leading-tight mb-6">
            FutSim: Arcade
            <br />
            <span className="text-primary glow-text">Management Reborn</span>
          </h1>

          {/* Subtitle */}
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto mb-10 leading-relaxed">
            Forget the spreadsheets. Experience the kinetic flow of high-speed football management
            and explosive arcade matches.
          </p>

          {/* CTAs */}
          <div className="flex items-center justify-center gap-4 mb-16">
            <a href="/start" className={`${PRIMARY_BUTTON} h-11 px-8`}>
              Start Your Legacy
            </a>
            <button className={`${OUTLINE_BUTTON} h-11 px-8`}>
              <Play className="w-4 h-4 mr-2 fill-current" />
              View Trailer
            </button>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-12 pt-8 border-t border-border/30">
            {stats.map((stat, index) => (
              <div key={index} className="text-left">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">
                  {stat.label}
                </p>
                <p className="text-xl md:text-2xl font-black font-display text-foreground">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Video Demo Section */}
      <section className="relative py-24 px-6">
        <div className="max-w-6xl mx-auto">
          {/* Section Header */}
          <div className="mb-8">
            <h2 className="text-3xl lg:text-4xl font-black font-display uppercase mb-3">
              Tactical <span className="text-primary italic">Dominance</span>
            </h2>
            <p className="text-muted-foreground text-sm max-w-lg">
              Watch the simulation unfold. Hyper-speed highlights and instant tactical adjustments
              redefined.
            </p>
          </div>

          {/* Video Player */}
          <div className="relative rounded-xl overflow-hidden border border-border/30 bg-card/20">
            {/* Live badge */}
            <div className="absolute top-4 left-4 z-10 flex items-center gap-2 px-3 py-1.5 bg-background/90 backdrop-blur-sm rounded border border-border/50">
              <span className="w-2 h-2 bg-primary rounded-full animate-pulse" />
              <span className="text-[10px] font-mono text-muted-foreground uppercase">
                Live_Match_Engine_V5.3
              </span>
            </div>

            {/* Play Button Overlay */}
            <div className="absolute inset-0 flex items-center justify-center z-10">
              <button className="w-16 h-16 rounded-full bg-primary/90 hover:bg-primary flex items-center justify-center transition-all hover:scale-110 glow-primary border-0 cursor-pointer">
                <Play className="w-6 h-6 text-primary-foreground fill-current ml-0.5" />
              </button>
            </div>

            {/* Video Placeholder - Football Pitch */}
            <div className="aspect-video bg-gradient-to-br from-emerald-950/80 via-emerald-900/60 to-emerald-950/80 relative">
              {/* Pitch markings */}
              <svg
                className="absolute inset-0 w-full h-full opacity-40"
                viewBox="0 0 1200 675"
                preserveAspectRatio="xMidYMid slice"
              >
                <rect
                  x="50"
                  y="50"
                  width="1100"
                  height="575"
                  fill="none"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="2"
                />
                <line
                  x1="600"
                  y1="50"
                  x2="600"
                  y2="625"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="2"
                />
                <circle
                  cx="600"
                  cy="337"
                  r="80"
                  fill="none"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="2"
                />
                <circle cx="600" cy="337" r="4" fill="rgba(255,255,255,0.5)" />
                <rect
                  x="50"
                  y="187"
                  width="150"
                  height="300"
                  fill="none"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="2"
                />
                <rect
                  x="50"
                  y="262"
                  width="50"
                  height="150"
                  fill="none"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="2"
                />
                <circle cx="140" cy="337" r="4" fill="rgba(255,255,255,0.5)" />
                <rect
                  x="1000"
                  y="187"
                  width="150"
                  height="300"
                  fill="none"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="2"
                />
                <rect
                  x="1100"
                  y="262"
                  width="50"
                  height="150"
                  fill="none"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="2"
                />
                <circle cx="1060" cy="337" r="4" fill="rgba(255,255,255,0.5)" />
              </svg>

              {/* Animated player dots */}
              <div className="absolute inset-0">
                <div
                  className="absolute w-5 h-5 bg-primary rounded-full shadow-lg shadow-primary/50 flex items-center justify-center"
                  style={{ left: "12%", top: "48%" }}
                >
                  <span className="text-[8px] font-bold text-primary-foreground">1</span>
                </div>
                <div
                  className="absolute w-5 h-5 bg-primary rounded-full shadow-lg shadow-primary/50"
                  style={{ left: "25%", top: "25%" }}
                />
                <div
                  className="absolute w-5 h-5 bg-primary rounded-full shadow-lg shadow-primary/50"
                  style={{ left: "25%", top: "48%" }}
                />
                <div
                  className="absolute w-5 h-5 bg-primary rounded-full shadow-lg shadow-primary/50"
                  style={{ left: "25%", top: "71%" }}
                />
                <div
                  className="absolute w-5 h-5 bg-primary rounded-full shadow-lg shadow-primary/50"
                  style={{ left: "40%", top: "35%" }}
                />
                <div
                  className="absolute w-5 h-5 bg-primary rounded-full shadow-lg shadow-primary/50"
                  style={{ left: "40%", top: "61%" }}
                />

                <div
                  className="absolute w-5 h-5 bg-red-500 rounded-full shadow-lg shadow-red-500/50 flex items-center justify-center"
                  style={{ left: "88%", top: "48%" }}
                >
                  <span className="text-[8px] font-bold text-white">1</span>
                </div>
                <div
                  className="absolute w-5 h-5 bg-red-500 rounded-full shadow-lg shadow-red-500/50"
                  style={{ left: "75%", top: "25%" }}
                />
                <div
                  className="absolute w-5 h-5 bg-red-500 rounded-full shadow-lg shadow-red-500/50"
                  style={{ left: "75%", top: "48%" }}
                />
                <div
                  className="absolute w-5 h-5 bg-red-500 rounded-full shadow-lg shadow-red-500/50"
                  style={{ left: "75%", top: "71%" }}
                />
                <div
                  className="absolute w-5 h-5 bg-red-500 rounded-full shadow-lg shadow-red-500/50"
                  style={{ left: "60%", top: "40%" }}
                />
                <div
                  className="absolute w-5 h-5 bg-red-500 rounded-full shadow-lg shadow-red-500/50"
                  style={{ left: "55%", top: "55%" }}
                />

                <div
                  className="absolute w-3 h-3 bg-white rounded-full shadow-lg"
                  style={{ left: "52%", top: "52%" }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="relative py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <div
                key={index}
                className="group p-6 rounded-xl bg-card/20 border border-border/20 hover:border-primary/30 hover:bg-card/40 transition-all duration-300"
              >
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-5 group-hover:bg-primary/20 transition-colors">
                  <feature.icon className="w-5 h-5 text-primary" />
                </div>
                <h3 className="text-xs font-black font-display uppercase tracking-wider mb-3">
                  {feature.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="relative py-24 px-6">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-black font-display uppercase mb-3">
              The Intel{" "}
              <span className="text-primary italic underline underline-offset-4 decoration-2">
                Base
              </span>
            </h2>
            <p className="text-muted-foreground text-sm">
              Everything you need to know before the kick-off.
            </p>
          </div>

          <div className="space-y-2">
            {faqs.map((faq, index) => (
              <div
                key={index}
                className="rounded-lg overflow-hidden border border-border/20 hover:border-border/40 transition-colors bg-card/10"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === index ? null : index)}
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-card/20 transition-colors bg-transparent border-0 cursor-pointer"
                >
                  <span className="font-bold font-display uppercase tracking-wider text-xs pr-4">
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 flex-shrink-0 text-primary transition-transform duration-200 ${
                      openFaq === index ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <div
                  className={`overflow-hidden transition-all duration-300 ${
                    openFaq === index ? "max-h-40" : "max-h-0"
                  }`}
                >
                  <p className="px-4 pb-4 text-muted-foreground text-sm leading-relaxed">
                    {faq.answer}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="relative py-24 px-6 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-primary/10 to-primary/5" />
        <div className="absolute inset-0 opacity-20">
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `radial-gradient(circle at 2px 2px, rgba(16, 185, 129, 0.3) 1px, transparent 0)`,
              backgroundSize: "24px 24px",
            }}
          />
        </div>

        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

        <div className="relative z-10 max-w-3xl mx-auto text-center">
          <h2 className="text-3xl lg:text-5xl font-black font-display uppercase mb-4">
            Ready For The <span className="text-primary glow-text italic">Ultimate Kick</span>?
          </h2>
          <p className="text-muted-foreground mb-8 max-w-lg mx-auto text-sm">
            Join the arcade revolution today and define the future of digital football management.
          </p>

          <a href="/start" className={`${PRIMARY_BUTTON} h-11 px-10`}>
            Start Playing Free
          </a>

          <div className="flex items-center justify-center gap-4 mt-10">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">
              Available on:
            </span>
            <div className="flex items-center gap-3 text-muted-foreground/70">
              <Monitor className="w-4 h-4" />
              <Smartphone className="w-4 h-4" />
              <Gamepad2 className="w-4 h-4" />
              <Globe className="w-4 h-4" />
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/20 py-6 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-col md:flex-row items-center gap-3">
            <span className="font-black font-display text-sm tracking-wider">
              FUT<span className="text-primary">SIM</span> ARCADE
            </span>
            <span className="text-[10px] text-muted-foreground/60">
              2024 FutSim Arcade. All rights reserved.
            </span>
          </div>

          <div className="flex items-center gap-6">
            <a
              href="#"
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wider no-underline"
            >
              Terms of Service
            </a>
            <a
              href="#"
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wider no-underline"
            >
              Privacy Policy
            </a>
            <a
              href="#"
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wider no-underline"
            >
              Support
            </a>
            <a
              href="#"
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wider no-underline"
            >
              Press Kit
            </a>
            <div className="flex items-center gap-2 ml-2">
              <a
                href="#"
                className="text-muted-foreground/60 hover:text-foreground transition-colors no-underline"
              >
                <Twitter className="w-3.5 h-3.5" />
              </a>
              <a
                href="#"
                className="text-muted-foreground/60 hover:text-foreground transition-colors no-underline"
              >
                <Github className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
