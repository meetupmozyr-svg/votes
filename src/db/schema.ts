import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";

export const votes = pgTable("votes", {
  id: serial("id").primaryKey(),
  questionId: integer("question_id").notNull(),
  vote: text("vote").notNull(), // 'like' or 'dislike'
  sessionId: text("session_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
