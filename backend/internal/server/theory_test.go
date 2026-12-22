package server

import (
	"strings"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/theory"
)

// Seeding loads the whole bank and removes questions that are no longer in it.
func TestSeedTheory(t *testing.T) {
	h := newHarness(t)
	bank, err := theory.Bank()
	if err != nil {
		t.Fatal(err)
	}
	h.exec(`INSERT INTO theory_questions (id, topic, prompt, options, explain, source, sign, alt, updated_at) VALUES ('old-001', 'signs', 'p', '["a","b","c","d"]', 'e', 's', '', '', now())`)
	n, err := h.s.SeedTheory(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if n != len(bank) {
		t.Fatalf("seeded %d, bank has %d", n, len(bank))
	}
	if got := h.count(`SELECT count(*) FROM theory_questions`); got != n {
		t.Fatalf("%d rows, want %d", got, n)
	}
	if h.count(`SELECT count(*) FROM theory_questions WHERE id = 'old-001'`) != 0 {
		t.Fatal("old question not deleted")
	}
	q := bank[0]
	if h.count(`SELECT count(*) FROM theory_questions WHERE id = $1 AND topic = $2 AND prompt = $3 AND options->>0 = $4`, q.ID, q.Topic, q.Prompt, q.Options[0]) != 1 {
		t.Fatalf("row for %s doesn't match the bank", q.ID)
	}
}

// theoryTest is a started test as the API returned it, plus the answer key read from the
// database (the API never sends it before finishing).
type theoryTest struct {
	id        string
	questions []string
	topics    map[string]string
	key       map[string]int
	body      map[string]any
}

func (h *harness) startTheory(tok string) theoryTest {
	h.t.Helper()
	r := h.do("POST", "/api/theory/attempts", tok, map[string]any{})
	h.expect(r, 201, "")
	tt := theoryTest{id: r.str("id"), topics: map[string]string{}, key: map[string]int{}, body: r.body}
	for _, q := range r.body["questions"].([]any) {
		m := q.(map[string]any)
		id := m["id"].(string)
		tt.questions = append(tt.questions, id)
		tt.topics[id] = m["topic"].(string)
	}
	rows, err := h.pool.Query(`SELECT q->>'id', (q->>'answer')::int FROM theory_attempts, jsonb_array_elements(questions) q WHERE id = $1`, tt.id)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var n int
		if err := rows.Scan(&id, &n); err != nil {
			h.t.Fatal(err)
		}
		tt.key[id] = n
	}
	return tt
}

func (h *harness) answerTheory(tok, attempt, question string, choice any, flagged bool) resp {
	h.t.Helper()
	return h.do("PUT", "/api/theory/attempts/"+attempt+"/answers/"+question, tok, map[string]any{"choice": choice, "flagged": flagged})
}

func TestTheoryStart(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	r := h.do("POST", "/api/theory/attempts", tok, map[string]any{})
	h.expect(r, 201, "")
	qs := r.body["questions"].([]any)
	if len(qs) != 50 {
		t.Fatalf("%d questions", len(qs))
	}
	if r.body["passMark"].(float64) != 43 {
		t.Fatalf("passMark %v", r.body["passMark"])
	}
	start, _ := time.Parse(time.RFC3339Nano, r.str("startedAt"))
	end, _ := time.Parse(time.RFC3339Nano, r.str("deadline"))
	if end.Sub(start) != 57*time.Minute {
		t.Fatalf("deadline - start = %v", end.Sub(start))
	}
	for _, leak := range []string{`"answer"`, `"explain"`, `"source"`, `"why"`} {
		if strings.Contains(r.Body.String(), leak) {
			t.Fatalf("start response contains %s", leak)
		}
	}
	h.expect(h.do("POST", "/api/theory/attempts", "", map[string]any{}), 401, "")
}

func TestTheoryStartReplaces(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	first := h.startTheory(tok)
	second := h.startTheory(tok)
	h.expect(h.answerTheory(tok, first.id, first.questions[0], 0, false), 404, "")
	cur := h.do("GET", "/api/theory/attempts/current", tok, nil)
	h.expect(cur, 200, "")
	if cur.str("id") != second.id {
		t.Fatalf("current is %s, want %s", cur.str("id"), second.id)
	}
}

func TestTheorySaveAndResume(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	h.expect(h.do("GET", "/api/theory/attempts/current", tok, nil), 404, "")
	tt := h.startTheory(tok)
	q1, q2 := tt.questions[0], tt.questions[1]
	h.expect(h.answerTheory(tok, tt.id, q1, 2, true), 204, "")
	h.expect(h.answerTheory(tok, tt.id, q2, 1, false), 204, "")
	h.expect(h.answerTheory(tok, tt.id, q2, nil, false), 204, "")
	cur := h.do("GET", "/api/theory/attempts/current", tok, nil)
	h.expect(cur, 200, "")
	answers := cur.body["answers"].(map[string]any)
	if len(answers) != 1 || answers[q1].(float64) != 2 {
		t.Fatalf("answers %v", answers)
	}
	flags := cur.body["flags"].([]any)
	if len(flags) != 1 || flags[0] != q1 {
		t.Fatalf("flags %v", flags)
	}
	if strings.Contains(cur.Body.String(), `"answer"`) {
		t.Fatal("current leaks the answer key")
	}
	h.expect(h.answerTheory(tok, tt.id, q1, 4, false), 400, "")
	h.expect(h.answerTheory(tok, tt.id, q1, -1, false), 400, "")
	h.expect(h.answerTheory(tok, tt.id, "not-a-question", 0, false), 400, "")
	other := h.member("other@example.com")
	h.expect(h.answerTheory(other, tt.id, q1, 0, false), 404, "")
	h.expect(h.do("POST", "/api/theory/attempts/"+tt.id+"/finish", other, nil), 404, "")
}

func TestTheoryDeadline(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	tt := h.startTheory(tok)
	for _, q := range tt.questions[:49] {
		h.expect(h.answerTheory(tok, tt.id, q, tt.key[q], false), 204, "")
	}
	h.expect(h.do("POST", "/api/theory/attempts/"+tt.id+"/finish", tok, nil), 409, "unanswered")
	h.clock.Advance(57*time.Minute + 29*time.Second)
	h.expect(h.answerTheory(tok, tt.id, tt.questions[0], tt.key[tt.questions[0]], true), 204, "")
	h.clock.Advance(2 * time.Second)
	h.expect(h.answerTheory(tok, tt.id, tt.questions[49], 0, false), 409, "test_over")
	r := h.do("POST", "/api/theory/attempts/"+tt.id+"/finish", tok, nil)
	h.expect(r, 200, "")
	if r.body["timedOut"] != true || r.body["score"].(float64) != 49 || r.body["passed"] != true {
		t.Fatalf("result %v", r.body)
	}
	for _, q := range r.body["questions"].([]any) {
		m := q.(map[string]any)
		if m["id"] == tt.questions[49] && m["choice"] != nil {
			t.Fatalf("unanswered question has choice %v", m["choice"])
		}
	}
}

func TestTheoryFinish(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	h.expect(h.do("GET", "/api/theory/attempts/latest", tok, nil), 404, "")
	tt := h.startTheory(tok)
	for i, q := range tt.questions {
		choice := tt.key[q]
		if i >= 43 {
			choice = (choice + 1) % 4
		}
		h.expect(h.answerTheory(tok, tt.id, q, choice, false), 204, "")
	}
	r := h.do("POST", "/api/theory/attempts/"+tt.id+"/finish", tok, nil)
	h.expect(r, 200, "")
	if r.body["score"].(float64) != 43 || r.body["passed"] != true || r.body["total"].(float64) != 50 || r.body["passMark"].(float64) != 43 || r.body["timedOut"] != false {
		t.Fatalf("result %v", r.body)
	}
	sum := 0.0
	for _, tp := range r.body["topics"].([]any) {
		sum += tp.(map[string]any)["total"].(float64)
	}
	if sum != 50 {
		t.Fatalf("topic totals sum to %v", sum)
	}
	first := r.str("finishedAt")
	h.clock.Advance(time.Minute)
	again := h.do("POST", "/api/theory/attempts/"+tt.id+"/finish", tok, nil)
	h.expect(again, 200, "")
	if again.str("finishedAt") != first || again.body["score"].(float64) != 43 {
		t.Fatalf("finishing twice changed the result: %v", again.body)
	}
	latest := h.do("GET", "/api/theory/attempts/latest", tok, nil)
	h.expect(latest, 200, "")
	if latest.str("id") != tt.id {
		t.Fatalf("latest %s, want %s", latest.str("id"), tt.id)
	}
	h.expect(h.answerTheory(tok, tt.id, tt.questions[0], 0, false), 409, "test_over")
	h.expect(h.do("GET", "/api/theory/attempts/current", tok, nil), 404, "")
}

func TestTheoryResultStable(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	tt := h.startTheory(tok)
	for _, q := range tt.questions {
		h.expect(h.answerTheory(tok, tt.id, q, tt.key[q], false), 204, "")
	}
	h.expect(h.do("POST", "/api/theory/attempts/"+tt.id+"/finish", tok, nil), 200, "")
	before := h.do("GET", "/api/theory/attempts/latest", tok, nil).Body.String()
	h.exec(`UPDATE theory_questions SET prompt = 'Reworded' WHERE id = $1`, tt.questions[0])
	h.exec(`DELETE FROM theory_questions WHERE id = $1`, tt.questions[1])
	after := h.do("GET", "/api/theory/attempts/latest", tok, nil)
	h.expect(after, 200, "")
	if after.Body.String() != before {
		t.Fatal("result changed when the bank changed")
	}
}

// A new test avoids the questions of the member's last finished test where it can.
func TestTheoryAvoidsLastTest(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	tt := h.startTheory(tok)
	for _, q := range tt.questions {
		h.expect(h.answerTheory(tok, tt.id, q, tt.key[q], false), 204, "")
	}
	h.expect(h.do("POST", "/api/theory/attempts/"+tt.id+"/finish", tok, nil), 200, "")
	next := h.startTheory(tok)
	seen := map[string]bool{}
	for _, q := range tt.questions {
		seen[q] = true
	}
	for _, q := range next.questions {
		if seen[q] {
			t.Fatalf("%s asked again although its topic has unseen questions", q)
		}
	}
}

func TestTheoryAccountDelete(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	h.startTheory(tok)
	h.expect(h.do("DELETE", "/api/account/data", tok, nil), 204, "")
	if got := h.count(`SELECT count(*) FROM theory_attempts`); got != 0 {
		t.Fatalf("theory attempts after delete = %d", got)
	}
}

// The hourly cleanup deletes a deleted Neon user's theory tests with the rest of their data.
func TestTheoryCleanupOrphans(t *testing.T) {
	h := newHarness(t)
	keep, gone := h.member("kept@example.com"), h.member("orphan@example.com")
	h.startTheory(keep)
	h.startTheory(gone)
	goneID := h.userID("orphan@example.com")
	h.clock.Advance(2 * time.Hour)
	h.exec(`DELETE FROM neon_auth."user" WHERE id = $1`, goneID)
	if err := h.s.Cleanup(t.Context()); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM theory_attempts WHERE user_id = $1`, goneID); n != 0 {
		t.Fatalf("orphan has %d theory attempts", n)
	}
	if n := h.count(`SELECT count(*) FROM theory_attempts`); n != 1 {
		t.Fatalf("%d theory attempts left, want the kept member's 1", n)
	}
}

// Studying a topic: every question in it, with its answer and explanation, for a signed-in member.
func TestTheoryStudy(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	bank, err := theory.Bank()
	if err != nil {
		t.Fatal(err)
	}
	right := map[string]string{}
	signs := 0
	for _, q := range bank {
		if q.Topic == "signs" {
			right[q.ID] = q.Options[0]
			if q.Sign != "" {
				signs++
			}
		}
	}

	r := h.do("GET", "/api/theory/topics/signs", tok, nil)
	h.expect(r, 200, "")
	if r.str("topic") != "signs" || r.str("title") == "" {
		t.Fatalf("topic %q title %q", r.str("topic"), r.str("title"))
	}
	qs := r.body["questions"].([]any)
	if len(qs) != len(right) {
		t.Fatalf("%d questions, the bank has %d on signs", len(qs), len(right))
	}
	seen, withSign := map[string]bool{}, 0
	for _, q := range qs {
		m := q.(map[string]any)
		id := m["id"].(string)
		opts := m["options"].([]any)
		answer := int(m["answer"].(float64))
		if len(opts) != 4 || answer < 0 || answer > 3 || opts[answer] != right[id] {
			t.Fatalf("%s: answer %d of %v, want %q", id, answer, opts, right[id])
		}
		if m["explain"] == "" || m["source"] == "" {
			t.Fatalf("%s: no explanation or source", id)
		}
		if sign, _ := m["sign"].(string); sign != "" {
			withSign++
			if alt, _ := m["alt"].(string); alt == "" {
				t.Fatalf("%s: sign without alt", id)
			}
		}
		seen[id] = true
	}
	if len(seen) != len(right) || withSign != signs {
		t.Fatalf("%d distinct questions, %d with signs (want %d, %d)", len(seen), withSign, len(right), signs)
	}

	h.expect(h.do("GET", "/api/theory/topics/not-a-topic", tok, nil), 404, "")
	h.expect(h.do("GET", "/api/theory/topics/signs", "", nil), 401, "")

	// Before the bank is seeded (a fresh database: seed-theory runs at deploy), say so rather than send nothing.
	h.exec(`DELETE FROM theory_questions`)
	h.expect(h.do("GET", "/api/theory/topics/signs", tok, nil), 503, "theory_unavailable")
}
