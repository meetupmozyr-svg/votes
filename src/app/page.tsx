"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { questions } from "@/data/questions";
import type { QACard } from "@/data/questions";

type Screen = "welcome" | "voting" | "done" | "results";

interface ResultItem {
  id: number;
  category: string;
  question: string;
  answer: string;
  likes: number;
  dislikes: number;
  total: number;
  approval: number;
}

function generateSessionId() {
  return "s_" + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
}

function getSessionId(): string {
  if (typeof window === "undefined") return "";
  let sid = localStorage.getItem("vote_session_id");
  if (!sid) {
    sid = generateSessionId();
    localStorage.setItem("vote_session_id", sid);
  }
  return sid;
}

// Shuffle array deterministically per session
function shuffleArray<T>(arr: T[], seed: string): T[] {
  const copy = [...arr];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  for (let i = copy.length - 1; i > 0; i--) {
    hash = ((hash << 5) - hash + i) | 0;
    const j = Math.abs(hash) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("welcome");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [shuffledQuestions, setShuffledQuestions] = useState<QACard[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [swipeDir, setSwipeDir] = useState<"left" | "right" | null>(null);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [totalVoters, setTotalVoters] = useState(0);
  const [loadingResults, setLoadingResults] = useState(false);
  const [votedIds, setVotedIds] = useState<Set<number>>(new Set());

  // Touch/drag state
  const cardRef = useRef<HTMLDivElement>(null);
  const dragStartX = useRef(0);
  const dragCurrentX = useRef(0);
  const isDragging = useRef(false);
  const [dragOffset, setDragOffset] = useState(0);

  useEffect(() => {
    const sid = getSessionId();
    setSessionId(sid);
    setShuffledQuestions(shuffleArray(questions, sid));
  }, []);

  const currentCard = shuffledQuestions[currentIndex] || null;

  const submitVote = useCallback(
    async (questionId: number, vote: "like" | "dislike") => {
      if (votedIds.has(questionId)) return;
      try {
        await fetch("/api/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId, vote, sessionId }),
        });
        setVotedIds((prev) => new Set(prev).add(questionId));
      } catch (e) {
        console.error("Failed to submit vote", e);
      }
    },
    [sessionId, votedIds]
  );

  const handleVote = useCallback(
    (vote: "like" | "dislike") => {
      if (!currentCard) return;
      if (votedIds.has(currentCard.id)) return;

      setSwipeDir(vote === "like" ? "right" : "left");
      submitVote(currentCard.id, vote);

      setTimeout(() => {
        setSwipeDir(null);
        setFlipped(false);
        setDragOffset(0);
        if (currentIndex + 1 >= shuffledQuestions.length) {
          setScreen("done");
        } else {
          setCurrentIndex((i) => i + 1);
        }
      }, 400);
    },
    [currentCard, currentIndex, shuffledQuestions.length, submitVote, votedIds]
  );

  const fetchResults = async () => {
    setLoadingResults(true);
    try {
      const res = await fetch("/api/results");
      const data = await res.json();
      setResults(data.questions || []);
      setTotalVoters(data.totalVoters || 0);
    } catch (e) {
      console.error("Failed to fetch results", e);
    }
    setLoadingResults(false);
  };

  // Touch handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    isDragging.current = true;
    dragStartX.current = e.touches[0].clientX;
    dragCurrentX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
    dragCurrentX.current = e.touches[0].clientX;
    const offset = dragCurrentX.current - dragStartX.current;
    setDragOffset(offset);
  };

  const handleTouchEnd = () => {
    if (!isDragging.current) return;
    isDragging.current = false;
    const offset = dragCurrentX.current - dragStartX.current;
    if (Math.abs(offset) > 80) {
      handleVote(offset > 0 ? "like" : "dislike");
    } else {
      setDragOffset(0);
    }
  };

  // Mouse drag handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    dragStartX.current = e.clientX;
    dragCurrentX.current = e.clientX;
    e.preventDefault();
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging.current) return;
      dragCurrentX.current = e.clientX;
      const offset = dragCurrentX.current - dragStartX.current;
      setDragOffset(offset);
    },
    []
  );

  const handleMouseUp = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    const offset = dragCurrentX.current - dragStartX.current;
    if (Math.abs(offset) > 80) {
      handleVote(offset > 0 ? "like" : "dislike");
    } else {
      setDragOffset(0);
    }
  }, [handleVote]);

  useEffect(() => {
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp]);

  // Keyboard support
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (screen !== "voting") return;
      if (e.key === "ArrowLeft") handleVote("dislike");
      if (e.key === "ArrowRight") handleVote("like");
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [screen, handleVote]);

  const cardRotation = swipeDir
    ? swipeDir === "right"
      ? 20
      : -20
    : dragOffset * 0.15;
  const cardTranslateX = swipeDir
    ? swipeDir === "right"
      ? 600
      : -600
    : dragOffset;

  const dragOverlayOpacity = Math.min(Math.abs(dragOffset) / 120, 1);

  // Reset session to vote again
  const resetSession = () => {
    localStorage.removeItem("vote_session_id");
    const newSid = generateSessionId();
    localStorage.setItem("vote_session_id", newSid);
    setSessionId(newSid);
    setShuffledQuestions(shuffleArray(questions, newSid));
    setCurrentIndex(0);
    setFlipped(false);
    setSwipeDir(null);
    setDragOffset(0);
    setVotedIds(new Set());
    setScreen("voting");
  };

  // ==================== WELCOME SCREEN ====================
  if (screen === "welcome") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-600 via-indigo-700 to-blue-800 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white/95 backdrop-blur rounded-3xl shadow-2xl p-8 text-center">
          <div className="text-6xl mb-4">🎴</div>
          <h1 className="text-3xl font-bold text-gray-800 mb-3">
            Голосование Q&A
          </h1>
          <p className="text-gray-600 mb-6 text-lg">
            Оцените ответы на вопросы преподавателей!
          </p>

          <div className="bg-indigo-50 rounded-2xl p-5 mb-6 text-left space-y-3">
            <h2 className="font-semibold text-indigo-800 text-lg mb-2">
              📋 Как это работает:
            </h2>
            <div className="flex items-start gap-3">
              <span className="text-2xl">👆</span>
              <p className="text-gray-700 text-sm">
                <strong>Нажмите на карточку</strong> — она перевернётся и покажет ответ
              </p>
            </div>
            <div className="flex items-start gap-3">
              <span className="text-2xl">👉</span>
              <p className="text-gray-700 text-sm">
                <strong>Свайп вправо или кнопка 👍</strong> — ответ хороший, понравился
              </p>
            </div>
            <div className="flex items-start gap-3">
              <span className="text-2xl">👈</span>
              <p className="text-gray-700 text-sm">
                <strong>Свайп влево или кнопка 👎</strong> — ответ не устраивает
              </p>
            </div>
            <div className="flex items-start gap-3">
              <span className="text-2xl">⌨️</span>
              <p className="text-gray-700 text-sm">
                Можно использовать <strong>стрелки ← →</strong> на клавиатуре и <strong>пробел</strong> для переворота
              </p>
            </div>
          </div>

          <p className="text-gray-500 text-sm mb-6">
            Всего {questions.length} карточек. Ваши голоса анонимны.
          </p>

          <div className="flex flex-col gap-3">
            <button
              onClick={() => setScreen("voting")}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 px-8 rounded-xl text-lg transition-all transform hover:scale-105 active:scale-95 shadow-lg cursor-pointer"
            >
              🚀 Начать голосование
            </button>
            <button
              onClick={() => {
                fetchResults();
                setScreen("results");
              }}
              className="bg-white hover:bg-gray-50 text-indigo-600 font-semibold py-3 px-8 rounded-xl border-2 border-indigo-200 transition-all cursor-pointer"
            >
              📊 Посмотреть результаты
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== RESULTS SCREEN ====================
  if (screen === "results") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-600 via-indigo-700 to-blue-800 p-4">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-6 pt-6">
            <h1 className="text-3xl font-bold text-white mb-2">📊 Результаты</h1>
            <p className="text-indigo-200">
              Всего проголосовало: <strong className="text-white">{totalVoters}</strong> человек(а)
            </p>
          </div>

          {loadingResults ? (
            <div className="text-center text-white text-xl py-20">
              <div className="animate-spin text-4xl mb-4">⏳</div>
              Загрузка результатов...
            </div>
          ) : results.length === 0 || results.every((r) => r.total === 0) ? (
            <div className="bg-white/95 rounded-2xl p-8 text-center">
              <div className="text-5xl mb-4">🗳️</div>
              <p className="text-gray-600 text-lg">
                Пока нет голосов. Будьте первым!
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((r, idx) => (
                <div
                  key={r.id}
                  className="bg-white/95 backdrop-blur rounded-xl p-4 shadow-lg"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center font-bold text-white text-sm ${
                        idx === 0
                          ? "bg-yellow-500"
                          : idx === 1
                          ? "bg-gray-400"
                          : idx === 2
                          ? "bg-amber-700"
                          : "bg-indigo-400"
                      }`}
                    >
                      #{idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="inline-block text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 mb-1">
                        {r.category}
                      </span>
                      <p className="font-semibold text-gray-800 text-sm mb-1">
                        {r.question}
                      </p>
                      <p className="text-gray-500 text-xs mb-2 line-clamp-2">
                        {r.answer}
                      </p>
                      <div className="flex items-center gap-4 text-sm">
                        <span className="text-green-600 font-medium">
                          👍 {r.likes}
                        </span>
                        <span className="text-red-500 font-medium">
                          👎 {r.dislikes}
                        </span>
                        <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${r.approval}%`,
                              backgroundColor:
                                r.approval >= 70
                                  ? "#22c55e"
                                  : r.approval >= 40
                                  ? "#eab308"
                                  : "#ef4444",
                            }}
                          />
                        </div>
                        <span
                          className={`font-bold text-sm ${
                            r.approval >= 70
                              ? "text-green-600"
                              : r.approval >= 40
                              ? "text-yellow-600"
                              : "text-red-500"
                          }`}
                        >
                          {r.approval}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="text-center mt-6 pb-8">
            <button
              onClick={() => setScreen("welcome")}
              className="bg-white/20 hover:bg-white/30 text-white font-semibold py-3 px-6 rounded-xl transition-all cursor-pointer"
            >
              ← Назад
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== DONE SCREEN ====================
  if (screen === "done") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-600 via-indigo-700 to-blue-800 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white/95 backdrop-blur rounded-3xl shadow-2xl p-8 text-center">
          <div className="text-6xl mb-4">🎉</div>
          <h1 className="text-3xl font-bold text-gray-800 mb-3">Готово!</h1>
          <p className="text-gray-600 mb-6 text-lg">
            Спасибо за ваши голоса! Вы оценили все {questions.length} карточек.
          </p>
          <div className="flex flex-col gap-3">
            <button
              onClick={() => {
                fetchResults();
                setScreen("results");
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 px-8 rounded-xl text-lg transition-all transform hover:scale-105 active:scale-95 shadow-lg cursor-pointer"
            >
              📊 Посмотреть результаты
            </button>
            <button
              onClick={resetSession}
              className="bg-white hover:bg-gray-50 text-indigo-600 font-semibold py-3 px-8 rounded-xl border-2 border-indigo-200 transition-all cursor-pointer"
            >
              🔄 Проголосовать ещё раз
            </button>
            <button
              onClick={() => setScreen("welcome")}
              className="text-gray-500 hover:text-gray-700 transition-all cursor-pointer"
            >
              ← На главную
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== VOTING SCREEN ====================
  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-600 via-indigo-700 to-blue-800 flex flex-col items-center justify-center p-4 select-none">
      {/* Progress bar */}
      <div className="w-full max-w-md mb-4">
        <div className="flex justify-between text-white/80 text-sm mb-1">
          <span>
            Карточка {currentIndex + 1} из {shuffledQuestions.length}
          </span>
          <span>
            {Math.round(((currentIndex) / shuffledQuestions.length) * 100)}%
          </span>
        </div>
        <div className="h-2 bg-white/20 rounded-full overflow-hidden">
          <div
            className="h-full bg-white/80 rounded-full transition-all duration-300"
            style={{
              width: `${(currentIndex / shuffledQuestions.length) * 100}%`,
            }}
          />
        </div>
      </div>

      {/* Card */}
      {currentCard && (
        <div
          className="relative w-full max-w-md"
          style={{ perspective: "1200px", minHeight: "380px" }}
        >
          <div
            ref={cardRef}
            className="w-full cursor-grab active:cursor-grabbing"
            style={{
              transform: `translateX(${cardTranslateX}px) rotate(${cardRotation}deg)`,
              transition:
                swipeDir || !isDragging.current
                  ? "transform 0.4s cubic-bezier(.4,0,.2,1)"
                  : "none",
              minHeight: "380px",
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMouseDown={handleMouseDown}
          >
            {/* Swipe overlays */}
            {dragOffset > 20 && !swipeDir && (
              <div
                className="absolute top-6 left-6 z-20 bg-green-500 text-white font-bold text-2xl px-4 py-2 rounded-xl border-4 border-green-600 rotate-[-15deg]"
                style={{ opacity: dragOverlayOpacity }}
              >
                👍 НРАВИТСЯ
              </div>
            )}
            {dragOffset < -20 && !swipeDir && (
              <div
                className="absolute top-6 right-6 z-20 bg-red-500 text-white font-bold text-2xl px-4 py-2 rounded-xl border-4 border-red-600 rotate-[15deg]"
                style={{ opacity: dragOverlayOpacity }}
              >
                НЕ ОК 👎
              </div>
            )}

            {/* Flip container */}
            <div
              className="relative w-full"
              style={{
                transformStyle: "preserve-3d",
                transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
                transition: "transform 0.6s cubic-bezier(.4,0,.2,1)",
                minHeight: "380px",
              }}
              onClick={(e) => {
                // Only flip if not dragging
                const movedDistance = Math.abs(
                  dragCurrentX.current - dragStartX.current
                );
                if (movedDistance < 10) {
                  setFlipped((f) => !f);
                }
              }}
            >
              {/* Front - Question */}
              <div
                className="absolute inset-0 rounded-2xl bg-white shadow-2xl p-6 flex flex-col"
                style={{ backfaceVisibility: "hidden" }}
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-block text-xs font-medium px-3 py-1 rounded-full bg-indigo-100 text-indigo-700">
                    {currentCard.category}
                  </span>
                  <span className="text-sm text-gray-400">
                    #{currentCard.id}
                  </span>
                </div>

                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center">
                    <div className="text-4xl mb-4">❓</div>
                    <h2 className="text-xl font-bold text-gray-800 leading-relaxed">
                      {currentCard.question}
                    </h2>
                  </div>
                </div>

                <div className="text-center text-gray-400 text-sm mt-4 animate-pulse">
                  👆 Нажмите, чтобы увидеть ответ
                </div>
              </div>

              {/* Back - Answer */}
              <div
                className="absolute inset-0 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-2xl p-6 flex flex-col text-white"
                style={{
                  backfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-block text-xs font-medium px-3 py-1 rounded-full bg-white/20 text-white">
                    {currentCard.category}
                  </span>
                  <span className="text-sm text-white/60">
                    #{currentCard.id}
                  </span>
                </div>

                <div className="flex-1 flex items-center">
                  <div>
                    <div className="text-2xl mb-3">💬</div>
                    <p className="text-white/95 leading-relaxed text-sm">
                      {currentCard.answer}
                    </p>
                  </div>
                </div>

                <div className="text-center text-white/50 text-sm mt-4">
                  ← Свайпните или нажмите кнопки →
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Vote buttons */}
      <div className="flex items-center gap-6 mt-6">
        <button
          onClick={() => handleVote("dislike")}
          className="w-16 h-16 rounded-full bg-white shadow-lg flex items-center justify-center text-3xl hover:bg-red-50 hover:shadow-xl transition-all transform hover:scale-110 active:scale-90 cursor-pointer border-2 border-red-200"
          title="Не нравится"
        >
          👎
        </button>

        <button
          onClick={() => setFlipped((f) => !f)}
          className="w-12 h-12 rounded-full bg-white/20 text-white flex items-center justify-center text-xl hover:bg-white/30 transition-all cursor-pointer"
          title="Перевернуть"
        >
          🔄
        </button>

        <button
          onClick={() => handleVote("like")}
          className="w-16 h-16 rounded-full bg-white shadow-lg flex items-center justify-center text-3xl hover:bg-green-50 hover:shadow-xl transition-all transform hover:scale-110 active:scale-90 cursor-pointer border-2 border-green-200"
          title="Нравится"
        >
          👍
        </button>
      </div>

      {/* Navigation */}
      <div className="mt-6 flex gap-4">
        <button
          onClick={() => {
            fetchResults();
            setScreen("results");
          }}
          className="text-white/60 hover:text-white text-sm transition-all cursor-pointer"
        >
          📊 Результаты
        </button>
        <button
          onClick={() => setScreen("welcome")}
          className="text-white/60 hover:text-white text-sm transition-all cursor-pointer"
        >
          ← Назад
        </button>
      </div>
    </div>
  );
}
