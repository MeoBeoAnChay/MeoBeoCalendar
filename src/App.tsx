import { useEffect } from "react";
import "./App.css";
import MainWindow from "./components/MainWindow";

export default function App() {
  const isChibi = window.location.hash === "#chibi";

  useEffect(() => {
    if (isChibi) {
      document.documentElement.style.background = "transparent";
      document.body.style.margin = "0";
      document.body.style.background = "transparent";
      document.body.style.overflow = "hidden";
    }
  }, [isChibi]);

  if (isChibi) {
    return <div data-tauri-drag-region className="flex h-screen w-screen select-none flex-col items-center justify-center bg-transparent" style={{ cursor: "grab" }}>
      <div data-tauri-drag-region className="text-[72px] drop-shadow-[0_8px_16px_rgba(0,0,0,0.25)]">🐱</div>
      <div data-tauri-drag-region className="mt-1 rounded-full bg-white px-3 py-1 text-[13px] font-semibold shadow-lg">MeoBeo sẵn sàng!</div>
    </div>;
  }

  return <MainWindow />;
}
