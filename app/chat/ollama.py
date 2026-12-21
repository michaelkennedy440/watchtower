"""Minimal client for a local Ollama server. Local only: nothing leaves the machine."""
import httpx


class OllamaError(RuntimeError):
    pass


class OllamaClient:
    def __init__(self, base_url: str, model: str, timeout: float = 120.0):
        self.base_url, self.model, self.timeout = base_url.rstrip("/"), model, timeout

    def chat(self, messages: list[dict]) -> str:
        try:
            r = httpx.post(
                f"{self.base_url}/api/chat", timeout=self.timeout,
                json={"model": self.model, "messages": messages, "stream": False, "options": {"temperature": 0.2}},
            )
            r.raise_for_status()
            return r.json()["message"]["content"].strip()
        except (httpx.HTTPError, KeyError, ValueError) as e:
            raise OllamaError(f"Ollama at {self.base_url} ({self.model}) failed: {e}") from e
