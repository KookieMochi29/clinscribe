# Transcribe after recording, then write the report with a second model

**Update, 2026-11-29:** the report model (Groq) is replaced by Sarvam. See 0004. Transcribing after recording with Nova-3 still stands.

Visits are mostly Hindi with some English, sometimes all English. We transcribe the finished recording with Deepgram Nova-3 (with speaker labels), then Groq `openai/gpt-oss-120b` turns the transcript into a structured English draft. There is no live transcript.

## Considered Options

- **Sarvam speech-to-text**: smaller free credit than Deepgram. The user chose Nova-3.
- **Gemini free tier, audio straight to report**: rejected because its terms say not to send personal or sensitive information to unpaid services and allow human review.

## Consequences

- Speaker labels are numbers, so the report model has to work out which speaker is the doctor.
- Hindi-English accuracy, especially for medicine names, is untested.
- Groq's published limits conflict (8K or 250K tokens per minute). If the account's limit is too low for a real visit, the report model has to be reconsidered.
- Gemini's terms also restrict use in clinical practice or for medical advice. Check the terms of any provider before real-world clinical use.
