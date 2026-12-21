from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.chat.grounding import SYSTEM_PROMPT, build_context
from app.chat.ollama import OllamaError

router = APIRouter(prefix="/chat", tags=["assistant"])

MAX_TURNS = 10
MAX_CHARS = 2000


class ChatMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(max_length=MAX_CHARS)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=40)


class ChatReply(BaseModel):
    answer: str
    model: str
    grounded_in: list[str]  # record identifiers placed in the model's context
    notice: str = "Answers come from a local language model constrained to WATCHTOWER data. Verify against the Archive."


@router.post("", response_model=ChatReply)
def chat(body: ChatRequest, request: Request, db: Session = Depends(get_db)):
    """Question answering over the dataset by a local Ollama model, grounded only in retrieved facts and records."""
    if body.messages[-1].role != "user":
        raise HTTPException(422, "last message must be from the user")
    client = request.app.state.chat_client
    if client is None:
        raise HTTPException(503, "assistant is not configured")
    context, used = build_context(db, body.messages[-1].content)
    history = [m.model_dump() for m in body.messages[-MAX_TURNS:]]
    messages = [{"role": "system", "content": SYSTEM_PROMPT + "\n\n" + context}] + history
    try:
        answer = client.chat(messages)
    except OllamaError as e:
        raise HTTPException(503, f"The local model is unavailable. Is Ollama running? ({e})") from e
    return ChatReply(answer=answer, model=client.model, grounded_in=used)
