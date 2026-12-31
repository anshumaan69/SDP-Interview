import { computeNextDifficulty } from "../services/interview/interviewService";
import { normalizeQuestionText } from "../services/admin/adminService";
import { LlmService } from "../services/llm/llmService";
import { CodeRunnerService } from "../services/coding/codeRunnerService";
import {
  mapExperienceLevel,
  formatExperienceLevel,
} from "../services/auth/authService";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  ValidationError,
} from "../lib/errors";
import {
  CodingLanguage,
  Difficulty,
  ExperienceLevel,
  InterviewType,
  createQuestionSchema,
  createSessionSchema,
  registerSchema,
  runCodeSchema,
  submitAnswerSchema,
} from "@sdp/shared";

describe("Unit Tests - Core Algorithms, Helpers & Schemas", () => {
  describe("computeNextDifficulty", () => {
    it("should keep difficulty unchanged when fewer than 2 scores exist", () => {
      expect(computeNextDifficulty(Difficulty.EASY, [])).toBe(Difficulty.EASY);
      expect(computeNextDifficulty(Difficulty.MEDIUM, [9.0])).toBe(Difficulty.MEDIUM);
    });

    it("should promote difficulty when last two scores are >= 7.5", () => {
      expect(computeNextDifficulty(Difficulty.EASY, [7.5, 8.0])).toBe(Difficulty.MEDIUM);
      expect(computeNextDifficulty(Difficulty.MEDIUM, [8.5, 9.0])).toBe(Difficulty.HARD);
      expect(computeNextDifficulty(Difficulty.HARD, [9.0, 9.5])).toBe(Difficulty.HARD);
    });

    it("should demote difficulty when last two scores are <= 4.0", () => {
      expect(computeNextDifficulty(Difficulty.HARD, [4.0, 3.5])).toBe(Difficulty.MEDIUM);
      expect(computeNextDifficulty(Difficulty.MEDIUM, [2.0, 4.0])).toBe(Difficulty.EASY);
      expect(computeNextDifficulty(Difficulty.EASY, [1.0, 2.5])).toBe(Difficulty.EASY);
    });

    it("should keep difficulty unchanged on mixed scores", () => {
      expect(computeNextDifficulty(Difficulty.MEDIUM, [8.0, 5.0])).toBe(Difficulty.MEDIUM);
      expect(computeNextDifficulty(Difficulty.MEDIUM, [3.0, 7.5])).toBe(Difficulty.MEDIUM);
    });
  });

  describe("normalizeQuestionText", () => {
    it("should lowercase, trim, and collapse internal whitespace", () => {
      expect(normalizeQuestionText("  Explain   REST   vs   GraphQL \n ")).toBe(
        "explain rest vs graphql"
      );
    });
  });

  describe("LlmService.mockEvaluateAnswer", () => {
    const llm = new LlmService();

    it("should score short answers (<15 words) lower", () => {
      const res = llm.mockEvaluateAnswer("What is a closure?", "A function with scope.");
      expect(res.overall).toBeLessThan(6.0);
      expect(res.relevance).toBe(5.0);
      expect(res.completeness).toBe(4.0);
      expect(res.feedback).toContain("lacked detailed explanation");
    });

    it("should score detailed answers (>60 words) higher", () => {
      const longAnswer = Array(65).fill("architecture").join(" ");
      const res = llm.mockEvaluateAnswer("Explain microservices", longAnswer, "Custom rubric");
      expect(res.overall).toBeGreaterThanOrEqual(8.5);
      expect(res.sampleAnswer).toBe("Custom rubric");
    });
  });

  describe("CodeRunnerService output normalization", () => {
    const runner = new CodeRunnerService() as any;

    it("should normalize CRLF and whitespace differences", () => {
      expect(runner.normalizeOutput("1 2\r\n3 \n")).toBe("123");
      expect(runner.normalizeOutput("  [0, 1]  ")).toBe("[0,1]");
    });
  });

  describe("ExperienceLevel mapping helpers", () => {
    it("should map and format experience levels accurately", () => {
      const mapped01 = mapExperienceLevel("0_1_YEARS");
      const mapped13 = mapExperienceLevel("1_3_YEARS");
      const mappedFresher = mapExperienceLevel("FRESHER");

      expect(formatExperienceLevel(mapped01)).toBe("0_1_YEARS");
      expect(formatExperienceLevel(mapped13)).toBe("1_3_YEARS");
      expect(formatExperienceLevel(mappedFresher)).toBe("FRESHER");
    });
  });

  describe("AppError hierarchy", () => {
    it("should construct typed HTTP errors with expected status codes", () => {
      expect(new ValidationError("bad").statusCode).toBe(400);
      expect(new UnauthorizedError().statusCode).toBe(401);
      expect(new ForbiddenError().statusCode).toBe(403);
      expect(new NotFoundError().statusCode).toBe(404);
      expect(new ConflictError("dup").statusCode).toBe(409);
      expect(new RateLimitError("slow", 60).statusCode).toBe(429);
      expect(new AppError(418, "TEAPOT", "I am a teapot").code).toBe("TEAPOT");
    });
  });

  describe("@sdp/shared Zod schemas", () => {
    it("should validate registerSchema and reject weak passwords", () => {
      const valid = registerSchema.safeParse({
        name: "Alice",
        email: "ALICE@Example.com",
        password: "Password1",
        targetRole: "Software Engineer",
        experienceLevel: ExperienceLevel.FRESHER,
      });
      expect(valid.success).toBe(true);
      if (valid.success) {
        expect(valid.data.email).toBe("alice@example.com");
      }

      const weak = registerSchema.safeParse({
        name: "Alice",
        email: "alice@example.com",
        password: "short",
        targetRole: "Software Engineer",
        experienceLevel: ExperienceLevel.FRESHER,
      });
      expect(weak.success).toBe(false);
    });

    it("should validate createSessionSchema bounds", () => {
      expect(
        createSessionSchema.safeParse({
          role: "Backend Engineer",
          type: InterviewType.TECHNICAL,
          difficulty: Difficulty.MEDIUM,
          questionCount: 5,
        }).success
      ).toBe(true);

      expect(
        createSessionSchema.safeParse({
          role: "Backend Engineer",
          type: InterviewType.TECHNICAL,
          difficulty: Difficulty.MEDIUM,
          questionCount: 2, // min is 5
        }).success
      ).toBe(false);
    });

    it("should validate submitAnswerSchema and runCodeSchema", () => {
      expect(
        submitAnswerSchema.safeParse({
          questionId: "550e8400-e29b-41d4-a716-446655440000",
          answerText: "Valid answer",
          timeTakenSeconds: 12,
        }).success
      ).toBe(true);

      expect(
        runCodeSchema.safeParse({
          language: CodingLanguage.PYTHON,
          code: "print('hello')",
        }).success
      ).toBe(true);
    });

    it("should validate createQuestionSchema minimum text length", () => {
      expect(
        createQuestionSchema.safeParse({
          text: "Too short",
          type: InterviewType.HR,
          role: "Software Engineer",
          difficulty: Difficulty.EASY,
        }).success
      ).toBe(false);
    });
  });
});
