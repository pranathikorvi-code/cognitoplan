import { useState } from "react";
import { AppShell } from "./components/AppShell";
import { LandingPage } from "./components/LandingPage";
import { DemoMailHost } from "./components/DemoMailHost";

export default function App() {
  // Always start on the landing page — a reload brings it back.
  const [entered, setEntered] = useState(false);

  return (
    <>
      {entered ? <AppShell /> : <LandingPage onEnter={() => setEntered(true)} />}
      <DemoMailHost />
    </>
  );
}
