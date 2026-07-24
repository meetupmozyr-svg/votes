import { NextResponse } from "next/server";
import { db } from "@/db";
import { votes } from "@/db/schema";
import { sql } from "drizzle-orm";
import { questions } from "@/data/questions";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const results = await db
      .select({
        questionId: votes.questionId,
        vote: votes.vote,
        count: sql<number>`count(*)::int`,
      })
      .from(votes)
      .groupBy(votes.questionId, votes.vote);

    const totalVoters = await db
      .select({
        count: sql<number>`count(distinct ${votes.sessionId})::int`,
      })
      .from(votes);

    // Build a map of questionId -> { likes, dislikes }
    const voteMap: Record<number, { likes: number; dislikes: number }> = {};

    for (const row of results) {
      if (!voteMap[row.questionId]) {
        voteMap[row.questionId] = { likes: 0, dislikes: 0 };
      }
      if (row.vote === "like") {
        voteMap[row.questionId].likes = row.count;
      } else {
        voteMap[row.questionId].dislikes = row.count;
      }
    }

    const questionResults = questions.map((q) => {
      const v = voteMap[q.id] || { likes: 0, dislikes: 0 };
      const total = v.likes + v.dislikes;
      return {
        id: q.id,
        category: q.category,
        question: q.question,
        answer: q.answer,
        likes: v.likes,
        dislikes: v.dislikes,
        total,
        approval: total > 0 ? Math.round((v.likes / total) * 100) : 0,
      };
    });

    // Sort by approval rate descending, then by total votes descending
    questionResults.sort((a, b) => {
      if (b.approval !== a.approval) return b.approval - a.approval;
      return b.total - a.total;
    });

    return NextResponse.json({
      questions: questionResults,
      totalVoters: totalVoters[0]?.count || 0,
    });
  } catch (error) {
    console.error("Results error:", error);
    return NextResponse.json(
      { error: "Failed to fetch results" },
      { status: 500 }
    );
  }
}
