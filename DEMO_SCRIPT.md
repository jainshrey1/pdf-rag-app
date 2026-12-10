# ViralLens demo script

Use a fresh browser profile so the recording contains only the app. The take-home brief is already in the project folder and can be used as the demo PDF.

## 60-second walkthrough

1. Create a demo account and upload ViralLens_Take-Home__Chat_With_Your_Documents.pdf.
2. Ask: “Which stack does the brief require?”
3. Open the page citation and pause on the source passage.
4. Ask: “Does the brief require a PostgreSQL database?” Show the abstention and explain that search did not find enough matching text to support an answer.
5. Close on the Evidence reader note.

## Decision to defend

Keep answers extractive and show the exact page before adding generated prose. That choice makes it possible to inspect each supported statement and keeps the app honest when retrieval is weak. The cost is that search can miss differently worded passages; the response and README state that limit.
