import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";

// No StrictMode: its double-run of effects would start the microphone twice in development.
createRoot(document.getElementById("root")!).render(<App />);
