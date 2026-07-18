// This file makes sure we only create ONE Prisma connection,
// even though Next.js reloads files often during development.

const { PrismaClient } = require("@prisma/client");

let prisma;

if (!global.prisma) {
  global.prisma = new PrismaClient();
}
prisma = global.prisma;

module.exports = prisma;
