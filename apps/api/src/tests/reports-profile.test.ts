import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../app";
import { prisma } from "../lib/prisma";
import { redis } from "../lib/redis";
import { purgeDeletedAccounts } from "../jobs/purgeAccountsJob";

describe("Integration Tests - Reports, History, Profile, Coding Search & Purge Job", () => {
  let token: string;
  let userId: string;
  let sessionId: string;
  const email = `report_test_${Date.now()}@example.com`;
  const password = "Password123";

  beforeAll(async () => {
    const hash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name: "Report Candidate",
        email,
        passwordHash: hash,
        role: "CANDIDATE",
        emailVerified: true,
        targetRole: "Backend Engineer",
      },
    });
    userId = user.id;

    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email,
      password,
    });
    token = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await redis.quit();
  });

  describe("Profile (/api/v1/me)", () => {
    it("should fetch and update candidate profile", async () => {
      const getRes = await request(app)
        .get("/api/v1/me")
        .set("Authorization", `Bearer ${token}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.email).toBe(email);

      const patchRes = await request(app)
        .patch("/api/v1/me")
        .set("Authorization", `Bearer ${token}`)
        .send({
          name: "Report Candidate Updated",
          skills: ["TypeScript", "PostgreSQL"],
        });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data.name).toBe("Report Candidate Updated");
      expect(patchRes.body.data.skills).toEqual(["TypeScript", "PostgreSQL"]);
    });

    it("should change password and allow login with new password", async () => {
      const newPassword = "NewPassword456";
      const res = await request(app)
        .post("/api/v1/me/password")
        .set("Authorization", `Bearer ${token}`)
        .send({ oldPassword: password, newPassword });
      expect(res.status).toBe(204);

      const loginRes = await request(app).post("/api/v1/auth/login").send({
        email,
        password: newPassword,
      });
      expect(loginRes.status).toBe(200);
      token = loginRes.body.data.accessToken;

      // Change back for consistency
      await request(app)
        .post("/api/v1/me/password")
        .set("Authorization", `Bearer ${token}`)
        .send({ oldPassword: newPassword, newPassword: password });
    });
  });

  describe("PDF Reports & History", () => {
    it("should reject report generation with 400 NO_DATA when user has no sessions", async () => {
      const res = await request(app)
        .post("/api/v1/reports")
        .set("Authorization", `Bearer ${token}`)
        .send({});
      expect(res.status).toBe(400);
    });

    it("should create a session, view history, generate PDF report, and download valid PDF bytes", async () => {
      // Create & complete a session
      const createRes = await request(app)
        .post("/api/v1/sessions")
        .set("Authorization", `Bearer ${token}`)
        .send({
          role: "Backend Engineer",
          type: "TECHNICAL",
          difficulty: "MEDIUM",
          questionCount: 5,
        });
      expect(createRes.status).toBe(201);
      sessionId = createRes.body.data.sessionId;

      await request(app)
        .post(`/api/v1/sessions/${sessionId}/end`)
        .set("Authorization", `Bearer ${token}`);

      // History list & detail
      const histRes = await request(app)
        .get("/api/v1/history")
        .set("Authorization", `Bearer ${token}`);
      expect(histRes.status).toBe(200);
      expect(histRes.body.data.length).toBeGreaterThanOrEqual(1);

      const detailRes = await request(app)
        .get(`/api/v1/history/${sessionId}`)
        .set("Authorization", `Bearer ${token}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data).toHaveProperty("overallScore");

      // Queue PDF report
      const reportRes = await request(app)
        .post("/api/v1/reports")
        .set("Authorization", `Bearer ${token}`)
        .send({});
      expect(reportRes.status).toBe(202);
      const reportId = reportRes.body.data.reportId;

      // Poll until READY
      let status = "QUEUED";
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 200));
        const poll = await request(app)
          .get(`/api/v1/reports/${reportId}`)
          .set("Authorization", `Bearer ${token}`);
        status = poll.body.data.status;
        if (status === "READY") break;
      }
      expect(status).toBe("READY");

      // Download PDF stream
      const dlRes = await request(app)
        .get(`/api/v1/reports/${reportId}/download`)
        .set("Authorization", `Bearer ${token}`);
      expect(dlRes.status).toBe(200);
      expect(dlRes.headers["content-type"]).toContain("application/pdf");
      expect(dlRes.body.slice(0, 4).toString()).toBe("%PDF");
    });
  });

  describe("Coding Problems Search & Status Filter", () => {
    it("should filter coding problems by query string q and status", async () => {
      const searchRes = await request(app)
        .get("/api/v1/coding/problems?q=Two%20Sum")
        .set("Authorization", `Bearer ${token}`);
      expect(searchRes.status).toBe(200);
      expect(Array.isArray(searchRes.body.data)).toBe(true);
      expect(
        searchRes.body.data.some((p: any) => p.title.toLowerCase().includes("two sum"))
      ).toBe(true);

      const unsolvedRes = await request(app)
        .get("/api/v1/coding/problems?status=unsolved")
        .set("Authorization", `Bearer ${token}`);
      expect(unsolvedRes.status).toBe(200);
      expect(unsolvedRes.body.data.length).toBeGreaterThan(0);
    });
  });

  describe("GDPR Soft-Delete & Purge Job", () => {
    it("should schedule deletion on DELETE /me and reactivate on login", async () => {
      const delRes = await request(app)
        .delete("/api/v1/me")
        .set("Authorization", `Bearer ${token}`)
        .send({ password });
      expect(delRes.status).toBe(202);

      const userBefore = await prisma.user.findUnique({ where: { id: userId } });
      expect(userBefore?.markedForDeletionAt).not.toBeNull();

      // Login reactivates
      const relogin = await request(app)
        .post("/api/v1/auth/login")
        .send({ email, password });
      expect(relogin.status).toBe(200);

      const userAfter = await prisma.user.findUnique({ where: { id: userId } });
      expect(userAfter?.markedForDeletionAt).toBeNull();
    });

    it("should purge only accounts marked for deletion > 30 days ago", async () => {
      const oldEmail = `purge_old_${Date.now()}@example.com`;
      const recentEmail = `purge_recent_${Date.now()}@example.com`;
      const hash = await bcrypt.hash("Pass1234", 8);

      const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
      const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

      await prisma.user.createMany({
        data: [
          {
            name: "Old User",
            email: oldEmail,
            passwordHash: hash,
            markedForDeletionAt: thirtyOneDaysAgo,
          },
          {
            name: "Recent User",
            email: recentEmail,
            passwordHash: hash,
            markedForDeletionAt: fiveDaysAgo,
          },
        ],
      });

      const purged = await purgeDeletedAccounts();
      expect(purged).toBeGreaterThanOrEqual(1);

      const oldUser = await prisma.user.findUnique({ where: { email: oldEmail } });
      const recentUser = await prisma.user.findUnique({ where: { email: recentEmail } });
      expect(oldUser).toBeNull();
      expect(recentUser).not.toBeNull();

      await prisma.user.deleteMany({ where: { email: recentEmail } });
    });
  });
});
