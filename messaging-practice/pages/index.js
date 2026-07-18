import { useState } from "react";
import axios from "axios";
import { useRouter } from "next/router";

// Simple test login page — just for practice.
// In the real project, you already have a real login system.
export default function Home() {
  const [name, setName] = useState("");
  const [role, setRole] = useState("tutor");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleLogin() {
    if (!name.trim()) {
      setError("Please type a name before logging in.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await axios.post("/api/auth/login", { name: name.trim(), role });
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("user", JSON.stringify(res.data.user));
      router.push("/inbox");
    } catch (err) {
      setError(err.response?.data?.error || "Login failed. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 360, margin: "80px auto", fontFamily: "sans-serif", padding: "0 16px" }}>
      <h2>Test Login</h2>
      <p style={{ color: "#666", fontSize: 14 }}>
        Open this page in two different browser tabs — log in as a Tutor in one,
        and as a Client in the other, to test the chat.
      </p>
      <input
        placeholder="Your name (e.g. Ali)"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleLogin()}
        style={{ width: "100%", padding: 10, marginBottom: 10, boxSizing: "border-box" }}
      />
      <select value={role} onChange={(e) => setRole(e.target.value)} style={{ width: "100%", padding: 10, marginBottom: 10, boxSizing: "border-box" }}>
        <option value="tutor">Tutor</option>
        <option value="client">Client</option>
      </select>
      {error && (
        <p style={{ color: "#c0170c", fontSize: 13, marginTop: -4, marginBottom: 10 }}>{error}</p>
      )}
      <button
        onClick={handleLogin}
        disabled={loading}
        style={{
          width: "100%", padding: 10, background: loading ? "#8a9dc4" : "#2E5395",
          color: "#fff", border: "none", cursor: loading ? "default" : "pointer",
        }}
      >
        {loading ? "Logging in…" : "Login"}
      </button>
    </div>
  );
}
