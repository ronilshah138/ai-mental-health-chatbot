import { useEffect, useMemo, useRef, useState } from "react";
import blaineAvatar from "./assets/blaine-avatar.svg";

const API_BASE = "http://127.0.0.1:8000";
const CHAT_URL = `${API_BASE}/chat`;
const MOOD_URL = `${API_BASE}/mood`;
const HISTORY_URL = `${API_BASE}/history`;
const MEMORY_RESET_URL = `${API_BASE}/memory/reset`;

export default function App() {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [selectedMood, setSelectedMood] = useState(() => {
    return localStorage.getItem("mh_selected_mood") || "";
  });
  const [isMoodPanelOpen, setIsMoodPanelOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [screen, setScreen] = useState("welcome"); // welcome | mood | chat

  const chatEndRef = useRef(null);
  const hasHistory = useMemo(() => messages.length > 0, [messages.length]);

  useEffect(() => {
    async function loadHistory() {
      try {
        const response = await fetch(HISTORY_URL);
        if (!response.ok) return;
        const data = await response.json();
        const normalized = (data.messages || []).map((item) => ({
          id: crypto.randomUUID(),
          text: item.text,
          type: item.role === "user" ? "user" : "bot",
          time: new Date(item.time).toLocaleTimeString(),
          isTyping: false,
        }));
        setMessages(normalized);
      } catch {
        // If history fetch fails, just start empty.
      }
    }

    loadHistory();
  }, []);

  useEffect(() => {
    async function loadMood() {
      if (selectedMood) return;
      try {
        const response = await fetch(MOOD_URL);
        if (!response.ok) return;
        const data = await response.json();
        if (data?.mood) {
          setSelectedMood(data.mood);
        }
      } catch {
        // If mood fetch fails, user can still select manually.
      }
    }

    loadMood();
  }, [selectedMood]);

  useEffect(() => {
    if (selectedMood) {
      localStorage.setItem("mh_selected_mood", selectedMood);
    }
  }, [selectedMood]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function addMessage(text, type, options = {}) {
    const time = new Date().toLocaleTimeString();
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        text,
        type,
        time,
        isCrisis: options.isCrisis || false,
        isTyping: options.isTyping || false,
        fadeIn: options.fadeIn || false,
      },
    ]);
  }

  async function handleSend() {
    const trimmed = message.trim();
    if (!trimmed || isSending) return;

    addMessage(trimmed, "user");
    setMessage("");
    setIsSending(true);

    const typingId = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      {
        id: typingId,
        text: "...",
        type: "bot",
        time: new Date().toLocaleTimeString(),
        isTyping: true,
      },
    ]);

    try {
      const minDelay = 600;
      const maxDelay = 900;
      const waitMs = Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay;

      const [response] = await Promise.all([
        fetch(CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
        }),
        new Promise((resolve) => setTimeout(resolve, waitMs)),
      ]);

      if (!response.ok) {
        let detail = "Sorry, something went wrong on the server.";
        try {
          const errorData = await response.json();
          if (errorData?.detail) {
            detail = errorData.detail;
          }
        } catch {
          // Ignore JSON parse errors and use the default message.
        }

        const friendly =
          response.status === 400 && detail.toLowerCase().includes("message cannot be empty")
            ? "Please type a non-empty message."
            : `Server error: ${detail}`;

        setMessages((prev) =>
          prev.map((item) =>
            item.id === typingId ? { ...item, text: friendly, isTyping: false } : item
          )
        );
        return;
      }

      const data = await response.json();
      setMessages((prev) =>
        prev.map((item) =>
          item.id === typingId
            ? {
                ...item,
                text: data.response || "I'm here with you.",
                isTyping: false,
                isCrisis: Boolean(data.is_crisis),
                fadeIn: true,
              }
            : item
        )
      );

      if (data.is_crisis) {
        addMessage(
          "If you might hurt yourself, please reach out now. In the U.S., call or text 988. If you're outside the U.S., contact your local emergency number or a trusted person.",
          "crisis"
        );
      }
    } catch {
      setMessages((prev) =>
        prev.map((item) =>
          item.id === typingId
            ? { ...item, text: "Sorry, I couldn't reach the server.", isTyping: false, fadeIn: true }
            : item
        )
      );
    } finally {
      setIsSending(false);
    }
  }

  function handleClear() {
    setMessages([]);
    fetch(HISTORY_URL, { method: "DELETE" }).catch(() => {});
  }

  async function handleNewConversation() {
    setMessages([]);
    setSelectedMood("");
    setIsMoodPanelOpen(false);
    localStorage.removeItem("mh_selected_mood");
    try {
      await fetch(MEMORY_RESET_URL, { method: "POST" });
    } catch {
      // If reset fails, the UI still clears locally.
    }
    goTo("mood");
  }

  // Send the mood to the backend and update UI without reloading
  async function handleMoodSelect(mood) {
    setSelectedMood(mood);
    setIsMoodPanelOpen(false);
    try {
      await fetch(MOOD_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mood }),
      });
    } catch {
      // If the request fails, we still allow chatting locally.
    }
  }

  const moodOptions = [
    { label: "😊 Happy", value: "Happy" },
    { label: "😐 Neutral", value: "Neutral" },
    { label: "😔 Sad", value: "Sad" },
    { label: "😟 Anxious", value: "Anxious" },
    { label: "😡 Stressed", value: "Stressed" },
  ];

  const moodEmoji = {
    Happy: "😊",
    Neutral: "😐",
    Sad: "😔",
    Anxious: "😟",
    Stressed: "😡",
  };

  function goTo(nextScreen) {
    setScreen(nextScreen);
  }

  return (
    <div className="min-h-screen grid place-items-center p-6 bg-gradient-to-br from-[#DCE9FF] to-[#F1F6FF]">
      {screen === "welcome" ? (
        <main className="w-full max-w-[600px] bg-[#F9FBFF]/90 border border-border rounded-[20px] shadow-soft px-8 py-10 sm:px-6 sm:py-8 animate-[fade-in_500ms_ease-out] relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-bronze/40 via-bronze to-bronze/40"></div>
          <div className="flex flex-col items-center text-center gap-6">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primaryBlue to-[#D7E6FF] shadow-[0_10px_24px_rgba(156,189,235,0.35)] flex items-center justify-center ring-1 ring-bronze/40">
              <img src={blaineAvatar} alt="Blaine logo" className="w-10 h-10" />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-3xl text-ink">Blaine</h1>
              <p className="text-muted text-base">Your safe space to talk.</p>
            </div>
            <p className="text-[0.98rem] text-[#4b5f75] leading-relaxed max-w-[480px]">
              Blaine is here to listen, support, and guide you through difficult
              moments — one conversation at a time.
            </p>
            <button
              type="button"
              onClick={() => goTo("mood")}
              className="mt-2 w-full max-w-[320px] px-6 py-3 rounded-full bg-primaryBlue text-ink font-semibold shadow-[0_10px_20px_rgba(156,189,235,0.35)] hover:bg-[#8FB1E2] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(156,189,235,0.45)] transition"
            >
              Start Conversation
            </button>
            <p className="text-[0.8rem] text-muted mt-2">
              Blaine provides emotional support but is not a replacement for
              professional mental health care.
            </p>
          </div>
        </main>
      ) : screen === "mood" ? (
        <main className="w-full max-w-[620px] bg-[#F9FBFF]/90 border border-border rounded-[20px] shadow-soft px-8 py-10 sm:px-6 sm:py-8 animate-[fade-in_500ms_ease-out] relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-bronze/40 via-bronze to-bronze/40"></div>
          <div className="flex flex-col gap-6">
            <div className="text-center space-y-2">
              <h1 className="font-serif text-2xl text-ink">How are you feeling right now?</h1>
              <p className="text-muted text-[0.95rem]">
                Your mood helps Blaine support you better.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">
              {moodOptions.map((option) => {
                const isSelected = selectedMood === option.value;
                return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => handleMoodSelect(option.value)}
                      className={`text-left px-4 py-3 rounded-[16px] transition ${
                        isSelected
                        ? "bg-userBubble shadow-[0_8px_18px_rgba(156,189,235,0.22)]"
                        : "bg-[#F9FBFF] hover:-translate-y-0.5"
                    }`}
                  >
                    <div className="text-lg">{option.label}</div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => goTo("chat")}
              disabled={!selectedMood}
              className="w-full mt-2 px-6 py-3 rounded-full bg-primaryBlue text-ink font-semibold shadow-[0_10px_20px_rgba(156,189,235,0.35)] hover:bg-[#8FB1E2] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(156,189,235,0.45)] transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Continue to Chat
            </button>
            <p className="text-[0.85rem] text-muted text-center">
              You can change your mood anytime.
            </p>
          </div>
        </main>
      ) : (
        <main className="w-full max-w-[700px] bg-[#F9FBFF]/85 backdrop-blur-sm border border-border/80 rounded-[20px] shadow-soft overflow-hidden animate-[float-in_500ms_ease-out] relative">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-bronze/40 via-bronze to-bronze/40"></div>
        <header className="px-7 py-6 border-b border-border flex gap-4 items-center bg-[#F4F8FF]">
          <img
            src={blaineAvatar}
            alt="Blaine avatar"
            className="w-11 h-11"
          />
          <div>
            <h1 className="font-serif text-[1.45rem]">Blaine — Mental Health Support Assistant</h1>
            <p className="text-muted text-[0.95rem]">A safe space to talk.</p>
            {selectedMood && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[0.85rem] bg-userBubble border border-bronze/40">
                  Current Mood: {moodEmoji[selectedMood]} {selectedMood}
                </div>
                <button
                  type="button"
                  className="border border-bronze/40 text-ink text-[0.85rem] px-3 py-1 rounded-full hover:bg-[#F3F6FB] transition"
                  onClick={() => setIsMoodPanelOpen((open) => !open)}
                >
                  Change Mood
                </button>
              </div>
            )}
          </div>
        </header>

        <section className="px-7 py-4 grid gap-2 border-b border-border bg-panel">
          <div>
            <div className="text-[0.8rem] uppercase tracking-[0.08em] text-muted">
              Today’s Session
            </div>
            <div className="font-semibold text-[1.05rem]">Gentle Check‑In</div>
          </div>
          <div className="bg-[#eef6ff] border border-[#d6e6ff] rounded-[14px] px-3 py-2 text-[#36506a] text-[0.92rem]">
            Try a slow breath: inhale 4 seconds, exhale 6 seconds.
          </div>
        </section>

        {!selectedMood ? (
          <section className="px-7 py-8 grid gap-4">
            <h2 className="text-[1.1rem] font-semibold">How are you feeling right now?</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">
              {moodOptions.map((option) => (
                <button
                  key={option.value}
                  className="text-left px-4 py-3 rounded-[14px] border border-border bg-[#f7f9fc] text-ink text-[1rem] hover:translate-y-[-1px] transition"
                  type="button"
                  onClick={() => handleMoodSelect(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>
        ) : (
        <section className="px-7 py-6 grid gap-3 min-h-[320px] max-h-[55vh] overflow-y-auto scroll-smooth bg-white" aria-live="polite">
          {isMoodPanelOpen && (
            <div className="p-4 rounded-[16px] border border-border bg-[#F4F8FF] grid gap-3">
              <div className="font-semibold">Change your mood</div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">
                {moodOptions.map((option) => (
                  <button
                    key={option.value}
                    className="text-left px-4 py-3 rounded-[14px] border border-border bg-[#F4F8FF] text-ink text-[1rem] hover:translate-y-[-1px] transition"
                    type="button"
                    onClick={() => handleMoodSelect(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!hasHistory && (
            <div className="max-w-[80%]">
              <div className="text-[0.75rem] text-muted mb-1">Blaine</div>
              <div className="rounded-[18px] px-4 py-3 shadow-[0_6px_16px_rgba(17,33,52,0.08)] bg-botBubble border border-border">
                Hi. How are you feeling today?
                <span className="block mt-1.5 text-[0.75rem] text-muted">
                  {new Date().toLocaleTimeString()}
                </span>
              </div>
            </div>
          )}

          {messages.map((item) => (
            <div key={item.id} className={`max-w-[80%] ${item.type === "user" ? "ml-auto" : ""}`}>
              {item.type !== "user" && (
                <div className="text-[0.75rem] text-muted mb-1">Blaine</div>
              )}
              <div
                className={`rounded-[18px] px-4 py-3 shadow-[0_6px_16px_rgba(17,33,52,0.08)] ${
                  item.type === "user"
                    ? "bg-userBubble border border-border"
                    : item.type === "crisis"
                    ? "bg-[#F7EDEE] border border-[#E6C9BF]"
                    : "bg-botBubble border border-border"
                } ${item.fadeIn ? "animate-[message-in_260ms_ease-out]" : ""}`}
              >
                {item.isTyping ? (
                <span className="inline-flex gap-1.5 items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8fa3b8] opacity-60 animate-[dot-bounce_1.2s_infinite_ease-in-out]"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8fa3b8] opacity-60 animate-[dot-bounce_1.2s_infinite_ease-in-out] [animation-delay:200ms]"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8fa3b8] opacity-60 animate-[dot-bounce_1.2s_infinite_ease-in-out] [animation-delay:400ms]"></span>
                </span>
                ) : (
                  item.text
                )}
                <span className="block mt-1.5 text-[0.75rem] text-muted">{item.time}</span>
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </section>
        )}

        <section className="px-7 py-4 grid gap-2 border-y border-border bg-panel">
          <div className="font-semibold">About</div>
          <div className="text-muted text-[0.85rem]">
            This is a demo chatbot for supportive conversation. It is not a substitute
            for professional care.
          </div>
        </section>

        <section className="px-7 py-6 grid gap-3 bg-white">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 sm:grid-cols-1">
            <input
              id="messageInput"
              type="text"
              placeholder="Type your message..."
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") handleSend();
              }}
              autoComplete="off"
              disabled={!selectedMood}
              className="w-full px-4 py-3 rounded-[14px] border border-border bg-[#F4F8FF] text-ink text-[1rem] focus:outline-none focus:border-primaryBlue focus:ring-4 focus:ring-[#9CBDEB]/30 transition"
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={!selectedMood || !message.trim() || isSending}
              aria-label="Send message"
              className="px-4 py-3 rounded-[12px] bg-primaryBlue text-ink font-semibold inline-flex items-center gap-2 hover:bg-[#8FB1E2] hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(156,189,235,0.25)] transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span className="text-[0.9rem]" aria-hidden="true">➤</span>
              Send
            </button>
            <button
              type="button"
              className="px-4 py-3 rounded-[12px] border border-bronze/40 text-ink hover:bg-[#F3F6FB] transition"
              onClick={handleNewConversation}
            >
              Start New Conversation
            </button>
            <button
              type="button"
              className="px-4 py-3 rounded-[12px] border border-bronze/40 text-ink hover:bg-[#F3F6FB] transition"
              onClick={handleClear}
            >
              Clear
            </button>
          </div>
          <div className="text-muted text-[0.85rem]">Backend: {API_BASE}</div>
        </section>
      </main>
      )}
    </div>
  );
}
