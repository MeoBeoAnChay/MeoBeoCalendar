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
    return (
      <div
        data-tauri-drag-region
        style={{
          width: "100vw",
          height: "100vh",
          background: "transparent",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          cursor: "grab",
          userSelect: "none",
        }}
      >
        <div
          data-tauri-drag-region
          style={{
            fontSize: "72px",
            filter: "drop-shadow(0 8px 16px rgba(0,0,0,0.25))",
          }}
        >
          🐱
        </div>
        <div
          data-tauri-drag-region
          style={{
            background: "white",
            padding: "4px 12px",
            borderRadius: "999px",
            fontSize: "13px",
            fontWeight: 600,
            boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            marginTop: "4px",
          }}
        >
          MeoBeo sẵn sàng!
        </div>
      </div>
    );
  }

  return <MainWindow />;
}
