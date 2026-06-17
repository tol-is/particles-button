import AboutButton from "./AboutButton";

export default function App() {
  return (
    <div
      style={{
        ["--fg" as string]: "#fff",
        background: "#0a0a0a",
        color: "#fff",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 32,
        fontFamily: "monospace",
      }}
    >
      <AboutButton onActivate={() => console.log("about activated")} />
    </div>
  );
}
