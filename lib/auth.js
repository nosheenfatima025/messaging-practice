// Helper functions to create and check JWT tokens.

const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "practice_secret_key_change_this";

// Creates a token for a user after "login"
function createToken(user) {
  return jwt.sign(
    { id: user.id, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// Reads the token from the request headers and returns the user info inside it.
// Throws an error if the token is missing or invalid.
function verifyToken(req) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.replace("Bearer ", "");

  if (!token) {
    throw new Error("No token provided");
  }

  return jwt.verify(token, JWT_SECRET); // returns { id, name, role }
}

module.exports = { createToken, verifyToken };
