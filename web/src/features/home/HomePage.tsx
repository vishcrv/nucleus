import { Link } from "react-router-dom";
import { Layers } from "lucide-react";
import { HeroSearchBar } from "./components/HeroSearchBar";
import { QuickSpaces } from "./components/QuickSpaces";
import { PendingPill } from "./components/PendingPill";
import { AutoModeToggle } from "./components/AutoModeToggle";
import "./HomePage.css";
import { useMemo } from "react";

const heroMessages = [
  "What are you saving today?",
  "What's worth remembering?",
  "Capture an idea before it's gone.",
  "Welcome back, Vishnu.",
  "What are you working on today?",
  "Start with a thought.",
  "Save something future you will thank you for.",
  "What's on your mind?",
  "Build your second brain.",
  "Collect. Organize. Create.",
  "Turn scattered ideas into knowledge.",
  "What inspired you today?",
  "Add a note, bookmark, or idea.",
  "Everything starts with one thought.",
  "Ready to capture something?",
  "What's your next big idea?",
  "Your knowledge starts here.",
  "Good to see you again.",
  "What's new today?",
  "Store it before you forget it.",
];

export function HomePage() {
  const heroMessage = useMemo(
    () => heroMessages[Math.floor(Math.random() * heroMessages.length)],
    []
  );

  return (
    <div className="home-page">
      <div className="home-page-top">
        <PendingPill />
      </div>

        <div className="home-page-hero">
        <h1 className="home-page-title">{heroMessage}</h1>

        <AutoModeToggle />
        <HeroSearchBar />

        {/* <Link to="/spaces" className="home-browse-spaces">
          <Layers size={16} /> Browse Spaces
        </Link> */}

        <QuickSpaces />
      </div>
    </div>
  );
}
