import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { votes } from "@/db/schema";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { questionId, vote, sessionId } = body;

    if (!questionId || !vote || !sessionId) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    if (vote !== "like" && vote !== "dislike") {
      return NextResponse.json(
        { error: "Vote must be 'like' or 'dislike'" },
        { status: 400 }
      );
    }

    await db.insert(votes).values({
      questionId: Number(questionId),
      vote,
      sessionId,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Vote error:", error);
    return NextResponse.json(
      { error: "Failed to record vote" },
      { status: 500 }
    );
  }
}
