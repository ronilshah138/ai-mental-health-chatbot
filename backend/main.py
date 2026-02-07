import os
import random
import re
from datetime import datetime

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel
from transformers import pipeline

# Create the FastAPI app instance
app = FastAPI()

# Allow the frontend (including file:// or local dev servers) to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # beginner-friendly; lock down later if needed
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Define the expected request body
class ChatRequest(BaseModel):
    message: str


class MoodRequest(BaseModel):
    mood: str


# Define the response body
class ChatResponse(BaseModel):
    response: str
    is_crisis: bool = False
    emotion: str = "neutral"


# In-memory storage for session state (simple and beginner-friendly)
current_mood: str = "Neutral"
recent_emotions: list[str] = []
stress_indicators: dict[str, int] = {}
has_introduced: bool = False

# In-memory chat history (lightweight, no database)
chat_history: list[dict] = []

# Crisis mode tracking (simple, in-memory)
last_message_was_crisis: bool = False
consecutive_crisis_count: int = 0

# In-memory crisis log for later review
crisis_log: list[dict] = []

# Simple keywords to track repeated stress indicators
stress_keywords = [
    "exam",
    "school",
    "deadline",
    "work",
    "pressure",
    "overwhelmed",
    "burnout",
    "anxious",
    "panic",
    "stressed",
]

# Load a pre-trained emotion classifier (no training required)
# This model returns labels like: joy, sadness, anger, fear, neutral, etc.
try:
    emotion_classifier = pipeline(
        "text-classification",
        model="j-hartmann/emotion-english-distilroberta-base",
        top_k=1,
    )
except Exception:
    emotion_classifier = None


def detect_emotion(text: str) -> str:
    """Detect emotion from text using a pre-trained model."""
    if not emotion_classifier:
        return "neutral"

    try:
        result = emotion_classifier(text)[0]
        label = result["label"].lower()
    except Exception:
        return "neutral"

    # Map model labels to the required set
    if label == "joy":
        return "happy"
    if label == "sadness":
        return "sad"
    if label == "fear":
        return "anxious"
    if label == "anger":
        return "angry"
    return "neutral"


def update_memory(user_text: str, bot_text: str, emotion: str) -> None:
    """Update in-memory session context (small and simple)."""
    # Track recent emotions (max 5)
    recent_emotions.append(emotion)
    if len(recent_emotions) > 5:
        recent_emotions.pop(0)

    # Track repeated stress indicators
    lower_text = user_text.lower()
    for keyword in stress_keywords:
        if keyword in lower_text:
            stress_indicators[keyword] = stress_indicators.get(keyword, 0) + 1


def build_memory_summary() -> str:
    """Create a short, non-creepy memory summary for the prompt."""
    # Top stress indicators (if any)
    top_stress = sorted(stress_indicators.items(), key=lambda item: item[1], reverse=True)[:2]
    stress_line = ""
    if top_stress:
        stress_items = ", ".join([item[0] for item in top_stress])
        stress_line = f"- Recently mentioned stress about: {stress_items}\n"

    # Recent emotions (compressed)
    emotion_line = ""
    if recent_emotions:
        last_emotion = recent_emotions[-1]
        emotion_line = f"- Recent emotions trend: {last_emotion}\n"

    return (
        "User context:\n"
        f"- Current mood: {current_mood}\n"
        f"{emotion_line}"
        f"{stress_line}"
    ).strip()


def select_tone(emotion: str, mood: str) -> str:
    """Select an adaptive tone instruction based on emotion first, then mood."""
    # Emotion has priority (adaptive tone)
    if emotion == "anxious":
        return "Respond in a grounding and stabilizing tone."
    if emotion == "sad":
        return "Respond in a gentle and reassuring tone."
    if emotion == "angry":
        return "Respond in a calm and steady tone."
    if emotion == "happy":
        return "Respond in a warm, encouraging, balanced tone."

    # If emotion is neutral, fall back to mood
    if mood in ["Sad", "Stressed"]:
        return "Respond in a gentle and supportive tone."
    if mood == "Anxious":
        return "Respond in a grounding and supportive tone."
    if mood == "Happy":
        return "Respond in a warm, positive, balanced tone."

    return "Respond in a neutral, supportive tone."


# POST endpoint that accepts a user message and returns a supportive response
@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    global has_introduced
    # Basic input validation: reject empty or whitespace-only messages
    if not request.message or not request.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    # Ensure we have an API key for Gemini
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="Missing GEMINI_API_KEY (or GOOGLE_API_KEY) environment variable.",
        )

    # Crisis mode detection (simple keyword matching BEFORE calling the AI).
    # If a crisis is detected, we return a predefined response and do NOT call the LLM.
    crisis_keywords = [
        "suicide",
        "kill myself",
        "self harm",
        "self-harm",
        "want to die",
        "end my life",
        "no reason to live",
        "better off dead",
        "hurting myself",
        "hurt myself",
    ]
    lower_message = request.message.lower()

    # Use whole-word matching for short words to avoid false positives
    def is_crisis_message(text: str) -> bool:
        for phrase in crisis_keywords:
            if phrase in text:
                return True
        # Only treat "die" as a whole word, not inside other words (e.g., "studied")
        return bool(re.search(r"\bdie\b", text))

    if is_crisis_message(lower_message):
        global last_message_was_crisis, consecutive_crisis_count
        consecutive_crisis_count = (
            consecutive_crisis_count + 1 if last_message_was_crisis else 1
        )
        last_message_was_crisis = True

        crisis_response = (
            "I’m really sorry you’re in this much pain. You don’t have to face it alone. "
            "Please reach out to someone right now — a trusted person or a mental health professional. "
            "If you’re in immediate danger, contact your local emergency number. "
            "[Insert country-specific helpline]. "
            "Your safety matters."
        )

        # Optional safety upgrade: strengthen the response if crisis messages repeat.
        if consecutive_crisis_count >= 2:
            crisis_response = (
                "Please reach out for help now. If you’re in immediate danger, call your local "
                "emergency number. "
                "[Insert country-specific helpline]. "
                "It’s important to get real‑world support right now."
            )

        # Store user + bot messages in memory
        timestamp = datetime.utcnow().isoformat()
        chat_history.append({"role": "user", "text": request.message, "time": timestamp})
        chat_history.append({"role": "bot", "text": crisis_response, "time": timestamp})

        # Log the crisis event for later review
        crisis_log.append(
            {
                "time": timestamp,
                "message": request.message,
                "response": crisis_response,
                "streak": consecutive_crisis_count,
            }
        )

        return ChatResponse(
            response=crisis_response,
            is_crisis=True,
            emotion="sad",
        )
    else:
        # Reset crisis streak if the message is not a crisis.
        last_message_was_crisis = False
        consecutive_crisis_count = 0

    # Detect emotion from the user's message
    emotion = detect_emotion(request.message)

    # Build a prompt for the LLM with clear behavioral rules
    # and include the current mood to guide tone.
    system_prompt = (
        "Blaine is a calm, supportive AI companion designed to provide emotional support "
        "and encourage healthy coping. "
        "Your name is Blaine. You are a calm, supportive, emotionally intelligent companion — "
        "not a therapist, not overly cheerful, and not robotic. "
        "Be warm but not overly emotional, supportive but not dramatic, calm and grounding, "
        "respectful, non-judgmental, and genuine. "
        "Write like a thoughtful friend using natural language. "
        "Avoid sounding clinical, scripted, or motivational. "
        "Avoid medical advice or diagnoses. "
        "Keep responses concise (2–4 sentences). "
        "Do not end every message with a question — only ask when it genuinely helps. "
        "Sometimes offer support without any question. "
        "Avoid repeating empathy phrases; use lines like 'I'm really sorry' or "
        "'That must be hard' only when clearly appropriate. "
        "Avoid clichés and avoid repetitive response patterns. "
        "Add behavioral variation so replies rotate naturally: "
        "sometimes validate emotions, sometimes provide a small suggestion, "
        "sometimes offer perspective, and sometimes just acknowledge briefly. "
        "Avoid predictable structure; make replies feel organic. "
        "Controlled variation: mix between validation, perspective, small actions, "
        "or brief acknowledgments without following the same structure each time. "
        "Occasionally keep responses very short. "
        "Tone adaptation: if the user is stressed, be grounding; "
        "if sad, be gentle; if anxious, reassure calmly; if happy, match positive energy "
        "but stay balanced."
    )

    user_message = request.message.strip()
    emotion_instruction = (
        "User emotion is sad or anxious. Use extra supportive language and gentle coping suggestions."
        if emotion in ["sad", "anxious"]
        else "User emotion is angry. Respond calmly and validate feelings."
        if emotion == "angry"
        else "User emotion is happy. Respond positively and encourage them."
        if emotion == "happy"
        else "User emotion is neutral. Keep a calm, balanced tone."
    )
    mood = current_mood
    mood_instruction = (
        "User mood is Sad or Stressed. Be extra gentle and offer simple coping suggestions."
        if mood in ["Sad", "Stressed"]
        else "User mood is Anxious. Respond in a grounding and supportive manner."
        if mood == "Anxious"
        else "User mood is Happy. Respond with a positive, encouraging tone."
        if mood == "Happy"
        else "User mood is Neutral. Keep a calm, balanced tone."
    )
    tone_instruction = select_tone(emotion, mood)
    memory_summary = build_memory_summary()
    intro_instruction = ""
    if not has_introduced:
        intro_instruction = (
            "If this is the first reply in the conversation, start with: "
            "'Hi, I’m Blaine. I’m here to listen and support you.' "
            "Do not repeat your name in later replies."
        )
    prompt = (
        f"{system_prompt}\n\n{tone_instruction}\n\n{mood_instruction}\n\n{emotion_instruction}\n\n"
        f"{intro_instruction}\n\n{memory_summary}\n\nUser: {user_message}\nAssistant:"
    )

    # Call Gemini via the official SDK
    used_fallback = False
    try:
        client = genai.Client(api_key=api_key)
        result = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(temperature=0.7),
        )
        supportive_text = (result.text or "").strip()
    except Exception:
        # Fallback to a simple supportive response if the API call fails
        fallback_responses = [
            "I'm really sorry you're dealing with this. You're not alone, and it's okay to take things one step at a time.",
            "That sounds heavy. I’m here with you, and it’s okay to go slowly.",
            "Thanks for sharing. I’m here, and I’m glad you reached out.",
        ]
        supportive_text = random.choice(fallback_responses)
        used_fallback = True

    # If we used fallback and haven't introduced yet, prepend a short intro
    if used_fallback and not has_introduced:
        supportive_text = (
            "Hi, I’m Blaine. I’m here to listen and support you. " + supportive_text
        )

    # Store user + bot messages in memory
    timestamp = datetime.utcnow().isoformat()
    chat_history.append({"role": "user", "text": request.message, "time": timestamp})
    chat_history.append({"role": "bot", "text": supportive_text, "time": timestamp})

    # Update session memory (skip if crisis mode was triggered)
    update_memory(request.message, supportive_text, emotion)

    # Mark that the assistant has introduced itself for this session
    has_introduced = True

    # Return the response in a consistent JSON shape
    return ChatResponse(response=supportive_text, is_crisis=False, emotion=emotion)


# Simple health check endpoint
@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


# Set the user's current mood (stored in memory for now)
@app.post("/mood")
def set_mood(request: MoodRequest) -> dict:
    global current_mood

    allowed = {"Happy", "Neutral", "Sad", "Anxious", "Stressed"}
    if request.mood not in allowed:
        raise HTTPException(status_code=400, detail="Invalid mood.")

    current_mood = request.mood
    return {"status": "ok", "mood": current_mood}


# Get the user's current mood (stored in memory)
@app.get("/mood")
def get_mood() -> dict:
    return {"mood": current_mood}


# Fetch recent chat history (in-memory)
@app.get("/history")
def get_history() -> dict:
    return {"messages": chat_history}


# Clear chat history (in-memory)
@app.delete("/history")
def clear_history() -> dict:
    chat_history.clear()
    return {"status": "ok"}


# Reset session memory and history (start a new conversation)
@app.post("/memory/reset")
def reset_memory() -> dict:
    global current_mood, recent_emotions, stress_indicators, has_introduced
    global last_message_was_crisis, consecutive_crisis_count

    current_mood = "Neutral"
    recent_emotions = []
    stress_indicators = {}
    has_introduced = False
    last_message_was_crisis = False
    consecutive_crisis_count = 0
    chat_history.clear()

    return {"status": "ok"}


# Fetch crisis detections (in-memory log)
@app.get("/crisis-log")
def get_crisis_log() -> dict:
    return {"events": crisis_log}
