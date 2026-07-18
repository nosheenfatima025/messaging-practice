import { useState } from "react";
import axios from "axios";
import { useRouter } from "next/router";

// Simple test login page — just for practice.
// In the real project, you already have a real login system.
export default function Home() {
  const [name, setName] = useState("");
  const [role, setRole] = useState("tutor");
  const router = useRouter();

  async function handleLogin() {
    const res = await axios.post("/api/auth/login", { name, role });
    localStorage.setItem("token", res.data.token);
    localStorage.setItem("user", JSON.stringify(res.data.user));
    router.push("/inbox");
  }

  return (
    <div style={{ maxWidth: 360, margin: "80px auto", fontFamily: "sans-serif" }}>
      <h2>Test Login</h2>
      <p style={{ color: "#666", fontSize: 14 }}>
        Open this page in two different browser tabs — log in as a Tutor in one,
        and as a Client in the other, to test the chat.
      </p>
      <input
        placeholder="Your name (e.g. Ali)"
        value={name}
        onChange={(e) => setName(e.target.value)}
        style={{ width: "100%", padding: 10, marginBottom: 10 }}
      />
      <select value={role} onChange={(e) => setRole(e.target.value)} style={{ width: "100%", padding: 10, marginBottom: 10 }}>
        <option value="tutor">Tutor</option>
        <option value="client">Client</option>
      </select>
      <button onClick={handleLogin} style={{ width: "100%", padding: 10, background: "#2E5395", color: "#fff", border: "none" }}>
        Login
      </button>
    </div>
  );
}
