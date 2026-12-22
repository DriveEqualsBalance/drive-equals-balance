# Theory test question bank

One file per topic (`<topic id>.json`), each a list of questions:

```json
{ "id": "alt-001", "topic": "alertness", "q": "…", "a": ["right answer", "wrong", "wrong", "wrong"],
  "why": "…", "src": "The Highway Code, rule 126", "sign": "optional-image.png" }
```

- The right answer is always first; the test shuffles the options for each attempt.
- Written in our own words from the Highway Code, Know Your Traffic Signs and Riding: the essential
  skills. Never copy DVSA revision questions or other revision sites.
- `sign` is a file in `public/theory/signs/` (GOV.UK traffic sign images, Crown copyright).
- Each topic needs 20 to 40 questions (`go test ./internal/theory/` checks).
- `go run . seed-theory` loads the bank into `theory_questions` (the API build runs it).
