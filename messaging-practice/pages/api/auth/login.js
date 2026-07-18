// Very simple login just for practice/testing.
// In the real project, real login already exists — you won't need this file there.
// Here it just finds or creates a dummy user by name, and gives back a JWT token.

const prisma = require("../../../lib/db");
const { createToken } = require("../../../lib/auth");

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { name, role } = req.body; // role = "tutor" or "client"

  if (!name || !role) {
    return res.status(400).json({ error: "name and role are required" });
  }

  // find existing user with this name, or create a new one
  let user = await prisma.user.findFirst({ where: { name } });
  if (!user) {
    user = await prisma.user.create({ data: { name, role } });
  }

  const token = createToken(user);

  return res.status(200).json({ user, token });
}
